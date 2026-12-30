import { getDb } from "./db";

/**
 * Usage of the tool itself, for the owner. Only what happened is stored: no
 * address, no visitor id, no audited URL. Visits come from the tool's own
 * tracking snippet, like for any other site.
 */
export const CLIENT_EVENTS = ["report-view", "prompt-copy", "link-copy", "print", "finding-open", "monitoring-view", "wordpress-view"] as const;
export type UseKind = (typeof CLIENT_EVENTS)[number] | "audit" | "audit-failed" | "lead" | "wp-check" | "waitlist" | "client-view" | "client-feedback";

export function logUse(kind: UseKind, detail = "", ms: number | null = null): void {
  try {
    const now = new Date();
    getDb()
      .prepare("INSERT INTO tool_events (ts, day, kind, detail, ms) VALUES (?, ?, ?, ?, ?)")
      .run(now.getTime(), now.toISOString().slice(0, 10), kind, detail.slice(0, 60), ms === null ? null : Math.round(ms));
  } catch (e) {
    console.error("Usage event not stored", e); // statistics must never break the tool
  }
}

export interface UsageStats {
  totals: Record<UseKind, number>;
  previous: Record<UseKind, number>;
  bySource: { source: string; n: number }[];
  failures: { reason: string; n: number }[];
  daily: { day: string; ok: number; failed: number }[];
  medianMs: number | null;
  slowMs: number | null;
}

export function usageStats(days: number): UsageStats {
  const db = getDb();
  const now = Date.now();
  const from = now - days * 86_400_000;
  const count = (a: number, b: number) =>
    Object.fromEntries(
      (db.prepare("SELECT kind, COUNT(*) n FROM tool_events WHERE ts >= ? AND ts < ? GROUP BY kind").all(a, b) as { kind: string; n: number }[]).map(
        (r) => [r.kind, r.n]
      )
    ) as UsageStats["totals"];
  const byDay = new Map(
    (
      db
        .prepare("SELECT day, SUM(kind = 'audit') ok, SUM(kind = 'audit-failed') failed FROM tool_events WHERE ts >= ? AND kind IN ('audit','audit-failed') GROUP BY day")
        .all(from) as { day: string; ok: number; failed: number }[]
    ).map((r) => [r.day, r])
  );
  const daily = Array.from({ length: days }, (_, i) => {
    const day = new Date(now - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return byDay.get(day) ?? { day, ok: 0, failed: 0 };
  });
  const ms = (db.prepare("SELECT ms FROM tool_events WHERE ts >= ? AND kind = 'audit' AND ms IS NOT NULL ORDER BY ms").all(from) as { ms: number }[]).map((r) => r.ms);
  const at = (q: number) => (ms.length ? ms[Math.min(ms.length - 1, Math.floor(ms.length * q))] : null);
  const group = (kind: string) =>
    db.prepare("SELECT detail d, COUNT(*) n FROM tool_events WHERE ts >= ? AND kind = ? GROUP BY detail ORDER BY n DESC").all(from, kind) as { d: string; n: number }[];
  return {
    totals: count(from, now + 1),
    previous: count(from - days * 86_400_000, from),
    bySource: group("audit").map((r) => ({ source: r.d, n: r.n })),
    failures: group("audit-failed").map((r) => ({ reason: r.d, n: r.n })),
    daily,
    medianMs: at(0.5),
    slowMs: at(0.95),
  };
}
