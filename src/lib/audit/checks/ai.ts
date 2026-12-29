import type { Finding, PassedCheck } from "../types";
import { ev, evRaw, finding, passed } from "../build";
import { visibleText, type SiteSnapshot } from "../fetcher";
import { robotsAllows } from "../robots";

export interface AiResult {
  findings: Finding[];
  passed: PassedCheck[];
}

/** Bots that decide whether a page can be found, read and cited in an AI answer. */
const ANSWER_BOTS = [
  { agent: "OAI-SearchBot", label: "ChatGPT search" },
  { agent: "ChatGPT-User", label: "ChatGPT" },
  { agent: "Claude-SearchBot", label: "Claude search" },
  { agent: "Claude-User", label: "Claude" },
  { agent: "PerplexityBot", label: "Perplexity" },
  { agent: "Perplexity-User", label: "Perplexity" },
  { agent: "Bingbot", label: "Copilot, Bing" },
  { agent: "Googlebot", label: "Google, AI Overviews" },
];

/** Bots that only collect training data. Blocking them does not remove a site from AI answers. */
const TRAINING_BOTS = [
  { agent: "GPTBot", label: "OpenAI" },
  { agent: "ClaudeBot", label: "Anthropic" },
  { agent: "Google-Extended", label: "Google Gemini" },
  { agent: "Applebot-Extended", label: "Apple" },
  { agent: "Meta-ExternalAgent", label: "Meta" },
  { agent: "CCBot", label: "Common Crawl" },
];

interface JsonLdInfo {
  blocks: number;
  invalid: string[];
  types: Set<string>;
  hasSameAs: boolean;
}

