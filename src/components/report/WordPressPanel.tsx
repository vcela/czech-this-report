import type { WordPressInfo } from "@/lib/audit/types";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { creatorPage } from "@/lib/site";

const FACT_SOURCE = "https://patchstack.com/whitepaper/state-of-wordpress-security-in-2026/";
const DOT = { insecure: "bg-score-red", outdated: "bg-score-orange", latest: "bg-score-green", unchecked: "bg-field", unknown: "bg-field" } as const;

/** Shown only for WordPress sites: what the page reveals, why it matters and where to go next. */
export function WordPressPanel({ wp, locale, t }: { wp: WordPressInfo; locale: Locale; t: Dictionary["report"]["wordpress"] }) {
  const state = wp.version ? (wp.versionStatus ?? "unchecked") : "unknown";
  const plugins = wp.plugins.length;
  const facts = [
    { dot: DOT[state], title: t.version[state].title.replace("{v}", wp.version ?? ""), text: t.version[state].text },
    {
      dot: plugins ? "bg-score-orange" : "bg-field",
      title: plugins ? t.pluginsTitle.replace("{n}", String(plugins)) : t.noPluginsTitle,
      text: plugins ? t.pluginsText : t.noPluginsText,
      list: wp.plugins,
    },
    { dot: "bg-score-red", title: t.factTitle, text: t.factText, source: true },
  ];
  return (
    <section aria-labelledby="h-wordpress" className="sheet mt-10 p-6 sm:p-8">
      <h2 id="h-wordpress" className="text-2xl font-bold sm:text-3xl">
        {t.title}
      </h2>
      <p className="mt-3 max-w-3xl text-lg leading-relaxed text-muted">{t.lead}</p>
      <ul className="mt-7 grid gap-x-10 gap-y-7 lg:grid-cols-3">
        {facts.map((f) => (
          <li key={f.title} className="flex min-w-0 gap-3">
            <span className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${f.dot}`} aria-hidden="true" />
            <div className="min-w-0">
              <h3 className="text-lg font-bold leading-snug">{f.title}</h3>
              {f.list && f.list.length > 0 && <p className="mt-1.5 font-mono text-sm leading-relaxed [overflow-wrap:anywhere]">{f.list.join(", ")}</p>}
              <p className="mt-1.5 leading-relaxed text-muted">{f.text}</p>
              {f.source && (
                <a href={FACT_SOURCE} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-block text-sm underline underline-offset-4 hover:no-underline">
                  {t.source}
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="no-print mt-8 flex flex-wrap gap-2">
        <a href={creatorPage("wordpress", locale)} className="btn btn-main">
          {t.cta}
        </a>
        <a href="#hire" className="btn">
          {t.ask}
        </a>
      </div>
      <p className="mt-5 max-w-3xl text-sm leading-relaxed text-muted">{t.limits}</p>
    </section>
  );
}
