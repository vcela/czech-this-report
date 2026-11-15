import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { getDict } from "@/lib/i18n/dictionaries";
import { requireUser } from "@/lib/auth";
import { getSite } from "@/lib/sites";
import { HISTORY_DAYS, uptimeHistory, type CheckRow, type UptimeDay } from "@/lib/uptime";
import { uptimeAction } from "../../../account-actions";
import { SubmitButton } from "@/components/account/Forms";
import { CARD, Hidden, Metric, UptimeBadge, fill, uptimeColor } from "@/components/account/Ui";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ locale: string; siteId: string }>;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params;
  if (!isLocale(locale)) return {};
  return { title: getDict(locale).account.tabs.uptime, robots: { index: false } };
}

function DayBars({ days, label, tip }: { days: UptimeDay[]; label: string; tip: (d: UptimeDay) => string }) {
  return (
    <div role="img" aria-label={label} className="flex gap-px h-10 items-stretch">
      {days.map((d) => (
        <span key={d.day} title={tip(d)} className="flex-1 rounded-sm min-w-[2px]" style={{ background: uptimeColor(d.pct) }} />
      ))}
    </div>
  );
}

/** Response time of each successful check in the last 24 h; failed checks are gaps. */
function ResponseLine({ rows, now }: { rows: CheckRow[]; now: number }) {
  const pts = rows.filter((r) => r.ok && r.ms !== null) as (CheckRow & { ms: number })[];
  if (pts.length < 2) return null;
  const w = 600;
  const h = 80;
  const t0 = now - 86_400_000;
  const max = Math.max(...pts.map((p) => p.ms));
  const line = pts.map((p) => `${(((p.at - t0) / 86_400_000) * w).toFixed(1)},${(h - (p.ms / max) * h).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`-4 -4 ${w + 8} ${h + 8}`} className="w-full h-20" aria-hidden="true">
      <polyline fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" points={line} />
    </svg>
  );
}

export default async function UptimePage(props: Props) {
  const { locale, siteId } = await props.params;
  if (!isLocale(locale)) notFound();
  const user = await requireUser(locale);
  const site = getSite(user.id, siteId);
  if (!site) notFound();
  const t = getDict(locale).account;
  const u = t.uptime;
  const h = uptimeHistory(site.id);
  const pct = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const when = (ms: number) => new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }).format(ms);
  const day = (key: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "numeric", timeZone: "UTC" }).format(new Date(key));
  const dur = (ms: number) => {
    const m = Math.max(1, Math.round(ms / 60_000));
    return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`;
  };
  const show = (v: number | null) => (v === null ? "—" : pct.format(v));
  const okMs = h.recent.filter((r) => r.ok && r.ms !== null).map((r) => r.ms!);
  const avgMs = okMs.length ? Math.round(okMs.reduce((a, b) => a + b, 0) / okMs.length) : null;
  const hasData = h.days.some((d) => d.checks);
  const measured = h.days.filter((d) => d.pct !== null);

  return (
    <div>
      <section aria-labelledby="up-h" className={CARD}>
        <div className="grid md:grid-cols-[1fr_auto] gap-5 items-start">
          <div>
            <h2 id="up-h" className="font-semibold mb-1">{u.title}</h2>
            <p className="text-sm text-muted">{u.text}</p>
            <p className="text-sm mt-3" role="status">
              {!site.uptime_on ? (
                <span className="text-muted">{u.disabled}</span>
              ) : (
                <>
                  <UptimeBadge site={site} t={u} locale={locale} />
                  {site.up_checked_at && (
                    <span className="block text-xs text-muted mt-1">
                      {fill(u.lastCheck, { time: when(site.up_checked_at), detail: site.up_detail ?? "" })}
                    </span>
                  )}
                  <span className="block text-xs text-muted mt-1">{fill(u.emailTo, { email: user.email })}</span>
                </>
              )}
            </p>
          </div>
          <form action={uptimeAction}>
            <Hidden locale={locale} siteId={site.id} />
            <input type="hidden" name="on" value={site.uptime_on ? "0" : "1"} />
            <SubmitButton variant={site.uptime_on ? "secondary" : "primary"}>{site.uptime_on ? u.off : u.on}</SubmitButton>
          </form>
        </div>
      </section>

      {!hasData ? (
        <p className="text-muted">{u.noData}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
            <Metric label={u.windows.d1} value={show(h.pct.d1)} help={u.shareHelp} />
            <Metric label={u.windows.d7} value={show(h.pct.d7)} help={u.shareHelp} />
            <Metric label={u.windows.d30} value={show(h.pct.d30)} help={u.shareHelp} />
            <Metric label={u.windows.d90} value={show(h.pct.d90)} help={u.shareHelp} />
          </div>

          <section aria-labelledby="days-h" className={CARD}>
            <h2 id="days-h" className="font-semibold mb-1">{fill(u.daysTitle, { n: HISTORY_DAYS })}</h2>
            <p className="text-sm text-muted mb-4">{u.daysHelp}</p>
            <DayBars
              days={h.days}
              label={fill(u.daysAria, {
                n: measured.length,
                bad: measured.filter((d) => d.pct! < 0.999).length,
              })}
              tip={(d) =>
                d.pct === null
                  ? `${day(d.day)}: ${u.dayNone}`
                  : `${day(d.day)}: ${pct.format(d.pct)} · ${fill(u.dayChecks, { n: d.checks })}${d.avgMs !== null ? ` · ${d.avgMs} ms` : ""}`
              }
            />
            <div className="flex justify-between text-xs text-muted mt-1">
              <span>{day(h.days[0].day)}</span>
              <span>{day(h.days[h.days.length - 1].day)}</span>
            </div>
          </section>

          <section aria-labelledby="ms-h" className={CARD}>
            <h2 id="ms-h" className="font-semibold mb-1">{u.responseTitle}</h2>
            <p className="text-sm text-muted mb-4">
              {avgMs !== null ? fill(u.responseText, { avg: avgMs, max: Math.max(...okMs) }) : u.dayNone}
            </p>
            <ResponseLine rows={h.recent} now={h.now} />
          </section>
        </>
      )}

      <section aria-labelledby="inc-h" className={CARD}>
        <h2 id="inc-h" className="font-semibold mb-4">{u.incidentsTitle}</h2>
        {h.incidents.length === 0 ? (
          <p className="text-sm text-muted">{u.incidentsEmpty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted">
                <tr>
                  <th className="py-2 pr-4 font-medium">{u.started}</th>
                  <th className="py-2 pr-4 font-medium">{u.ended}</th>
                  <th className="py-2 pr-4 font-medium">{u.duration}</th>
                  <th className="py-2 font-medium">{u.reason}</th>
                </tr>
              </thead>
              <tbody>
                {h.incidents.map((i) => (
                  <tr key={i.id} className="border-t border-border">
                    <td className="py-2 pr-4 whitespace-nowrap">{when(i.started_at)}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">
                      {i.ended_at ? when(i.ended_at) : <span className="font-semibold text-score-red">{u.ongoing}</span>}
                    </td>
                    <td className="py-2 pr-4 whitespace-nowrap">{dur((i.ended_at ?? h.now) - i.started_at)}</td>
                    <td className="py-2 text-muted">{i.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
