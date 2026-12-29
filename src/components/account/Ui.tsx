import Link from "next/link";

/** Small presentational pieces shared by the site tabs. Server components. */

export const CARD = "sheet p-5 sm:p-6 mb-8";

/** One sheet with several Metrics next to each other. */
export const METRICS = "sheet mb-8 grid gap-x-8 gap-y-6 p-6 sm:grid-cols-2 lg:grid-cols-4";

/** Links that switch the period, as one control. */
export function Periods({ label, items }: { label: string; items: { href: string; label: string; current: boolean }[] }) {
  return (
    <nav aria-label={label} className="flex gap-1 rounded-xl bg-surface-2 p-1 shadow-[inset_0_0_0_1px_var(--border)]">
      {items.map((x) => (
        <Link key={x.href} href={x.href} scroll={false} aria-current={x.current ? "page" : undefined} className="flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-muted hover:text-foreground aria-[current]:bg-surface aria-[current]:font-semibold aria-[current]:text-foreground aria-[current]:shadow-sm">
          {x.label}
        </Link>
      ))}
    </nav>
  );
}

/** Bars per day with a tooltip; the caller supplies the same numbers as text or a table. */
export function DayBars({ days, locale }: { days: { day: string; n: number; note?: string }[]; locale: string }) {
  const max = Math.max(1, ...days.map((d) => d.n));
  const fmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "numeric" });
  const n = new Intl.NumberFormat(locale);
  return (
    <div aria-hidden="true">
      <p className="mt-3 border-b border-dashed border-border pb-1 text-sm text-muted">{n.format(max)}</p>
      <div className={`flex h-44 items-end border-b border-field ${days.length > 100 ? "" : "gap-px sm:gap-0.5"}`}>
        {days.map((d) => (
          <div key={d.day} className="group relative flex h-full flex-1 items-end justify-center hover:bg-surface-2">
            <div className="w-full max-w-6 rounded-t bg-accent" style={{ height: `${(d.n / max) * 100}%` }} />
            <p className="pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-lg bg-[#23262c] px-3 py-1.5 text-sm text-[#eff2f6] group-first:left-0 group-last:right-0 group-hover:block">
              {fmt.format(new Date(d.day))}: <b>{n.format(d.n)}</b>
              {d.note}
            </p>
          </div>
        ))}
      </div>
      <p className="mt-1.5 flex justify-between text-sm text-muted">
        <span>{fmt.format(new Date(days[0].day))}</span>
        <span>{fmt.format(new Date(days[days.length - 1].day))}</span>
      </p>
    </div>
  );
}

export function Metric({ label, value, help, extra }: { label: string; value: string; help?: string; extra?: React.ReactNode }) {
  return (
    <div>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-bold">{value}</p>
      {extra && <p className="mt-1 text-sm">{extra}</p>}
      {help && <p className="mt-2 text-sm leading-relaxed text-muted">{help}</p>}
    </div>
  );
}

export function Table({
  title,
  empty,
  head,
  rows,
  id,
  footer,
}: {
  title?: string;
  empty: string;
  head: string[];
  rows: React.ReactNode[][];
  id?: string;
  footer?: React.ReactNode;
}) {
  return (
    <section id={id} className="sheet p-4 sm:p-5 scroll-mt-20">
      {title && <h2 className="font-semibold mb-3">{title}</h2>}
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted">
              <tr>
                {head.map((h, i) => (
                  <th key={h + i} scope="col" className={`py-1.5 font-medium ${i ? "text-right pl-3" : "text-left"}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} className={`py-1.5 align-top ${j ? "text-right pl-3 whitespace-nowrap" : "break-words"}`}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {footer}
    </section>
  );
}

/** Result of the last action, carried in ?msg= after a redirect. */
export function Flash({ msg, text }: { msg?: string; text?: string }) {
  if (!msg || !text) return null;
  const bad = /error|rejected|key|none|busy|wait/.test(msg);
  return (
    <p role={bad ? "alert" : "status"} className={`mb-6 rounded-lg border px-4 py-3 text-sm ${bad ? "border-score-orange text-score-orange" : "border-score-green text-score-green"}`}>
      {text}
    </p>
  );
}

export function Hidden({ locale, siteId }: { locale: string; siteId: string }) {
  return (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="siteId" value={siteId} />
    </>
  );
}

export const fill = (tpl: string, params: Record<string, string | number>) =>
  tpl.replace(/\{(\w+)\}/g, (_, k) => (k in params ? String(params[k]) : `{${k}}`));

/** Online / down pill; nothing when monitoring is off. */
export function UptimeBadge({
  site,
  t,
  locale,
}: {
  site: { uptime_on: number; up_state: "up" | "down" | null; up_changed_at: number | null };
  t: { up: string; down: string; pending: string; since: string };
  locale: string;
}) {
  if (!site.uptime_on) return null;
  const since = site.up_changed_at
    ? " " + fill(t.since, { time: new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }).format(site.up_changed_at) })
    : "";
  if (site.up_state === "down")
    return <span className="text-sm font-semibold text-score-red">{t.down}{since}</span>;
  if (site.up_state === "up") return <span className="text-sm text-score-green">{t.up}</span>;
  return <span className="text-sm text-muted">{t.pending}</span>;
}

/** Same thresholds everywhere an uptime share is coloured (day bars, dashboard). */
export const uptimeColor = (pct: number | null) =>
  pct === null ? "var(--surface-2)" : pct >= 0.999 ? "var(--green)" : pct >= 0.98 ? "var(--orange)" : "var(--red)";
