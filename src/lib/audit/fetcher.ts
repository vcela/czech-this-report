import * as cheerio from "cheerio";
import { safeFetch } from "./safeFetch";
import { parseSitemap, type SitemapUrl } from "./sitemap";

export const UA =
  "Mozilla/5.0 (compatible; CzechThisReportBot/1.0; +https://report.czech-this.com/bot)";

const FETCH_TIMEOUT_MS = 12_000;

/**
 * Hard cap on the HTML we keep in memory. The page body is parsed twice — once
 * by cheerio and once by jsdom — and each tree costs several times the source
 * size, so an unbounded body from a hostile or just bloated site is the single
 * biggest driver of peak memory. 2 MB of HTML is already pathological; every
 * check we run only reads head/meta/landmarks near the top anyway.
 */
const MAX_HTML_BYTES = 2_000_000;
const MAX_TEXT_BYTES = 500_000; // robots.txt / llms.txt / each sitemap
/** Sitemaps listed in a sitemap index that we open; the rest is left out. */
const MAX_CHILD_SITEMAPS = 5;

/**
 * Read a body but stop after `max` bytes; breaking the loop cancels the stream.
 * With `partial` a connection that breaks midway returns what came, marked as broken.
 */
export async function textCapped(res: Response, max: number, partial = false): Promise<{ text: string; bytes: number; broken: boolean }> {
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  let broken = false;
  try {
    for await (const chunk of (res.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
      chunks.push(chunk);
      bytes += chunk.length;
      if (bytes >= max) break;
    }
  } catch (e) {
    if (!partial) throw e;
    broken = true;
  }
  const kept = Math.min(bytes, max);
  return { text: Buffer.concat(chunks, kept).toString("utf8"), bytes: kept, broken };
}

export interface FetchedPage {
  ok: boolean;
  status: number;
  finalUrl: string;
  html: string;
  headers: Record<string, string>;
  ttfbMs: number;
  htmlBytes: number;
  /** Names of cookies the server set on this request — i.e. before any consent. */
  setCookieNames: string[];
}

export interface SiteSnapshot {
  requestedUrl: string;
  page: FetchedPage;
  $: cheerio.CheerioAPI;
  robotsTxt: string | null;
  robotsStatus: number | null;
  sitemapUrls: string[]; // sitemap locations that responded with 2xx
  sitemapCheckedUrls: string[]; // locations we tried
  /** Pages listed in the sitemaps, within the size limits. */
  sitemapPages: SitemapUrl[];
  /** Some sitemap didn't load, so a missing error proves nothing. */
  sitemapIncomplete: boolean;
  llmsTxt: string | null;
  httpRedirects: boolean | null; // does http:// redirect to https:// (null = not applicable/unknown)
  faviconIco: boolean; // does /favicon.ico exist
  jsRendered: boolean;
}

const WALL =
  /_cf_chl_opt|challenge-platform\/h\/|cf-browser-verification|<title>\s*(Just a moment|Attention Required|Access Denied|Pardon Our Interruption)|captcha-delivery\.com|px-captcha|_Incapsula_Resource|sgcaptcha/i;

/** The server answered our bot with a refusal or a "prove you're human" page instead of the site. */
export function isBotWall(page: Pick<FetchedPage, "headers" | "status" | "html" | "htmlBytes">): boolean {
  if (page.headers["cf-mitigated"] === "challenge") return true;
  if ([401, 403, 429].includes(page.status)) return true;
  // Normal pages behind Cloudflare may load its script too, so only short pages count.
  return page.htmlBytes < 60_000 && WALL.test(page.html);
}

/** Text as a reader sees it, with a space between neighbouring elements. */
export function visibleText($: cheerio.CheerioAPI, root: { toArray(): unknown[] } = $("body"), without: string[] = []): string {
  const out: string[] = [];
  const skip = new Set(["script", "style", "noscript", "svg", "template", "iframe", ...without]);
  const stack = [...root.toArray()] as unknown as { type: string; data?: string; name?: string; children?: unknown[] }[];
  while (stack.length) {
    const n = stack.pop()!;
    if (n.type === "text") out.push(n.data ?? "");
    else if (n.children && !skip.has(n.name ?? "")) for (let i = n.children.length - 1; i >= 0; i--) stack.push(n.children[i] as (typeof stack)[number]);
  }
  return out.join(" ").replace(/\s+/g, " ").trim();
}

/** An almost empty page with an app shell: the content exists only after JavaScript runs. */
export function isJsRendered($: cheerio.CheerioAPI): boolean {
  if (!$("script[src]").length || visibleText($).split(" ").length > 60) return false;
  return $("#root, #app, #__next, #__nuxt, #___gatsby, app-root, [ng-version], [data-reactroot]").length > 0 || $("script[src]").length > 5;
}

async function timedFetch(
  url: string,
  init?: RequestInit,
  timeout = FETCH_TIMEOUT_MS
): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    return await safeFetch(url, {
      redirect: "follow",
      // Every audit must reflect the live site. Belt-and-suspenders against
      // any caching layer: Next's own fetch data cache (default is already
      // uncached, but this makes intent explicit and future-proof) and,
      // via the request headers below, CDNs/reverse proxies in front of the
      // target site that are configured to revalidate on a no-cache request.
      cache: "no-store",
      ...init,
      headers: {
        "user-agent": UA,
        accept: "text/html,*/*",
        "cache-control": "no-cache",
        pragma: "no-cache",
        ...init?.headers,
      },
      signal: init?.signal ? AbortSignal.any([ctrl.signal, init.signal]) : ctrl.signal,
    });
  } finally {
    clearTimeout(t);
  }
}

