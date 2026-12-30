import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/auth";
import { CATALOG } from "@/lib/audit/catalog";
import { reportFixPrompt, toUiFindings } from "@/lib/audit/fixPrompt";
import type { Report } from "@/lib/audit/types";
import { getReport, getReportMeta } from "@/lib/db";
import { isLocale } from "@/lib/i18n";
import { getDict } from "@/lib/i18n/dictionaries";
import { wordpressDict } from "@/lib/i18n/wordpress";
import { WpCheck } from "@/components/WpCheck";
import { ContactForm } from "@/components/report/ContactForm";
import { FixPrompt } from "@/components/report/FixPrompt";
import { ReportBody } from "@/components/report/ReportBody";
import { ReportHead } from "@/components/report/ReportHead";
import { CountView, PendingRefresh, ReportTools } from "@/components/report/ReportTools";
import { WordPressPanel } from "@/components/report/WordPressPanel";
import { CREATOR, creatorPage } from "@/lib/site";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ locale: string; id: string }>;
}

/** Reports made in the account are private: to anyone but their owner they don't exist. */
async function openReport(id: string) {
  const report = getReport(id);
  const meta = report && getReportMeta(id);
  if (!report || !meta) return null;
  const user = await getUser();
  const mine = (ownerId: number | null) => ownerId === null || ownerId === user?.id;
  if (!mine(meta.ownerId)) return null;
  const prevMeta = report.prevId ? getReportMeta(report.prevId) : null;
  return {
    report,
    prev: prevMeta && mine(prevMeta.ownerId) ? getReport(report.prevId!) : null,
    screenshot: meta.screenshot,
    isPrivate: meta.ownerId !== null,
    signedIn: !!user,
  };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale, id } = await props.params;
  if (!isLocale(locale)) return {};
  const t = getDict(locale).report;
  const r = (await openReport(id))?.report;
  if (!r) return { title: t.notFoundTitle, robots: { index: false } };
  return {
    title: `${new URL(r.finalUrl).hostname}: ${r.overall}/100, ${t.title}`,
    description: `${t.pillarNames.ai} ${r.pillars.ai.score}, ${t.pillarNames.seo} ${r.pillars.seo.score}, ${t.pillarNames.a11y} ${r.pillars.a11y.score}.`,
    robots: { index: false }, // reports are private by link
    alternates: { canonical: `/${locale}/report/${id}`, languages: { en: `/en/report/${id}`, cs: `/cs/report/${id}` } },
  };
}

function Changes({ report, prev, labels, locale }: { report: Report; prev: Report; labels: { title: string; fixed: string; appeared: string }; locale: "en" | "cs" }) {
  const ids = (r: Report) => new Set(r.findings.map((f) => f.checkId));
  const now = ids(report);
  const before = ids(prev);
  const rows = [
    { label: labels.fixed, cls: "text-score-green", list: [...before].filter((x) => !now.has(x)) },
    { label: labels.appeared, cls: "text-score-red", list: [...now].filter((x) => !before.has(x)) },
  ].filter((r) => r.list.length);
  if (!rows.length) return null;
  return (
    <section aria-label={labels.title} className="mt-6">
      <h2 className="font-bold">{labels.title}</h2>
      {rows.map((r) => (
        <p key={r.label} className="mt-1 leading-relaxed text-muted">
          <b className={r.cls}>{r.label}:</b> {r.list.map((x) => CATALOG[x]?.title[locale] ?? x).join(" ")}
        </p>
      ))}
    </section>
  );
}

