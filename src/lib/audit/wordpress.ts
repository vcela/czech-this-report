import type * as cheerio from "cheerio";
import type { FetchedPage } from "./fetcher";
import { safeFetch } from "./safeFetch";
import type { WordPressInfo } from "./types";

/**
 * Is the site on WordPress, and what does its own page give away? Only the page we
 * already have is read: no login pages, no guessing of addresses.
 */
export function detectWordPress(page: FetchedPage, $: cheerio.CheerioAPI): WordPressInfo | null {
  const generator = $('meta[name="generator" i]')
    .toArray()
    .map((el) => $(el).attr("content") ?? "")
    .find((c) => /^WordPress(\.com)?\b/i.test(c));
  let found = !!generator || /rel="?https:\/\/api\.w\.org\/"?/i.test(page.headers.link ?? "") || $('link[rel="https://api.w.org/"]').length > 0;

  const own = new URL(page.finalUrl).hostname.replace(/^www\./, "");
  const plugins = new Set<string>();
  let theme: string | undefined;
  $("link[href], script[src], img[src]").each((_, el) => {
    let url: URL;
    try {
      url = new URL($(el).attr("src") ?? $(el).attr("href") ?? "", page.finalUrl);
    } catch {
      return;
    }
    // A picture borrowed from somebody else's WordPress says nothing about this site.
    if (url.hostname !== own && !url.hostname.endsWith(`.${own}`)) return;
    const m = url.pathname.match(/\/wp-(?:includes\/|content\/(plugins|themes|cache|mu-plugins)\/([\w.-]+))/i);
    if (!m) return;
    found = true;
    if (m[1] === "plugins") plugins.add(m[2].toLowerCase().slice(0, 60));
    if (m[1] === "themes") theme ??= m[2].slice(0, 60);
  });
  if (!found) return null;
  return {
    version: generator?.match(/^WordPress (\d+(?:\.\d+){1,2})\b/i)?.[1],
    theme,
    plugins: [...plugins].sort().slice(0, 40),
  };
}

const STABLE_CHECK = "https://api.wordpress.org/core/stable-check/1.0/";
const STATUSES = ["latest", "outdated", "insecure"] as const;

