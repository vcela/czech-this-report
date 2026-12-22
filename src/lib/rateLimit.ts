/**
 * The visitor's address. X-Real-IP is what Railway's edge documents for it;
 * the first X-Forwarded-For entry can be written by the visitor, so it is only the fallback.
 */
export const clientIp = (h: Headers): string =>
  h.get("x-real-ip")?.trim() || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

const hits = new Map<string, { count: number; until: number }>();
// The privacy policy promises that addresses are held for minutes only.
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hits) if (v.until < now) hits.delete(k);
}, 5 * 60_000).unref();

/**
 * ponytail: fixed window in process memory, reset by a redeploy. Fine for one
 * instance; move to a shared store if there are ever more.
 */
export function rateLimited(bucket: string, ip: string, max: number, windowMs = 10 * 60_000): boolean {
  const now = Date.now();
  // Dropping them all beats growing without end.
  if (hits.size > 50_000) hits.clear();
  const key = `${bucket}|${ip}`;
  const h = hits.get(key);
  if (!h || h.until < now) {
    hits.set(key, { count: 1, until: now + windowMs });
    return false;
  }
  return ++h.count > max;
}