export function normalizeUrl(input: string): string {
  let u = input.trim();
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  const parsed = new URL(u); // throws on invalid
  if (!/^https?:$/.test(parsed.protocol)) throw new Error("Unsupported protocol");
  if (!parsed.hostname.includes(".")) throw new Error("Invalid hostname");
  return parsed.toString();
}

/** Early, readable refusal of obviously private targets; safeFetch is the real guard. */
export function assertPublicHost(url: string): void {
  const host = new URL(url).hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    host === "0.0.0.0" ||
    host === "[::1]" ||
    host === "::1"
  ) {
    throw new Error("Private or local hosts cannot be audited");
  }
}

async function fetchPage(url: string): Promise<FetchedPage> {
  const start = Date.now();
  const res = await timedFetch(url);
  const ttfbMs = Date.now() - start;
  const { text: html, bytes } = await textCapped(res, MAX_HTML_BYTES);
  const headers: Record<string, string> = {};
  res.headers.forEach((v, k) => (headers[k.toLowerCase()] = v));
  // content-length is the compressed size when the body is compressed, so it is
  // only used (for a truncated page) when the server sent the page uncompressed.
  const declared = res.headers.get("content-encoding") ? 0 : Number(res.headers.get("content-length"));
  const setCookieNames = res.headers
    .getSetCookie()
    .map((c) => c.split("=", 1)[0].trim())
    .filter(Boolean);
  return {
    ok: res.ok,
    status: res.status,
    finalUrl: res.url || url,
    html,
    headers,
    ttfbMs,
    htmlBytes: Math.max(bytes, declared || 0),
    setCookieNames: [...new Set(setCookieNames)],
  };
}

export async function fetchTextIfOk(url: string): Promise<{ text: string | null; status: number | null }> {
  try {
    const res = await timedFetch(url, undefined, 8000);
    if (!res.ok) return { text: null, status: res.status };
    const { text } = await textCapped(res, MAX_TEXT_BYTES);
    return { text, status: res.status };
  } catch {
    return { text: null, status: null };
  }
}

export function extractSitemapsFromRobots(robots: string, origin: string): string[] {
  const out: string[] = [];
  for (const line of robots.split(/\r?\n/)) {
    const m = line.match(/^\s*sitemap:\s*(\S+)/i);
    if (m) {
      try {
        out.push(new URL(m[1], origin).toString());
      } catch {
        /* ignore invalid */
      }
    }
  }
  return out;
}

async function headOk(url: string): Promise<boolean> {
  try {
    const res = await timedFetch(url, undefined, 6000);
    await res.body?.cancel();
    return res.ok && !/html/i.test(res.headers.get("content-type") ?? "");
  } catch {
    return false;
  }
}