/** JSON-LD (nested at any depth: publisher, author, @graph…) plus microdata types. */
function parseStructuredData(site: SiteSnapshot): JsonLdInfo {
  const { $ } = site;
  const info: JsonLdInfo = { blocks: 0, invalid: [], types: new Set(), hasSameAs: false };
  const visit = (root: unknown) => {
    const stack = [root];
    while (stack.length) {
      const x = stack.pop();
      if (!x || typeof x !== "object") continue;
      if (!Array.isArray(x)) {
        const o = x as Record<string, unknown>;
        for (const t of [o["@type"]].flat()) if (typeof t === "string") info.types.add(t.replace(/^https?:\/\/schema\.org\//, ""));
        if (Array.isArray(o.sameAs) ? o.sameAs.length : o.sameAs) info.hasSameAs = true;
      }
      stack.push(...Object.values(x));
    }
  };
  $('script[type="application/ld+json"]').each((i, el) => {
    info.blocks++;
    try {
      visit(JSON.parse($(el).text()));
    } catch (e) {
      info.invalid.push(`Block #${i + 1}: ${(e as Error).message.slice(0, 100)}`);
    }
  });
  $("[itemtype]").each((_, el) => {
    const m = ($(el).attr("itemtype") ?? "").match(/schema\.org\/(\w+)/);
    if (m) {
      info.blocks++;
      info.types.add(m[1]);
    }
  });
  if ($('[itemprop="sameAs"]').length) info.hasSameAs = true;
  return info;
}

const ORG_TYPE = /Organization|Corporation|Business|Store|Restaurant|Hotel|Service$|Agency|Dentist|Physician|Clinic|Salon|School|University|Person$/;

export function runAiChecks(site: SiteSnapshot): AiResult {
  const f: Finding[] = [];
  const p: PassedCheck[] = [];
  const { $ } = site;

  /* ---- AI crawler access ---- */
  const path = new URL(site.page.finalUrl).pathname;
  for (const [id, bots] of [["ai-crawlers-blocked", ANSWER_BOTS], ["ai-training-blocked", TRAINING_BOTS]] as const) {
    const blocked = bots.filter((b) => !robotsAllows(site.robotsTxt, b.agent, path));
    const allowed = bots.filter((b) => !blocked.includes(b));
    if (!blocked.length) {
      p.push(passed(id));
      continue;
    }
    const list = blocked.map((b) => `${b.agent} (${b.label})`).join(", ");
    f.push(
      finding(id, [
        ev(`Blocked in robots.txt: ${list}`, `Zablokováno v robots.txt: ${list}`),
        ...(allowed.length
          ? [ev(`Allowed: ${allowed.map((b) => b.agent).join(", ")}`, `Povoleno: ${allowed.map((b) => b.agent).join(", ")}`)]
          : []),
      ])
    );
  }

  /* ---- content that exists only after JavaScript runs ---- */
  if (site.jsRendered) {
    f.push(
      finding("ai-js-rendered", [
        ev(
          `The HTML the server sends contains only ${visibleText($).split(" ").filter(Boolean).length} words of text. The rest is added by scripts.`,
          `HTML, které pošle server, obsahuje jen ${visibleText($).split(" ").filter(Boolean).length} slov textu. Zbytek doplňují skripty.`
        ),
      ])
    );
  } else {
    p.push(passed("ai-js-rendered"));
  }

  /* ---- structured data ---- */
  const jsonLd = parseStructuredData(site);
  if (jsonLd.blocks === 0) {
    f.push(
      finding("ai-no-structured-data", [
        ev(
          "No JSON-LD block and no schema.org microdata found on the page.",
          "Na stránce není žádný blok JSON-LD ani mikrodata schema.org."
        ),
      ])
    );
  } else {
    p.push(passed("ai-no-structured-data"));

    if (jsonLd.invalid.length > 0) {
      f.push(
        finding("ai-jsonld-invalid", [
          ev(
            `${jsonLd.invalid.length} of ${jsonLd.blocks} block(s) failed to parse:`,
            `${jsonLd.invalid.length} z ${jsonLd.blocks} bloků se nepodařilo zpracovat:`
          ),
          ...jsonLd.invalid.slice(0, 3).map((m) => evRaw(`• ${m}`)),
        ])
      );
    } else {
      p.push(passed("ai-jsonld-invalid"));
    }

    const hasOrg = [...jsonLd.types].some((t) => ORG_TYPE.test(t));
    if (!hasOrg) {
      f.push(
        finding("ai-org-schema-missing", [
          ev(
            `Schema types found: ${[...jsonLd.types].slice(0, 8).join(", ") || "(none)"} – none identifies the organization.`,
            `Nalezené typy schémat: ${[...jsonLd.types].slice(0, 8).join(", ") || "(žádné)"} – žádný neidentifikuje organizaci.`
          ),
        ])
      );
    } else {
      p.push(passed("ai-org-schema-missing"));
      if (!jsonLd.hasSameAs) {
        f.push(
          finding("ai-sameas-missing", [
            ev(
              "The Organization schema contains no sameAs property.",
              "Schéma Organization neobsahuje vlastnost sameAs."
            ),
          ])
        );
      } else {
        p.push(passed("ai-sameas-missing"));
      }
    }
  }

  /* ---- llms.txt (experimental, informational) ---- */
  if (site.llmsTxt === null) {
    f.push(
      finding("ai-llms-txt-info", [
        ev("No file found at /llms.txt.", "Na adrese /llms.txt nebyl nalezen žádný soubor."),
      ])
    );
  } else {
    p.push(passed("ai-llms-txt-info"));
  }

  // The checks below read the text. In a client-rendered page it isn't there, so
  // their answers would be wrong; the finding above already says so.
  if (site.jsRendered) return { findings: f, passed: p };

  /* ---- FAQ / Q&A content ---- */
  const hasFaqSchema = [...jsonLd.types].some((t) => t === "FAQPage" || t === "QAPage" || t === "Question");
  const questionHeadings = $("h1,h2,h3,h4")
    .map((_, el) => $(el).text().trim())
    .get()
    .filter((t) => /\?\s*$/.test(t));
  if (!hasFaqSchema && questionHeadings.length === 0) {
    f.push(
      finding("ai-faq-missing", [
        ev(
          "No FAQPage schema and no question-style headings found on the page.",
          "Na stránce není schéma FAQPage ani nadpisy ve formě otázek."
        ),
      ])
    );
  } else {
    p.push(passed("ai-faq-missing"));
  }

  /* ---- content volume ---- */
  const text = visibleText($);
  const wordCount = text ? text.split(/\s+/).length : 0;
  if (wordCount < 150) {
    f.push(
      finding("ai-thin-content", [
        ev(
          `The page contains roughly ${wordCount} words of visible text.`,
          `Stránka obsahuje zhruba ${wordCount} slov viditelného textu.`
        ),
      ])
    );
  } else {
    p.push(passed("ai-thin-content"));

    /* ---- citability structure (only meaningful with enough text) ---- */
    const lists = $("ul li, ol li").length;
    const tables = $("table").length;
    const paragraphs = $("p")
      .map((_, el) => $(el).text().trim())
      .get()
      .filter((t) => t.length > 0);
    const longParas = paragraphs.filter((t) => t.length > 700).length;
    const subheadings = $("h2,h3").length;
    const problems: { en: string; cs: string }[] = [];
    if (wordCount > 300 && subheadings === 0)
      problems.push({ en: "no H2/H3 subheadings to break up the text", cs: "žádné podnadpisy H2/H3, které by text členily" });
    if (wordCount > 300 && lists === 0 && tables === 0)
      problems.push({ en: "no bullet lists or tables", cs: "žádné odrážkové seznamy ani tabulky" });
    if (longParas > 2)
      problems.push({ en: `${longParas} very long paragraphs (700+ characters)`, cs: `${longParas} velmi dlouhých odstavců (700+ znaků)` });
    if (problems.length >= 2) {
      f.push(
        finding("ai-citability-weak", [
          ev(
            problems.map((x) => x.en).join("; ") + ".",
            problems.map((x) => x.cs).join("; ") + "."
          ),
        ])
      );
    } else {
      p.push(passed("ai-citability-weak"));
    }
  }

  /* ---- E-E-A-T signals ---- */
  const links = $("a[href]")
    .map((_, el) => ({ href: ($(el).attr("href") ?? "").toLowerCase(), text: $(el).text().toLowerCase() }))
    .get();
  const hasAbout = links.some(
    (l) => /about|o-nas|onas|o_nas|kdo-jsme|our-story|team/.test(l.href) || /about|o nás|kdo jsme|our story/.test(l.text)
  );
  const hasContact =
    links.some((l) => /contact|kontakt/.test(l.href) || /contact|kontakt/.test(l.text)) ||
    $('a[href^="mailto:"], a[href^="tel:"]').length > 0;
  const missing: { en: string; cs: string }[] = [];
  if (!hasAbout) missing.push({ en: "no visible “About” page link", cs: "chybí viditelný odkaz na stránku „O nás“" });
  if (!hasContact) missing.push({ en: "no visible contact link (contact page, e-mail or phone)", cs: "chybí viditelný kontakt (stránka kontaktů, e-mail nebo telefon)" });
  if (missing.length > 0) {
    f.push(
      finding("ai-eeat-weak", [
        ev(missing.map((m) => m.en).join("; ") + ".", missing.map((m) => m.cs).join("; ") + "."),
      ])
    );
  } else {
    p.push(passed("ai-eeat-weak"));
  }

  return { findings: f, passed: p };
}
