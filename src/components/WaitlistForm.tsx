"use client";

import Link from "next/link";
import { useActionState } from "react";
import { joinWaitlist, type WaitlistState } from "@/app/[locale]/waitlist-action";
import type { Locale } from "@/lib/i18n";

export function WaitlistForm({
  locale,
  t,
  plans,
  privacyLabel,
}: {
  locale: Locale;
  t: { email: string; plan: string; unsure: string; note: string; submit: string; sending: string; done: string; errors: Record<string, string>; privacy: string };
  plans: { id: string; label: string }[];
  privacyLabel: string;
}) {
  const [state, action, pending] = useActionState<WaitlistState, FormData>(joinWaitlist, undefined);
  if (state?.done)
    return (
      <p role="status" className="anim-rise text-xl font-bold text-score-green">
        {t.done}
      </p>
    );
  return (
    <form action={action} noValidate className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      <div className="hidden" aria-hidden="true">
        <label htmlFor="w-website">Website</label>
        <input id="w-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <div>
        <label htmlFor="w-email" className="mb-1.5 block font-semibold">{t.email}</label>
        <input id="w-email" name="email" type="email" autoComplete="email" required defaultValue={state?.email} aria-invalid={state?.error === "email" || undefined} aria-describedby={state?.error ? "w-error" : undefined} className="field" />
      </div>
      <fieldset>
        <legend className="mb-1.5 font-semibold">{t.plan}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {[...plans, { id: "unsure", label: t.unsure }].map((p) => (
            <label key={p.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-field px-4 hover:bg-surface-2 has-[:checked]:border-accent has-[:checked]:bg-surface-2 has-[:checked]:font-semibold">
              <input id={`w-plan-${p.id}`} type="radio" name="plan" value={p.id} key={state?.plan} defaultChecked={p.id === (state?.plan ?? "unsure")} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
              {p.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="w-note" className="mb-1.5 block font-semibold">{t.note}</label>
        <textarea id="w-note" name="note" rows={3} maxLength={2000} defaultValue={state?.note} className="field" />
      </div>
      {state?.error && (
        <p id="w-error" role="alert" className="font-medium text-score-red">{t.errors[state.error]}</p>
      )}
      <button type="submit" disabled={pending} className="btn btn-main w-full sm:w-auto">{pending ? t.sending : t.submit}</button>
      <p className="text-sm leading-relaxed text-muted">
        {t.privacy}{" "}
        <Link href={`/${locale}/privacy`} className="underline hover:text-foreground">{privacyLabel}</Link>.
      </p>
    </form>
  );
}

/** "I'm interested" next to a price: jumps to the form with that plan already picked. */
export function PickPlan({ id, label, name }: { id: string; label: string; name: string }) {
  return (
    <a href="#waitlist" aria-label={`${label}: ${name}`} className="btn" onClick={() => document.getElementById(`w-plan-${id}`)?.click()}>
      {label}
    </a>
  );
}
