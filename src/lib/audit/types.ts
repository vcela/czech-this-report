export type Pillar = "ai" | "seo" | "a11y";

/** Real phases of an audit, in order; the form shows them as they happen. */
export type AuditStep = "page" | "files" | "content" | "a11y";

export type AuditErrorCode = "invalid-url" | "site-error" | "unreachable" | "blocked" | "not-html";

export type Priority = "critical" | "high" | "medium" | "low";

export type Role =
  | "developer"
  | "devops"
  | "designer"
  | "copywriter"
  | "seo-specialist";

/** 1 = low, 2 = medium, 3 = high */
export type Impact = 1 | 2 | 3;
/** 1 = easy fix, 2 = moderate, 3 = hard */
export type Effort = 1 | 2 | 3;

export type Confidence = "measured" | "estimated" | "not-tested";

export interface LocalizedText {
  en: string;
  cs: string;
}

/** Static definition of a check in the catalog. */
export interface CheckDef {
  id: string;
  pillar: Pillar;
  roles: Role[];
  impact: Impact;
  effort: Effort;
  confidence: Confidence;
  /** Shown when the check FAILS */
  title: LocalizedText;
  why: LocalizedText;
  fix: LocalizedText;
  /** Shown in the "what's working" list when the check PASSES */
  passTitle: LocalizedText;
  /** WCAG success criterion / level, only for a11y checks */
  wcag?: { criterion: string; level: "A" | "AA" | "AAA" };
}

/** A concrete finding produced by running a check against a site. */
export interface Finding {
  checkId: string;
  pillar: Pillar;
  priority: Priority;
  quickWin: boolean;
  roles: Role[];
  confidence: Confidence;
  /** Language-specific evidence lines (concrete URLs, elements, values). */
  evidence: LocalizedText[];
  /** Extra detail appended to the fix, e.g. list of affected selectors. */
  detail?: LocalizedText;
  wcag?: { criterion: string; level: "A" | "AA" | "AAA" };
}

export interface PassedCheck {
  checkId: string;
  pillar: Pillar;
  confidence: Confidence;
}

export interface PillarScore {
  score: number; // 0-100
  /** counts by priority for quick display */
  counts: Record<Priority, number>;
}

/** What real Chrome visitors experienced over 28 days (Chrome UX Report, 75th percentile). */
export interface FieldMetrics {
  category: "FAST" | "AVERAGE" | "SLOW";
  /** "origin" = too little traffic on this page, so the numbers are for the whole site */
  scope: "page" | "origin";
  lcpMs?: number;
  inpMs?: number;
  cls?: number;
}

export interface PerfMetrics {
  /** "pending" = the report is out, PageSpeed is still running */
  source: "psi" | "basic" | "pending";
  ttfbMs?: number;
  htmlBytes?: number;
  lcpMs?: number;
  cls?: number;
  /** Only in reports made before 2027; it really held the blocking time. */
  inpMs?: number;
  tbtMs?: number;
  field?: FieldMetrics;
  performanceScore?: number; // 0-100 from Lighthouse
  requestCounts?: { scripts: number; stylesheets: number; images: number };
}

export interface A11ySummary {
  axeViolationCount: number;
  axePassCount: number;
  /** rough conformance estimate based on automated checks only */
  conformance: "below-a" | "a" | "aa" | "unknown";
  automatedCoverageNote: true;
  /** contrast and tap-target size were measured in a real browser (PageSpeed) */
  browserChecked?: boolean;
}

/** What the page itself reveals about the WordPress it runs on. Not part of the score. */
export interface WordPressInfo {
  /** Only when the site prints it. */
  version?: string;
  /** Verdict of WordPress.org; missing when the version is unknown or the service didn't answer. */
  versionStatus?: "latest" | "outdated" | "insecure";
  theme?: string;
  /** Folder names of plugins whose files the page loads; there are usually more on the server. */
  plugins: string[];
}

/** Kept so that the next audit can tell a real update from a moved date. */
export interface PageContent {
  /** fingerprint of the main text without numbers and dates */
  hash: string;
  /** the page's date in the sitemap, as written */
  lastmod?: string;
  /** the page's date in its structured data, as written */
  dateModified?: string;
}

export interface Report {
  id: string;
  url: string;
  finalUrl: string;
  siteTitle: string | null;
  createdAt: string; // ISO
  overall: number;
  pillars: Record<Pillar, PillarScore>;
  findings: Finding[];
  passed: PassedCheck[];
  perf: PerfMetrics;
  a11y: A11ySummary;
  /** id of the previous report if this was a re-scan */
  prevId?: string;
  durationMs: number;
  /** content appears only after JavaScript runs, so text checks were skipped */
  jsRendered?: boolean;
  /** Missing = not WordPress, or a report made before 30 December 2026. */
  wordpress?: WordPressInfo;
  /** Missing = too little text, drawn by JavaScript, or a report made before 2027. */
  content?: PageContent;
}
