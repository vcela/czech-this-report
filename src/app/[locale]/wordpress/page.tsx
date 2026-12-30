import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Tuk } from "@/components/Tuk";
import { WpCheck } from "@/components/WpCheck";
import { ContactForm } from "@/components/report/ContactForm";
import { CountView } from "@/components/report/ReportTools";
import { isLocale } from "@/lib/i18n";
import { getDict } from "@/lib/i18n/dictionaries";
import { WP_SOURCES, wordpressDict } from "@/lib/i18n/wordpress";
import { CREATOR } from "@/lib/site";

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params;
  if (!isLocale(locale)) return {};
  const t = wordpressDict(locale);
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: { canonical: `/${locale}/wordpress`, languages: { en: "/en/wordpress", cs: "/cs/wordpress" } },
  };
}

export default async function WordPressPage(props: Props) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();
  const t = wordpressDict(locale);
  const dict = getDict(locale);
  const r = dict.report;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: locale,
    mainEntity: t.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
  const h2 = "text-3xl font-bold tracking-tight sm:text-4xl";

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <CountView event="wordpress-view" />

      <div className="mx-auto max-w-6xl px-4 pb-20 pt-12 sm:pt-20">
        <h1 className="max-w-3xl text-4xl font-bold leading-[1.12] tracking-tight sm:text-5xl">{t.title}</h1>
        <p className="mb-10 mt-5 max-w-2xl text-lg leading-relaxed text-muted">{t.lead}</p>
        <WpCheck
          locale={locale}
          t={t.check}
          r={{ finding: r.finding, pillarNames: r.pillarNames, priorities: r.priorities, fixPrompt: r.fixPrompt }}
          aside={
            <>
              <span className="tuk absolute -top-[4.4rem] right-6 h-20" aria-hidden="true"><Tuk /></span>
              <div className="sheet p-6 sm:p-7">
                <h2 className="text-lg font-bold">{t.coversTitle}</h2>
                <ul className="mt-3 divide-y divide-border">
                  {t.covers.map((c) => <li key={c} className="py-2.5">{c}</li>)}
                </ul>
              </div>
            </>
          }
        />
      </div>

      <section aria-labelledby="h-facts" className="border-y border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
          <h2 id="h-facts" className={`${h2} max-w-3xl`}>{t.factsTitle}</h2>
          <p className="mt-5 max-w-3xl text-lg leading-relaxed text-muted">{t.factsText}</p>
          <dl className="mt-10 divide-y divide-border border-y border-border">
            {t.facts.map((f) => (
              <div key={f.value} className="grid gap-x-12 gap-y-1 py-6 md:grid-cols-[14rem_1fr]">
                <dt className="whitespace-nowrap text-4xl font-bold text-accent">{f.value}</dt>
                <dd className="max-w-2xl leading-relaxed">
                  {f.text}{" "}
                  <span className="block text-sm text-muted">
                    {t.factsSource}: <a href={WP_SOURCES[f.source].url} rel="noopener" className="underline underline-offset-4 hover:text-foreground">{WP_SOURCES[f.source].name}</a>
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-20 px-4 pt-16 sm:space-y-28 sm:pt-24">
        <section aria-labelledby="h-harm">
          <h2 id="h-harm" className={h2}>{t.harmTitle}</h2>
          <dl className="mt-8 divide-y divide-border border-y border-border">
            {t.harm.map((x) => (
              <div key={x.title} className="grid gap-x-12 gap-y-1 py-6 md:grid-cols-[1fr_1.9fr]">
                <dt className="text-lg font-bold">{x.title}</dt>
                <dd className="max-w-2xl leading-relaxed text-muted">{x.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="h-steps" className="grid items-start gap-x-16 gap-y-8 lg:grid-cols-[1fr_1.6fr]">
          <div className="lg:sticky lg:top-28">
            <h2 id="h-steps" className={h2}>{t.stepsTitle}</h2>
            <p className="mt-4 text-lg leading-relaxed text-muted">{t.stepsText}</p>
          </div>
          <ol className="sheet divide-y divide-border px-6 sm:px-8">
            {t.steps.map((s, i) => (
              <li key={s.title} className="flex gap-5 py-6">
                <span className="w-6 shrink-0 text-2xl font-bold leading-7 text-accent" aria-hidden="true">{i + 1}</span>
                <div>
                  <h3 className="text-lg font-bold">{s.title}</h3>
                  <p className="mt-1 leading-relaxed text-muted">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <div className="grid items-start gap-x-16 gap-y-16 lg:grid-cols-2">
          <section aria-labelledby="h-hacked">
            <h2 id="h-hacked" className="text-3xl font-bold tracking-tight">{t.hackedTitle}</h2>
            <p className="mt-4 leading-relaxed text-muted">{t.hackedText}</p>
            <ol className="mt-5 list-decimal space-y-3 pl-6 leading-relaxed marker:font-bold marker:text-accent">
              {t.hacked.map((x) => <li key={x} className="pl-2">{x}</li>)}
            </ol>
          </section>
          <section aria-labelledby="h-limits">
            <h2 id="h-limits" className="text-3xl font-bold tracking-tight">{t.limitsTitle}</h2>
            <p className="mt-4 leading-relaxed text-muted">{t.limitsText}</p>
            <ul className="mt-5 divide-y divide-border border-y border-border">
              {t.limits.map((x) => <li key={x} className="py-3">{x}</li>)}
            </ul>
          </section>
        </div>

        <ContactForm locale={locale} labels={{ ...r.hire, ...t.service }} contactEmail={CREATOR.email} privacyLink={{ href: `/${locale}/privacy`, label: dict.nav.privacy }} />

        <section aria-labelledby="h-faq" className="max-w-3xl">
          <h2 id="h-faq" className={h2}>{t.faqTitle}</h2>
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
          <p className="mt-6 text-sm text-muted">
            {t.factsSource}:{" "}
            {(["db", "epss"] as const).map((k, i) => (
              <span key={k}>{i > 0 && ", "}<a href={WP_SOURCES[k].url} rel="noopener" className="underline underline-offset-4 hover:text-foreground">{WP_SOURCES[k].name}</a></span>
            ))}
          </p>
        </section>
      </div>
    </>
  );
}
