import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NewClientReport } from "@/components/account/NewClientReport";
import { BAND_TEXT, bandOf } from "@/components/report/Dial";
import { requireUser } from "@/lib/auth";
import { listClientReports } from "@/lib/clientReports";
import { isLocale } from "@/lib/i18n";
import { clientDict } from "@/lib/i18n/clients";
import { plural } from "@/lib/i18n/dictionaries";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ url?: string }>;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params;
  return isLocale(locale) ? { title: clientDict(locale).admin.title, robots: { index: false } } : {};
}

export default async function ClientReportsPage(props: Props) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();
  const user = await requireUser(locale);
  const { url = "" } = await props.searchParams;
  const t = clientDict(locale).admin;
  const list = listClientReports(user.id);
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold tracking-tight">{t.title}</h1>
      <p className="mt-2 max-w-2xl text-muted">{t.lead}</p>
      <h2 className="mb-4 mt-10 text-xl font-bold">{t.newTitle}</h2>
      <NewClientReport locale={locale} t={t} url={url} />
      <h2 className="mb-4 mt-12 text-xl font-bold">{t.listTitle}</h2>
      {list.length === 0 ? (
        <p className="max-w-2xl text-muted">{t.empty}</p>
      ) : (
        <ul className="sheet divide-y divide-border">
          {list.map((c) => (
            <li key={c.token}>
              <Link href={`/${locale}/dashboard/clients/${c.token}`} className="grid items-center gap-x-6 gap-y-1 px-5 py-4 hover:bg-surface-2 sm:grid-cols-[1.4fr_7rem_1.2fr_6rem]">
                <span className="min-w-0">
                  <span className="block font-semibold">{c.clientName}</span>
                  <span className="block truncate text-sm text-muted">{c.host}</span>
                </span>
                <span className="text-sm">
                  {t.kindShort[c.kind]}
                  <span className={`block font-semibold ${BAND_TEXT[bandOf(c.overall)]}`}>{t.score.replace("{n}", String(c.overall))}</span>
                </span>
                <span className="text-sm">
                  {c.views ? plural(locale, t.views, c.views) : <span className="text-muted">{t.notOpened}</span>}
                  {c.answers > 0 && <b className="block text-score-green">{plural(locale, t.answers, c.answers)}</b>}
                </span>
                <span className="text-sm text-muted sm:text-right">{fmt.format(c.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
