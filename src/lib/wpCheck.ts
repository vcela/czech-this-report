import type { CardFinding } from "@/components/report/FindingsList";
import { UA, assertPublicHost, isBotWall, normalizeUrl, textCapped } from "./audit/fetcher";
import { buildFixPrompt } from "./audit/fixPrompt";
import { AuditError } from "./audit/run";
import { safeFetch } from "./audit/safeFetch";
import { affects, bySeverity, compareVersions, isSevere, maskName, parseVulns, phpSupported, readWordPress, type Vuln } from "./audit/wordpress";
import { cached } from "./db";
import type { Locale } from "./i18n";
import { getDict } from "./i18n/dictionaries";
import { wordpressDict, wordpressTexts } from "./i18n/wordpress";

/**
 * Security check of a WordPress website. It reads only what any visitor can open:
 * no sign-in attempts, no exploits, no writing. Versions are compared with public
 * databases; those get only the name of a plugin or theme, never the website.
 */
export interface WpResult {
  host: string;
  risk: "high" | "raised" | "low" | "unknown";
  /** known flaws in the versions we could read */
  flaws: number;
  /** the highest EPSS among them, already written out */
  epss: string | null;
  findings: CardFinding[];
  passed: string[];
  inventory: { name: string; version: string | null; note: string }[];
  /** what stayed unchecked this time */
  gaps: string[];
  prompt: string;
}

export class NotWordPress extends Error {}

const MAX_PARTS = 25;
const HALF_DAY = 12 * 3_600_000;
const WEEK = 7 * 86_400_000;
const YEARS_2 = 2 * 365 * 86_400_000;

interface Got {
  ok: boolean;
  status: number;
  url: string;
  text: string;
  headers: Record<string, string>;
}

async function get(url: string, max = 200_000, timeout = 8_000): Promise<Got> {
  // The signal covers the body too, so a server that drips bytes can't hold the check.
  const res = await safeFetch(url, { headers: { "user-agent": UA, accept: "*/*", "cache-control": "no-cache" }, signal: AbortSignal.timeout(timeout) });
  const { text } = await textCapped(res, max);
  return { ok: res.ok, status: res.status, url: res.url || url, text, headers: Object.fromEntries(res.headers) };
}

/** Five at a time, so we don't look like an attack to a small hosting. */
async function mapFew<T, R>(list: T[], fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < list.length; i += 5) out.push(...(await Promise.all(list.slice(i, i + 5).map(fn))));
  return out;
}

