import { getDb } from "./db";
import { fetchSite } from "./audit/fetcher";
import { defaultBrand, inSite, siteDomain } from "./siteAddress";
import type { Site } from "./sites";
import { PRICES, assertCredits, recordUsage, type Meter } from "./credits";

/**
 * OpenAI Responses API over fetch. The model is configurable because model
 * names change faster than this code; web_search is what makes an answer
 * comparable to what ChatGPT users see.
 */
const KEY = process.env.OPENAI_API_KEY ?? "";
const MODEL = process.env.OPENAI_MODEL || "gpt-6.1-terra";
export const aiConfigured = () => !!KEY;

interface Answer {
  text: string;
  citations: string[];
}

/** Every call is metered: one fixed charge per call, plus the real token and search usage. */
async function respond(opts: {
  meter: Meter;
  input: string;
  webSearch?: boolean;
  schema?: { name: string; schema: object };
  /** Suggestions are short tasks; the growth plan is worth more thinking. */
  effort?: "low" | "medium";
}): Promise<Answer> {
  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      store: false, // otherwise OpenAI keeps every request for later retrieval
      input: opts.input,
      ...(opts.effort && /^(gpt-[5-9]|o\d)/.test(MODEL) ? { reasoning: { effort: opts.effort } } : {}),
      ...(opts.webSearch ? { tools: [{ type: "web_search" }] } : {}),
      ...(opts.schema
        ? { text: { format: { type: "json_schema", name: opts.schema.name, schema: opts.schema.schema, strict: true } } }
        : {}),
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as {
    usage?: { input_tokens?: number; output_tokens?: number };
    output?: { type: string; content?: { type: string; text?: string; annotations?: { type: string; url?: string }[] }[] }[];
  };
  recordUsage(opts.meter, {
    input: data.usage?.input_tokens ?? 0,
    output: data.usage?.output_tokens ?? 0,
    searches: (data.output ?? []).filter((o) => o.type === "web_search_call").length,
  });
  let text = "";
  const citations = new Set<string>();
  for (const item of data.output ?? []) {
    if (item.type !== "message") continue;
    for (const c of item.content ?? []) {
      if (c.type !== "output_text") continue;
      text += c.text ?? "";
      for (const a of c.annotations ?? []) if (a.type === "url_citation" && a.url) citations.add(a.url);
    }
  }
  return { text, citations: [...citations] };
}

const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
const belongs = (h: string, site: string) => h === site || h.endsWith("." + site);

/** What the site says about itself — the grounding for every suggestion. */
async function siteBrief(site: Site): Promise<string> {
  const snap = await fetchSite(site.url);
  const $ = snap.$;
  const heads = $("h1, h2")
    .map((_, e) => $(e).text().trim())
    .get()
    .filter(Boolean)
    .slice(0, 15);
  return [
    `Website: ${site.host}`,
    `Title: ${$("title").first().text().trim()}`,
    `Description: ${$('meta[name="description"]').attr("content") ?? ""}`,
    `Language: ${$("html").attr("lang") ?? "unknown"}`,
    `Headings: ${heads.join(" | ")}`,
  ].join("\n");
}

/* ------------------------------------------------------------ GEO tracking */

export const MAX_PROMPTS = 10;
export const parsePrompts = (raw: string) =>
  raw
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_PROMPTS);

/**
 * Ask each prompt with web search on and record whether the answer cites or
 * names the site. This is ChatGPT-via-API, measured — not Claude, Gemini or
 * Perplexity, and not necessarily identical to the ChatGPT app.
 */
