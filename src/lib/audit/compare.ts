import { PSI_CHECKS } from "./applyPsi";
import { lastmodTime } from "./sitemap";
import type { Finding, Pillar, Report } from "./types";

/**
 * What changed between two audits of one address. "Missing from the new findings"
 * doesn't mean fixed: the check may not have run. Only a check that passed counts.
 */
export type ChangeState =
  | "fixed"
  | "persists"
  | "broken"
  /** a problem last time, not checked this time */
  | "unverified"
  /** the same, but Google's test is still running */
  | "waiting"
  /** a problem now, not checked last time */
  | "new";

export interface Change {
  checkId: string;
  pillar: Pillar;
  state: ChangeState;
  /** Moved between two degrees of one problem, which is still there. */
  trend?: "better" | "worse";
  /** Current finding with current evidence; missing when there is none now. */
  finding?: Finding;
}

/** A date of the page that moved although its main text didn't. An estimate. */
export interface MovedDate {
  source: "sitemap" | "schema";
  from: number;
  to: number;
}

export interface Comparison {
  changes: Change[];
  movedDates: MovedDate[];
}

/**
 * Two checks for degrees of one problem, the worse first. Other pairs that exclude each other
 * (missing title × its length, no structured data × its content) are different problems:
 * the second is simply not checked until the first is fixed, and the states say so.
 */
const DEGREES = [["seo-cwv-poor", "seo-cwv-improve"]];

/** On a page drawn by JavaScript these pass only because there was nothing to look at. */
const NEEDS_CONTENT = new Set([
  "seo-cookie-consent", "seo-h1-multiple", "seo-heading-hierarchy", "a11y-img-alt", "a11y-form-labels", "a11y-link-name",
  "a11y-button-name", "a11y-bypass", "a11y-aria-misuse", "a11y-tabindex-positive", "a11y-iframe-title", "a11y-axe-other",
]);

export function compareReports(now: Report, prev: Report): Comparison {
  const find = (r: Report, id: string) => r.findings.find((f) => f.checkId === id);
  const passed = (r: Report, id: string) => r.passed.some((p) => p.checkId === id) && !(r.jsRendered && NEEDS_CONTENT.has(id));

  const changes: Change[] = [];
  const seen = new Set<string>();
  for (const f of [...now.findings, ...prev.findings]) {
    const id = f.checkId;
    if (seen.has(id)) continue;
    seen.add(id);
    const finding = find(now, id);
    const before = find(prev, id);
    const base = { checkId: id, pillar: f.pillar };

    const degrees = DEGREES.find((d) => d.includes(id));
    const other = finding && !before && degrees?.find((d) => d !== id && find(prev, d));
    if (degrees && other) {
      seen.add(other);
      changes.push({ ...base, finding, state: "persists", trend: degrees.indexOf(id) > degrees.indexOf(other) ? "better" : "worse" });
    } else if (finding) changes.push({ ...base, finding, state: before ? "persists" : passed(prev, id) ? "broken" : "new" });
    else if (passed(now, id)) changes.push({ ...base, state: "fixed" });
    else changes.push({ ...base, state: now.perf.source === "pending" && PSI_CHECKS.has(id) ? "waiting" : "unverified" });
  }
  return { changes, movedDates: movedDates(now, prev) };
}

function movedDates(now: Report, prev: Report): MovedDate[] {
  const a = prev.content;
  const b = now.content;
  if (!a || !b || a.hash !== b.hash || addressKey(now.finalUrl) !== addressKey(prev.finalUrl)) return [];
  return ([["sitemap", a.lastmod, b.lastmod], ["schema", a.dateModified, b.dateModified]] as const).flatMap(([source, x, y]) => {
    const from = x ? lastmodTime(x) : null;
    const to = y ? lastmodTime(y) : null;
    return from !== null && to !== null && to > from ? [{ source, from, to }] : [];
  });
}

/** Scores of an area say something about the website only if both audits checked the same things in it. */
export function scoreComparable(c: Comparison, now: Report, pillar: Pillar): boolean {
  if (now.perf.source === "pending" && pillar !== "ai") return false;
  return !c.changes.some((x) => x.pillar === pillar && (x.state === "new" || x.state === "unverified" || x.state === "waiting"));
}

/** One page under all its spellings: http or https, with or without www, a slash at the end or #. */
export function addressKey(url: string): string {
  try {
    const u = new URL(url);
    return u.host.toLowerCase().replace(/^www\./, "") + u.pathname.replace(/\/+$/, "") + u.search;
  } catch {
    return url;
  }
}

/** A re-scan starts from the final address, so a redirect in either audit must not separate them. */
export function sameAddress(a: Pick<Report, "url" | "finalUrl">, b: Pick<Report, "url" | "finalUrl">): boolean {
  const keys = new Set([addressKey(a.url), addressKey(a.finalUrl)]);
  return keys.has(addressKey(b.url)) || keys.has(addressKey(b.finalUrl));
}
