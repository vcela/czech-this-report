"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/dictionaries";

export type AuditLabels = Dictionary["home"];

/** Starts an audit and follows its real progress: /api/audit sends one JSON line per step. */
export function useAudit(locale: Locale, t: AuditLabels) {
  const router = useRouter();
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function start(url: string, prevId?: string) {
    if (step) return;
    setError(null);
    setStep("page");
    const errors: Record<string, string> = {
      "invalid-url": t.errorInvalid,
      unreachable: t.errorUnreachable,
      "site-error": t.errorSiteError,
      blocked: t.errorBlocked,
      "not-html": t.errorNotHtml,
      "rate-limit": t.errorRateLimit,
      busy: t.errorBusy,
    };
    let code = "";
    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url, prevId }),
      });
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
      let rest = "";
      for (;;) {
        const { value, done } = await reader.read();
        rest += value ?? (done ? "\n" : "");
        const lines = rest.split("\n");
        rest = lines.pop()!;
        for (const line of lines.filter(Boolean)) {
          const msg = JSON.parse(line) as { step?: string; id?: string; error?: string };
          if (msg.step) setStep(msg.step);
          if (msg.error) code = msg.error;
          if (msg.id) {
            setStep("done"); // stays on until the report opens
            router.push(`/${locale}/report/${msg.id}`);
            return;
          }
        }
        if (done) break;
      }
    } catch {
      /* connection lost or an unexpected answer: the generic message below */
    }
    setError(errors[code] ?? t.errorGeneric);
    setStep(null);
  }

  return { start, step, error };
}
