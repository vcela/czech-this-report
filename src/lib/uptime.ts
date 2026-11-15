import { getDb } from "./db";
import { sendMail } from "./mail";
import { SITE_URL } from "./site";
import { assertPublicHost } from "./audit/fetcher";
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

export async function probe(url: string): Promise<{ ok: boolean; detail: string }> {
  try {
    assertPublicHost(url);
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(20_000),
      headers: { "user-agent": `CzechThisReport-Uptime/1.0 (+${SITE_URL})` },
    });
    await res.body?.cancel();
    // 401/403/429: the server is up, it just doesn't like robots.
    const ok = res.status < 400 || [401, 403, 429].includes(res.status);
    return { ok, detail: `HTTP ${res.status}` };
  } catch (e) {
    const err = e as Error & { cause?: { code?: string } };
    if (err.name === "TimeoutError") return { ok: false, detail: "timeout (20 s)" };
    return { ok: false, detail: err.cause?.code ?? err.message };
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
  const { ok, detail } = await probe(site.url);
  const n = nextState(site.up_state, site.up_fails, ok);
  const now = Date.now();
  const changed = n.state !== site.up_state;
  getDb()
    .prepare(
      `UPDATE sites SET up_state = ?, up_fails = ?, up_checked_at = ?, up_detail = ?,
         up_changed_at = CASE WHEN ? THEN ? ELSE up_changed_at END WHERE id = ?`
    )
    .run(n.state, n.fails, now, detail, changed ? 1 : 0, now, site.id);
  if (n.alert) await alert(site, n.alert, detail, n.alert === "up" ? site.up_changed_at : null);
}

/**
 * ponytail: all monitored sites checked in parallel each tick. Fine for tens
 * of sites; batch with a concurrency limit if this ever runs for hundreds.
 */
export async function checkAll(): Promise<void> {
  const sites = getDb().prepare("SELECT * FROM sites WHERE uptime_on = 1").all() as Site[];
  await Promise.all(
    sites.map((s) => checkSite(s).catch((e) => console.error(`Uptime check failed for ${s.host}`, e)))
  );
}

export function setUptime(userId: number, siteId: string, on: boolean): void {
  // Turning it off forgets the state, so turning it back on never sends a stale "back up".
  getDb()
    .prepare(
      `UPDATE sites SET uptime_on = ?, up_state = CASE WHEN ? THEN up_state END, up_fails = 0
       WHERE id = ? AND user_id = ?`
    )
    .run(on ? 1 : 0, on ? 1 : 0, siteId, userId);
}
