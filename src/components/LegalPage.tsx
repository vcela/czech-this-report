export interface LegalContent {
  intro: string;
  sections: { h: string; body: string[] }[];
}

/** Shared layout of the privacy policy and the terms. */
export function LegalPage({ title, updatedLabel, updated, content }: { title: string; updatedLabel: string; updated: string; content: LegalContent }) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl sm:text-4xl font-bold">{title}</h1>
      <p className="text-muted mt-3 text-lg leading-relaxed">{content.intro}</p>
      <p className="mt-4 text-sm text-muted">
        {updatedLabel} <time dateTime={updated}>{updated}</time>
      </p>
      <div className="mt-10 space-y-10">
        {content.sections.map((s) => (
          <section key={s.h}>
            <h2 className="text-xl font-bold mb-3">{s.h}</h2>
            {s.body.map((par, i) => (
              <p key={i} className="text-muted leading-relaxed mb-3">
                {par}
              </p>
            ))}
          </section>
        ))}
      </div>
    </article>
  );
}
