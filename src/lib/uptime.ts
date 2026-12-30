import { getDb, memo } from "./db";
import { sendMail } from "./mail";
import { mailHtml, type BuiltMail, type MailList } from "./mailTemplate";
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

/** One site in an alert e-mail. `since` = when its outage began. */
export interface AlertSite {
  id: string;
  host: string;
  detail: string;
  since: number | null;
}

/** Pure: everything that changed in one round of checks, plus what was already down, as one e-mail. */
export function buildAlertMail(down: AlertSite[], up: AlertSite[], still: AlertSite[], now: number): BuiltMail {
  const lasted = (s: AlertSite) => (s.since ? fmtDuration(now - s.since) : null);
  const block = (title: string, list: AlertSite[], note: (s: AlertSite) => string | null) =>
    list.length
      ? [title, ...list.map((s) => { const n = note(s); return `- ${s.host}${n ? ` (${n})` : ""}`; }), ""]
      : [];
  const plus = (word: string) => (s: AlertSite) => [s.detail, lasted(s) && `${word} ${lasted(s)}`].filter(Boolean).join(", ");

  const cs: string[] = [];
  const en: string[] = [];
  if (down.length) {
    cs.push(down.length === 1 ? `${down[0].host} je nedostupný` : `Nedostupné weby: ${down.length}`);
    en.push(down.length === 1 ? "is down" : `${down.length} sites down`);
  }
  if (up.length) {
    cs.push(up.length === 1 ? `${up[0].host} zase běží` : `Zase běží weby: ${up.length}`);
    en.push(up.length === 1 ? "is back up" : `${up.length} sites back up`);
    if (still.length) {
      cs.push(`stále nedostupné: ${still.length}`);
      en.push(`${still.length} still down`);
    }
  }
  const all = [...down, ...up];
  // ponytail: no per-user locale stored yet, so both languages in one e-mail.
  const subject = `${down.length ? "🔴" : still.length ? "🟠" : "🟢"} ${cs.join(", ")} / ${en.join(", ")}`;
  const href = all.length === 1 && !still.length ? `${SITE_URL}/cs/dashboard/${all[0].id}/uptime` : `${SITE_URL}/cs/dashboard`;
  const list = (title: string, tone: MailList["tone"], sites: AlertSite[], note: (s: AlertSite) => string | null): MailList[] =>
    sites.length ? [{ title, tone, items: sites.map((s) => ({ text: s.host, note: note(s) })) }] : [];
  return {
    subject,
    html: mailHtml({
      locale: "cs",
      subject,
      eyebrow: "Hlídání webů / Website monitoring",
      heading: cs.join(", "),
      lists: [
        ...list("Nově nedostupné / Just went down", "bad", down, (s) => s.detail),
        ...list("Zase běží / Back up", "good", up, (s) => lasted(s) && `výpadek trval asi ${lasted(s)} / was down for about ${lasted(s)}`),
        ...list("Stále nedostupné / Still down", "bad", still, (s) => [s.detail, lasted(s) && `už ${lasted(s)} / for ${lasted(s)}`].filter(Boolean).join(", ")),
      ],
      note: down.length || still.length ? "Ozveme se znovu, až nedostupné weby naběhnou. / We'll e-mail you again once they are back." : undefined,
      button: { label: "Otevřít přehled / Open the dashboard", href },
      via: "Odesláno z / Sent from",
      siteUrl: SITE_URL,
      at: new Date(now),
    }),
    text: [
      ...block("Nově nedostupné:", down, (s) => s.detail),
      ...block("Zase běží:", up, (s) => lasted(s) && `výpadek trval asi ${lasted(s)}`),
      ...block("Stále nedostupné:", still, plus("už")),
      ...(down.length || still.length ? ["Ozveme se znovu, až nedostupné weby naběhnou.", ""] : []),
      "---",
      "",
      ...block("Just went down:", down, (s) => s.detail),
      ...block("Back up:", up, (s) => lasted(s) && `was down for about ${lasted(s)}`),
      ...block("Still down:", still, plus("for")),
      ...(down.length || still.length ? ["We'll e-mail you again once they are back.", ""] : []),
      href,
    ].join("\n"),
  };
}

interface Change {
  site: Site;
  kind: "down" | "up";
  detail: string;
  since: number | null;
}

/** One e-mail per owner for the whole round, however many sites changed. */
async function notify(changes: Change[]): Promise<void> {
  const db = getDb();
  for (const userId of new Set(changes.map((c) => c.site.user_id))) {
    const user = db.prepare("SELECT email FROM users WHERE id = ?").get(userId) as { email: string } | undefined;
    if (!user) continue;
    const mine = changes.filter((c) => c.site.user_id === userId);
    const pick = (kind: Change["kind"]) =>
      mine
        .filter((c) => c.kind === kind)
        .map((c) => ({ id: c.site.id, host: c.site.host, detail: c.detail, since: c.since }))
        .sort((a, b) => a.host.localeCompare(b.host));
    const down = pick("down");
    const still = (
      db
        .prepare(
          `SELECT id, host, COALESCE(up_detail, '') AS detail, up_changed_at AS since FROM sites
           WHERE user_id = ? AND uptime_on = 1 AND up_state = 'down' ORDER BY host`
        )
        .all(userId) as AlertSite[]
    ).filter((s) => !down.some((d) => d.id === s.id));
    const mail = buildAlertMail(down, pick("up"), still, Date.now());
    await sendMail(user.email, mail);
  }
}

/** Probes and records one site; returns what the owner should hear about, if anything. */
async function checkSite(site: Site): Promise<Change | null> {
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
  return n.alert ? { site, kind: n.alert, detail, since: n.alert === "up" ? site.up_changed_at : changedAt } : null;
}

/** How long check history is kept (and the longest window the Uptime tab shows). */
export const HISTORY_DAYS = 90;

/**
 * ponytail: all given sites checked in parallel. Fine for tens of sites;
 * batch with a concurrency limit if this ever runs for hundreds.
 */
async function round(sites: Site[]): Promise<Change[]> {
  const found = await Promise.all(
    sites.map((s) =>
      checkSite(s).catch((e) => {
        console.error(`Uptime check failed for ${s.host}`, e);
        return null;
      })
    )
  );
  return found.filter((c) => c !== null);
}

/** Checks the sites and sends each owner at most one e-mail about all of them. */
export async function checkSites(sites: Site[]): Promise<void> {
  const changes = await round(sites);
  if (changes.length) {
    // A hosting outage (or its end) can start in the middle of a round, so some
    // sites are one check behind the rest. Settle them now, for one e-mail
    // instead of a second one five minutes later.
    const done = new Set(changes.map((c) => c.site.id));
    const wentDown = changes.some((c) => c.kind === "down");
    const cameUp = changes.some((c) => c.kind === "up");
    const get = getDb().prepare("SELECT * FROM sites WHERE id = ? AND uptime_on = 1");
    const lagging = sites
      .filter((s) => !done.has(s.id))
      .map((s) => get.get(s.id) as Site | undefined)
      .filter((s): s is Site => !!s && (s.up_state === "down" ? cameUp : wentDown && s.up_fails > 0));
    changes.push(...(await round(lagging)));
    await notify(changes);
  }
}

export async function checkAll(): Promise<void> {
  const db = getDb();
  db.prepare("DELETE FROM uptime_checks WHERE at < ?").run(Date.now() - HISTORY_DAYS * 86_400_000);
  const sites = db.prepare("SELECT * FROM sites WHERE uptime_on = 1").all() as Site[];
  await checkSites(sites);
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