export async function runGeoCheck(site: Site): Promise<number> {
  const prompts = parsePrompts(site.geo_prompts);
  // The whole run or nothing: half a week's answers would skew the history.
  assertCredits(site.user_id, prompts.length * PRICES.geo);
  const brand = (site.brand || defaultBrand(site.host)).toLowerCase();
  const save = getDb().prepare(
    `INSERT INTO geo_results (site_id, run_at, prompt, cited, mentioned, cited_urls, answer) VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const runAt = Date.now();
  // All questions at once: each waits for its own web search, so in a row they took minutes.
  const settled = await Promise.allSettled(
    prompts.map((prompt) => respond({ meter: { userId: site.user_id, siteId: site.id, kind: "geo" }, input: prompt, webSearch: true }))
  );
  // Answers that did arrive are paid for, so one failed question doesn't throw them away.
  const failed = settled.find((r) => r.status === "rejected");
  if (failed && settled.every((r) => r.status === "rejected")) throw failed.reason;
  if (failed) console.error(`Some AI citation questions failed for ${site.host}`, failed.reason);
  let n = 0;
  for (const [i, r] of settled.entries()) {
    if (r.status !== "fulfilled") continue;
    n++;
    const a = r.value;
    const prompt = prompts[i];
    const cited = a.citations.some((u) => inSite(u, site.host));
    const lower = a.text.toLowerCase();
    const mentioned = cited || lower.includes(site.host.toLowerCase()) || (brand.length > 2 && lower.includes(brand));
    save.run(site.id, runAt, prompt, cited ? 1 : 0, mentioned ? 1 : 0, JSON.stringify(a.citations.slice(0, 20)), a.text.slice(0, 4000));
  }
  return n;
}

export interface GeoRun {
  runAt: number;
  results: { prompt: string; cited: boolean; mentioned: boolean; citedUrls: string[]; answer: string }[];
}

export function geoHistory(siteId: string, runs = 8): GeoRun[] {
  const rows = getDb()
    .prepare(
      `SELECT run_at, prompt, cited, mentioned, cited_urls, answer FROM geo_results WHERE site_id = ?
       AND run_at IN (SELECT DISTINCT run_at FROM geo_results WHERE site_id = ? ORDER BY run_at DESC LIMIT ?)
       ORDER BY run_at DESC, id`
    )
    .all(siteId, siteId, runs) as { run_at: number; prompt: string; cited: number; mentioned: number; cited_urls: string; answer: string }[];
  const byRun = new Map<number, GeoRun>();
  for (const r of rows) {
    const run = byRun.get(r.run_at) ?? { runAt: r.run_at, results: [] };
    run.results.push({ prompt: r.prompt, cited: !!r.cited, mentioned: !!r.mentioned, citedUrls: JSON.parse(r.cited_urls), answer: r.answer });
    byRun.set(r.run_at, run);
  }
  return [...byRun.values()];
}

/** Domains the AI cited instead of the site, across the latest run — real competitors in AI answers. */
export function citedInstead(run: GeoRun | undefined, siteHost: string): { domain: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const r of run?.results ?? []) {
    for (const d of new Set(r.citedUrls.map(hostOf))) if (d && !belongs(d, siteDomain(siteHost))) counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  return [...counts].map(([domain, count]) => ({ domain, count })).sort((a, b) => b.count - a.count).slice(0, 10);
}

export async function suggestPrompts(site: Site): Promise<string[]> {
  const brief = await siteBrief(site);
  const r = await respond({
    meter: { userId: site.user_id, siteId: site.id, kind: "prompts" },
    effort: "low",
    input: `${brief}\n\nWrite 6 questions a potential customer of this website might type into ChatGPT when looking for what it offers — without naming the brand. Write them in the website's language. Realistic, specific, varied (comparisons, "best … in <city>", how-to, price).`,
    schema: {
      name: "prompts",
      schema: { type: "object", properties: { prompts: { type: "array", items: { type: "string" } } }, required: ["prompts"], additionalProperties: false },
    },
  });
  return (JSON.parse(r.text) as { prompts: string[] }).prompts.slice(0, MAX_PROMPTS);
}

/* --------------------------------------------------------- Growth plan */

export interface TopicIdea {
  title: string;
  type: "new-article" | "new-page" | "improve-page" | "restructure" | "technical";
  reason: string;
  basis: "search-console" | "site-search" | "ai-answers" | "ai";
  /** Added with the growth plan; plans saved before that have neither. */
  steps?: string[];
  /** Ready prompt for an AI coding assistant; "" when the work isn't done in code. */
  prompt?: string;
}

export interface PlanSignals {
  gscQueries: { q: string; impressions: number; clicks: number; position: number }[];
  gscPages: { url: string; impressions: number; clicks: number; position: number }[];
  siteSearches: { q: string; count: number; noResults: number }[];
  /** ChatGPT questions the site wasn't cited for, and who was cited instead */
  geoMissed: string[];
  geoRivals: string[];
}

/**
 * "How to use the potential": concrete actions with steps, built on measured
 * signals (search positions 4–20 above all). The AI writes it; the data it
 * gets is measured, and it's told not to invent volumes or business facts.
 */
