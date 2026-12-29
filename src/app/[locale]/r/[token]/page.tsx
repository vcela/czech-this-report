import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/auth";
import { openClientReport, visibleFindings } from "@/lib/clientReports";
import { getReport, getReportMeta } from "@/lib/db";
import { isLocale } from "@/lib/i18n";
import { clientDict } from "@/lib/i18n/clients";
import { getDict } from "@/lib/i18n/dictionaries";
import { ClientAnswer } from "@/components/report/ClientAnswer";
import { ReportBody } from "@/components/report/ReportBody";
import { ReportHead } from "@/components/report/ReportHead";
import { CountView, PendingRefresh } from "@/components/report/ReportTools";
import { CREATOR } from "@/lib/site";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ locale: string; token: string }>;
}

const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale, token } = await props.params;
  if (!isLocale(locale)) return {};
  const t = clientDict(locale);
  const open = openClientReport(token);
  return {
    title: open ? t.title[open.client.kind].replace("{host}", hostOf(open.report.finalUrl)) : t.notFoundTitle,
    robots: { index: false, follow: false },
    referrer: "no-referrer", // the address is the only key
    alternates: { canonical: `/${locale}/r/${token}`, languages: { en: `/en/r/${token}`, cs: `/cs/r/${token}` } },
  };
}

export default async function ClientReportPage(props: Props) {
  const { locale, token } = await props.params;
  if (!isLocale(locale)) notFound();
  const t = clientDict(locale);
  const r = getDict(locale).report;
  const open = openClientReport(token);
  if (!open) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <h1 className="text-3xl font-bold">{t.notFoundTitle}</h1>
        <p className="mt-4 text-lg text-muted">{t.notFoundText}</p>
        <a href={`mailto:${CREATOR.email}`} className="btn mt-8">
          {CREATOR.email}
        </a>
      </div>
    );
  }
  const { client, report } = open;
  const prev = report.prevId ? getReport(report.prevId) : null;
  const findings = visibleFindings(client, report, locale);
  const signedIn = !!(await getUser());
  const storageKey = `ctr-want-${token}`;
  const done = client.kind === "handover" ? client.doneItems.split("\n").map((x) => x.trim()).filter(Boolean) : [];
  const date = new Intl.DateTimeFormat(locale === "cs" ? "cs-CZ" : "en-GB", { dateStyle: "long", timeZone: "Europe/Prague" }).format(new Date(report.createdAt));

  return (
    <div className="mx-auto max-w-6xl px-4 pt-10">
      {!signedIn && <CountView event={`client:${token}`} />}
      {report.perf.source === "pending" && <PendingRefresh id={report.id} />}
      <ReportHead
        report={report}
        // Scores with and without the speed test can't be compared.
        prev={prev?.perf.source === report.perf.source ? prev : null}
        screenshot={getReportMeta(report.id)?.screenshot ?? null}
        locale={locale}
        t={r}
        title={
          <>
            <p className="font-semibold text-muted">{t.forClient.replace("{name}", client.clientName)}</p>
            <h1 className="mt-2 text-4xl font-bold tracking-tight [overflow-wrap:anywhere] sm:text-5xl">{t.title[client.kind].replace("{host}", hostOf(report.finalUrl))}</h1>
            {client.intro && <div className="mt-6 max-w-2xl whitespace-pre-line text-lg leading-relaxed">{client.intro}</div>}
            <p className="mt-4 text-lg">
              <a href={CREATOR.url} className="font-bold underline-offset-4 hover:underline">
                {CREATOR.name}
              </a>
              <span className="text-muted">, {CREATOR.studio}</span>
            </p>
            <p className="mt-6 text-sm text-muted">{t.date.replace("{date}", date)}</p>
          </>
        }
      />
      {done.length > 0 && (
        <section aria-labelledby="h-done" className="mt-14">
          <h2 id="h-done" className="text-2xl font-bold sm:text-3xl">
            {t.doneTitle}
          </h2>
          <ul className="mt-5 grid gap-x-12 gap-y-3 text-lg md:grid-cols-2">
            {done.map((d, i) => (
              <li key={i} className="flex gap-3">
                <svg viewBox="0 0 16 16" className="mt-1.5 h-5 w-5 shrink-0 text-score-green" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m3 8.5 3.2 3.2L13 5" />
                </svg>
                {d}
              </li>
            ))}
          </ul>
        </section>
      )}
      <ReportBody report={report} findings={findings} locale={locale} t={r} client={{ storageKey, want: t.want, wantLabel: t.wantLabel, note: findings.length ? t.note[client.kind] : t.noFindings }} />
      <ClientAnswer
        token={token}
        storageKey={storageKey}
        findings={findings.map((f) => ({ id: f.checkId, title: f.title }))}
        locale={locale}
        t={{ bar: t.bar, barButton: t.barButton, answerTitle: t.answerTitle, answerText: t.answerText, chosen: t.chosen, chosenNone: t.chosenNone, message: t.message, send: t.send, thanks: t.thanks, sending: t.sending, sent: t.sent, errors: t.errors }}
      />
    </div>
  );
}
