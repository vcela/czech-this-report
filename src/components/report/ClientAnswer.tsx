"use client";

import { useActionState } from "react";
import { answerAction, type AnswerState } from "@/app/[locale]/client-actions";
import type { Locale } from "@/lib/i18n";
import type { ClientDict } from "@/lib/i18n/clients";
import { plural } from "@/lib/i18n/dictionaries";
import { useFlags } from "../useFlags";

/** The end of a client report: what they ticked above, a message, or a plain thank you. */
export function ClientAnswer({
  token,
  storageKey,
  findings,
  locale,
  t,
}: {
  token: string;
  storageKey: string;
  findings: { id: string; title: string }[];
  locale: Locale;
  t: Pick<ClientDict, "bar" | "barButton" | "answerTitle" | "answerText" | "chosen" | "chosenNone" | "message" | "send" | "thanks" | "sending" | "sent" | "errors">;
}) {
  const { flags } = useFlags(storageKey);
  const [state, action, pending] = useActionState<AnswerState, FormData>(answerAction, undefined);
  const picked = findings.filter((f) => flags[f.id]);

  return (
    <>
      {/* Before the form, so it stops sticking once the form is on screen. */}
      {picked.length > 0 && !state?.sent && (
        <div className="no-print pointer-events-none sticky bottom-4 z-30 mt-6 flex justify-center">
          <p role="status" className="dark-panel anim-rise pointer-events-auto flex items-center gap-3 whitespace-nowrap rounded-xl text-sm sm:gap-4 sm:text-base bg-[#23262c] py-2 pl-4 pr-2 font-semibold text-[#eff2f6] shadow-(--lift)">
            {plural(locale, t.bar, picked.length)}
            <a href="#answer" className="btn btn-main">
              {t.barButton}
            </a>
          </p>
        </div>
      )}
      <section id="answer" aria-labelledby="h-answer" className="sheet no-print mt-20 p-6 sm:p-10">
        <h2 id="h-answer" className="text-2xl font-bold sm:text-3xl">
          {t.answerTitle}
        </h2>
        {state?.sent ? (
          <p role="status" className="anim-rise mt-4 max-w-2xl text-lg font-semibold text-score-green">
            {t.sent[state.sent]}
          </p>
        ) : (
          <form action={action} className="mt-3 max-w-2xl">
            <input type="hidden" name="token" value={token} />
            <p className="leading-relaxed text-muted">{t.answerText}</p>
            <div aria-live="polite" className="mt-6">
              {picked.length ? (
                <>
                  <h3 className="font-bold">{t.chosen}</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {picked.map((f) => (
                      <li key={f.id}>
                        {f.title}
                        <input type="hidden" name="check" value={f.id} />
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                findings.length > 0 && <p>{t.chosenNone}</p>
              )}
            </div>
            <label htmlFor="answer-message" className="mb-2 mt-6 block font-semibold">
              {t.message}
            </label>
            <textarea id="answer-message" name="message" rows={4} maxLength={4000} defaultValue={state?.message} className="field" />
            {state?.error && (
              <p role="alert" className="mt-3 font-medium text-score-red">
                {t.errors[state.error]}
              </p>
            )}
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="submit" name="answer" value="wants" disabled={pending} className="btn btn-main">
                {pending ? t.sending : t.send}
              </button>
              <button type="submit" name="answer" value="thanks" disabled={pending} className="btn">
                {t.thanks}
              </button>
            </div>
          </form>
        )}
      </section>
    </>
  );
}
