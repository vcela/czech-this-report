"use client";

import { useId, useState } from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { CopyButton } from "../account/CopyButton";

/** The ready-made prompt built from every finding; the text comes finished from buildFixPrompt(). */
export function FixPrompt({ prompt, labels }: { prompt: string; labels: Dictionary["report"]["fixPrompt"] }) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="no-print rounded-xl bg-[#23262c] p-6 text-[#eff2f6] sm:p-8 dark-panel">
      <div className="flex flex-wrap items-center gap-x-10 gap-y-5">
        <div className="min-w-64 flex-1">
          <h2 id={titleId} className="text-2xl font-bold">
            {labels.title}
          </h2>
          <p className="mt-2 max-w-2xl leading-relaxed text-[#c3cad4]">{labels.intro}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={prompt} label={labels.copy} copied={labels.copied} main event="prompt-copy" />
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="min-h-11 cursor-pointer rounded-lg border border-[#808a99] px-4 font-semibold hover:bg-white/10"
          >
            {open ? labels.hide : labels.show}
          </button>
        </div>
      </div>
      {open && (
        <>
          <pre tabIndex={0} aria-label={labels.title} className="mt-6 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-black/25 p-4 text-sm leading-relaxed [overflow-wrap:anywhere]">
            {prompt}
          </pre>
          <p className="mt-3 text-sm text-[#c3cad4]">{labels.hint}</p>
        </>
      )}
    </section>
  );
}
