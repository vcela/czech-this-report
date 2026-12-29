import type * as cheerio from "cheerio";
import type { FetchedPage } from "./fetcher";
import { safeFetch } from "./safeFetch";
import type { WordPressInfo } from "./types";

/**
 * Is the site on WordPress, and what does its own page give away? Only the page we
 * already have is read: no login pages, no guessing of addresses.
 */
export function detectWordPress(page: FetchedPage, $: cheerio.CheerioAPI): WordPressInfo | null {
  const generator = $('meta[name="generator" i]')
    .toArray()
    .map((el) => $(el).attr("content") ?? "")
    .find((c) => /^WordPress(\.com)?\b/i.test(c));
  let found = !!generator || /rel="?https:\/\/api\.w\.org\/"?/i.test(page.headers.link ?? "") || $('link[rel="https://api.w.org/"]').length > 0;

  const own = new URL(page.finalUrl).hostname.replace(/^www\./, "");
  const plugins = new Set<string>();
  let theme: string | undefined;
  $("link[href], script[src], img[src]").each((_, el) => {
    let url: URL;
    try {
      url = new URL($(el).attr("src") ?? $(el).attr("href") ?? "", page.finalUrl);
    } catch {
      return;
    }
    // A picture borrowed from somebody else's WordPress says nothing about this site.
    if (url.hostname !== own && !url.hostname.endsWith(`.${own}`)) return;
    const m = url.pathname.match(/\/wp-(?:includes\/|content\/(plugins|themes|cache|mu-plugins)\/([\w.-]+))/i);
    if (!m) return;
    found = true;
    if (m[1] === "plugins") plugins.add(m[2].toLowerCase().slice(0, 60));
    if (m[1] === "themes") theme ??= m[2].slice(0, 60);
  });
  if (!found) return null;
  return {
    version: generator?.match(/^WordPress (\d+(?:\.\d+){1,2})\b/i)?.[1],
    theme,
    plugins: [...plugins].sort().slice(0, 40),
  };
}

const STABLE_CHECK = "https://api.wordpress.org/core/stable-check/1.0/";
const STATUSES = ["latest", "outdated", "insecure"] as const;

/** WordPress.org's own verdict on a version. The full list is downloaded, so it never learns which site we ask about. */
export async function versionStatus(version: string, load: (url: string, init: RequestInit) => Promise<Response> = safeFetch): Promise<WordPressInfo["versionStatus"]> {
  try {
    const res = await load(STABLE_CHECK, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return undefined;
    const status = ((await res.json()) as Record<string, unknown>)[version];
    return STATUSES.find((s) => s === status);
  } catch {
    return undefined; // the report then only names the version
  }
}
