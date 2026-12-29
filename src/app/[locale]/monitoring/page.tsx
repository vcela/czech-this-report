import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PickPlan, WaitlistForm } from "@/components/WaitlistForm";
import { Tuk } from "@/components/Tuk";
import { BAND_TEXT, bandOf } from "@/components/report/Dial";
import { CountView } from "@/components/report/ReportTools";
import { isLocale, type Locale } from "@/lib/i18n";
import { getDict } from "@/lib/i18n/dictionaries";
import { PLANS, monitoringDict, type MonitoringDict } from "@/lib/i18n/monitoring";

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params;
  if (!isLocale(locale)) return {};
  const t = monitoringDict(locale);
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: { canonical: `/${locale}/monitoring`, languages: { en: "/en/monitoring", cs: "/cs/monitoring" } },
  };
}

function Trend({ data, className }: { data: number[]; className: string }) {
  const max = Math.max(...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${30 - (v / max) * 26}`).join(" ");
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className={className} aria-hidden="true">
      <polygon points={`0,32 ${pts} 100,32`} fill="var(--accent)" opacity="0.14" />
      <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

function Mark({ ok }: { ok: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className={`mt-1 h-4 w-4 shrink-0 ${ok ? "text-score-green" : "text-score-red"}`} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ok ? "m3 8.5 3.2 3.2L13 5" : "m4 4 8 8m0-8-8 8"} />
    </svg>
  );
}

/** The account's overview, drawn with the same parts and made-up websites. */
function Overview({ t, locale }: { t: MonitoringDict["overview"]; locale: Locale }) {
  const n = new Intl.NumberFormat(locale);
  return (
    <div className="sheet overflow-hidden">
      <div className="border-b border-border px-5 py-4 text-lg font-bold sm:px-8">{t.title}</div>
      <div className="grid lg:grid-cols-[1fr_1.35fr]">
        <div className="border-b border-border p-5 sm:p-8 lg:border-b-0 lg:border-r">
          <p className="font-bold">{t.next}</p>
          <ol className="mt-3 divide-y divide-border">
            {t.items.map((i, k) => (
              <li key={i.host} className="flex gap-4 py-4 first:pt-1">
                <span className="text-2xl font-bold leading-7 text-accent" aria-hidden="true">{k + 1}</span>
                <span>
                  <span className={`block font-bold ${i.tone === "fix" ? "text-score-red" : ""}`}>{i.host}</span>
                  <span className="mt-1 block text-sm leading-relaxed">{i.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div className="p-5 sm:p-8">
          <table className="w-full text-sm sm:text-base">
            <thead className="text-left text-sm text-muted">
              <tr>
                <th scope="col" className="pb-2 font-medium">{t.site}</th>
                <th scope="col" className="pb-2 font-medium">{t.visitors}</th>
                <th scope="col" className="pb-2 text-right font-medium">{t.health}</th>
                <th scope="col" className="hidden pb-2 text-right font-medium sm:table-cell">{t.up}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border border-t border-border">
              {t.rows.map((r) => (
                <tr key={r.host}>
                  <th scope="row" className="wrap-anywhere py-3 pr-3 text-left font-semibold">{r.host}</th>
                  <td className="py-3 pr-3">
                    <Trend data={r.trend} className="hidden h-7 w-24 sm:block" />
                    <span className="font-bold">{n.format(r.visitors)}</span>{" "}
                    <span className={`whitespace-nowrap text-sm ${r.change < 0 ? "text-score-red" : "text-score-green"}`}>{r.change > 0 && "+"}{r.change} %</span>
                  </td>
                  <td className={`py-3 text-right text-lg font-bold ${BAND_TEXT[bandOf(r.score)]}`}>{r.score}</td>
                  <td className="hidden py-3 text-right sm:table-cell">{r.up}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const SCORES = [58, 61, 60, 72, 74, 74, 83, 88];

export default async function MonitoringPage(props: Props) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();
  const t = monitoringDict(locale);
  const s = t.samples;
  const dict = getDict(locale);
  const n = new Intl.NumberFormat(locale);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: locale,
    mainEntity: t.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };

  const previews: Record<keyof MonitoringDict["features"], React.ReactNode> = {
    traffic: (
      <>
        <p className="mb-4 font-bold">{s.sources}</p>
        <dl className="space-y-4">
          {s.sourceRows.map(([name, share]) => (
            <div key={name}>
              <div className="flex justify-between"><dt>{name}</dt><dd className="font-bold">{share} %</dd></div>
              <div className="mt-1.5 h-2" aria-hidden="true"><div className="h-full rounded-r bg-accent" style={{ width: `${(share / 58) * 100}%` }} /></div>
            </div>
          ))}
        </dl>
      </>
    ),
    google: (
      <table className="w-full">
        <thead className="text-sm text-muted">
          <tr>
            <th scope="col" className="pb-2 text-left font-medium">{s.query}</th>
            <th scope="col" className="pb-2 text-right font-medium">{s.position}</th>
            <th scope="col" className="pb-2 text-right font-medium">{s.clicks}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border border-t border-border">
          {s.queries.map(([q, pos, clicks]) => (
            <tr key={q}>
              <th scope="row" className="py-3.5 text-left font-semibold">{q}</th>
              <td className="py-3.5 text-right">{pos}</td>
              <td className="py-3.5 text-right font-bold">{clicks}</td>
            </tr>
          ))}
        </tbody>
      </table>
    ),
    ai: (
      <ul className="divide-y divide-border">
        {s.answers.map((a) => (
          <li key={a.q} className="flex gap-3 py-4 first:pt-0 last:pb-0">
            <Mark ok={a.ok} />
            <span>
              <span className="block font-semibold">{a.q}</span>
              <span className={`text-sm ${a.ok ? "text-score-green" : "text-score-red"}`}>{a.text}</span>
            </span>
          </li>
        ))}
      </ul>
    ),
    uptime: (
      <>
        <p className="mb-4 flex items-baseline justify-between gap-4"><span className="font-bold">{s.uptimeDays}</span><span className="text-2xl font-bold">{locale === "cs" ? "99,97 %" : "99.97%"}</span></p>
        <div className="flex h-14 gap-[3px]" aria-hidden="true">
          {Array.from({ length: 30 }, (_, i) => <span key={i} className={`flex-1 rounded-[2px] ${i === 18 ? "bg-score-orange" : "bg-score-green"}`} />)}
        </div>
        <p className="mt-3 text-sm text-muted">{s.uptimeNote}</p>
      </>
    ),
    audit: (
      <>
        <div className="flex h-40 items-end gap-2 border-b border-field" aria-hidden="true">
          {SCORES.map((v, i) => (
            <div key={i} className="flex h-full flex-1 flex-col items-center justify-end">
              {(i === 0 || i === SCORES.length - 1) && <span className="mb-1 font-bold">{v}</span>}
              <span className="w-full max-w-6 rounded-t bg-accent" style={{ height: `${v * 0.8}%` }} />
            </div>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted">{s.auditNote}</p>
        <p className="mt-4"><b className="text-score-green">{s.fixed}:</b> {s.fixedText}</p>
        <p className="mt-1"><b className="text-score-red">{s.appeared}:</b> {s.appearedText}</p>
      </>
    ),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <CountView event="monitoring-view" />
      <div className="mx-auto max-w-6xl px-4 pt-12 sm:pt-20">
        <h1 className="max-w-3xl text-4xl font-bold leading-[1.12] tracking-tight sm:text-5xl">{t.title}</h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted">{t.lead}</p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <a href="#waitlist" className="btn btn-main min-h-14! px-7! text-lg">{t.cta}</a>
          <p className="max-w-xs text-sm text-muted">{t.ctaNote}</p>
        </div>

        <figure className="relative mt-24">
          <span className="tuk absolute -top-[4.4rem] right-8 h-20" aria-hidden="true"><Tuk /></span>
          <Overview t={t.overview} locale={locale} />
          <figcaption className="mt-3 text-sm text-muted">{t.demo}</figcaption>
        </figure>

        <div className="mt-24 space-y-20 sm:space-y-28">
          {(Object.keys(t.features) as (keyof MonitoringDict["features"])[]).map((k, i) => (
            <section key={k} aria-labelledby={`f-${k}`} className="grid items-center gap-x-16 gap-y-8 lg:grid-cols-2">
              <div className={i % 2 ? "lg:order-2" : ""}>
                <h2 id={`f-${k}`} className="text-3xl font-bold tracking-tight">{t.features[k].title}</h2>
                <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">{t.features[k].text}</p>
              </div>
              <figure>
                <div className="sheet p-6 sm:p-8">{previews[k]}</div>
                <figcaption className="mt-2 text-sm text-muted">{t.demo}</figcaption>
              </figure>
            </section>
          ))}
        </div>
      </div>

      <section aria-labelledby="h-price" className="mt-28 border-y border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
          <h2 id="h-price" className="text-3xl font-bold tracking-tight sm:text-4xl">{t.priceTitle}</h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{t.priceLead}</p>
          <ul className="mt-10 divide-y divide-border border-y border-border">
            {PLANS.map((p) => (
              <li key={p.id} className="grid items-center gap-x-8 gap-y-3 py-6 sm:grid-cols-[1.2fr_1fr_1.4fr_auto]">
                <h3 className="text-xl font-bold">{t.plans[p.id]}</h3>
                <p><b className="whitespace-nowrap text-3xl">{locale === "cs" ? `${n.format(p.price)} Kč` : `CZK ${n.format(p.price)}`}</b> <span className="text-muted">{t.perMonth}</span></p>
                <p className="text-muted">
                  {(p.sites === 1 ? t.includes.one : t.includes.many).map((x) => <span key={x} className="block">{x.replace("{n}", String(p.sites)).replace("{q}", String(p.questions))}</span>)}
                </p>
                <PickPlan id={p.id} label={t.pick} name={t.plans[p.id]} />
              </li>
            ))}
          </ul>
          <p className="mt-6 text-muted">{t.all}</p>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl items-start gap-x-16 gap-y-16 px-4 pt-20 lg:grid-cols-2">
        <section aria-labelledby="h-faq">
          <h2 id="h-faq" className="text-3xl font-bold tracking-tight">{t.faqTitle}</h2>
          <div className="mt-6 divide-y divide-border border-y border-border">
            {t.faq.map((f) => (
              <details key={f.q} className="slide group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-4 py-3 text-lg font-semibold hover:text-accent [&::-webkit-details-marker]:hidden">
                  <span className="flex-1">{f.q}</span>
                  <svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 7.5 5 5 5-5" /></svg>
                </summary>
                <p className="pb-5 leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
        <section id="waitlist" aria-labelledby="h-wait" className="sheet p-6 sm:p-10">
          <h2 id="h-wait" className="text-2xl font-bold sm:text-3xl">{t.form.title}</h2>
          <p className="mb-6 mt-3 leading-relaxed text-muted">{t.form.text}</p>
          <WaitlistForm locale={locale} t={t.form} plans={PLANS.map((p) => ({ id: p.id, label: t.plans[p.id] }))} privacyLabel={dict.nav.privacy} />
        </section>
      </div>
    </>
  );
}