export default async function ReportPage(props: Props) {
  const { locale, id } = await props.params;
  if (!isLocale(locale)) notFound();
  const dict = getDict(locale);
  const t = dict.report;
  const wp = wordpressDict(locale);
  const open = await openReport(id);

  if (!open) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <h1 className="text-3xl font-bold">{t.notFoundTitle}</h1>
        <p className="mb-8 mt-4 text-lg text-muted">{t.notFoundText}</p>
        <Link href={`/${locale}`} className="btn btn-main">
          {t.runNew}
        </Link>
      </div>
    );
  }

  const { report, prev, screenshot, isPrivate, signedIn } = open;
  const findings = toUiFindings(report, locale);
  const host = new URL(report.finalUrl).hostname.replace(/^www\./, "");
  const shortUrl = report.finalUrl.split(/[?#]/)[0]; // tracking parameters added by a redirect help no one
  const date = new Intl.DateTimeFormat(locale === "cs" ? "cs-CZ" : "en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Prague" }).format(new Date(report.createdAt));

  return (
    <div className="mx-auto max-w-6xl px-4 pt-10">
      {!signedIn && <CountView event="report-view" />}
      {report.perf.source === "pending" && <PendingRefresh id={report.id} />}
      <ReportHead
        report={report}
        prev={prev}
        screenshot={screenshot}
        locale={locale}
        t={t}
        title={
          <>
            <h1 className="text-4xl font-bold tracking-tight [overflow-wrap:anywhere] sm:text-5xl">{host}</h1>
            <p className="mt-3 text-muted">
              {t.scannedAt.replace("{date}", date)}.{" "}
              <a href={report.finalUrl} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-4 [overflow-wrap:anywhere] hover:text-foreground">
                {shortUrl}
              </a>
            </p>
          </>
        }
      >
        {prev && <Changes report={report} prev={prev} labels={t.compare} locale={locale} />}
        <div className="mt-6">
          {/* a re-scan from here would create a public copy of a private report */}
          <ReportTools locale={locale} dict={{ home: dict.home, share: t.share }} rescan={isPrivate ? undefined : { url: report.finalUrl, prevId: report.id }} />
        </div>
      </ReportHead>

      {report.wordpress && <WordPressPanel wp={report.wordpress} locale={locale} t={t.wordpress} />}
      {report.wordpress && (
        <section aria-labelledby="h-wp" className="mt-12 border-y border-border py-10 print:[&:not(:has(#wp-result))]:hidden">
          <h2 id="h-wp" className="text-2xl font-bold sm:text-3xl">{wp.teaser.title}</h2>
          <p className="mb-4 mt-3 max-w-2xl leading-relaxed text-muted">
            {wp.teaser.text}{" "}
            <Link href={`/${locale}/wordpress`} className="font-medium text-accent underline underline-offset-4 hover:no-underline">{wp.teaser.more}</Link>
          </p>
          <WpCheck locale={locale} t={wp.check} r={{ finding: t.finding, pillarNames: t.pillarNames, priorities: t.priorities, fixPrompt: t.fixPrompt }} url={report.finalUrl} />
        </section>
      )}

      <ReportBody
        report={report}
        findings={findings}
        locale={locale}
        t={t}
        afterFindings={
          <div className="space-y-6">
            {findings.length > 0 && <FixPrompt prompt={reportFixPrompt(report, locale, findings)} labels={t.fixPrompt} />}
            {findings.length > 0 && (
              <section aria-labelledby="h-next" className="no-print flex flex-wrap items-center gap-x-10 gap-y-5 py-4">
                <div className="min-w-64 flex-1">
                  <h2 id="h-next" className="text-2xl font-bold">
                    {t.next.title}
                  </h2>
                  <p className="mt-2 max-w-2xl leading-relaxed text-muted">{t.next.text}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a href="#hire" className="btn btn-main">
                    {t.next.ask}
                  </a>
                  <a href={creatorPage("repairs", locale)} className="btn">
                    {t.next.more}
                  </a>
                </div>
              </section>
            )}
            <details className="slide no-print max-w-3xl">
              <summary className="cursor-pointer py-2 font-semibold">{t.share.staleTitle}</summary>
              <p className="pt-2 leading-relaxed text-muted">{t.share.staleText}</p>
            </details>
          </div>
        }
      />

      <div className="no-print mt-20 space-y-16">
        <ContactForm locale={locale} labels={t.hire} reportId={report.id} contactEmail={CREATOR.email} privacyLink={{ href: `/${locale}/privacy`, label: dict.nav.privacy }} wordpress={!!report.wordpress} />
        <section className="flex flex-wrap items-center gap-x-10 gap-y-5 border-y border-border py-10">
          <div className="min-w-64 flex-1">
            <h2 className="text-2xl font-bold">{dict.home.monitoringTitle}</h2>
            <p className="mt-2 max-w-2xl leading-relaxed text-muted">{dict.home.monitoringText}</p>
          </div>
          <Link href={`/${locale}/monitoring`} className="btn">
            {dict.home.monitoringLink}
          </Link>
        </section>
      </div>
    </div>
  );
}
