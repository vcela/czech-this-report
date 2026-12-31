import { compareReports, scoreComparable } from "@/lib/audit/compare";
import type { Report } from "@/lib/audit/types";
import type { Locale } from "@/lib/i18n";
import { plural, type Dictionary } from "@/lib/i18n/dictionaries";
import { PillarIcon } from "../PillarIcon";
import { BAND_TEXT, Dial, PILLARS, bandOf } from "./Dial";

export function verdict(report: Report, locale: Locale, t: Dictionary["report"]): string {
  const count = (p: string) => report.findings.filter((f) => f.priority === p).length;
  if (!report.findings.length) return t.verdict.clean;
  if (count("critical")) return plural(locale, t.verdict.critical, count("critical"));
  if (count("high")) return plural(locale, t.verdict.high, count("high"));
  return t.verdict.good;
}

/** Score, areas and what the site looks like: the first screen of every report. */
export function ReportHead({
  report,
  prev,
  screenshot,
  locale,
  t,
  title,
  children,
}: {
  report: Report;
  prev?: Report | null;
  screenshot: string | null;
  locale: Locale;
  t: Dictionary["report"];
  title: React.ReactNode;
  children?: React.ReactNode;
}) {
  const host = new URL(report.finalUrl).hostname.replace(/^www\./, "");
  const pending = report.perf.source === "pending";
  const diff = prev && compareReports(report, prev);
  const change = (now: number, before: number) =>
    now === before ? t.compare.same : now > before ? t.compare.up.replace("{n}", String(now - before)) : t.compare.down.replace("{n}", String(before - now));

  return (
    <header className={`grid gap-10 ${screenshot || pending ? "lg:grid-cols-[1fr_220px]" : ""}`}>
      <div>
        {title}
        <div className="sheet mt-8 grid items-center gap-8 p-6 sm:grid-cols-[auto_1fr] sm:gap-10 sm:p-8">
          <Dial
            className="mx-auto w-52 text-[1.15rem]"
            overall={report.overall}
            scores={{ ai: report.pillars.ai.score, seo: report.pillars.seo.score, a11y: report.pillars.a11y.score }}
            label={t.overall.replace("{n}", String(report.overall))}
          />
          <div>
            <p className="text-xl font-bold leading-snug sm:text-2xl">{verdict(report, locale, t)}</p>
            <dl className="mt-5 divide-y divide-border">
              {PILLARS.map((p) => {
                const score = report.pillars[p].score;
                const band = bandOf(score);
                return (
                  <div key={p} className="flex items-center gap-3 py-2.5">
                    <PillarIcon pillar={p} className="h-6 w-6 shrink-0 text-muted" />
                    <dt className="flex-1">{t.pillarNames[p]}</dt>
                    <dd className="flex flex-col items-end text-right sm:flex-row sm:items-baseline sm:gap-x-3">
                      {prev && diff && scoreComparable(diff, report, p) && <span className="text-sm text-muted">{change(score, prev.pillars[p].score)}</span>}
                      <span className={`text-sm font-medium ${BAND_TEXT[band]}`}>{t.bands[band]}</span>
                      <b className={`w-9 text-xl ${BAND_TEXT[band]}`}>{score}</b>
                    </dd>
                  </div>
                );
              })}
            </dl>
            <p className="mt-3 text-sm text-muted">{t.overallHelp}</p>
          </div>
        </div>
        {children}
      </div>
      {(screenshot || pending) && (
        <figure className="hidden self-center lg:block">
          <div className="relative mx-auto aspect-[9/17] w-[210px] overflow-hidden rounded-xl border-[6px] border-[#23262c] bg-surface-2 shadow-(--lift) [--scan:340px]">
            {screenshot ? (
              // eslint-disable-next-line @next/next/no-img-element -- a data: URL from the database, nothing to optimise
              <img src={screenshot} alt={t.shot.replace("{host}", host)} className="anim-rise h-full w-full object-cover object-top" />
            ) : (
              <>
                <span className="scan-line absolute inset-x-0 top-0 h-0.5 bg-brand shadow-[0_0_18px_6px_rgb(255_184_0/0.35)]" aria-hidden="true" />
                <p className="flex h-full items-center px-5 text-center text-sm text-muted">{t.shotPending}</p>
              </>
            )}
          </div>
        </figure>
      )}
    </header>
  );
}