export async function suggestTopics(site: Site, s: PlanSignals, locale: string): Promise<TopicIdea[]> {
  const brief = await siteBrief(site);
  const row = (x: { impressions: number; clicks: number; position: number }) =>
    `impressions ${x.impressions}, clicks ${x.clicks}, position ${x.position.toFixed(1)}`;
  const near = s.gscQueries.filter((x) => x.position >= 4 && x.position <= 20);
  const other = s.gscQueries.filter((x) => !near.includes(x));
  const lang = locale === "cs" ? "Czech" : "English";
  const r = await respond({
    meter: { userId: site.user_id, siteId: site.id, kind: "topics" },
    effort: "medium",
    input: `${brief}

UNUSED POTENTIAL — Google searches where the site already ranks at positions 4–20 (Google considers it relevant, but most clicks go to positions 1–3):
${near.slice(0, 30).map((x) => `${x.q} (${row(x)})`).join("\n") || "(Search Console not connected)"}

Other Google searches the site appears for:
${other.slice(0, 20).map((x) => `${x.q} (${row(x)})`).join("\n") || "(none)"}

Pages Google shows most:
${s.gscPages.slice(0, 20).map((x) => `${x.url} (${row(x)})`).join("\n") || "(none)"}

What visitors searched for on the site:
${s.siteSearches.slice(0, 20).map((x) => `${x.q} (${x.count}×, no results ${x.noResults}×)`).join("\n") || "(none recorded)"}

Questions asked to ChatGPT where it did NOT cite this site:
${s.geoMissed.slice(0, 10).join("\n") || "(not checked)"}
Sites ChatGPT cited instead: ${s.geoRivals.slice(0, 8).join(", ") || "(none)"}

Write a growth plan: up to 8 concrete actions that would win this website more relevant visitors from Google and AI assistants, most valuable first. Start with the unused potential above (improve the page that already ranks, add the missing section, internal links, a better title, an article covering the question), then site searches and AI answers. Types: "improve-page", "new-article", "new-page", "restructure" (navigation, merging/splitting pages, internal links), "technical" (titles, structured data, speed, indexing). "basis" says which data backs it ("search-console", "site-search", "ai-answers"); "ai" only for your own ideas without data.

For every action:
- title: what to do, specific (name the page or the search phrase).
- reason: one plain sentence for a non-marketer, citing the numbers it rests on.
- steps: 3–6 concrete steps the owner can follow. For an article or page give the suggested headings (H2s) and what each must answer; for a page improvement say which page and what to add or change; for restructuring say what moves where.
- prompt: a self-contained prompt for an AI coding assistant (Claude Code) working in this website's source code, when the action is carried out on the website (editing pages, titles, structured data, navigation, internal links, creating a page or an article draft). Name the URL(s) and the search phrase, say exactly what to change and why, and tell it to keep the site's existing style, to mark every fact it can't verify and to ask the owner for real business details instead of inventing them. Empty string when the work isn't done on the website (e.g. getting reviews or links from other sites).

Write everything in ${lang}. Do not invent search volumes, prices or facts about the business.`,
    schema: {
      name: "plan",
      schema: {
        type: "object",
        properties: {
          items: {
            type: "array",
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                type: { type: "string", enum: ["improve-page", "new-article", "new-page", "restructure", "technical"] },
                reason: { type: "string" },
                basis: { type: "string", enum: ["search-console", "site-search", "ai-answers", "ai"] },
                steps: { type: "array", items: { type: "string" } },
                prompt: { type: "string" },
              },
              required: ["title", "type", "reason", "basis", "steps", "prompt"],
              additionalProperties: false,
            },
          },
        },
        required: ["items"],
        additionalProperties: false,
      },
    },
  });
  return (JSON.parse(r.text) as { items: TopicIdea[] }).items.slice(0, 8);
}

/* --------------------------------------------------------- Competitors */

export async function findCompetitors(site: Site, locale: string): Promise<{ domain: string; reason: string }[]> {
  const brief = await siteBrief(site);
  const r = await respond({
    meter: { userId: site.user_id, siteId: site.id, kind: "competitors" },
    effort: "low",
    input: `${brief}\n\nSearch the web and list up to 6 websites that compete with this one for the same customers (same offer, same market/country). Exclude marketplaces, directories and the site itself. Give the bare domain and one short reason in ${locale === "cs" ? "Czech" : "English"}.`,
    webSearch: true,
    schema: {
      name: "competitors",
      schema: {
        type: "object",
        properties: {
          competitors: {
            type: "array",
            items: {
              type: "object",
              properties: { domain: { type: "string" }, reason: { type: "string" } },
              required: ["domain", "reason"],
              additionalProperties: false,
            },
          },
        },
        required: ["competitors"],
        additionalProperties: false,
      },
    },
  });
  return (JSON.parse(r.text) as { competitors: { domain: string; reason: string }[] }).competitors
    .map((c) => ({ domain: hostOf(c.domain.includes("://") ? c.domain : `https://${c.domain}`), reason: c.reason }))
    .filter((c) => c.domain && !belongs(c.domain, siteDomain(site.host)))
    .slice(0, 6);
}

export function saveSuggestion(siteId: string, kind: string, data: unknown) {
  getDb()
    .prepare("INSERT OR REPLACE INTO ai_suggestions (site_id, kind, created_at, data) VALUES (?, ?, ?, ?)")
    .run(siteId, kind, Date.now(), JSON.stringify(data));
}

export function getSuggestion<T>(siteId: string, kind: string): { createdAt: number; data: T } | null {
  const r = getDb().prepare("SELECT created_at, data FROM ai_suggestions WHERE site_id = ? AND kind = ?").get(siteId, kind) as
    | { created_at: number; data: string }
    | undefined;
  return r ? { createdAt: r.created_at, data: JSON.parse(r.data) as T } : null;
}
