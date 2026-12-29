import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/account/CopyButton";
import { SubmitButton } from "@/components/account/Forms";
import { KindPicker } from "@/components/account/NewClientReport";
import { requireUser } from "@/lib/auth";
import { toUiFindings } from "@/lib/audit/fixPrompt";
import { CATALOG } from "@/lib/audit/catalog";
import { listClientFeedback, ownClientReport } from "@/lib/clientReports";
import { isLocale } from "@/lib/i18n";
import { clientDict } from "@/lib/i18n/clients";
import { getDict, plural } from "@/lib/i18n/dictionaries";
import { SITE_URL } from "@/lib/site";
import { deleteClientReportAction, rescanClientReportAction, updateClientReportAction } from "../../../client-actions";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ locale: string; token: string }>;
  searchParams: Promise<{ msg?: string }>;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params;
  return isLocale(locale) ? { title: clientDict(locale).admin.title, robots: { index: false } } : {};
}

export default async function ClientReportEditor(props: Props) {
  const { locale, token } = await props.params;
  if (!isLocale(locale)) notFound();
  const user = await requireUser(locale);
  const open = ownClientReport(user.id, token);
  if (!open) notFound();
  const { msg } = await props.searchParams;
  const { client, report } = open;
  const t = clientDict(locale).admin;
  const r = getDict(locale).report;
  const path = `/${client.locale}/r/${token}`;
  const link = `${SITE_URL}${path}`;
  const answers = listClientFeedback(token);
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Prague" });
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="token" value={token} />
    </>
  );
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link href={`/${locale}/dashboard/clients`} className="text-sm text-muted underline-offset-4 hover:text-foreground hover:underline">
        {t.back}
      </Link>
      <h1 className="mt-3 text-3xl font-bold tracking-tight">{client.clientName}</h1>
      <p className="mt-1 text-muted">
        {new URL(report.finalUrl).hostname}, {t.score.replace("{n}", String(report.overall))}
      </p>
      {msg && (msg === "saved" || t.errors[msg]) && (
        <p role={msg === "saved" ? "status" : "alert"} className={`mt-5 font-semibold ${msg === "saved" ? "text-score-green" : "text-score-red"}`}>
          {msg === "saved" ? t.saved : t.errors[msg]}
        </p>
      )}

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1.5fr_1fr]">
        <form action={updateClientReportAction} className="sheet space-y-6 p-6 sm:p-8">
          {hidden}
          <h2 className="text-xl font-bold">{t.editTitle}</h2>
          <div>
            <label htmlFor="e-name" className="mb-1.5 block font-semibold">{t.name}</label>
            <input id="e-name" name="name" required maxLength={100} defaultValue={client.clientName} className="field" />
          </div>
          <KindPicker t={t} value={client.kind} />
          <div>
            <label htmlFor="e-intro" className="mb-1.5 block font-semibold">{t.intro}</label>
            <textarea id="e-intro" name="intro" rows={9} maxLength={4000} defaultValue={client.intro} className="field leading-relaxed" />
          </div>
          <div>
            <label htmlFor="e-done" className="mb-1.5 block font-semibold">{t.done}</label>
            <textarea id="e-done" name="done" rows={5} maxLength={4000} defaultValue={client.doneItems} aria-describedby="e-done-help" className="field leading-relaxed" />
            <p id="e-done-help" className="mt-1.5 text-sm text-muted">{t.doneHelp}</p>
          </div>
          <fieldset>
            <legend className="font-semibold">{t.findings}</legend>
            <p className="mb-2 text-sm text-muted">{t.findingsHelp}</p>
            <div className="divide-y divide-border">
              {toUiFindings(report, locale).map((f) => (
                <label key={f.checkId} className="flex min-h-11 cursor-pointer items-center gap-3 py-2">
                  <input type="checkbox" name="show" value={f.checkId} defaultChecked={!client.hidden.includes(f.checkId)} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
                  <span className="flex-1">{f.title}</span>
                  <span className="text-sm text-muted">{r.priorities[f.priority]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <SubmitButton>{t.save}</SubmitButton>
        </form>

        <div className="space-y-8">
          <section className="sheet p-6" aria-labelledby="link-h">
            <h2 id="link-h" className="text-xl font-bold">{t.linkTitle}</h2>
            <p className="mt-2 text-sm text-muted [overflow-wrap:anywhere]">{link}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <CopyButton text={link} label={t.copy} copied={t.copied} main />
              <a href={path} target="_blank" rel="noopener" className="btn">{t.open}</a>
            </div>
            <p className="mt-4 text-sm">
              {client.views ? `${plural(locale, t.views, client.views)}, ${t.lastView.replace("{date}", fmt.format(client.lastViewAt!))}. ` : `${t.notOpened}. `}
              <span className="text-muted">{t.ownView}</span>
            </p>
          </section>

          <section className="sheet p-6" aria-labelledby="fb-h">
            <h2 id="fb-h" className="text-xl font-bold">{t.feedbackTitle}</h2>
            {answers.length === 0 && <p className="mt-2 text-muted">{t.feedbackEmpty}</p>}
            <ul className="divide-y divide-border">
              {answers.map((a) => (
                <li key={a.id} className="py-4 last:pb-0">
                  <p className="text-sm text-muted">{fmt.format(a.ts)}</p>
                  {a.kind === "thanks" ? <p className="font-semibold text-score-green">{t.thanks}</p> : a.checks.length > 0 && (
                    <>
                      <p className="font-semibold">{t.wants}</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5">
                        {a.checks.map((c) => <li key={c}>{CATALOG[c]?.title[locale] ?? c}</li>)}
                      </ul>
                    </>
                  )}
                  {a.message && <p className="mt-2 whitespace-pre-line rounded-lg bg-surface-2 px-4 py-3">{a.message}</p>}
                </li>
              ))}
            </ul>
          </section>

          <section className="sheet p-6">
            <form action={rescanClientReportAction}>
              {hidden}
              <SubmitButton variant="secondary" pendingLabel={t.rescanning}>{t.rescan}</SubmitButton>
              <p className="mt-2 text-sm text-muted">{t.rescanHelp}</p>
            </form>
            <details className="slide mt-5 border-t border-border pt-4">
              <summary className="cursor-pointer font-semibold text-score-red">{t.delete}</summary>
              <form action={deleteClientReportAction} className="pt-3">
                {hidden}
                <p className="mb-3 text-sm">{t.deleteText}</p>
                <SubmitButton variant="danger">{t.deleteConfirm}</SubmitButton>
              </form>
            </details>
          </section>
        </div>
      </div>
    </div>
  );
}
