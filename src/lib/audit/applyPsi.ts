import { ev, evRaw, finding, passed } from "./build";
import type { PsiResult } from "./psi";
import { rescore } from "./score";
import type { Finding, LocalizedText, PassedCheck, PerfMetrics, Report } from "./types";

/** Checks that exist only when PageSpeed answered. */
export const PSI_CHECKS = new Set(["seo-cwv-poor", "seo-cwv-improve", "a11y-contrast", "a11y-target-size"]);

const sec = (ms: number) => (ms / 1000).toFixed(1);
const cz = (s: string | number) => String(s).replace(".", ",");

function speedEvidence(p: PerfMetrics): LocalizedText[] {
  const out = [ev(`Google Lighthouse, simulated phone: ${p.performanceScore}/100.`, `Google Lighthouse, simulovaný telefon: ${p.performanceScore}/100.`)];
  if (p.lcpMs !== undefined) out.push(ev(`Main content visible after ${sec(p.lcpMs)} s (LCP, good is up to 2.5 s).`, `Hlavní obsah je vidět po ${cz(sec(p.lcpMs))} s (LCP, dobré je do 2,5 s).`));
  if (p.cls !== undefined) out.push(ev(`Layout shift ${p.cls} (CLS, good is up to 0.1).`, `Poskakování obsahu ${cz(p.cls)} (CLS, dobré je do 0,1).`));
  if (p.tbtMs !== undefined) out.push(ev(`Scripts block the page for ${Math.round(p.tbtMs)} ms (TBT, good is up to 200 ms).`, `Skripty blokují stránku ${Math.round(p.tbtMs)} ms (TBT, dobré je do 200 ms).`));
  if (p.field) {
    const w = { FAST: ["good", "dobré"], AVERAGE: ["average", "průměrné"], SLOW: ["poor", "špatné"] }[p.field.category];
    out.push(ev(`Real Chrome visitors over the last 28 days: ${w[0]}.`, `Skuteční návštěvníci v Chromu za posledních 28 dní: ${w[1]}.`));
  }
  return out;
}

/**
 * Second half of an audit: PageSpeed takes 15–60 s, so the report is shown first
 * and completed here. Null means the test wasn't available. Safe to run twice.
 */
export function applyPsi(report: Report, psi: PsiResult | null): Report {
  const findings: Finding[] = report.findings.filter((f) => !PSI_CHECKS.has(f.checkId));
  const ok: PassedCheck[] = report.passed.filter((p) => !PSI_CHECKS.has(p.checkId));
  if (!psi) return rescore({ ...report, findings, passed: ok, perf: { ...report.perf, source: "basic" } });

  const { perf } = psi;
  const score = perf.performanceScore!;
  const field = perf.field?.category;
  // Real visitors outrank the simulated phone, because that is what Google ranks by.
  if (field === "SLOW" || (score < 50 && field !== "FAST")) findings.push(finding("seo-cwv-poor", speedEvidence(perf)));
  else if ((score < 90 && field !== "FAST") || score < 50) {
    ok.push(passed("seo-cwv-poor"));
    findings.push(finding("seo-cwv-improve", speedEvidence(perf)));
  } else ok.push(passed("seo-cwv-poor"), passed("seo-cwv-improve"));

  let browserFailures = 0;
  for (const [id, a] of [["a11y-contrast", psi.contrast], ["a11y-target-size", psi.targetSize]] as const) {
    if (!a) continue;
    if (!a.failed) ok.push(passed(id));
    else {
      browserFailures++;
      findings.push(
        finding(id, [
          ev(`Measured in a real browser: ${a.total} element(s) affected.`, `Změřeno ve skutečném prohlížeči, dotčené prvky: ${a.total}.`),
          ...a.nodes.map((n) => evRaw(`${n.selector}${n.note ? `: ${n.note}` : ""}`)),
        ])
      );
    }
  }
  const a11y = { ...report.a11y, browserChecked: psi.contrast !== null };
  if (browserFailures && a11y.conformance === "aa") a11y.conformance = "a"; // both criteria are level AA
  return rescore({ ...report, findings, passed: ok, perf, a11y });
}