/** Null = no sitemap there. `broken` = it exists, but we don't have its content. */
async function readSitemap(url: string): Promise<{ children: string[]; urls: SitemapUrl[]; broken: boolean } | null> {
  try {
    // The signal covers the body too: a slow sitemap must not hold up the audit.
    const res = await timedFetch(url, { signal: AbortSignal.timeout(8000) }, 8000);
    if (!res.ok) {
      await res.body?.cancel();
      return null;
    }
    const { text, bytes, broken } = await textCapped(res, MAX_TEXT_BYTES, true);
    const parsed = parseSitemap(text);
    if (parsed) return { ...parsed, broken };
    // a .gz file served as a file: we don't unpack it, the gzip signature is enough
    const gz = url.endsWith(".gz") && bytes > 2 && /gzip|octet-stream/i.test(res.headers.get("content-type") ?? "");
    return gz ? { children: [], urls: [], broken: true } : null;
  } catch {
    return null;
  }
}

/** The sitemaps and one level of those they list, on the same domain only. */
async function fetchSitemaps(checked: string[]): Promise<Pick<SiteSnapshot, "sitemapUrls" | "sitemapPages" | "sitemapIncomplete">> {
  const bareHost = (u: string) => new URL(u).hostname.replace(/^www\./, "");
  const sameHost = (child: string, parent: string) => {
    try {
      return bareHost(child) === bareHost(parent);
    } catch {
      return false;
    }
  };
  const roots = await Promise.all(checked.map(readSitemap));
  const listed = roots.flatMap((r, i) => (r?.children ?? []).filter((c) => sameHost(c, checked[i])));
  const children = await Promise.all([...new Set(listed)].filter((c) => !checked.includes(c)).slice(0, MAX_CHILD_SITEMAPS).map(readSitemap));
  return {
    sitemapUrls: checked.filter((_, i) => roots[i]),
    sitemapPages: [...roots, ...children].flatMap((r) => r?.urls ?? []),
    sitemapIncomplete: roots.some((r) => r?.broken) || children.some((c) => !c || c.broken),
  };
}

/** Everything next to the page itself; needs only the origin, so it can run alongside the page. */
function fetchExtras(origin: string) {
  return Promise.all([
    fetchTextIfOk(origin + "/robots.txt"),
    fetchTextIfOk(origin + "/llms.txt"),
    headOk(origin + "/favicon.ico"),
    // does plain http redirect to https?
    (async (): Promise<boolean | null> => {
      const httpUrl = origin.replace(/^https:/, "http:");
      if (httpUrl === origin) return null; // served over http already
      try {
        const res = await timedFetch(httpUrl, { method: "HEAD" }, 8000);
        if ((res.url || "").startsWith("https://")) return true;
        return res.ok ? false : null; // an error page says nothing about redirects
      } catch {
        return null;
      }
    })(),
  ]);
}

/** `onPage` runs as soon as the page itself is in, before robots.txt and sitemaps. */
export async function fetchSite(requestedUrl: string, onPage?: (page: FetchedPage) => void): Promise<SiteSnapshot> {
  const guess = new URL(requestedUrl).origin;
  const early = fetchExtras(guess);
  early.catch(() => {});
  const page = await fetchPage(requestedUrl);
  onPage?.(page);
  const origin = new URL(page.finalUrl).origin;

  // Usually the address was right and the files are already here; after a redirect
  // to another host (www, https) they have to be read from the real one.
  const [robotsRes, llmsRes, faviconIco, httpRedirects] = await (origin === guess ? early : fetchExtras(origin));

  const fromRobots = robotsRes.text ? extractSitemapsFromRobots(robotsRes.text, origin) : [];
  const checked = [...new Set(fromRobots.length ? fromRobots.slice(0, 3) : [`${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`, `${origin}/wp-sitemap.xml`])];
  const sitemaps = await fetchSitemaps(checked);
  const $ = cheerio.load(page.html);

  return {
    requestedUrl,
    page,
    $,
    robotsTxt: robotsRes.text,
    robotsStatus: robotsRes.status,
    ...sitemaps,
    sitemapCheckedUrls: checked,
    llmsTxt: llmsRes.text,
    httpRedirects,
    faviconIco,
    jsRendered: isJsRendered($),
  };
}