/** WordPress.org's own verdict on a version. The full list is downloaded, so it never learns which site we ask about. */
export async function versionStatus(version: string, load: (url: string, init: RequestInit) => Promise<Response> = safeFetch): Promise<WordPressInfo["versionStatus"]> {
  try {
    const res = await load(STABLE_CHECK, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return undefined;
    const status = ((await res.json()) as Record<string, unknown>)[version];
    return STATUSES.find((s) => s === status);
  } catch {
    return undefined; // the report then only names the version
  }
}

/*
 * Below: the separate security check (its network part is src/lib/wpCheck.ts).
 * No path aliases here, the audit worker compiles this file too.
 */
export interface WpFootprint {
  /** Address WordPress lives at, without a trailing slash (it may be in a folder). */
  base: string;
  core: string | null;
  plugins: string[];
  themes: string[];
}

const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");

/** null = nothing on the page says it is WordPress. */
export function readWordPress(html: string, pageUrl: string): WpFootprint | null {
  const page = new URL(pageUrl);
  const text = html.replaceAll("\\/", "/"); // addresses inside JSON are escaped
  const plugins = new Set<string>();
  const themes = new Set<string>();
  let base: string | null = null;

  // Files of other people's websites linked from the page say nothing about this one.
  const own = (prefix: string): string | null => {
    try {
      const u = new URL(prefix || "/", page);
      const host = bare(u.hostname);
      const here = bare(page.hostname);
      if (host !== here && !host.endsWith(`.${here}`)) return null;
      return page.origin + u.pathname.replace(/\/$/, "");
    } catch {
      return null;
    }
  };
  for (const m of text.matchAll(/["'(=\s,]((?:https?:)?\/\/[^"'()\s<>,?#]{1,200}?|(?:\/[\w.~-]{1,60}){0,4})\/wp-(?:content|includes)\/(?:(plugins|themes)\/([a-z0-9][\w.-]{0,80})\/)?/gi)) {
    const at = own(m[1]);
    if (at === null) continue;
    base ??= at;
    if (m[2]) (m[2].toLowerCase() === "plugins" ? plugins : themes).add(m[3].toLowerCase());
  }
  const generator = text.match(/<meta[^>]+content=["']WordPress ?([\d.]+)?/i);
  if (base === null && !generator && !text.includes("https://api.w.org/")) return null;
  return {
    base: base ?? page.origin,
    core: generator?.[1] ?? text.match(/wp-emoji-release\.min\.js\?ver=(\d+\.\d+(?:\.\d+)?)["']/)?.[1] ?? null,
    plugins: [...plugins],
    themes: [...themes],
  };
}

/** Negative when a < b. A word (beta, rc) is older than the same version without it. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => (v.toLowerCase().match(/\d+|[a-z]+/g) ?? []).map((p) => (/\d/.test(p) ? Number(p) : -1));
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

const KINDS = [
  ["code", /upload of file|file upload|code injection|code execution|deserialization|object injection|command injection|control of generation of code/i],
  ["sql", /sql/i],
  ["xss", /cross-site scripting|\bxss\b/i],
  ["csrf", /cross-site request/i],
  ["file", /traversal|file inclusion|file read|exposure of|disclosure/i],
  ["access", /authoriz|privilege|authentication|access control|permission/i],
] as const;
export type VulnKind = (typeof KINDS)[number][0] | "other";

export interface Vuln {
  id: string;
  kind: VulnKind;
  cvss: number | null;
  /** EPSS: probability that this flaw is exploited anywhere in the next 30 days, 0-1 */
  epss: number | null;
  /** listed as exploited by the US agency CISA */
  exploited: boolean;
  /** an attacker needs no account on the website */
  noLogin: boolean;
  /** nor anybody's click */
  noClick: boolean;
  min: string | null;
  minOpen: boolean;
  max: string | null;
  maxOpen: boolean;
  unfixed: boolean;
}

interface RawVuln {
  operator?: { min_version?: string | null; min_operator?: string | null; max_version?: string | null; max_operator?: string | null; unfixed?: string };
  source?: { id?: string; name?: string }[];
  impact?: {
    cvss3?: { score?: string; pr?: string; ui?: string };
    cwe?: { name?: string }[];
    epss?: string;
    ssvc?: { kev?: boolean };
  };
}

const num = (v: unknown) => (v === undefined || v === null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/** One answer of wpvulnerability.net, reduced to what we show. */
export function parseVulns(list: unknown): Vuln[] {
  if (!Array.isArray(list)) return [];
  return (list as RawVuln[]).map((v) => {
    const sources = v.source ?? [];
    const kindOf = (t: string) => KINDS.find(([, re]) => re.test(t))?.[0];
    const o = v.operator ?? {};
    const c = v.impact?.cvss3;
    return {
      id: sources.find((s) => /^CVE-/.test(s.id ?? ""))?.id ?? (sources[0]?.name ?? "").replace(/&lt;/g, "<").slice(0, 140),
      kind: kindOf((v.impact?.cwe ?? []).map((x) => x.name).join(" ")) ?? kindOf(sources.map((s) => s.name).join(" ")) ?? "other",
      cvss: num(c?.score),
      epss: num(v.impact?.epss),
      exploited: v.impact?.ssvc?.kev === true,
      noLogin: c?.pr === "none",
      noClick: c?.ui === "none",
      min: o.min_version || null,
      minOpen: o.min_operator === "gt",
      max: o.max_version || null,
      maxOpen: o.max_operator === "lt",
      unfixed: o.unfixed === "1",
    };
  });
}

/** Without a known version only a flaw that was never fixed in any version counts. */
export function affects(v: Vuln, version: string | null): boolean {
  if (!version) return v.unfixed && !v.min;
  if (v.min) {
    const d = compareVersions(version, v.min);
    if (v.minOpen ? d <= 0 : d < 0) return false;
  }
  if (!v.max) return v.unfixed;
  const d = compareVersions(version, v.max);
  return v.maxOpen ? d < 0 : d <= 0;
}

/** Can a robot use it on its own, or is it already being used? */
export const isSevere = (v: Vuln) =>
  v.exploited || (v.epss ?? 0) >= 0.1 || (v.cvss ?? 0) >= 9 || ((v.cvss ?? 0) >= 7 && v.noLogin && v.noClick);

export const bySeverity = (a: Vuln, b: Vuln) =>
  Number(b.exploited) - Number(a.exploited) || Number(isSevere(b)) - Number(isSevere(a)) || (b.epss ?? 0) - (a.epss ?? 0) || (b.cvss ?? 0) - (a.cvss ?? 0);

/** End of security support, from php.net/supported-versions. Add a line when a new PHP comes out. */
const PHP_END: Record<string, string> = { "8.2": "2026-12-31", "8.3": "2027-12-31", "8.4": "2028-12-31", "8.5": "2029-12-31" };

/** null = unknown to us, so we say nothing. */
export function phpSupported(version: string, now = new Date()): boolean | null {
  const branch = version.split(".").slice(0, 2).join(".");
  if (compareVersions(branch, "8.2") < 0) return false;
  return PHP_END[branch] ? now.toISOString().slice(0, 10) <= PHP_END[branch] : null;
}

/** "ondrej" -> "o•••••": enough for the owner to recognise, useless to anyone else. */
export const maskName = (name: string) => name.slice(0, 1) + "•".repeat(Math.max(2, Math.min(name.length, 8) - 1));
