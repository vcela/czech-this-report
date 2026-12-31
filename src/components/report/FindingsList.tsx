"use client";

import { useState } from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { PillarIcon } from "../PillarIcon";
import { track } from "../track";
import { useFlags } from "../useFlags";
import { useCopy } from "../useCopy";

/** Fully localized, serializable finding shape prepared on the server. */
export interface UiFinding {
  checkId: string;
  pillar: "ai" | "seo" | "a11y";
  priority: "critical" | "high" | "medium" | "low";
  quickWin: boolean;
  confidence: "measured" | "estimated" | "not-tested";
  roles: { id: string; label: string }[];
  title: string;
  why: string;
  fix: string;
  evidence: string[];
  wcag?: string;
  /** Repeat audit: what the prompt should say about a finding that was here last time. */
  repeat?: string;
}

/** The WordPress check has findings outside the three areas of the audit. */
export type CardFinding = Omit<UiFinding, "pillar"> & Partial<Pick<UiFinding, "pillar">>;

type Labels = Pick<Dictionary["report"], "groups" | "filters" | "finding" | "pillarNames" | "priorities" | "nothingInFilter" | "progress">;

const GROUPS = [
  { key: "first", has: ["critical", "high"] },
  { key: "then", has: ["medium"] },
  { key: "later", has: ["low"] },
] as const;

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h4 className="mb-1 font-semibold">{title}</h4>
      {children}
    </div>
  );
}

/** One finding. Also used on the home page as an example, without the tick. */
export function FindingCard({
  f,
  labels,
  tick,
  open,
  forClient,
}: {
  f: CardFinding;
  labels: Omit<Labels, "nothingInFilter" | "progress" | "filters" | "groups">;
  tick?: { on: boolean; toggle: () => void; label: string; text?: string };
  open?: boolean;
  forClient?: boolean;
}) {
  const t = labels.finding;
  const { copied, copy } = useCopy();
  const done = !!tick?.on && !forClient;
  const text = [f.title, "", `${t.why}: ${f.why}`, "", `${t.evidence}:`, ...f.evidence.map((e) => `- ${e}`), "", `${t.fix}: ${f.fix}`].join("\n");

  return (
    <div className="flex">
      {tick && !forClient && (
        <label className="no-print flex w-12 shrink-0 cursor-pointer justify-center pt-5">
          <input type="checkbox" checked={tick.on} onChange={tick.toggle} aria-label={tick.label} className="h-5 w-5 cursor-pointer accent-[var(--green)]" />
        </label>
      )}
      <details open={open} className="slide group min-w-0 flex-1" onToggle={(e) => e.currentTarget.open && !open && track("finding-open")}>
        <summary className={`flex cursor-pointer list-none items-start gap-3 py-4 pr-4 [&::-webkit-details-marker]:hidden ${tick && !forClient ? "" : "pl-5"}`}>
          <span className="min-w-0 flex-1">
            <span className={`block font-semibold leading-snug group-hover:text-accent ${done ? "text-muted line-through" : ""}`}>{f.title}</span>
            <span className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
              {f.priority === "critical" && <span className="font-semibold text-score-red">{labels.priorities.critical}</span>}
              {f.pillar && (
                <span className="inline-flex items-center gap-1.5">
                  <PillarIcon pillar={f.pillar} className="h-4 w-4" />
                  {labels.pillarNames[f.pillar]}
                </span>
              )}
              {!f.pillar && f.priority !== "critical" && labels.priorities[f.priority]}
              {f.quickWin && <span className="font-medium text-score-green">{t.quickWin}</span>}
              {f.confidence !== "measured" && <span title={t.estimatedTip}>{f.confidence === "estimated" ? t.estimated : t.notTested}</span>}
            </span>
          </span>
          <svg viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m5 7.5 5 5 5-5" />
          </svg>
        </summary>
        <div className={`max-w-3xl space-y-4 pb-6 pr-5 leading-relaxed ${tick && !forClient ? "" : "pl-5"}`}>
          <Part title={t.why}>
            <p>{f.why}</p>
          </Part>
          <Part title={t.fix}>
            <p>{f.fix}</p>
          </Part>
          {f.evidence.length > 0 && (
            <Part title={t.evidence}>
              <ul className="space-y-1.5 rounded-lg bg-surface-2 px-4 py-3 text-sm text-muted">
                {f.evidence.map((e, i) => (
                  <li key={i} className="[overflow-wrap:anywhere]">
                    {e}
                  </li>
                ))}
              </ul>
            </Part>
          )}
          <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <div>
              <dt className="inline text-muted">{t.who}: </dt>
              <dd className="inline font-medium">{f.roles.map((r) => r.label).join(", ")}</dd>
            </div>
            {f.wcag && (
              <div>
                <dt className="inline text-muted">{t.wcag}: </dt>
                <dd className="inline font-medium">{f.wcag}</dd>
              </div>
            )}
          </dl>
          {!forClient && (
            <button type="button" onClick={() => copy(text)} className="btn no-print text-sm">
              <span role="status">{copied ? t.copied : t.copy}</span>
            </button>
          )}
        </div>
      </details>
      {tick && forClient && (
        <label className="no-print m-3 flex h-fit min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-field px-3 text-sm font-semibold hover:bg-surface-2 has-[:checked]:border-transparent has-[:checked]:bg-brand has-[:checked]:text-brand-ink">
          <input type="checkbox" checked={tick.on} onChange={tick.toggle} aria-label={tick.label} className="h-4 w-4 accent-[#23262c]" />
          <span className="hidden sm:inline">{tick.text}</span>
        </label>
      )}
    </div>
  );
}

