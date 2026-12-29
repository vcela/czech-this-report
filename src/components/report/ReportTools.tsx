"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { track } from "../track";
import { useAudit } from "../useAudit";
import { useCopy } from "../useCopy";

export function ReportTools({ locale, dict, rescan }: { locale: Locale; dict: Pick<Dictionary, "home"> & { share: Dictionary["report"]["share"] }; rescan?: { url: string; prevId: string } }) {
  const { copied, copy } = useCopy();
  const { start, step, error } = useAudit(locale, dict.home);
  const t = dict.share;
  return (
    <div className="no-print">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn"
          onClick={() => {
            void copy(window.location.href.split("#")[0]);
            track("link-copy");
          }}
        >
          <span role="status">{copied ? t.copied : t.copy}</span>
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            track("print");
            window.print();
          }}
        >
          {t.pdf}
        </button>
        {rescan && (
          <button type="button" className="btn" disabled={!!step} onClick={() => void start(rescan.url, rescan.prevId)}>
            {step ? t.rescanning : t.rescan}
          </button>
        )}
      </div>
      {step && (
        <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted">
          <span className="pulse h-2 w-2 rounded-full bg-brand" aria-hidden="true" />
          {dict.home.steps[step]}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-score-red">
          {error}
        </p>
      )}
    </div>
  );
}

/** Counts one view, unless the owner is looking. */
export function CountView({ event }: { event: Parameters<typeof track>[0] }) {
  useEffect(() => track(event), [event]);
  return null;
}

/** While PageSpeed is still running, asks for the result and then redraws the page from the server. */
export function PendingRefresh({ id }: { id: string }) {
  const router = useRouter();
  useEffect(() => {
    const until = Date.now() + 3 * 60_000;
    const timer = setInterval(async () => {
      try {
        const { pending } = (await (await fetch(`/api/report-status/${id}`)).json()) as { pending: boolean };
        if (pending && Date.now() < until) return;
      } catch {
        if (Date.now() < until) return;
      }
      clearInterval(timer);
      router.refresh();
    }, 3000);
    return () => clearInterval(timer);
  }, [id, router]);
  return null;
}
