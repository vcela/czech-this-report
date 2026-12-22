import { getDb, memo } from "./db";
import { sendMail } from "./mail";
import { SITE_URL } from "./site";
import { assertPublicHost } from "./audit/fetcher";
import { safeFetch } from "./audit/safeFetch";
import type { Site } from "./sites";

export const UPTIME_INTERVAL_MS = 5 * 60_000;
/** One lost request is a blip, not an outage: alert after this many failed checks in a row. */
export const FAILS_TO_ALERT = 2;

export type UpState = "up" | "down" | null;

/** Pure transition, so the alert rules are testable without network or DB. */
export function nextState(state: UpState, fails: number, ok: boolean): { state: UpState; fails: number; alert: "down" | "up" | null } {
  if (ok) return { state: "up", fails: 0, alert: state === "down" ? "up" : null };
  const f = fails + 1;
  if (f >= FAILS_TO_ALERT && state !== "down") return { state: "down", fails: f, alert: "down" };
  return { state, fails: f, alert: null };
}

/** ms = time until the response headers arrived (what a visitor waits before anything happens). */
export async function probe(url: string): Promise<{ ok: boolean; detail: string; ms: number | null }> {
  const t0 = Date.now();
  try {
    assertPublicHost(url);
    const res = await safeFetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(20_000),
      headers: { "user-agent": `CzechThisReport-Uptime/1.0 (+${SITE_URL})` },
    });
    const ms = Date.now() - t0;
    await res.body?.cancel();
    // 401/403/429: the server is up, it just doesn't like robots.
    const ok = res.status < 400 || [401, 403, 429].includes(res.status);
    return { ok, detail: `HTTP ${res.status}`, ms };
  } catch (e) {
    const err = e as Error & { cause?: { code?: string } };
    if (err.name === "TimeoutError") return { ok: false, detail: "timeout (20 s)", ms: null };
    return { ok: false, detail: err.cause?.code ?? err.message, ms: null };
  }
}

const fmtDuration = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

async function alert(site: Site, kind: "down" | "up", detail: string, downSince: number | null) {
  const user = getDb().prepare("SELECT email FROM users WHERE id = ?").get(site.user_id) as { email: string } | undefined;
  if (!user) return;
  const link = `${SITE_URL}/cs/dashboard/${site.id}`;
  // ponytail: no per-user locale stored yet, so both languages in one e-mail.
  const mail =
    kind === "down"
      ? {
          subject: `🔴 ${site.host} je nedostupný / is down`,
          text: [
            `Web ${site.url} neodpovídá (${detail}). Ozveme se znovu, až zase naběhne.`,
            ``,
            `${site.url} is not responding (${detail}). We'll e-mail you again once it's back.`,
            ``,
            link,
          ].join("\n"),
        }
      : {
          subject: `🟢 ${site.host} zase běží / is back up`,
          text: [
            `Web ${site.url} zase odpovídá.${downSince ? ` Výpadek trval asi ${fmtDuration(Date.now() - downSince)}.` : ""}`,
            ``,
            `${site.url} is responding again.${downSince ? ` Downtime was about ${fmtDuration(Date.now() - downSince)}.` : ""}`,
            ``,
            link,
          ].join("\n"),
        };
  await sendMail(user.email, mail.subject, mail.text);
}

export async function checkSite(site: Site): Promise<void> {
  const { ok, detail, ms } = await probe(site.url);
  const n = nextState(site.up_state, site.up_fails, ok);
  const now = Date.now();
  const db = getDb();
  db.prepare("INSERT INTO uptime_checks (site_id, at, ok, ms, detail) VALUES (?, ?, ?, ?, ?)").run(site.id, now, ok ? 1 : 0, ms, detail);
  let changedAt = n.state !== site.up_state ? now : site.up_changed_at;
  if (n.alert === "down") {
    // The outage began at the first failed check of this run, not at the one that confirmed it.
    const first = db
      .prepare(
        `SELECT MIN(at) AS t FROM uptime_checks WHERE site_id = ? AND ok = 0
           AND at > COALESCE((SELECT MAX(at) FROM uptime_checks WHERE site_id = ? AND ok = 1), 0)`
      )
      .get(site.id, site.id) as { t: number | null };
    changedAt = first.t ?? now;
    db.prepare("INSERT INTO uptime_incidents (site_id, started_at, detail) VALUES (?, ?, ?)").run(site.id, changedAt, detail);
  } else if (n.alert === "up") {
    db.prepare("UPDATE uptime_incidents SET ended_at = ? WHERE site_id = ? AND ended_at IS NULL").run(now, site.id);
  }
  db.prepare(
    "UPDATE sites SET up_state = ?, up_fails = ?, up_checked_at = ?, up_detail = ?, up_changed_at = ? WHERE id = ?"
  ).run(n.state, n.fails, now, detail, changedAt, site.id);
  if (n.alert) await alert(site, n.alert, detail, n.alert === "up" ? site.up_changed_at : null);
}

/** How long check history is kept (and the longest window the Uptime tab shows). */
export const HISTORY_DAYS = 90;

