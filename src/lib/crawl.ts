import { assertPublicHost, extractSitemapsFromRobots, fetchTextIfOk } from "./audit/fetcher";
import { parseSitemap } from "./audit/sitemap";
import { inSite, parseSiteAddress, siteBase, siteDomain } from "./siteAddress";

export interface SitemapEntry {
  url: string;
  lastmod: number | null;
}

const MAX_URLS = 5000;

/**
 * Every page URL the site lists in its sitemap(s): robots.txt `Sitemap:` lines
 * plus /sitemap.xml, following one level of sitemap index. Only URLs on the
 * site's own host (and in its folder, if it lives in one) are kept.
 */
export async function sitemapEntries(siteUrl: string): Promise<{ sitemaps: string[]; entries: SitemapEntry[] }> {
  const origin = new URL(siteUrl).origin;
  assertPublicHost(origin);
  const { host } = parseSiteAddress(siteUrl);
  const base = siteBase(host);
  // A folder's pages may be listed in the domain's shared sitemap, so sitemaps count from anywhere on it.
  const sameDomain = (u: string) => inSite(u, siteDomain(host));

  const robots = await fetchTextIfOk(origin + "/robots.txt");
  const queue = [...new Set([...(base ? [`${origin}${base}/sitemap.xml`] : []), ...(robots.text ? extractSitemapsFromRobots(robots.text, origin) : []), origin + "/sitemap.xml"])]
    .filter(sameDomain)
    .slice(0, 5);
  const found: string[] = [];
  const entries = new Map<string, SitemapEntry>();

  for (let depth = 0; depth < 2 && queue.length; depth++) {
    const next: string[] = [];
    for (const sm of queue.splice(0)) {
      const { text } = await fetchTextIfOk(sm);
      const parsed = text ? parseSitemap(text) : null;
      if (!parsed) continue;
      let own = inSite(sm, host);
      if (own) found.push(sm);
      next.push(...parsed.children.filter(sameDomain));
      for (const { loc, lastmod } of parsed.urls) {
        if (!inSite(loc, host)) continue;
        if (!own) {
          own = true;
          found.push(sm);
        }
        const t = lastmod ? Date.parse(lastmod) : NaN;
        entries.set(loc, { url: loc, lastmod: Number.isFinite(t) ? t : null });
        if (entries.size >= MAX_URLS) return { sitemaps: found, entries: [...entries.values()] };
      }
    }
    queue.push(...next.slice(0, 20));
  }
  return { sitemaps: found, entries: [...entries.values()] };
}
