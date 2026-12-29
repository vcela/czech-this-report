import type { PerfMetrics } from "@/lib/audit/types";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/dictionaries";

/** Google's published limits: [good, poor]. */
const LIMITS = { lcp: [2500, 4000], cls: [0.1, 0.25], tbt: [200, 600], inp: [200, 500], ttfb: [800, 1800] } as const;

export function Speed({ perf, locale, t }: { perf: PerfMetrics; locale: Locale; t: Dictionary["report"]["perf"] }) {
  const n = (v: number, digits: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(v);
  const ms = (v: number) => (v >= 1000 ? `${n(v / 1000, 1)} s` : `${n(v, 0)} ms`);

  function row(key: keyof typeof LIMITS, value: number | undefined) {
    if (value === undefined) return null;
    const [good, poor] = LIMITS[key];
    const fmt = key === "cls" ? (v: number) => n(v, 2) : ms;
    const state = value <= good ? "good" : value <= poor ? "middling" : "poor";
    const color = { good: "text-score-green", middling: "text-score-orange", poor: "text-score-red" }[state];
    // The scale runs to 1.5× the poor limit, so all three zones stay visible.
    const at = (v: number) => `${Math.min(100, (v / (poor * 1.5)) * 100)}%`;
    return (
      <div key={key}>
        <dt className="flex items-baseline justify-between gap-3">
          <span>{t[key]}</span>
          <span className="whitespace-nowrap font-bold">{fmt(value)}</span>
        </dt>
        <dd>
          <div className="relative my-2 h-2 rounded-full bg-surface-2 shadow-[inset_0_0_0_1px_var(--border)]" aria-hidden="true">
            <div className={`anim-grow-x h-full rounded-full bg-current ${color}`} style={{ width: at(value) }} />
            <span className="absolute -inset-y-1 w-0.5 bg-foreground" style={{ left: at(good) }} />
          </div>
          <p className="flex justify-between gap-3 text-sm text-muted">
            <span className={`font-semibold ${color}`}>{t[state]}</span>
            <span>{t.limit.replace("{v}", fmt(good))}</span>
          </p>
        </dd>
      </div>
    );
  }

  const own = [row("ttfb", perf.ttfbMs)];
  const f = perf.field;
  return (
    <div className="sheet divide-y divide-border">
      {perf.source === "pending" && (
        <p role="status" className="flex items-center gap-3 p-5 sm:px-7">
          <span className="pulse h-2.5 w-2.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />
          {t.pending}
        </p>
      )}
      {perf.source === "basic" && <p className="p-5 text-muted sm:px-7">{t.basicNote}</p>}
      <div className={`grid gap-x-12 gap-y-8 p-5 sm:p-7 ${perf.source === "psi" ? "md:grid-cols-2" : "max-w-xl"}`}>
        {perf.source === "psi" ? (
          <>
            <div>
              <h3 className="text-lg font-bold">{t.labTitle}</h3>
              <p className="mb-5 mt-1 text-sm text-muted">{t.labNote}</p>
              <dl className="space-y-5">
                {perf.performanceScore !== undefined && (
                  <div className="flex items-baseline justify-between">
                    <dt>{t.score}</dt>
                    <dd className="text-2xl font-bold">
                      {perf.performanceScore}
                      <span className="text-base font-normal text-muted"> / 100</span>
                    </dd>
                  </div>
                )}
                {row("lcp", perf.lcpMs)}
                {row("tbt", perf.tbtMs)}
                {row("cls", perf.cls)}
                {own}
              </dl>
            </div>
            <div>
              <h3 className="text-lg font-bold">{t.fieldTitle}</h3>
              {f ? (
                <>
                  <p className="mb-5 mt-1 text-sm text-muted">{t.fieldNote[f.scope]}</p>
                  <dl className="space-y-5">
                    {row("lcp", f.lcpMs)}
                    {row("inp", f.inpMs)}
                    {row("cls", f.cls)}
                  </dl>
                </>
              ) : (
                <p className="mt-1 text-sm text-muted">{t.fieldMissing}</p>
              )}
            </div>
          </>
        ) : (
          <dl className="space-y-5">
            {own}
            {perf.htmlBytes !== undefined && (
              <div className="flex justify-between gap-3">
                <dt>{t.htmlSize}</dt>
                <dd className="font-bold">{n(perf.htmlBytes / 1024, 0)} kB</dd>
              </div>
            )}
          </dl>
        )}
      </div>
    </div>
  );
}