async function json(url: string, okStatus: number[] = [200]): Promise<Record<string, unknown>> {
  const res = await fetch(url, { headers: { "user-agent": UA }, cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (!okStatus.includes(res.status)) throw new Error(`${new URL(url).hostname} answered ${res.status}`);
  return Object(await res.json());
}

interface Known {
  name: string | null;
  latest: string | null;
  updated: string | null;
  closed: boolean;
  closedForSecurity: boolean;
  vulns: Vuln[];
}

const lookUp = (type: "plugin" | "theme", slug: string) =>
  cached<Known>(
    `wp:${type}:${slug}`,
    HALF_DAY,
    async () => {
      const q = `action=${type}_information&request%5Bslug%5D=${encodeURIComponent(slug)}&request%5Bfields%5D%5Bsections%5D=0&request%5Bfields%5D%5Bversions%5D=0`;
      const [org, db] = await Promise.all([
        json(`https://api.wordpress.org/${type}s/info/1.2/?${q}`, [200, 404]), // 404 = paid or custom, or closed
        json(`https://www.wpvulnerability.net/${type}/${encodeURIComponent(slug)}/`),
      ]);
      const data = Object(db.data);
      const str = (v: unknown) => (typeof v === "string" && v ? v : null);
      return {
        name: shortName(str(org.name) ?? str(data.name)),
        latest: org.error ? null : str(org.version),
        updated: str(org.last_updated)?.slice(0, 10) ?? null,
        closed: org.error === "closed",
        closedForSecurity: org.reason === "security-issue",
        vulns: parseVulns(data.vulnerability),
      };
    },
    WEEK
  );

const coreList = () => cached("wp:core", HALF_DAY, () => json("https://api.wordpress.org/core/stable-check/1.0/") as Promise<Record<string, string>>, WEEK);
// The core list repeats one flaw under several sources; only entries with a CVE number are counted.
const coreVulns = (version: string) =>
  cached(`wp:core:${version}`, HALF_DAY, async () => parseVulns(Object((await json(`https://www.wpvulnerability.net/core/${version}/`)).data).vulnerability).filter((v) => v.id.startsWith("CVE-")), WEEK);

/** Names in the directory carry slogans: "Yoast SEO &#8211; Advanced SEO with…" */
const shortName = (s: string | null) => s && (s.replace(/&#8211;|&ndash;/g, "–").replace(/&amp;|&#038;/g, "&").replace(/&#?\w+;/g, "").split(/ [–|-] |: /)[0].trim() || null);

/** Plugins often announce themselves in the REST API even when the page loads none of their files. */
const NAMESPACES: Record<string, string> = {
  "contact-form-7": "contact-form-7", yoast: "wordpress-seo", wc: "woocommerce", elementor: "elementor", jetpack: "jetpack",
  rankmath: "seo-by-rank-math", redirection: "redirection", akismet: "akismet", "complianz": "complianz-gdpr", "wp-rocket": "wp-rocket",
};

interface Part extends Known {
  type: "plugin" | "theme";
  slug: string;
  version: string | null;
  hits: Vuln[];
}

export async function checkWordPress(input: string, locale: Locale): Promise<WpResult> {
  const url = normalizeUrl(input);
  assertPublicHost(url);
  const page = await get(url, 2_000_000, 12_000);
  if (isBotWall({ headers: page.headers, status: page.status, html: page.text, htmlBytes: page.text.length })) throw new AuditError("refused", "blocked");
  if (!page.ok) throw new AuditError(`HTTP ${page.status}`, "site-error");
  const wp = readWordPress(page.text, page.url);
  if (!wp) throw new NotWordPress();

  const probe = (path: string, max?: number) => get(wp.base + path, max).catch(() => null);
  const [feed, api, users, xmlrpc, uploads, log, register] = await Promise.all([
    wp.core ? null : probe("/feed/", 20_000),
    probe("/wp-json/", 60_000),
    probe("/wp-json/wp/v2/users?per_page=10&_fields=slug"),
    probe("/xmlrpc.php", 500),
    probe("/wp-content/uploads/", 2_000),
    probe("/wp-content/debug.log", 300),
    probe("/wp-login.php?action=register", 60_000),
  ]);
  const core = wp.core ?? feed?.text.match(/<generator>https?:\/\/wordpress\.org\/\?v=(\d+\.\d+(?:\.\d+)?)</)?.[1] ?? null;
  const spaces = api?.ok ? (api.text.match(/"namespaces":\[([^\]]*)\]/)?.[1] ?? "") : "";
  for (const m of spaces.matchAll(/"([\w-]+)(?:\\?\/|")/g)) if (NAMESPACES[m[1]] && !wp.plugins.includes(NAMESPACES[m[1]])) wp.plugins.push(NAMESPACES[m[1]]);

  const wanted = [...wp.themes.map((slug) => ({ type: "theme" as const, slug })), ...wp.plugins.map((slug) => ({ type: "plugin" as const, slug }))];
  let lookupsFailed = 0;
  const parts = (
    await mapFew(wanted.slice(0, MAX_PARTS), async ({ type, slug }): Promise<Part | null> => {
      const [file, known] = await Promise.all([
        probe(type === "plugin" ? `/wp-content/plugins/${slug}/readme.txt` : `/wp-content/themes/${slug}/style.css`, 20_000),
        lookUp(type, slug).catch((e) => {
          console.error(`WordPress lookup failed for ${type} ${slug}`, e);
          lookupsFailed++;
          return null;
        }),
      ]);
      const text = file?.ok ? file.text : "";
      const version = text.match(type === "plugin" ? /^[\s*]*Stable tag:\s*v?(\d[\w.-]*)/im : /^[\s*]*Version:\s*v?(\d[\w.-]*)/im)?.[1] ?? null;
      const ownName = type === "theme" ? (text.match(/^[\s*]*Theme Name:\s*(.+?)\s*$/im)?.[1] ?? null) : null;
      const blank: Known = { name: ownName, latest: null, updated: null, closed: false, closedForSecurity: false, vulns: [] };
      // A custom theme may share its folder name with a public one; then nothing in the databases is about it.
      const same = (a: string, b: string) => a.toLowerCase().startsWith(b.toLowerCase()) || b.toLowerCase().startsWith(a.toLowerCase());
      const k = known && !(ownName && known.name && !same(ownName, known.name)) ? known : blank;
      return { ...k, name: k.name ?? slug, type, slug, version, hits: k.vulns.filter((v) => affects(v, version)).sort(bySeverity) };
    })
  ).filter((p) => p !== null);

  const T = wordpressTexts(locale);
  const F = T.findings;
  const n = (v: number, digits = 1) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(v);
  const percent = (p: number) => (p < 0.01 ? T.underOne : new Intl.NumberFormat(locale, { style: "percent" }).format(p));
  const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
  const vulnLine = (v: Vuln) =>
    [
      `${v.id}: ${T.kinds[v.kind]}`,
      v.cvss !== null && fill(T.severity, { n: n(v.cvss) }),
      v.noLogin && T.noLogin,
      v.exploited ? T.exploited : v.epss !== null && fill(T.epss, { p: percent(v.epss) }),
    ]
      .filter(Boolean)
      .join(", ");
  const label = (p: Part) => `${p.name}${p.version ? ` ${p.version}` : ""}`;
  const some = (hits: Vuln[]) => [...hits.slice(0, 5).map(vulnLine), ...(hits.length > 5 ? [fill(T.more, { n: String(hits.length - 5) })] : [])];

  const findings: CardFinding[] = [];
  const passed: string[] = [];
  const add = (id: string, key: keyof typeof F, priority: CardFinding["priority"], evidence: string[], vars: Record<string, string> = {}, why?: string) =>
    findings.push({
      checkId: id,
      priority,
      quickWin: false,
      confidence: "measured",
      roles: [{ id: "wp", label: T.roles[key === "php" || key === "listing" ? "hosting" : "developer"] }],
      title: fill(F[key].title, vars),
      why: why ?? F[key].why,
      fix: fill(F[key].fix, vars),
      evidence,
    });

  // --- core ---
  const flaws: Vuln[] = [];
  let coreChecked = false;
  if (core) {
    try {
      const list = await coreList();
      const latest = Object.keys(list).find((v) => list[v] === "latest") ?? "";
      const state = list[core];
      coreChecked = !!state;
      if (state === "insecure") {
        const hits = (await coreVulns(core).catch(() => [])).sort(bySeverity);
        flaws.push(...hits);
        add("core", "coreInsecure", "critical", [fill(T.coreEvidence, { version: core, latest }), ...some(hits)], { version: core, latest });
      } else if (state === "outdated") add("core", "coreOutdated", "medium", [fill(T.coreEvidence, { version: core, latest })], { version: core, latest });
      else if (state === "latest") passed.push(fill(T.passed.core, { version: core }));
    } catch (e) {
      console.error("WordPress core lookup failed", e);
      lookupsFailed++;
    }
  }

  // --- plugins and themes ---
  const outdated: string[] = [];
  const old: string[] = [];
  const closed = parts.filter((p) => p.closed);
  for (const p of parts) {
    const behind = !!p.version && !!p.latest && compareVersions(p.version, p.latest) < 0;
    if (p.hits.length) {
      flaws.push(...p.hits);
      const severe = p.hits.some(isSevere);
      const fixable = p.latest && (behind || !p.version) && !p.hits.every((v) => v.unfixed);
      const main = p.hits[0].kind;
      add(`vuln-${p.type}-${p.slug}`, fixable ? "vulnerable" : "vulnerableNoFix", severe ? "critical" : "high", some(p.hits), { name: label(p), latest: p.latest ?? "" }, T.threats[main]);
    } else if (behind) outdated.push(`${label(p)} → ${p.latest}`);
    if (!p.closed && p.updated && Date.now() - Date.parse(p.updated) > YEARS_2) old.push(`${p.name}: ${new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(p.updated))}`);
  }
  if (closed.length) add("closed", "closed", closed.some((p) => p.closedForSecurity) ? "critical" : "high", closed.map((p) => label(p) + (p.closedForSecurity ? ` (${T.closedSecurity})` : "")));
  if (outdated.length) add("outdated", "outdated", "medium", outdated);
  if (old.length) add("abandoned", "abandoned", "medium", old);
  const clean = parts.filter((p) => p.version && !p.hits.length && !p.closed && (p.latest || p.vulns.length));
  if (clean.length) passed.push(fill(T.passed.parts, { list: clean.map((p) => p.name).join(", ") }));

  // --- settings anyone can see ---
  if (page.url.startsWith("http:")) add("https", "https", "critical", [page.url]);
  else passed.push(T.passed.https);
  const php = page.headers["x-powered-by"]?.match(/PHP\/(\d+\.\d+(?:\.\d+)?)/i)?.[1];
  const phpOk = php ? phpSupported(php) : null;
  if (php && phpOk === false) add("php", "php", "high", [`X-Powered-By: PHP/${php}`], { version: php });
  else if (php && phpOk) passed.push(fill(T.passed.php, { version: php }));
  // An answer that isn't the thing itself counts as closed; no answer at all says nothing.
  if (log) {
    if (log.ok && /^\s*\[\d\d-\w{3}-\d{4} /.test(log.text)) add("debug", "debug", "critical", [`${wp.base}/wp-content/debug.log`]);
    else passed.push(T.passed.debug);
  }
  if (uploads) {
    if (uploads.ok && /<title>\s*Index of/i.test(uploads.text)) add("listing", "listing", "medium", [`${wp.base}/wp-content/uploads/`]);
    else passed.push(T.passed.listing);
  }
  if (xmlrpc) {
    if (/XML-RPC server accepts POST requests only/i.test(xmlrpc.text)) add("xmlrpc", "xmlrpc", "low", [`${wp.base}/xmlrpc.php`]);
    else passed.push(T.passed.xmlrpc);
  }
  if (users) {
    let names: string[] = [];
    try {
      const list: unknown = users.ok ? JSON.parse(users.text) : [];
      if (Array.isArray(list)) names = list.map((u) => Object(u).slug).filter((s): s is string => typeof s === "string" && !!s);
    } catch {
      /* not JSON: the list isn't public */
    }
    if (names.length) add("users", "users", "low", [`${wp.base}/wp-json/wp/v2/users`, fill(T.userNames, { list: names.map(maskName).join(", ") })]);
    else passed.push(T.passed.users);
  }
  if (register?.ok && /id=["']registerform["']/.test(register.text)) add("register", "register", "low", [`${wp.base}/wp-login.php?action=register`]);

  const order = { critical: 0, high: 1, medium: 2, low: 3 };
  findings.sort((a, b) => order[a.priority] - order[b.priority]);

  const noVersion = parts.filter((p) => !p.version);
  const gaps = [
    !core && T.gaps.core,
    core && !coreChecked && !lookupsFailed && fill(T.gaps.coreUnknown, { version: core }),
    !parts.length && !wanted.length && T.gaps.noParts,
    noVersion.length && fill(T.gaps.versions, { list: noVersion.map((p) => p.name).join(", ") }),
    wanted.length > MAX_PARTS && fill(T.gaps.tooMany, { n: String(MAX_PARTS), all: String(wanted.length) }),
    lookupsFailed && T.gaps.database,
  ].filter((x): x is string => !!x);

  const has = (p: string) => findings.some((f) => f.priority === p);
  // "Low" needs something to stand on: without the version of WordPress or the databases we don't know.
  const risk = has("critical") ? "high" : has("high") ? "raised" : lookupsFailed || !coreChecked ? "unknown" : "low";
  const top = flaws.reduce<number | null>((m, v) => (v.epss !== null && v.epss > (m ?? -1) ? v.epss : m), null);

  const L = getDict(locale).report;
  const inventory = parts.map((p) => ({
    name: p.name ?? p.slug,
    version: p.version,
    note: p.latest && p.version ? (compareVersions(p.version, p.latest) < 0 ? fill(T.newer, { version: p.latest }) : T.current) : "",
  }));
  const prompt = buildFixPrompt(
    page.url,
    findings,
    {
      ...L.fixPrompt,
      ...T.prompt,
      measured: L.finding.measured,
      estimated: L.finding.estimated,
      notTested: L.finding.notTested,
      again: wordpressDict(locale).check.again,
      priorities: L.priorities,
      pillarNames: {},
    },
    [
      `WordPress: ${core ?? "?"}`,
      ...inventory.map((i) => `${i.name}: ${i.version ?? "?"}${i.note ? ` (${i.note})` : ""}`),
      ...gaps,
    ]
  );
  return { host: new URL(page.url).hostname.replace(/^www\./, ""), risk, flaws: flaws.length, epss: top === null ? null : percent(top), findings, passed, inventory, gaps, prompt };
}
