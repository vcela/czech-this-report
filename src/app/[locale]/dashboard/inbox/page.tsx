import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CATALOG } from "@/lib/audit/catalog";
import { requireUser } from "@/lib/auth";
import { isLocale } from "@/lib/i18n";
import { adminDict } from "@/lib/i18n/admin";
import { planName } from "@/lib/i18n/monitoring";
import { inbox, type InboxItem } from "@/lib/inbox";
import { SubmitButton } from "@/components/account/Forms";
import { inboxDoneAction } from "../../client-actions";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params;
  return isLocale(locale) ? { title: adminDict(locale).inbox.title, robots: { index: false } } : {};
}

export default async function InboxPage(props: Props) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();
  const user = await requireUser(locale);
  const t = adminDict(locale).inbox;
  const items = inbox(user);
  const fresh = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done);
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Prague" });

  const card = (i: InboxItem) => (
    <li key={`${i.kind}-${i.id}`} className="grid gap-x-8 gap-y-3 px-5 py-5 sm:px-7 md:grid-cols-[13rem_1fr_auto]">
      <div className="min-w-0">
        <p className="font-bold [overflow-wrap:anywhere]">{i.who}</p>
        <p className="text-sm text-muted">{t.kinds[i.kind]}</p>
        <p className="text-sm text-muted">{fmt.format(i.ts)}</p>
      </div>
      <div className="min-w-0 max-w-2xl">
        {i.kind === "feedback" && i.detail === "thanks" && <p className="font-semibold text-score-green">{t.thanks}</p>}
        {i.checks.length > 0 && (
          <>
            <p className="font-semibold">{t.wants}</p>
            <ul className="mb-2 mt-1 list-disc space-y-1 pl-5">
              {i.checks.map((c) => <li key={c}>{CATALOG[c]?.title[locale] ?? c}</li>)}
            </ul>
          </>
        )}
        {i.kind === "waitlist" && <p className="font-semibold">{t.plan.replace("{plan}", planName(locale, i.detail))}</p>}
        {i.message && <p className="whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">{i.message}</p>}
        <p className="mt-2 flex flex-wrap gap-x-5 text-sm font-semibold text-accent">
          {i.email && <a href={`mailto:${i.email}`} className="py-1 underline underline-offset-4">{t.reply}</a>}
          {i.token && <Link href={`/${locale}/dashboard/clients/${i.token}`} className="py-1 underline underline-offset-4">{t.openReport}</Link>}
          {i.reportId && <Link href={`/${locale}/report/${i.reportId}`} className="py-1 underline underline-offset-4">{t.openReport}</Link>}
        </p>
      </div>
      <form action={inboxDoneAction}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="kind" value={i.kind} />
        <input type="hidden" name="id" value={i.id} />
        <input type="hidden" name="done" value={i.done ? "0" : "1"} />
        <SubmitButton variant="secondary">{i.done ? t.undo : t.done}</SubmitButton>
      </form>
    </li>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold tracking-tight">{t.title}</h1>
      <p className="mb-8 mt-2 max-w-2xl text-muted">{t.lead}</p>
      {fresh.length ? <ul className="sheet divide-y divide-border">{fresh.map(card)}</ul> : <p className="text-lg">{t.empty}</p>}
      {done.length > 0 && (
        <details className="slide mt-10">
          <summary className="cursor-pointer py-2 text-lg font-semibold">{t.doneTitle.replace("{n}", String(done.length))}</summary>
          <ul className="sheet mt-3 divide-y divide-border">{done.map(card)}</ul>
        </details>
      )}
    </div>
  );
}
