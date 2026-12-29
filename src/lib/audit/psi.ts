import type { FieldMetrics, PerfMetrics } from "./types";

const PSI_ENDPOINT = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";

type Basic = { ttfbMs?: number; htmlBytes?: number };
type BrowserAudit = { failed: boolean; total: number; nodes: { selector: string; note: string }[] };

export interface PsiResult {
  perf: PerfMetrics;
  /** Accessibility checks that need a real browser; null = Lighthouse didn't run them. */
  contrast: BrowserAudit | null;
  targetSize: BrowserAudit | null;
  /** data: URL of the page as a phone shows it */
  screenshot: string | null;
}

type LhAudit = {
  score?: number | null;
  numericValue?: number;
  details?: { data?: string; items?: { node?: { selector?: string; explanation?: string } }[] };
};
type Metric = { percentile?: number; category?: string };
type PsiJson = {
  loadingExperience?: { overall_category?: string; origin_fallback?: boolean; metrics?: Record<string, Metric> };
  lighthouseResult?: { audits?: Record<string, LhAudit>; categories?: Record<string, { score?: number | null }> };
};

function browserAudit(a: LhAudit | undefined): BrowserAudit | null {
  if (typeof a?.score !== "number") return null; // null score = not applicable or errored
  const items = a.details?.items ?? [];
  return {
    failed: a.score < 1,
    total: items.length,
    nodes: items.slice(0, 5).map((i) => ({
      selector: (i.node?.selector ?? "").slice(0, 160),
      note: (i.node?.explanation ?? "").replace(/^Fix any of the following:\s*/i, "").replace(/\s+/g, " ").trim().slice(0, 220),
    })),
  };
}

function fieldMetrics(e: PsiJson["loadingExperience"]): FieldMetrics | undefined {
  const m = e?.metrics;
  const cat = e?.overall_category;
  if (!m || (cat !== "FAST" && cat !== "AVERAGE" && cat !== "SLOW")) return undefined;
  const cls = m.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile;
  return {
    category: cat,
    scope: e?.origin_fallback ? "origin" : "page",
    lcpMs: m.LARGEST_CONTENTFUL_PAINT_MS?.percentile,
    inpMs: m.INTERACTION_TO_NEXT_PAINT?.percentile,
    cls: cls === undefined ? undefined : cls / 100,
  };
}

export function parsePsi(data: PsiJson, basic: Basic): PsiResult | null {
  const lh = data.lighthouseResult;
  const audits = lh?.audits;
  const score = lh?.categories?.performance?.score;
  if (!audits || typeof score !== "number") return null;
  const cls = audits["cumulative-layout-shift"]?.numericValue;
  const shot = audits["final-screenshot"]?.details?.data;
  return {
    perf: {
      source: "psi",
      ...basic,
      performanceScore: Math.round(score * 100),
      lcpMs: audits["largest-contentful-paint"]?.numericValue,
      cls: cls === undefined ? undefined : Math.round(cls * 1000) / 1000,
      tbtMs: audits["total-blocking-time"]?.numericValue,
      field: fieldMetrics(data.loadingExperience),
    },
    contrast: browserAudit(audits["color-contrast"]),
    targetSize: browserAudit(audits["target-size"]),
    // The strict pattern matters: this string ends up in an <img src>.
    screenshot: shot && shot.length < 400_000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(shot) ? shot : null,
  };
}

/**
 * Real Lighthouse run plus real-user data from PageSpeed Insights. Null on any
 * failure — the report then shows only what we measured ourselves, never a guess.
 */
export async function fetchPsi(url: string, basic: Basic): Promise<PsiResult | null> {
  try {
    const params = new URLSearchParams({ url, strategy: "mobile" });
    params.append("category", "performance");
    params.append("category", "accessibility");
    if (process.env.PSI_API_KEY) params.set("key", process.env.PSI_API_KEY);
    const endpoint = process.env.PSI_ENDPOINT || PSI_ENDPOINT;
    const res = await fetch(`${endpoint}?${params}`, { signal: AbortSignal.timeout(75_000), cache: "no-store" });
    if (!res.ok) {
      const reason = ((await res.json().catch(() => null)) as { error?: { message?: string } } | null)?.error?.message;
      console.error(`PageSpeed Insights ${res.status}: ${reason?.slice(0, 160) ?? "no detail"}`);
      return null;
    }
    return parsePsi((await res.json()) as PsiJson, basic);
  } catch (e) {
    console.error("PageSpeed Insights failed", e instanceof Error ? e.message : e);
    return null;
  }
}