export function FindingsList({
  storageKey,
  findings,
  labels,
  client,
}: {
  storageKey: string;
  findings: UiFinding[];
  labels: Labels;
  /** Client report: ticks mean "I want this", not "done". */
  client?: { want: string; wantLabel: string };
}) {
  const [pillar, setPillar] = useState<string>("all");
  const [role, setRole] = useState("all");
  const { flags, toggle } = useFlags(storageKey);

  const roles = [...new Map(findings.flatMap((f) => f.roles).map((r) => [r.id, r.label]))];
  const byRole = findings.filter((f) => role === "all" || f.roles.some((r) => r.id === role));
  const shown = byRole.filter((f) => pillar === "all" || f.pillar === pillar);
  const doneCount = findings.filter((f) => flags[f.checkId]).length;

  return (
    <>
      {!client && (
        <div className="no-print mb-6 flex flex-wrap items-end gap-x-6 gap-y-3">
          <div role="group" aria-label={labels.filters.pillar} className="flex flex-wrap gap-1 rounded-xl bg-surface-2 p-1 shadow-[inset_0_0_0_1px_var(--border)]">
            {(["all", "ai", "seo", "a11y"] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={pillar === k}
                onClick={() => setPillar(k)}
                className="min-h-10 cursor-pointer rounded-lg px-3 text-sm font-medium text-muted transition-colors hover:text-foreground aria-pressed:bg-surface aria-pressed:font-semibold aria-pressed:text-foreground aria-pressed:shadow-sm"
              >
                {k === "all" ? labels.filters.all : labels.pillarNames[k]} <span className="font-normal text-muted">{byRole.filter((f) => k === "all" || f.pillar === k).length}</span>
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm text-muted">
            {labels.filters.role}
            <select value={role} onChange={(e) => setRole(e.target.value)} className="field w-auto! py-1!">
              <option value="all">{labels.filters.anyone}</option>
              {roles.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {doneCount > 0 && (
            <p role="status" className="ml-auto text-sm font-semibold text-score-green">
              {labels.progress.replace("{done}", String(doneCount)).replace("{n}", String(findings.length))}
            </p>
          )}
        </div>
      )}

      {shown.length === 0 && <p className="text-muted">{labels.nothingInFilter}</p>}

      <div className="space-y-10">
        {GROUPS.map((g) => {
          const items = shown.filter((f) => (g.has as readonly string[]).includes(f.priority));
          if (!items.length) return null;
          const { title, note } = labels.groups[g.key];
          return (
            <section key={g.key} aria-labelledby={`g-${g.key}`}>
              <h3 id={`g-${g.key}`} className="text-xl font-bold">
                {title} <span className="font-normal text-muted">{items.length}</span>
              </h3>
              <p className="mb-3 mt-1 text-muted">{note}</p>
              <ul className="sheet divide-y divide-border">
                {items.map((f) => (
                  <li key={f.checkId}>
                    <FindingCard
                      f={f}
                      labels={labels}
                      forClient={!!client}
                      tick={{
                        on: !!flags[f.checkId],
                        toggle: () => toggle(f.checkId),
                        label: (client?.wantLabel ?? labels.finding.markDone).replace("{title}", f.title),
                        text: client?.want,
                      }}
                    />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