/**
 * ponytail: all monitored sites checked in parallel each tick. Fine for tens
 * of sites; batch with a concurrency limit if this ever runs for hundreds.
 */
export async function checkAll(): Promise<void> {
  const db = getDb();
  db.prepare("DELETE FROM uptime_checks WHERE at < ?").run(Date.now() - HISTORY_DAYS * 86_400_000);
  const sites = db.prepare("SELECT * FROM sites WHERE uptime_on = 1").all() as Site[];
  await Promise.all(
    sites.map((s) => checkSite(s).catch((e) => console.error(`Uptime check failed for ${s.host}`, e)))
  );
}

export function setUptime(userId: number, siteId: string, on: boolean): void {
  const db = getDb();
  // An outage still open when monitoring stops ends at the last check we saw; we don't know more.
  if (!on)
    db.prepare(
      `UPDATE uptime_incidents SET ended_at = (SELECT up_checked_at FROM sites WHERE id = ? AND user_id = ?)
       WHERE site_id = ? AND ended_at IS NULL`
    ).run(siteId, userId, siteId);
  // Turning it off forgets the state, so turning it back on never sends a stale "back up".
  db
    .prepare(
      `UPDATE sites SET uptime_on = ?, up_state = CASE WHEN ? THEN up_state END, up_fails = 0
       WHERE id = ? AND user_id = ?`
    )
    .run(on ? 1 : 0, on ? 1 : 0, siteId, userId);
}

/* ------------------------------------------------------------ History */

const dayFmt = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" });
export const dayKey = (ms: number) => dayFmt.format(ms);

export interface CheckRow {
  at: number;
  ok: number;
  ms: number | null;
}

export interface UptimeDay {
  day: string;
  checks: number;
  /** null = no checks that day (monitoring off, or before it started). */
  pct: number | null;
  avgMs: number | null;
}

/** Pure: per-day share of successful checks and average response time, oldest day first. */
export function summarizeDays(rows: CheckRow[], now: number, days: number): UptimeDay[] {
  const by = new Map<string, { n: number; ok: number; ms: number; msN: number }>();
  // Formatting 26,000 dates took longer than the query; a day never changes within an hour.
  const hours = new Map<number, string>();
  for (const r of rows) {
    const hour = Math.floor(r.at / 3_600_000);
    let k = hours.get(hour);
    if (!k) hours.set(hour, (k = dayKey(r.at)));
    const d = by.get(k) ?? { n: 0, ok: 0, ms: 0, msN: 0 };
    d.n++;
    if (r.ok) {
      d.ok++;
      if (r.ms !== null) {
        d.ms += r.ms;
        d.msN++;
      }
    }
    by.set(k, d);
  }
  const out: UptimeDay[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = dayKey(now - i * 86_400_000);
    const d = by.get(day);
    out.push({ day, checks: d?.n ?? 0, pct: d ? d.ok / d.n : null, avgMs: d?.msN ? Math.round(d.ms / d.msN) : null });
  }
  return out;
}

/** Share of successful checks since `since`; null when there were none. */
export function share(rows: CheckRow[], since: number): number | null {
  const r = rows.filter((x) => x.at >= since);
  return r.length ? r.filter((x) => x.ok).length / r.length : null;
}

export interface Incident {
  id: number;
  started_at: number;
  ended_at: number | null;
  detail: string | null;
}

export function uptimeHistory(siteId: string) {
  const db = getDb();
  const now = Date.now();
  const rows = db
    .prepare("SELECT at, ok, ms FROM uptime_checks WHERE site_id = ? AND at >= ? ORDER BY at")
    .all(siteId, now - HISTORY_DAYS * 86_400_000) as CheckRow[];
  const incidents = db
    .prepare("SELECT id, started_at, ended_at, detail FROM uptime_incidents WHERE site_id = ? ORDER BY started_at DESC LIMIT 50")
    .all(siteId) as Incident[];
  return {
    now,
    days: summarizeDays(rows, now, HISTORY_DAYS),
    pct: {
      d1: share(rows, now - 86_400_000),
      d7: share(rows, now - 7 * 86_400_000),
      d30: share(rows, now - 30 * 86_400_000),
      d90: share(rows, 0),
    },
    /** Last 24 h of checks, for the response-time line. */
    recent: rows.filter((r) => r.at >= now - 86_400_000),
    incidents,
  };
}

/** 30-day uptime per site for the dashboard, one query for all of a user's sites. */
export function uptimeShares(userId: number): Map<string, number> {
  return memo(`uptimeShares:${userId}`, () => queryShares(userId));
}

function queryShares(userId: number): Map<string, number> {
  const rows = getDb()
    .prepare(
      `SELECT c.site_id, AVG(c.ok) AS pct FROM uptime_checks c JOIN sites s ON s.id = c.site_id
       WHERE s.user_id = ? AND s.uptime_on = 1 AND c.at >= ? GROUP BY c.site_id`
    )
    .all(userId, Date.now() - 30 * 86_400_000) as { site_id: string; pct: number }[];
  return new Map(rows.map((r) => [r.site_id, r.pct]));
}
