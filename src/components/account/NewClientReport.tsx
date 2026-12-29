"use client";

import { useActionState } from "react";
import { createClientReportAction, type CreateState } from "@/app/[locale]/client-actions";
import type { Locale } from "@/lib/i18n";
import type { ClientDict } from "@/lib/i18n/clients";

export function NewClientReport({ locale, t, url }: { locale: Locale; t: ClientDict["admin"]; url: string }) {
  const [state, action, pending] = useActionState<CreateState, FormData>(createClientReportAction, undefined);
  const bad = (field: string) => (state?.error === field ? { "aria-invalid": true, "aria-describedby": "new-error" } : {});
  return (
    <form action={action} noValidate className="sheet grid gap-5 p-6 sm:grid-cols-2 sm:p-8">
      <input type="hidden" name="locale" value={locale} />
      <div>
        <label htmlFor="cr-url" className="mb-1.5 block font-semibold">{t.url}</label>
        <input id="cr-url" name="url" type="text" inputMode="url" autoCapitalize="none" spellCheck={false} required defaultValue={state?.url ?? url} className="field" {...bad("url")} />
      </div>
      <div>
        <label htmlFor="cr-name" className="mb-1.5 block font-semibold">{t.name}</label>
        <input id="cr-name" name="name" type="text" required maxLength={100} placeholder={t.namePlaceholder} defaultValue={state?.name} className="field" {...bad("name")} />
      </div>
      <KindPicker t={t} value={state?.kind ?? "audit"} />
      <div>
        <label htmlFor="cr-lang" className="mb-1.5 block font-semibold">{t.language}</label>
        <select id="cr-lang" name="lang" defaultValue={locale} className="field">
          <option value="cs">Čeština</option>
          <option value="en">English</option>
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <button type="submit" disabled={pending} aria-busy={pending || undefined} className="btn btn-main">
          {pending && <span className="pulse h-2 w-2 rounded-full bg-current" aria-hidden="true" />}
          {pending ? t.creating : t.create}
        </button>
        {state && !pending && (
          <p id="new-error" role="alert" className="font-medium text-score-red">
            {t.errors[state.error]}
          </p>
        )}
      </div>
    </form>
  );
}

export function KindPicker({ t, value }: { t: ClientDict["admin"]; value: string }) {
  return (
    <fieldset className="sm:col-span-2">
      <legend className="mb-1.5 font-semibold">{t.kind}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {(["audit", "handover"] as const).map((k) => (
          <label key={k} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-field px-4 py-2 hover:bg-surface-2 has-[:checked]:border-accent has-[:checked]:bg-surface-2 has-[:checked]:font-semibold">
            <input key={value} type="radio" name="kind" value={k} defaultChecked={value === k} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
            {t.kinds[k]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
