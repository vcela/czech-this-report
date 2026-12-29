import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/lib/i18n";
import { getDict } from "@/lib/i18n/dictionaries";
import { requireUser } from "@/lib/auth";
import { listGroups, listSites } from "@/lib/sites";
import { portfolio, type PortfolioRow } from "@/lib/portfolio";
import { addSiteAction } from "../account-actions";
import { SubmitButton } from "@/components/account/Forms";
import { fill } from "@/components/account/Ui";
import { BAND_TEXT, bandOf } from "@/components/report/Dial";
import { SiteGroups } from "@/components/account/SiteGroups";
import { uptimeShares } from "@/lib/uptime";
import { uptimeColor } from "@/components/account/Ui";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; sort?: string }>;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params;
  if (!isLocale(locale)) return {};
  return { title: getDict(locale).account.dashboardTitle, robots: { index: false } };
}

type Dict = ReturnType<typeof getDict>;

/** Sort keys; every one puts "no data" last so empty sites never win a column. */
const SORTS: Record<string, (r: PortfolioRow) => number | null> = {
  attention: (r) => r.attention,
  visitors: (r) => r.visitors,
  growth: (r) => (r.prevVisitors >= 20 ? r.change : null),
  ctr: (r) => (r.gsc && r.gsc.impressions >= 100 ? r.gsc.ctr : null),
  potential: (r) => r.gsc?.potential ?? null,
  health: (r) => r.score,
  ai: (r) => r.aiVisits,
};

function sortRows(rows: PortfolioRow[], key: string): PortfolioRow[] {
  const f = SORTS[key] ?? SORTS.attention;
  return [...rows].sort((a, b) => {
    const x = f(a);
    const y = f(b);
    if (x === null && y === null) return b.visitors - a.visitors;
    if (x === null) return 1;
    if (y === null) return -1;
    return y - x || b.visitors - a.visitors;
  });
}

/** 30-day trend; each day is a hover target with its own tooltip. */
function Sparkline({ row, label, locale }: { row: PortfolioRow; label: string; locale: Locale }) {
  const w = 120;
  const h = 32;
  const max = Math.max(1, ...row.daily);
  const step = w / (row.daily.length - 1);
  const pts = row.daily.map((n, i) => [i * step, h - 2 - (n / max) * (h - 4)] as const);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const fmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "numeric" });
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-[120px] h-8 overflow-visible" role="img" aria-label={label}>
      <polygon points={`0,${h} ${line} ${w},${h}`} fill="var(--accent)" opacity="0.15" />
      <polyline points={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
      {pts.map(([x], i) => (
        <rect key={i} x={x - step / 2} y="0" width={step} height={h} fill="transparent">
          <title>{`${fmt.format(new Date(row.days[i]))}: ${row.daily[i]}`}</title>
        </rect>
      ))}
    </svg>
  );
}

function RankMove({ row, t }: { row: PortfolioRow; t: Dict["account"]["portfolio"] }) {
  if (!row.visitors) return null;
  if (row.prevRank === null) return <span className="text-xs text-accent">{t.newRank}</span>;
  const d = row.prevRank - row.rank;
  if (!d) return <span className="text-xs text-muted" aria-hidden="true">–</span>;
  return (
    <span className={`text-xs font-semibold ${d > 0 ? "text-score-green" : "text-score-red"}`}>
      {d > 0 ? `▲${d}` : `▼${-d}`}
    </span>
  );
}

