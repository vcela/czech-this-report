import { CATALOG } from "@/lib/audit/catalog";
import type { ChangeState, Comparison } from "@/lib/audit/compare";
import { movedDateText } from "@/lib/audit/fixPrompt";
import type { Locale } from "@/lib/i18n";
import { plural, type Dictionary } from "@/lib/i18n/dictionaries";

const ORDER: { state: ChangeState; cls: string }[] = [
  { state: "fixed", cls: "text-score-green" },
  { state: "persists", cls: "text-score-orange" },
  { state: "broken", cls: "text-score-red" },
  { state: "new", cls: "" },
  { state: "unverified", cls: "text-muted" },
  { state: "waiting", cls: "text-muted" },
];

/** More than this and "still there" is folded, so it doesn't push the rest of the report away. */
const OPEN_UP_TO = 3;
const EVIDENCE_LINES = 3;
const VARIES = new Set(["seo-ttfb-slow", "seo-cwv-poor", "seo-cwv-improve"]);

/** What changed since the previous audit: counts first, then the list. The caller supplies the heading above. */
export function Changes({ diff, pending, locale, t }: { diff: Comparison; pending: boolean; locale: Locale; t: Dictionary["report"] }) {
  const c = t.compare;
  const groups = ORDER.map((g) => ({ ...g, items: diff.changes.filter((x) => x.state === g.state) })).filter((g) => g.items.length);
  const nothing = !diff.movedDates.length && diff.changes.every((x) => x.state === "waiting" || (x.state === "persists" && !x.trend));

  return (
    <div className="space-y-4 leading-relaxed">
      <div>
        {nothing && <p>{pending ? c.nothingYet : c.nothing}</p>}
        {groups.length > 0 && <p className="font-semibold">{groups.map((g) => plural(locale, c.counts[g.state], g.items.length)).join(", ")}</p>}
        {pending && <p className="text-muted">{c.waitingNote}</p>}
      </div>

      {groups.map((g) => {
        const { title, note } = c.groups[g.state];
        const heading = `${title} (${g.items.length})`;
        const hint = note && <p className="text-sm text-muted">{note}</p>;
        const body = (
          <ul className="mt-2 space-y-2">
            {g.items.map((x) => (
              <li key={x.checkId} className="border-l-2 border-border pl-3">
                {CATALOG[x.checkId]?.[g.state === "fixed" ? "passTitle" : "title"][locale] ?? x.checkId}
                {x.trend && <span className="text-sm text-muted"> ({c[x.trend]})</span>}
                {VARIES.has(x.checkId) && (g.state === "fixed" || g.state === "broken" || x.trend) && <span className="block text-sm text-muted">{c.varies}</span>}
                {g.state === "persists" && !!x.finding?.evidence.length && (
                  <div className="mt-1 text-sm text-muted">
                    {c.live}
                    <ul>
                      {x.finding.evidence.slice(0, EVIDENCE_LINES).map((e, i) => (
                        <li key={i} className="[overflow-wrap:anywhere]">
                          {e[locale]}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            ))}
          </ul>
        );
        return g.state === "persists" ? (
          <details key={g.state} open={g.items.length <= OPEN_UP_TO} className="slide group">
            <summary className="min-h-11 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              <div className="flex items-center gap-2">
                <h3 className={`font-semibold ${g.cls}`}>{heading}</h3>
                <svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m5 7.5 5 5 5-5" />
                </svg>
              </div>
              {hint}
            </summary>
            {body}
          </details>
        ) : (
          <div key={g.state}>
            <h3 className={`font-semibold ${g.cls}`}>{heading}</h3>
            {hint}
            {body}
          </div>
        );
      })}

      {diff.movedDates.length > 0 && (
        <div>
          <h3 className="font-semibold">
            {c.movedTitle} <span className="text-sm font-normal text-muted" title={t.finding.estimatedTip}>{t.finding.estimated}</span>
          </h3>
          {diff.movedDates.map((d) => (
            <p key={d.source} className="mt-1">
              {movedDateText(d, c.moved, locale)}
            </p>
          ))}
          <p className="mt-1 text-sm text-muted">{c.movedNote}</p>
        </div>
      )}
    </div>
  );
}
