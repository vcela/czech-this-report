"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Pillar } from "@/lib/audit/types";
import type { Locale } from "@/lib/i18n";
import { BAND_TEXT, Dial, PILLARS, bandOf } from "./report/Dial";
import { PillarIcon } from "./PillarIcon";
import { Tuk } from "./Tuk";
import { useAudit, type AuditLabels } from "./useAudit";

const SAMPLE = { ai: 64, seo: 86, a11y: 41 };
const STEPS = ["page", "files", "content", "a11y", "done"];

const hostOf = (url: string) => {
  try {
    return new URL(/^https?:/i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** Form on the left, a sample report on the right; the sample turns into the live scan. */
export function AuditHero({ locale, t, pillarNames }: { locale: Locale; t: AuditLabels; pillarNames: Record<Pillar, string> }) {
  const [url, setUrl] = useState("");
  const { start, step, error } = useAudit(locale, t);
  // czech-this.com sends people here with ?url=…; they already pressed the button there.
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current) return;
    arrived.current = true;
    const here = new URL(window.location.href);
    const given = here.searchParams.get("url")?.trim().slice(0, 2000);
    if (!given) return;
    // Without the address in the URL, Back from the report shows the form instead of a new audit.
    here.searchParams.delete("url");
    window.history.replaceState(window.history.state, "", here);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the page is prerendered, so the address is only known here
    setUrl(given);
    void start(given);
  }, [start]);
  const at = step ? STEPS.indexOf(step) : -1;
  const done: Pillar[] = at >= 4 ? PILLARS : at >= 3 ? ["ai", "seo"] : [];

  return (
    <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:pb-24 lg:pt-20">
      <div className="min-w-0">
        <h1 className="text-4xl font-bold leading-[1.12] tracking-tight sm:text-5xl">{t.heroTitle}</h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">{t.heroSubtitle}</p>
        <form
          noValidate
          className="mt-8 max-w-xl"
          onSubmit={(e) => {
            e.preventDefault();
            void start(url);
          }}
        >
          <label htmlFor="audit-url" className="mb-2 block font-semibold">
            {t.urlLabel}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="audit-url"
              name="url"
              type="text"
              inputMode="url"
              autoComplete="url"
              autoCapitalize="none"
              spellCheck={false}
              required
              placeholder={t.urlPlaceholder}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              readOnly={!!step}
              aria-describedby={error ? "audit-error" : undefined}
              aria-invalid={error ? true : undefined}
              className="field min-h-14! flex-1 text-lg"
            />
            <button type="submit" disabled={!!step} className="btn btn-main min-h-14! px-7! text-lg">
              {step ? t.submitting : t.submit}
            </button>
          </div>
          {error && (
            <p id="audit-error" role="alert" className="mt-3 font-medium text-score-red">
              {error}
            </p>
          )}
        </form>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted">
          {t.free} {t.termsNote}{" "}
          <Link href={`/${locale}/terms`} className="underline hover:text-foreground">
            {t.termsLink}
          </Link>
          .
        </p>
      </div>

      <div className={`relative mx-auto w-full min-w-0 max-w-md ${step ? "tuk-peck" : ""}`}>
        <span className="tuk absolute -top-[4.4rem] right-6 z-10 h-20" aria-hidden="true">
          <Tuk />
        </span>
        <div className="sheet px-5 pb-6 pt-5 sm:px-7">
          <p className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-semibold">{step ? t.scanning.replace("{host}", hostOf(url)) : t.sampleHost}</span>
            {!step && <span className="shrink-0 text-muted">{t.sample}</span>}
          </p>
          <div className="mt-5 flex items-center gap-3 sm:gap-7">
            {step ? (
              <Dial key="scan" scan={{ done }} label={t.scanning.replace("{host}", hostOf(url))} className="w-32 sm:w-44" />
            ) : (
              <Dial key="sample" scores={SAMPLE} overall={64} label={`${t.sample}: 64/100`} className="w-32 sm:w-44" />
            )}
            <ul className="min-w-0 flex-1 space-y-3">
              {PILLARS.map((p) => (
                <li key={p} className="flex items-center gap-2 text-sm leading-tight">
                  <PillarIcon pillar={p} className="h-5 w-5 shrink-0 text-muted" />
                  <span className="flex-1">{pillarNames[p]}</span>
                  {!step && <b className={BAND_TEXT[bandOf(SAMPLE[p])]}>{SAMPLE[p]}</b>}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-6 min-h-52 border-t border-border pt-4">
            {step ? (
              <>
                <ol className="space-y-2.5" role="status">
                  {STEPS.slice(0, at + 1).map((s, i) => (
                    <li key={s} className={`anim-rise flex items-center gap-3 text-sm ${i === at ? "font-semibold" : "text-muted"}`}>
                      {i < at ? (
                        <svg viewBox="0 0 16 16" className="h-4 w-4 text-score-green" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="m3 8.5 3.2 3.2L13 5" />
                        </svg>
                      ) : (
                        <span className="pulse mx-1 h-2 w-2 rounded-full bg-brand" aria-hidden="true" />
                      )}
                      {t.steps[s]}
                    </li>
                  ))}
                </ol>
                <p className="mt-4 text-sm leading-relaxed text-muted">{t.scanNote}</p>
              </>
            ) : (
              <ul className="divide-y divide-border">
                {t.sampleFindings.map((f) => (
                  <li key={f.title} className="flex gap-3 py-3 text-sm first:pt-0">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${f.level === "critical" ? "bg-score-red" : "bg-score-orange"}`} aria-hidden="true" />
                    <span>
                      <span className="font-semibold leading-snug">{f.title}</span>
                      <span className="block text-muted">{f.who}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
