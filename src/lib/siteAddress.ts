/**
 * A site is a whole domain ("example.cz") or a project living in a folder of
 * one ("example.cz/job"). Both are stored in `sites.host`, so the folder is
 * part of the site's identity and one domain can hold several sites.
 */

const bare = (h: string) => h.toLowerCase().replace(/^www\./, "");

export function parseSiteAddress(input: string): { url: string; host: string } {
  const u = new URL(input);
  // /job/index.php is the same site as /job/
  const path = u.pathname.replace(/\/{2,}/g, "/").replace(/[^/]+\.(html?|php|aspx?)$/i, "");
  const base = path.replace(/\/$/, "");
  return { url: u.origin + (base ? path : ""), host: bare(u.hostname) + base };
}

/** "example.cz/job" → "example.cz" */
export const siteDomain = (host: string) => host.split("/")[0];
/** "example.cz/job" → "/job"; "" for a whole domain. */
export const siteBase = (host: string) => host.slice(siteDomain(host).length);

/** Does the address belong to the site? A whole domain includes its subdomains, a folder only itself. */
export function inSite(url: string, host: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const h = bare(u.hostname);
  const domain = siteDomain(host);
  const base = siteBase(host);
  if (!base) return h === domain || h.endsWith("." + domain);
  return h === domain && (u.pathname === base || u.pathname.startsWith(base + "/"));
}

/** RE2 pattern limiting Search Console data to the folder; null for a whole domain. */
export function sitePagePattern(host: string): string | null {
  if (!siteBase(host)) return null;
  return `^https?://(www\\.)?${host.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([/?#]|$)`;
}

/** Fallback brand name. A folder has none: "job" or the parent's name would match unrelated answers. */
export const defaultBrand = (host: string) => (siteBase(host) ? "" : host.split(".")[0]);
