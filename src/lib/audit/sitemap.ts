/** Reading sitemaps: the one parser for both the audit and the account's crawl. Pure, no network. */
export interface SitemapUrl {
  loc: string;
  /** Exactly as written; missing or empty = not stated, which is allowed. */
  lastmod?: string;
}

const LOC = /<loc>\s*([^<\s]+)\s*<\/loc>/i;
const plain = (s: string) => s.trim().replace(/&amp;/g, "&");

/**
 * Null = not a sitemap. A file cut off in the middle is fine, the unfinished entry
 * is dropped. Splitting instead of a lazy regex keeps a hostile file linear.
 */
export function parseSitemap(raw: string): { children: string[]; urls: SitemapUrl[] } | null {
  const text = raw.replace(/<!\[CDATA\[|\]\]>/g, "");
  if (!/<(urlset|sitemapindex)[\s>]/i.test(text)) return null;
  const blocks = (tag: string) =>
    text
      .split(new RegExp(`<${tag}>`, "i"))
      .slice(1)
      .map((b) => b.split(new RegExp(`</${tag}>`, "i"), 2))
      .filter((b) => b.length === 2)
      .map((b) => b[0]);
  const urls: SitemapUrl[] = [];
  for (const b of blocks("url")) {
    const loc = b.match(LOC)?.[1];
    const lastmod = b.match(/<lastmod>([^<]*)<\/lastmod>/i)?.[1].trim();
    if (loc) urls.push({ loc: plain(loc), ...(lastmod ? { lastmod } : {}) });
  }
  const children = blocks("sitemap").flatMap((b) => b.match(LOC)?.[1] ?? []).map(plain);
  return { children, urls };
}

/**
 * W3C date as the sitemap protocol wants it; null = unreadable. A time without a
 * zone is tolerated (read as UTC), because crawlers cope with it too.
 */
export function lastmodTime(raw: string): number | null {
  const m = raw.match(/^(\d{4})(?:-(\d\d)(?:-(\d\d)(?:T(\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?(?:Z|([+-])(\d\d):?(\d\d))?)?)?)?$/i);
  if (!m) return null;
  const [year, month, day, h, min, s] = [m[1], m[2] ?? 1, m[3] ?? 1, m[4] ?? 0, m[5] ?? 0, m[6] ?? 0].map(Number);
  if (h > 24 || min > 59 || s > 60) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null; // 30 February
  const zone = m[7] ? (m[7] === "-" ? -1 : 1) * (Number(m[8]) * 60 + Number(m[9])) : 0;
  return date.getTime() + ((h * 60 + min - zone) * 60 + s) * 1000;
}
