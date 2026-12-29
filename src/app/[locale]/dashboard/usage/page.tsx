import type { Metadata } from "next";
import { DayBars, Periods } from "@/components/account/Ui";
import { notFound } from "next/navigation";
import { isOwner, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isLocale } from "@/lib/i18n";
import { adminDict } from "@/lib/i18n/admin";
import { planName } from "@/lib/i18n/monitoring";
import { usageStats, type UseKind } from "@/lib/usage";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ days?: string }>;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params;
  return isLocale(locale) ? { title: adminDict(locale).usage.title, robots: { index: false } } : {};
}

function List({ title, rows, empty }: { title: string; rows: [string, number][]; empty?: string }) {
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return (
    <section className="sheet p-6">
      <h2 className="mb-4 text-lg font-bold">{title}</h2>
      {rows.length === 0 && <p className="text-muted">{empty}</p>}
      <dl className="space-y-4">
        {rows.map(([label, n]) => (
          <div key={label}>
            <div className="flex justify-between gap-4">
              <dt>{label}</dt>
              <dd className="font-bold">{n}</dd>
            </div>
            <div className="mt-1.5 h-2" aria-hidden="true">
              <div className="anim-grow-x h-full rounded-r bg-accent" style={{ width: `${(n / max) * 100}%` }} />
            </div>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default async function UsagePage(props: Props) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();
  const user = await requireUser(locale);
  if (!isOwner(user)) notFound();
  const wanted = (await props.searchParams).days ?? "30";
  const t = adminDict(locale).usage;
  const days = wanted in t.periods ? wanted : "30";
  const s = usageStats(Number(days));
  const num = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const n = (x: number | undefined) => num.format(x ?? 0);
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "numeric", timeZone: "UTC" });
  const plans = getDb().prepare("SELECT plan, COUNT(*) n FROM waitlist GROUP BY plan ORDER BY n DESC").all() as { plan: string; n: number }[];

  const tiles = [
    { label: t.audits, value: n(s.totals.audit), note: t.before.replace("{n}", n(s.previous.audit)) },
    { label: t.failed, value: n(s.totals["audit-failed"]), note: t.before.replace("{n}", n(s.previous["audit-failed"])) },
    ...(s.medianMs !== null ? [{ label: t.median, value: `${n(s.medianMs / 1000)} s`, note: t.medianHelp.replace("{s}", n(s.slowMs! / 1000)) }] : []),
    { label: t.waitlist, value: n(plans.reduce((a, p) => a + p.n, 0)), note: "" },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t.title}</h1>
          <p className="mt-2 max-w-2xl text-muted">{t.lead}</p>
        </div>
        <Periods label={t.period} items={Object.entries(t.periods).map(([k, label]) => ({ href: `?days=${k}`, label, current: k === days }))} />
      </div>

      <dl className="sheet mt-8 grid gap-x-8 gap-y-6 p-6 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((x) => (
          <div key={x.label}>
            <dt className="text-sm text-muted">{x.label}</dt>
            <dd className="mt-1 text-3xl font-bold">{x.value}</dd>
            {x.note && <dd className="mt-1 text-sm text-muted">{x.note}</dd>}
          </div>
        ))}
      </dl>

      <section className="sheet mt-6 p-6" aria-labelledby="chart-h">
        <h2 id="chart-h" className="text-lg font-bold">{t.chart}</h2>
        {s.daily.every((d) => !d.ok && !d.failed) ? (
          <p className="mt-3 text-muted">{t.empty}</p>
        ) : (
          <>
            <DayBars locale={locale} days={s.daily.map((d) => ({ day: d.day, n: d.ok, note: d.failed ? `, ${t.fail.toLowerCase()} ${d.failed}` : "" }))} />
            <details className="slide mt-3">
              <summary className="cursor-pointer py-2 text-sm font-semibold">{t.table}</summary>
              <table className="mt-2 w-full max-w-md text-sm">
                <thead className="text-left text-muted">
                  <tr><th scope="col" className="py-1 font-medium">{t.day}</th><th scope="col" className="py-1 text-right font-medium">{t.ok}</th><th scope="col" className="py-1 text-right font-medium">{t.fail}</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {s.daily.filter((d) => d.ok || d.failed).map((d) => (
                    <tr key={d.day}><td className="py-1">{day.format(new Date(d.day))}</td><td className="py-1 text-right">{d.ok}</td><td className="py-1 text-right">{d.failed}</td></tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        )}
      </section>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1.3fr_1fr]">
        <section className="sheet p-6">
          <h2 className="mb-3 text-lg font-bold">{t.actions}</h2>
          <table className="w-full">
            <thead className="text-sm text-muted">
              <tr>
                <th scope="col"><span className="sr-only">{t.actions}</span></th>
                <th scope="col" className="py-1 text-right font-medium">{t.now}</th>
                <th scope="col" className="py-1 pl-4 text-right font-medium">{t.prev}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {Object.entries(t.kinds).map(([k, label]) => (
                <tr key={k}>
                  <th scope="row" className="py-2.5 text-left font-normal">{label}</th>
                  <td className="py-2.5 text-right font-bold">{n(s.totals[k as UseKind])}</td>
                  <td className="py-2.5 pl-4 text-right text-muted">{n(s.previous[k as UseKind])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <div className="space-y-6">
          <List title={t.source} empty={t.empty} rows={s.bySource.map((x) => [t.sources[x.source] ?? x.source, x.n])} />
          <List title={t.failures} empty={t.noFailures} rows={s.failures.map((x) => [t.reasons[x.reason] ?? x.reason, x.n])} />
          {plans.length > 0 && <List title={t.plans} rows={plans.map((x) => [planName(locale, x.plan), x.n])} />}
        </div>
      </div>
    </div>
  );
}