function Change({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted">–</span>;
  const cls = value > 0 ? "text-score-green" : value < 0 ? "text-score-red" : "text-muted";
  return <span className={cls}>{value > 0 ? `+${value}` : value} %</span>;
}

export default async function DashboardPage(props: Props) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();
  const user = await requireUser(locale);
  const { error, sort = "attention" } = await props.searchParams;
  const dict = getDict(locale);
  const t = dict.account;
  const p = t.portfolio;
  const sites = listSites(user.id);
  const groups = listGroups(user.id);
  const rows = await portfolio(user.id, sites);
  const sorted = sortRows(rows, sort);
  const upShare = uptimeShares(user.id);
  const down = rows.filter((r) => r.site.uptime_on && r.site.up_state === "down");
  const upPct = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const num = new Intl.NumberFormat(locale);
  const pct = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  const href = (r: PortfolioRow, tab = "") => `/${locale}/dashboard/${r.site.id}${tab}`;
  const recText = (r: PortfolioRow["recs"][number]) =>
    fill(t.recs[r.key], Object.fromEntries(Object.entries(r.params).map(([k, v]) => [k, typeof v === "number" ? num.format(v) : v])));
  const counts = (r: PortfolioRow) => {
    const n = (tone: string) => r.recs.filter((x) => x.tone === tone).length;
    return [
      n("fix") ? { cls: "text-score-red", text: fill(p.fixes, { n: n("fix") }) } : null,
      n("idea") ? { cls: "text-accent", text: fill(p.ideas, { n: n("idea") }) } : null,
      n("setup") ? { cls: "text-score-orange", text: fill(p.setup, { n: n("setup") }) } : null,
    ].filter(Boolean) as { cls: string; text: string }[];
  };

  // Portfolio totals
  const total = rows.reduce((a, r) => a + r.visitors, 0);
  const prevTotal = rows.reduce((a, r) => a + r.prevVisitors, 0);
  const totalChange = prevTotal ? Math.round(((total - prevTotal) / prevTotal) * 100) : null;
  const withGsc = rows.filter((r) => r.gsc);
  const needFix = rows.filter((r) => r.recs.some((x) => x.tone === "fix")).length;

  // Hall of fame: one winner per category, only among sites with data for it
  const best = (key: string) => {
    const r = sortRows(rows, key)[0];
    return r && SORTS[key](r) !== null && (SORTS[key](r) ?? 0) > 0 ? r : null;
  };
  const records = [
    { key: "visitors", row: best("visitors"), value: (r: PortfolioRow) => num.format(r.visitors) },
    { key: "growth", row: best("growth"), value: (r: PortfolioRow) => `+${r.change} %` },
    { key: "ctr", row: best("ctr"), value: (r: PortfolioRow) => pct.format(r.gsc!.ctr) },
    { key: "potential", row: best("potential"), value: (r: PortfolioRow) => num.format(r.gsc!.potential) },
    { key: "health", row: best("health"), value: (r: PortfolioRow) => `${r.score}/100` },
    { key: "ai", row: best("ai"), value: (r: PortfolioRow) => num.format(r.aiVisits) },
  ].filter((x) => x.row);

  const attention = sortRows(rows, "attention").filter((r) => r.attention > 0).slice(0, 3);

  const addForm = (
    <form action={addSiteAction} noValidate>
      <input type="hidden" name="locale" value={locale} />
      <label htmlFor="site-url" className="block text-sm font-medium mb-1.5 text-muted">
        {t.addSiteLabel}
      </label>
      <div className="flex flex-col sm:flex-row gap-3">
        <input
          id="site-url"
          name="url"
          type="text"
          inputMode="url"
          required
          placeholder={t.addSitePlaceholder}
          aria-describedby={error ? "add-error" : undefined}
          aria-invalid={error ? true : undefined}
          className="field"
        />
        <SubmitButton>{t.addSiteSubmit}</SubmitButton>
      </div>
      {error === "url" && (
        <p id="add-error" role="alert" className="text-sm text-score-red mt-2">
          {t.addSiteError}
        </p>
      )}
    </form>
  );

  const cell = "text-sm text-muted lg:sr-only block";
  // The list shows what matters for every site; the metric you sort by gets a column of its own.
  const extra: Partial<Record<string, (r: PortfolioRow) => string>> = {
    ctr: (r) => (r.gsc ? pct.format(r.gsc.ctr) : "–"),
    potential: (r) => (r.gsc ? num.format(r.gsc.potential) : "–"),
    ai: (r) => num.format(r.aiVisits),
  };
  const showExtra = extra[sort];
  const cols = showExtra
    ? "lg:grid-cols-[minmax(10rem,2.4fr)_8rem_minmax(6rem,1fr)_6rem_4rem_minmax(7rem,1fr)]"
    : "lg:grid-cols-[minmax(10rem,2.8fr)_8rem_minmax(6rem,1fr)_4rem_minmax(7rem,1fr)]";

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold tracking-tight">{t.dashboardTitle}</h1>

      {rows.length === 0 ? (
        <>
          <p className="mb-8 mt-2 max-w-2xl text-muted">{t.dashboardIntro}</p>
          <div className="sheet p-6 sm:p-8">{addForm}</div>
        </>
      ) : (
        <>
          {down.length > 0 && (
            <section role="alert" aria-labelledby="down-h" className="mt-6 rounded-xl border-2 border-score-red bg-surface p-5">
              <h2 id="down-h" className="font-bold text-score-red">{t.uptime.overviewTitle}</h2>
              <ul className="mt-1 flex flex-wrap gap-x-6 gap-y-1">
                {down.map((r) => (
                  <li key={r.site.id}>
                    <Link href={href(r, "/uptime")} className="wrap-anywhere font-semibold underline underline-offset-4">{r.site.host}</Link>
                    {r.site.up_changed_at && (
                      <span className="text-muted">
                        {" "}
                        {fill(t.uptime.since, { time: new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }).format(r.site.up_changed_at) })}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* ---------- Where to spend time ---------- */}
          <section aria-labelledby="att-h" className="mt-8">
            <h2 id="att-h" className="mb-4 text-xl font-bold">{p.attentionTitle}</h2>
            {attention.length === 0 ? (
              <p className="sheet p-6 text-lg">{p.attentionEmpty}</p>
            ) : (
              <ol className="sheet divide-y divide-border">
                {attention.map((r, i) => (
                  <li key={r.site.id}>
                    <Link href={href(r)} className="grid items-start gap-x-6 gap-y-1 px-5 py-5 hover:bg-surface-2 sm:grid-cols-[2rem_13rem_1fr] sm:px-7">
                      <span className="hidden text-2xl font-bold leading-7 text-accent sm:block" aria-hidden="true">{i + 1}</span>
                      <span>
                        <span className="block wrap-anywhere text-lg font-bold leading-7">{r.site.host}</span>
                        <span className="flex flex-wrap gap-x-3 text-sm font-semibold">
                          {counts(r).map((c) => (
                            <span key={c.text} className={c.cls}>{c.text}</span>
                          ))}
                        </span>
                      </span>
                      <span className="max-w-2xl leading-relaxed">{recText(r.recs[0])}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* ---------- Totals ---------- */}
          <dl className="sheet mt-6 grid gap-x-8 gap-y-6 p-6 sm:grid-cols-2 sm:p-7 lg:grid-cols-4">
            <div>
              <dt className="text-sm text-muted">{p.totalVisitors}</dt>
              <dd className="mt-1 text-3xl font-bold">{num.format(total)}</dd>
              <dd className="mt-1 text-sm">
                <Change value={totalChange} /> <span className="text-muted">{p.vsPrevious}</span>
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted">{p.totalConversions}</dt>
              <dd className="mt-1 text-3xl font-bold">{num.format(rows.reduce((a, r) => a + r.conversions, 0))}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">{p.totalClicks}</dt>
              <dd className="mt-1 text-3xl font-bold">{withGsc.length ? num.format(withGsc.reduce((a, r) => a + r.gsc!.clicks, 0)) : "–"}</dd>
              <dd className="mt-1 text-sm text-muted">{p.totalClicksHelp}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">{p.needAttention}</dt>
              <dd className={`mt-1 text-3xl font-bold ${needFix ? "text-score-red" : "text-score-green"}`}>
                {needFix} <span className="text-base font-normal text-muted">/ {rows.length}</span>
              </dd>
            </div>
          </dl>

          {/* ---------- All sites ---------- */}
          <section id="ranking" aria-labelledby="rank-h" className="mt-12">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 id="rank-h" className="text-xl font-bold">{t.back}</h2>
              <nav aria-label={p.sortLabel} className="flex flex-wrap gap-1 rounded-xl bg-surface-2 p-1 shadow-[inset_0_0_0_1px_var(--border)]">
                {Object.keys(SORTS).map((k) => (
                  <Link
                    key={k}
                    href={`?sort=${k}#ranking`}
                    scroll={false}
                    aria-current={k === sort ? "page" : undefined}
                    className="flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-muted hover:text-foreground aria-[current]:bg-surface aria-[current]:font-semibold aria-[current]:text-foreground aria-[current]:shadow-sm"
                  >
                    {p.sorts[k]}
                  </Link>
                ))}
              </nav>
            </div>

            <div aria-hidden="true" className={`ml-5 hidden lg:grid ${groups.length ? "mr-[7.5rem]" : ""} ${cols} gap-x-5 px-4 pb-2 text-sm text-muted`}>
              <span>{p.site}</span>
              <span>{p.trend}</span>
              <span>{p.visitors}</span>
              {showExtra && <span>{p.sorts[sort]}</span>}
              <span>{p.score}</span>
              <span>{p.todo}</span>
            </div>
            <SiteGroups
              locale={locale}
              groups={groups}
              labels={p.groups}
              items={sorted.map((r) => ({
                id: r.site.id,
                host: r.site.host,
                groupId: r.site.group_id,
                node: (
                  <Link
                    draggable={false}
                    href={href(r)}
                    className={`grid grid-cols-2 ${cols} items-center gap-x-5 gap-y-3 rounded-lg bg-surface px-4 py-3 shadow-[0_0_0_1px_var(--border)] hover:bg-surface-2`}
                  >
                    <span className="col-span-2 min-w-0 lg:col-span-1">
                      <span className="wrap-anywhere font-bold">{r.site.host}</span>
                      {sort === "visitors" && <span className="ml-2"><RankMove row={r} t={p} /></span>}
                      {r.site.uptime_on && r.site.up_state === "down" ? (
                        <span className="block text-sm font-semibold text-score-red">{t.uptime.down}</span>
                      ) : upShare.has(r.site.id) ? (
                        <span className="block text-sm" style={{ color: uptimeColor(upShare.get(r.site.id)!) }}>
                          {fill(t.uptime.share30, { pct: upPct.format(upShare.get(r.site.id)!) })}
                        </span>
                      ) : null}
                    </span>
                    <span>
                      <span className={cell}>{p.trend}</span>
                      {r.visitors ? (
                        <Sparkline row={r} locale={locale} label={fill(p.sparkline, { min: Math.min(...r.daily), max: Math.max(...r.daily) })} />
                      ) : (
                        <span className="text-sm text-muted">{p.noData}</span>
                      )}
                    </span>
                    <span>
                      <span className={cell}>{p.visitors}</span>
                      <span className="font-bold">{num.format(r.visitors)}</span>{" "}
                      <span className="text-sm"><Change value={r.change} /></span>
                    </span>
                    {showExtra && (
                      <span>
                        <span className={cell}>{p.sorts[sort]}</span>
                        <span className="font-bold">{showExtra(r)}</span>
                      </span>
                    )}
                    <span>
                      <span className={cell}>{p.score}</span>
                      {r.score !== null ? <span className={`text-lg font-bold ${BAND_TEXT[bandOf(r.score)]}`}>{r.score}</span> : <span className="text-muted">–</span>}
                    </span>
                    <span className="text-sm font-semibold">
                      <span className={`${cell} font-normal`}>{p.todo}</span>
                      {counts(r).map((c) => (
                        <span key={c.text} className={`block ${c.cls}`}>{c.text}</span>
                      ))}
                    </span>
                  </Link>
                ),
              }))}
            />
          </section>

          <details className="slide sheet mt-6 px-6 py-3" open={error === "url"}>
            <summary className="cursor-pointer py-2 font-semibold">{p.addAnother}</summary>
            <div className="pb-4 pt-3">{addForm}</div>
          </details>

          {records.length > 0 && (
            <section aria-labelledby="rec-h" className="mt-12">
              <h2 id="rec-h" className="mb-4 text-xl font-bold">{p.recordsTitle}</h2>
              <dl className="grid gap-x-10 border-t border-border sm:grid-cols-2">
                {records.map(({ key, row, value }) => (
                  <div key={key} className="flex items-baseline gap-4 border-b border-border py-3">
                    <dt className="flex-1 text-muted">{p.records[key]}</dt>
                    <dd className="text-right">
                      <Link href={href(row!)} className="wrap-anywhere font-semibold underline-offset-4 hover:underline">{row!.site.host}</Link>
                    </dd>
                    <dd className="w-20 text-right font-bold">{value(row!)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <details className="slide mt-10">
            <summary className="cursor-pointer py-2 font-semibold text-muted">{p.legendTitle}</summary>
            <ul className="mt-2 max-w-3xl list-disc space-y-2 pl-5 text-muted">
              {p.legend.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </details>
        </>
      )}
    </div>
  );
}
