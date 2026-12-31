import { applyPsi } from "./audit/applyPsi";
import { sameAddress } from "./audit/compare";
import { runAuditIsolated } from "./audit/isolate";
import { fetchPsi, type PsiResult } from "./audit/psi";
import { AuditError } from "./audit/run";
import type { AuditStep, Report } from "./audit/types";
import { getReport, getReportMeta, saveReport, updateReport } from "./db";
import { logUse } from "./usage";

/**
 * One audit in two halves. `report` is saved and ready to show as soon as our own
 * checks are done (a few seconds); PageSpeed runs alongside in this process, which
 * only waits for the network, and `complete` resolves once its numbers are in too.
 */
export async function startAudit(
  url: string,
  opts: { prevId?: string; ownerId?: number; source: "public" | "account"; onStep?: (s: AuditStep) => void }
): Promise<{ report: Report; complete: Promise<Report> }> {
  const started = Date.now();
  let psi: Promise<PsiResult | null> = Promise.resolve(null);
  let report: Report;
  try {
    report = await runAuditIsolated(url, opts.prevId, {
      onStep: opts.onStep,
      onPage: (p) => {
        psi = fetchPsi(p.finalUrl, { ttfbMs: p.ttfbMs, htmlBytes: p.htmlBytes });
      },
    });
  } catch (e) {
    logUse("audit-failed", e instanceof AuditError ? e.code : "invalid-url");
    throw e;
  }
  // The caller may send any id: only a report of the same address, public or their own, is a "last time".
  const prev = report.prevId ? getReport(report.prevId) : null;
  const prevOwner = prev && getReportMeta(prev.id)?.ownerId;
  if (!prev || !sameAddress(report, prev) || (prevOwner != null && prevOwner !== opts.ownerId)) delete report.prevId;
  saveReport(report, opts.ownerId ?? null);
  logUse("audit", opts.source, Date.now() - started);
  const complete = psi
    .then((r) => {
      const full = applyPsi(report, r);
      updateReport(full, r?.screenshot ?? null);
      return full;
    })
    .catch((e) => {
      console.error("Completing the report failed", e);
      return report;
    });
  return { report, complete };
}
