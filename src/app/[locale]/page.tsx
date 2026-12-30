import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AuditHero } from "@/components/AuditHero";
import { PillarIcon } from "@/components/PillarIcon";
import { PILLARS } from "@/components/report/Dial";
import { FindingCard, type UiFinding } from "@/components/report/FindingsList";
import { priorityOf } from "@/lib/audit/build";
import { CATALOG, ROLE_INFO } from "@/lib/audit/catalog";
import { isLocale } from "@/lib/i18n";
import { getDict } from "@/lib/i18n/dictionaries";
import { wordpressDict } from "@/lib/i18n/wordpress";
import { SITE_URL, CREATOR } from "@/lib/site";

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params;
  if (!isLocale(locale)) return {};
  const dict = getDict(locale);
  return {
    title: { absolute: `${dict.tagline} | ${dict.siteName}` },
    description: dict.home.metaDescription,
    alternates: { canonical: `/${locale}`, languages: { en: "/en", cs: "/cs" } },
  };
}

export default async function HomePage(props: Props) {
  const { locale } = await props.params;
  if (!isLocale(locale)) notFound();
  const dict = getDict(locale);
  const t = dict.home;
  const r = dict.report;
  const wp = wordpressDict(locale).home;

  // ponytail: no logo/sameAs — there is no logo file in the repo and no
  // confirmed social profiles, and a schema block is worth exactly as much as
  // the facts in it. Add both here once they exist.
  const orgId = `${CREATOR.url}#organization`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": orgId,
        name: CREATOR.studio,
        url: CREATOR.url,
        email: CREATOR.email,
        founder: { "@type": "Person", name: CREATOR.name, url: CREATOR.url },
        contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: CREATOR.email, availableLanguage: ["cs", "en"] },
      },
      {
        "@type": "WebApplication",
        name: dict.siteName,
        url: `${SITE_URL}/${locale}`,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        offers: { "@type": "Offer", price: "0", priceCurrency: "CZK" },
        description: t.heroSubtitle,
        inLanguage: locale,
        publisher: { "@id": orgId },
      },
    ],
  };

  // A real entry of the catalog, so the example can't drift from what reports say.
  const def = CATALOG["ai-crawlers-blocked"];
  const example: UiFinding = {
    checkId: def.id,
    pillar: def.pillar,
    priority: priorityOf(def.impact, def.effort),
    quickWin: true,
    confidence: def.confidence,
    roles: def.roles.map((id) => ({ id, label: ROLE_INFO[id][locale] })),
    title: def.title[locale],
    why: def.why[locale],
    fix: def.fix[locale],
    evidence: [locale === "cs" ? "Zablokováno v robots.txt: OAI-SearchBot (ChatGPT search), PerplexityBot (Perplexity)" : "Blocked in robots.txt: OAI-SearchBot (ChatGPT search), PerplexityBot (Perplexity)"],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <AuditHero locale={locale} t={t} pillarNames={r.pillarNames} />

      <section aria-labelledby="h-areas" className="border-y border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
          <h2 id="h-areas" className="text-3xl font-bold tracking-tight sm:text-4xl">
            {t.areasTitle.replace("{n}", String(Object.keys(CATALOG).length))}
          </h2>
          <div className="mt-10 grid gap-x-12 gap-y-12 md:grid-cols-3">
            {PILLARS.map((p) => (
              <div key={p}>
                <PillarIcon pillar={p} className="h-9 w-9 text-accent" />
                <h3 className="mt-4 text-xl font-bold">{t.areas[p].title}</h3>
                <p className="mt-2 leading-relaxed text-muted">{t.areas[p].text}</p>
                <ul className="mt-5 divide-y divide-border border-t border-border">
                  {t.areas[p].checks.map((c) => (
                    <li key={c} className="py-2.5">
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="h-finding" className="mx-auto grid max-w-6xl items-start gap-10 px-4 py-16 sm:py-24 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
        <div className="lg:sticky lg:top-28">
          <h2 id="h-finding" className="text-3xl font-bold tracking-tight sm:text-4xl">
            {t.findingTitle}
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-muted">{t.findingText}</p>
        </div>
        <figure>
          <div className="sheet">
            <FindingCard f={example} open labels={{ finding: r.finding, pillarNames: r.pillarNames, priorities: r.priorities }} />
          </div>
          <figcaption className="mt-3 text-sm text-muted">{t.findingSample}</figcaption>
        </figure>
      </section>

      <section aria-labelledby="h-honest" className="mx-auto max-w-6xl px-4 pb-20">
        <h2 id="h-honest" className="text-3xl font-bold tracking-tight sm:text-4xl">
          {t.honestTitle}
        </h2>
        <dl className="mt-8 divide-y divide-border border-y border-border">
          {t.honest.map((x) => (
            <div key={x.title} className="grid gap-x-12 gap-y-1 py-6 md:grid-cols-[1fr_1.9fr]">
              <dt className="text-lg font-bold">{x.title}</dt>
              <dd className="max-w-2xl leading-relaxed text-muted">{x.text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6">
          <Link href={`/${locale}/methodology`} className="font-semibold text-accent underline underline-offset-4 hover:no-underline">
            {dict.nav.methodology}
          </Link>
        </p>
      </section>

      <section aria-labelledby="h-wordpress" className="mx-auto mb-20 flex max-w-6xl flex-wrap items-center gap-x-12 gap-y-5 px-4">
        <div className="min-w-64 flex-1">
          <h2 id="h-wordpress" className="text-2xl font-bold sm:text-3xl">{wp.title}</h2>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed text-muted">{wp.text}</p>
        </div>
        <Link href={`/${locale}/wordpress`} className="btn">{wp.link}</Link>
      </section>

      <section aria-labelledby="h-monitoring" className="mx-auto max-w-6xl px-4">
        <div className="dark-panel flex flex-wrap items-center gap-x-12 gap-y-6 rounded-xl bg-[#23262c] p-8 text-[#eff2f6] sm:p-12">
          <div className="min-w-64 flex-1">
            <h2 id="h-monitoring" className="text-2xl font-bold sm:text-3xl">
              {t.monitoringTitle}
            </h2>
            <p className="mt-3 max-w-2xl text-lg leading-relaxed text-[#c3cad4]">{t.monitoringText}</p>
          </div>
          <Link href={`/${locale}/monitoring`} className="btn btn-main">
            {t.monitoringLink}
          </Link>
        </div>
      </section>
    </>
  );
}
