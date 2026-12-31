import type { CardFinding, UiFinding } from "@/components/report/FindingsList";
import type { Locale } from "@/lib/i18n";
import { getDict, type Dictionary } from "@/lib/i18n/dictionaries";
import { CATALOG, ROLE_INFO } from "./catalog";
import type { Comparison } from "./compare";
import type { Report } from "./types";

/**
 * Localized text pieces needed to render the copy-paste "fix it with AI" prompt.
 * Kept separate from the React copy so the builder stays a pure, testable function.
 *
 * IMPORTANT: whenever the report grows a new property, metric or check type,
 * revisit this builder so the generated prompt keeps describing everything the
 * report shows. See AGENTS.md → "Fix-it-with-AI prompt".
 */
export interface FixPromptLabels {
  /** Opening instruction. `{url}` is replaced with the audited address. */
  lead: string;
  /** Ground rules the assistant must follow (honesty, scope, ask-before-guess). */
  rules: string;
  /** Measured speed and what could not be checked; printed above the findings. */
  measuredHeading: string;
  /** Heading printed above the numbered findings list. */
  findingsHeading: string;
  /** Printed instead of the list when there is nothing actionable. */
  noFindings: string;
  /** Inline labels inside each finding block. */
  whyLabel: string;
  evidenceLabel: string;
  fixLabel: string;
  wcagLabel: string;
  whoLabel: string;
  /** Printed only in a repeat audit, at findings that were there last time too. */
  repeatLabel: string;
  /** Confidence wording, mirrors the badges shown in the UI. */
  measured: string;
  estimated: string;
  notTested: string;
  /** Closing instruction, e.g. "report back what you changed". */
  closing: string;
  /** Label of the button that repeats the check; replaces `{again}` in `closing`. */
  again: string;
  priorities: Record<string, string>;
  pillarNames: Record<string, string>;
}

const PRIORITY_ORDER: Record<UiFinding["priority"], number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

function confidenceLabel(f: CardFinding, L: FixPromptLabels): string {
  return f.confidence === "measured" ? L.measured : f.confidence === "estimated" ? L.estimated : L.notTested;
}

/**
 * Turn a report's findings into a single self-contained prompt that a user can
 * paste into an AI coding assistant (Claude Code, Cursor, …) to fix the issues.
 */
