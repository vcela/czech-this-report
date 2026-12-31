import type { Locale } from "./i18n";
import { getDict } from "./i18n/dictionaries";
import { compareReports } from "./audit/compare";
import { reportFixPrompt } from "./audit/fixPrompt";
import type { Rec, RecInput } from "./recommend";
import { fill } from "@/components/account/Ui";

/**
 * A copy-paste prompt for an AI coding assistant (Claude Code, Cursor…) for
 * recommendations that are fixed in the website's code. Null for the rest
 * (set-up steps, campaigns, content work — those live in the AI growth plan).
 * Only data we measured goes in; the assistant is told to ask, not invent.
 */
export function recPrompt(rec: Rec, i: RecInput, url: string, locale: Locale): string | null {
  const P = getDict(locale).account.recPrompts;
  const n = new Intl.NumberFormat(locale);
  let task: string;
  switch (rec.key) {
    case "auditCritical":
      return i.report ? reportFixPrompt(i.report, locale, undefined, i.prevReport && compareReports(i.report, i.prevReport)) : null;
    case "notIndexed":
      task = fill(P.notIndexed, {
        list: i.index
          .filter((r) => r.group !== "indexed")
          .slice(0, 50)
          .map((r) => `- ${r.url}${r.coverage ? ` — ${r.coverage}` : ""}`)
          .join("\n"),
      });
      break;
    case "mobileSlow": {
      const p = i.report?.perf;
      const m = [
        p?.lcpMs !== undefined && `LCP ${n.format(Math.round(p.lcpMs / 100) / 10)} s`,
        p?.cls !== undefined && `CLS ${n.format(Math.round(p.cls * 100) / 100)}`,
        p?.tbtMs !== undefined && `TBT ${n.format(Math.round(p.tbtMs))} ms`,
        p?.ttfbMs !== undefined && `TTFB ${n.format(Math.round(p.ttfbMs))} ms`,
        p?.requestCounts && `${P.scripts}: ${p.requestCounts.scripts}, ${P.images}: ${p.requestCounts.images}`,
      ].filter(Boolean);
      task = fill(P.mobileSlow, { ...rec.params, metrics: m.join(", ") || "—" });
      break;
    }
    case "lowCtr":
    case "aiBotsAbsent":
    case "searchNoResults":
    case "searchFrequent":
      task = fill(P[rec.key], rec.params);
      break;
    default:
      return null;
  }
  return [fill(P.lead, { url }), "", task, "", P.rules].join("\n");
}
