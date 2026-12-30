"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { WordpressDict } from "@/lib/i18n/wordpress";
import type { WpResult } from "@/lib/wpCheck";
import { FindingCard } from "./report/FindingsList";
import { FixPrompt } from "./report/FixPrompt";

type ReportLabels = Pick<Dictionary["report"], "finding" | "pillarNames" | "priorities" | "fixPrompt">;

const RISK = {
  high: "text-score-red",
  raised: "text-score-orange",
  low: "text-score-green",
  unknown: "text-foreground",
} as const;

/** The form and the result of the WordPress check. With `url` (inside a report) there is nothing to type. */
export function WpCheck({ locale, t, r, url: fixed, aside }: { locale: Locale; t: WordpressDict["check"]; r: ReportLabels; url?: string; aside?: React.ReactNode }) {
  const [url, setUrl] = useState(fixed ?? "");
  const [mine, setMine] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WpResult | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  async function run() {
    if (busy) return;
    if (!mine) return setError("consent");
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/wp-check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url, mine, locale }),
      });
      const data = await res.json();
      if (res.ok) {
        setResult(data as WpResult);
        // Takes both the eye and a screen reader to the answer.
        requestAnimationFrame(() => heading.current?.focus());
      } else setError(String(data.error));
    } catch {
      setError("generic");
    }
    setBusy(false);
  }

  /** Hands the findings over to the contact form below, unless the visitor has already written there. */
  function askForHelp(x: WpResult) {
    const box = document.getElementById("hire-message");
    if (!(box instanceof HTMLTextAreaElement) || box.value !== box.defaultValue) return;
    const lines = x.findings.map((f) => `- ${f.title}`);
    box.value = [(lines.length ? t.helpMessage : t.helpClean).replace("{host}", x.host), ...lines].join("\n");
  }

  const h3 = "text-xl font-bold";
  const form = (
    <form
      noValidate
      className="no-print max-w-xl"
      onSubmit={(e) => {
        e.preventDefault();
        void run();
      }}
    >
      {!fixed && (
        <>
          <label htmlFor="wp-url" className="mb-2 block font-semibold">
            {t.urlLabel}
          </label>
          <input
            id="wp-url"
            name="url"
            type="text"
            inputMode="url"
            autoComplete="url"
            autoCapitalize="none"
            spellCheck={false}
            required
            placeholder={t.placeholder}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            readOnly={busy}
            aria-describedby={error ? "wp-error" : undefined}
            aria-invalid={error === "invalid-url" ? true : undefined}
            className="field min-h-14! text-lg"
          />
        </>
      )}
      <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={mine}
          onChange={(e) => setMine(e.target.checked)}
          aria-describedby={error === "consent" ? "wp-error" : undefined}
          className="h-5 w-5 shrink-0 cursor-pointer accent-[var(--accent)]"
        />
        {t.mine}
      </label>
      <button type="submit" disabled={busy} className="btn btn-main mt-3 min-h-14! px-7! text-lg">
        {busy ? t.running : result ? t.again : t.submit}
      </button>
      <div role="status">{busy && <p className="mt-3 flex items-center gap-3"><span className="pulse h-2 w-2 shrink-0 rounded-full bg-brand" aria-hidden="true" />{t.runningNote}</p>}</div>
      {error && (
        <p id="wp-error" role="alert" className="mt-3 font-medium text-score-red">
          {t.errors[error] ?? t.errors.generic}{" "}
          {error === "not-wordpress" && (
            <Link href={`/${locale}`} className="underline underline-offset-4 hover:no-underline">
              {t.generalAudit}
            </Link>
          )}
        </p>
      )}
      <p className="mt-4 text-sm leading-relaxed text-muted">{t.note}</p>
    </form>
  );

  return (
    <>
      {aside ? (
        <div className="grid items-start gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          {form}
          <div className={`relative mx-auto w-full max-w-md ${busy ? "tuk-peck" : ""}`}>{aside}</div>
        </div>
      ) : (
        form
      )}

      {result && (
        <section aria-labelledby="wp-result" className="mt-14 space-y-12">
          <div className="sheet grid gap-8 p-6 sm:p-10 lg:grid-cols-[1.3fr_1fr] lg:gap-14">
            <div>
              <h2 id="wp-result" ref={heading} tabIndex={-1} className="font-semibold text-muted outline-none [overflow-wrap:anywhere]">
                {t.resultFor.replace("{host}", result.host)}
              </h2>
              <p className={`mt-2 text-3xl font-bold tracking-tight sm:text-4xl ${RISK[result.risk]}`}>{t.risk[result.risk].title}</p>
              <p className="mt-4 max-w-xl text-lg leading-relaxed">{t.risk[result.risk].text}</p>
              <div className="no-print mt-6 flex flex-wrap gap-2">
                <a href="#hire" onClick={() => askForHelp(result)} className="btn">
                  {t.help}
                </a>
                <button type="button" onClick={() => window.print()} className="btn">
                  {t.save}
                </button>
              </div>
            </div>
            <div>
              <dl className="divide-y divide-border border-y border-border">
                <div className="flex items-baseline justify-between gap-6 py-4">
                  <dt>{t.flaws}</dt>
                  <dd className="text-3xl font-bold">{result.flaws}</dd>
                </div>
                {result.flaws > 0 && (
                  <div className="flex items-baseline justify-between gap-6 py-4">
                    <dt>{t.epss}</dt>
                    <dd className="shrink-0 text-xl font-bold">{result.epss ?? t.epssNone}</dd>
                  </div>
                )}
              </dl>
              <p className="mt-4 text-sm leading-relaxed text-muted">{t.epssHelp}</p>
            </div>
          </div>

          <div>
            <h3 className={h3}>{t.findings}</h3>
            {result.findings.length ? (
              <ul className="sheet mt-4 divide-y divide-border">
                {result.findings.map((f, i) => (
                  <li key={f.checkId}>
                    <FindingCard f={f} labels={r} open={i === 0} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-lg">{t.nothing}</p>
            )}
          </div>

          <FixPrompt prompt={result.prompt} labels={r.fixPrompt} />

          <div className="grid gap-12 lg:grid-cols-2">
            {result.passed.length > 0 && (
              <div>
                <h3 className={h3}>{t.passed}</h3>
                <ul className="mt-4 space-y-2.5">
                  {result.passed.map((x) => (
                    <li key={x} className="flex gap-3">
                      <svg viewBox="0 0 16 16" className="mt-1 h-4 w-4 shrink-0 text-score-green" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m3 8.5 3.2 3.2L13 5" />
                      </svg>
                      <span className="min-w-0">{x}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {result.gaps.length > 0 && (
              <div>
                <h3 className={h3}>{t.gaps}</h3>
                <ul className="mt-4 list-disc space-y-2.5 pl-5 text-muted">
                  {result.gaps.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {result.inventory.length > 0 && (
            <details className="slide">
              <summary className="min-h-11 cursor-pointer py-2 font-semibold">
                {t.inventory} ({result.inventory.length})
              </summary>
              <table className="mt-2 w-full max-w-3xl">
                <thead className="text-left text-sm text-muted">
                  <tr>
                    <th scope="col" className="py-2 pr-4 font-medium">{t.name}</th>
                    <th scope="col" className="py-2 pr-4 font-medium">{t.version}</th>
                    <th scope="col" className="py-2 font-medium">{t.state}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border border-t border-border">
                  {result.inventory.map((i, k) => (
                    <tr key={k}>
                      <th scope="row" className="wrap-anywhere py-2.5 pr-4 text-left font-medium">{i.name}</th>
                      <td className="py-2.5 pr-4">{i.version ?? <span className="text-muted">{t.unknownVersion}</span>}</td>
                      <td className="py-2.5 text-muted">{i.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          )}
        </section>
      )}
    </>
  );
}