export function buildFixPrompt(url: string, findings: CardFinding[], L: FixPromptLabels, measured: string[] = []): string {
  const lead = L.lead.replaceAll("{url}", url);

  if (findings.length === 0) {
    return `${lead}\n\n${L.noFindings}`;
  }

  const sorted = [...findings].sort(
    (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
  );

  const blocks = sorted.map((f, i) => {
    const lines: string[] = [];
    const tags = [L.priorities[f.priority], f.pillar && L.pillarNames[f.pillar], confidenceLabel(f, L)]
      .filter(Boolean)
      .join(" · ");
    lines.push(`${i + 1}. ${f.title}  [${tags}]`);
    if (f.repeat) lines.push(`   ${L.repeatLabel}: ${f.repeat}`);
    if (f.why) lines.push(`   ${L.whyLabel}: ${f.why}`);
    if (f.evidence.length > 0) {
      lines.push(`   ${L.evidenceLabel}:`);
      for (const e of f.evidence) lines.push(`     - ${e}`);
    }
    if (f.fix) lines.push(`   ${L.fixLabel}: ${f.fix}`);
    if (f.wcag) lines.push(`   ${L.wcagLabel}: ${f.wcag}`);
    if (f.roles.length > 0) {
      lines.push(`   ${L.whoLabel}: ${f.roles.map((r) => r.label).join(", ")}`);
    }
    return lines.join("\n");
  });

  const context = measured.length ? [L.measuredHeading, ...measured.map((m) => `- ${m}`), ""] : [];
  return [lead, "", L.rules, "", ...context, L.findingsHeading, "", blocks.join("\n\n"), "", L.closing.replace("{again}", L.again)].join("\n");
}

export function toUiFindings(report: Report, locale: Locale): UiFinding[] {
  return report.findings.map((f) => {
    const def = CATALOG[f.checkId];
    return {
      checkId: f.checkId,
      pillar: f.pillar,
      priority: f.priority,
      quickWin: f.quickWin,
      confidence: f.confidence,
      roles: f.roles.map((r) => ({ id: r, label: ROLE_INFO[r]?.[locale] ?? r })),
      title: def?.title[locale] ?? f.checkId,
      why: def?.why[locale] ?? "",
      fix: def?.fix[locale] ?? "",
      evidence: f.evidence.map((e) => e[locale]),
      wcag: f.wcag ? `${f.wcag.criterion} (${f.wcag.level})` : undefined,
    };
  });
}

/** Speed numbers and the report's blind spots, so the assistant neither invents nor assumes them. */
function measuredLines(report: Report, t: Dictionary["report"], locale: Locale): string[] {
  const p = report.perf;
  const n = (v: number, digits = 0) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(v);
  const list = (x: { lcpMs?: number; inpMs?: number; tbtMs?: number; cls?: number }) =>
    [
      x.lcpMs !== undefined && `LCP ${n(x.lcpMs / 1000, 1)} s`,
      x.inpMs !== undefined && `INP ${n(x.inpMs)} ms`,
      x.tbtMs !== undefined && `TBT ${n(x.tbtMs)} ms`,
      x.cls !== undefined && `CLS ${n(x.cls, 2)}`,
    ].filter(Boolean);
  const F = t.fixPrompt;
  const out: string[] = [];
  if (p.source === "psi") out.push(`${F.speedLab}: ${[`${p.performanceScore}/100`, ...list({ ...p, inpMs: undefined })].join(", ")}`);
  else out.push(F.speedMissing);
  if (p.field) out.push(`${F.speedField}: ${list(p.field).join(", ")}`);
  if (p.ttfbMs !== undefined) out.push(`${t.perf.ttfb}: ${n(p.ttfbMs)} ms`);
  if (p.htmlBytes !== undefined) out.push(`${t.perf.htmlSize}: ${n(p.htmlBytes / 1024)} kB`);
  out.push(`${t.conformance.title}: ${t.conformance[report.a11y.conformance]}`);
  if (!report.a11y.browserChecked) out.push(F.noContrast);
  if (report.jsRendered) out.push(F.jsNote);
  const wp = report.wordpress;
  if (wp) {
    out.push(`${F.wordpress}: ${[wp.version ? `${wp.version}${wp.versionStatus ? ` (${F.wpStatus[wp.versionStatus]})` : ""}` : F.wpNoVersion, wp.theme && `${F.wpTheme}: ${wp.theme}`, wp.plugins.length > 0 && `${F.wpPlugins}: ${wp.plugins.join(", ")}`].filter(Boolean).join("; ")}`);
    out.push(F.wpRule);
    out.push(F.wpSecurity);
  }
  return out;
}

/** Dates of a page as both the report and the prompt print them. */
export function movedDateText(d: Comparison["movedDates"][number], texts: Record<"sitemap" | "schema", string>, locale: Locale): string {
  const fmt = new Intl.DateTimeFormat(locale === "cs" ? "cs-CZ" : "en-GB", d.from % 86_400_000 || d.to % 86_400_000 ? { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Prague" } : { dateStyle: "medium", timeZone: "UTC" }); // a plain date has no time to show
  return texts[d.source].replace("{from}", fmt.format(d.from)).replace("{to}", fmt.format(d.to));
}

/** The full "fix it with AI" prompt for a stored report, in the given language. `diff` = compared with the previous audit. */
export function reportFixPrompt(report: Report, locale: Locale, findings = toUiFindings(report, locale), diff?: Comparison | null): string {
  const t = getDict(locale).report;
  const still = new Map(diff?.changes.filter((c) => c.state === "persists").map((c) => [c.checkId, t.fixPrompt.repeat[c.trend ?? "same"]]));
  const marked = findings.map((f) => ({ ...f, repeat: still.get(f.checkId) }));
  const moved = (diff?.movedDates ?? []).map((d) => movedDateText(d, t.fixPrompt.moved, locale));
  return buildFixPrompt(report.finalUrl, marked, {
    lead: t.fixPrompt.lead,
    rules: t.fixPrompt.rules,
    measuredHeading: t.fixPrompt.measuredHeading,
    findingsHeading: t.fixPrompt.findingsHeading,
    noFindings: t.fixPrompt.noFindings,
    whyLabel: t.fixPrompt.whyLabel,
    evidenceLabel: t.fixPrompt.evidenceLabel,
    fixLabel: t.fixPrompt.fixLabel,
    wcagLabel: t.fixPrompt.wcagLabel,
    whoLabel: t.fixPrompt.whoLabel,
    repeatLabel: t.fixPrompt.repeatLabel,
    measured: t.finding.measured,
    estimated: t.finding.estimated,
    notTested: t.finding.notTested,
    closing: t.fixPrompt.closing,
    again: t.share.rescan,
    priorities: t.priorities,
    pillarNames: t.pillarNames,
  }, [...measuredLines(report, t, locale), ...moved]);
}
