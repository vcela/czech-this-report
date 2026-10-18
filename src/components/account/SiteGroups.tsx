"use client";

import { useState, useTransition } from "react";
import type { Locale } from "@/lib/i18n";
import { createGroupAction, deleteGroupAction, moveSiteAction, renameGroupAction } from "@/app/[locale]/account-actions";
import { SubmitButton } from "./Forms";

type Labels = {
  unassigned: string;
  hint: string;
  dropHere: string;
  move: string;
  newLabel: string;
  newPlaceholder: string;
  add: string;
  edit: string;
  rename: string;
  remove: string;
  removeNote: string;
};

export interface GroupItem {
  id: string;
  host: string;
  groupId: number | null;
  /** The server-rendered ranking row. */
  node: React.ReactNode;
}

const field =
  "rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-accent";

/**
 * Ranking rows split into the user's groups. Drag and drop moves a site; the
 * select on each row does the same for keyboard and touch users.
 */
export function SiteGroups({
  locale,
  groups,
  items,
  labels,
}: {
  locale: Locale;
  groups: { id: number; name: string }[];
  items: GroupItem[];
  labels: Labels;
}) {
  // Local moves win until the server re-render catches up; they then match anyway.
  const [moved, setMoved] = useState<Record<string, number | null>>({});
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<number | null | undefined>(undefined);
  const [, startTransition] = useTransition();
  const known = new Set(groups.map((g) => g.id));
  const groupOf = (it: GroupItem) => {
    const g = it.id in moved ? moved[it.id] : it.groupId;
    return g !== null && known.has(g) ? g : null;
  };

  const move = (siteId: string, groupId: number | null) => {
    setMoved((m) => ({ ...m, [siteId]: groupId }));
    startTransition(() => moveSiteAction(locale, siteId, groupId));
  };

  const sections = [{ id: null as number | null, name: labels.unassigned }, ...groups];

  return (
    <div className="space-y-6">
      {groups.length > 0 && <p className="text-sm text-muted">{labels.hint}</p>}
      {sections.map((g) => {
        const list = items.filter((it) => groupOf(it) === g.id);
        // Unassigned only shows when it holds something, or as a drop target mid-drag.
        if (g.id === null && !list.length && !dragging) return null;
        const hl = dragging && over === g.id;
        return (
          <section
            key={g.id ?? "none"}
            aria-label={g.name}
            onDragOver={(e) => {
              if (!dragging) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setOver(g.id);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragging) move(dragging, g.id);
              setDragging(null);
              setOver(undefined);
            }}
            className={`rounded-2xl border-2 border-dashed p-3 transition-colors ${
              hl ? "border-accent bg-accent/5" : groups.length ? "border-border" : "border-transparent p-0"
            }`}
          >
            {groups.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 mb-3 px-1">
                <h3 className="font-semibold">
                  {g.name} <span className="text-muted font-normal">({list.length})</span>
                </h3>
                {g.id !== null && (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-muted hover:text-foreground">{labels.edit}</summary>
                    <div className="flex flex-wrap items-end gap-3 mt-2">
                      <form action={renameGroupAction} className="flex gap-2">
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="groupId" value={g.id} />
                        <input name="name" defaultValue={g.name} required maxLength={60} aria-label={labels.rename} className={field} />
                        <SubmitButton variant="secondary">{labels.rename}</SubmitButton>
                      </form>
                      <form action={deleteGroupAction} className="flex items-center gap-2">
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="groupId" value={g.id} />
                        <SubmitButton variant="danger">{labels.remove}</SubmitButton>
                        <span className="text-xs text-muted">{labels.removeNote}</span>
                      </form>
                    </div>
                  </details>
                )}
              </div>
            )}
            {list.length === 0 ? (
              <p className="text-sm text-muted px-1 py-4">{labels.dropHere}</p>
            ) : (
              <ol className="space-y-2">
                {list.map((it) => (
                  <li
                    key={it.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      setDragging(it.id);
                    }}
                    onDragEnd={() => {
                      setDragging(null);
                      setOver(undefined);
                    }}
                    className={`flex items-center gap-2 cursor-grab active:cursor-grabbing ${dragging === it.id ? "opacity-50" : ""}`}
                  >
                    <span className="text-muted select-none" aria-hidden="true">⠿</span>
                    <div className="flex-1 min-w-0">{it.node}</div>
                    {groups.length > 0 && (
                      <select
                        value={groupOf(it) ?? ""}
                        onChange={(e) => move(it.id, e.target.value ? Number(e.target.value) : null)}
                        aria-label={labels.move.replace("{site}", it.host)}
                        className="w-28 shrink-0 rounded-md border border-border bg-surface px-1.5 py-1 text-xs text-muted"
                      >
                        {sections.map((s) => (
                          <option key={s.id ?? "none"} value={s.id ?? ""}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}

      <form action={createGroupAction} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="locale" value={locale} />
        <label className="text-sm text-muted">
          <span className="block mb-1">{labels.newLabel}</span>
          <input name="name" required maxLength={60} placeholder={labels.newPlaceholder} className={field} />
        </label>
        <SubmitButton variant="secondary">{labels.add}</SubmitButton>
      </form>
    </div>
  );
}
