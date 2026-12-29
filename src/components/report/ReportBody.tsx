import { CATALOG } from "@/lib/audit/catalog";
import { MANUAL_CHECKLIST } from "@/lib/audit/checks/a11y";
import type { Report } from "@/lib/audit/types";
import type { Locale } from "@/lib/i18n";
import { plural, type Dictionary } from "@/lib/i18n/dictionaries";
import { AiSelfTest } from "./AiSelfTest";
import { PILLARS } from "./Dial";
import { FindingsList, type UiFinding } from "./FindingsList";
import { Speed } from "./Speed";

const Chevron = () => (
  <svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m5 7.5 5 5 5-5" />
  </svg>
);

function Fold({ title, side, children }: { title: string; side?: string; children: React.ReactNode }) {
  return (
    <details className="slide group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-3 [&::-webkit-details-marker]:hidden">
        <span className="flex-1 font-semibold group-hover:text-accent">{title}</span>
        {side && <span className="hidden whitespace-nowrap text-sm text-muted sm:inline">{side}</span>}
        <Chevron />
      </summary>
      <div className="max-w-3xl px-5 pb-5 leading-relaxed">{children}</div>
    </details>
  );
}

const CONF_TEXT = { "below-a": "text-score-red", a: "text-score-orange", aa: "text-score-green", unknown: "text-muted" } as const;

/** Everything below the header; shared by the public report and the client version. */
export function ReportBody({
  report,
  findings,
  locale,
  t,
  client,
  afterFindings,
}: {
  report: Report;
  findings: UiFinding[];
  locale: Locale;
  t: Dictionary["report"];
  client?: { storageKey: string; want: string; wantLabel: string; note: string };
  afterFindings?: React.ReactNode;
}) {
  const host = new URL(report.finalUrl).hostname;
  const passed = report.passed.filter((p) => CATALOG[p.checkId]);
  const sections = (["findings", "speed", "a11y", "ai", "passed"] as const).filter((s) => !(client && s === "ai"));
  const h2 = "text-2xl font-bold sm:text-3xl";

  return (
    <>
      <nav aria-label={t.sectionsLabel} className="no-print sticky top-16 z-30 -mx-4 mt-10 overflow-x-auto [scrollbar-width:none] border-b border-border bg-background px-4 sm:mx-0 sm:px-0">
        <ul className="flex gap-1">
          {sections.map((s) => (
            <li key={s}>
              <a href={`#${s}`} className="flex min-h-12 items-center whitespace-nowrap px-3 font-medium text-muted hover:text-foreground">
                {t.sections[s]}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-12 space-y-20">
        <section id="findings" aria-labelledby="h-findings">
          <h2 id="h-findings" className={h2}>
            {t.sections.findings}
          </h2>
          {client && <p className="mt-2 max-w-2xl text-lg text-muted">{client.note}</p>}
          {report.jsRendered && <p className="mt-3 max-w-2xl font-medium text-score-orange">{t.jsNote}</p>}
          <div className="mt-6">
            {findings.length ? (
              <FindingsList
                storageKey={client?.storageKey ?? `ctr-resolved-${report.id}`}
                findings={findings}
                client={client && { want: client.want, wantLabel: client.wantLabel }}
                labels={{ groups: t.groups, filters: t.filters, finding: t.finding, pillarNames: t.pillarNames, priorities: t.priorities, nothingInFilter: t.nothingInFilter, progress: t.progress }}
              />
            ) : (
              <p className="text-lg">{t.verdict.clean}</p>
            )}
          </div>
          {afterFindings && <div className="mt-10">{afterFindings}</div>}
        </section>

        <section id="speed" aria-labelledby="h-speed">
          <h2 id="h-speed" className={`${h2} mb-6`}>
            {t.perf.title}
          </h2>
          <Speed perf={report.perf} locale={locale} t={t.perf} />
        </section>

        <section id="a11y" aria-labelledby="h-a11y">
          <h2 id="h-a11y" className={h2}>
            {t.conformance.title}
          </h2>
          <p className={`mt-3 text-xl font-semibold ${CONF_TEXT[report.a11y.conformance]}`}>{t.conformance[report.a11y.conformance]}</p>
          <p className="mt-3 max-w-3xl leading-relaxed text-muted">
            {t.conformance.note} {report.perf.source !== "pending" && (report.a11y.browserChecked ? t.conformance.browser : t.conformance.noBrowser)}
          </p>
          <p className="mt-3 max-w-3xl leading-relaxed text-muted">{t.conformance.legal}</p>
          <h3 className="mt-8 text-xl font-bold">{t.manualTitle}</h3>
          <p className="mb-4 mt-1 text-muted">{t.manualNote}</p>
          <div className="sheet divide-y divide-border">
            {MANUAL_CHECKLIST.filter((m) => !(report.a11y.browserChecked && (m.id === "contrast" || m.id === "target-size"))).map((m) => (
              <Fold key={m.id} title={m[locale].title} side={`WCAG ${m.wcag}`}>
                {m[locale].how}
              </Fold>
            ))}
          </div>
        </section>

        {!client && (
          <section id="ai" aria-labelledby="h-ai">
            <h2 id="h-ai" className={h2}>
              {t.aiNote.title}
            </h2>
            <p className="mt-3 max-w-3xl leading-relaxed text-muted">
              {t.aiNote.text}{" "}
              <a href="#hire" className="font-medium text-accent underline underline-offset-4 hover:no-underline">
                {t.aiNote.cta}
              </a>
              .
            </p>
            <AiSelfTest labels={t.aiNote.selfTest} host={host} />
          </section>
        )}

        <section id="passed" aria-labelledby="h-passed">
          <h2 id="h-passed" className={h2}>
            {t.passedTitle}
          </h2>
          <p className="mb-5 mt-2 text-muted">{plural(locale, t.passedCount, passed.length)}</p>
          <div className="sheet divide-y divide-border">
            {PILLARS.map((p) => {
              const items = passed.filter((x) => x.pillar === p);
              if (!items.length) return null;
              return (
                <Fold key={p} title={t.pillarNames[p]} side={String(items.length)}>
                  <ul className="space-y-2">
                    {items.map((x) => (
                      <li key={x.checkId} className="flex gap-3">
                        <svg viewBox="0 0 16 16" className="mt-1.5 h-4 w-4 shrink-0 text-score-green" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="m3 8.5 3.2 3.2L13 5" />
                        </svg>
                        {CATALOG[x.checkId].passTitle[locale]}
                      </li>
                    ))}
                  </ul>
                </Fold>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
