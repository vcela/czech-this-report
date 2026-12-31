import { createHash } from "node:crypto";
import type * as cheerio from "cheerio";
import { addressKey } from "./compare";
import { visibleText, type SiteSnapshot } from "./fetcher";
import { lastmodTime } from "./sitemap";
import type { PageContent } from "./types";

/**
 * Words of dates and ages ("updated 3 days ago", "pondělí 4. ledna"). Together with
 * all digits they are left out, because they change on their own.
 */
const TIME_WORD =
  /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?|led(en|na)|únor[a]?|březen|března|dub(en|na)|květ(en|na)|červ(en|na|enec|ence)|srp(en|na)|září|říj(en|na)|listopadu?|prosin(ec|ce)|(mon|tues|wednes|thurs|fri|satur|sun)day|(mon|tue|wed|thu|fri|sat|sun)|pondělí|úterý|středa|čtvrtek|pátek|sobota|neděle|po|út|st|čt|pá|so|ne|today|yesterday|ago|(second|minute|hour|day|week|month|year)s?|dnes|včera|před|sekund\p{L}*|minut\p{L}*|hodin\p{L}*|den|dn(y|í|em|ů)|týd(en|ny|nem|nů)|měsíc\p{L}*|rok(y|em|ů)?|let|lety|am|pm|nd|rd|th)$/u;

/** Below this many words there is nothing to compare, two empty pages would look the same. */
const MIN_WORDS = 30;

export function textFingerprint($: cheerio.CheerioAPI): string | null {
  const main = $("main, [role=main]").first();
  const root = main.length ? main : $("body");
  const words = visibleText($, root, main.length ? [] : ["header", "nav", "footer", "aside"])
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((w) => w && !TIME_WORD.test(w));
  return words.length < MIN_WORDS ? null : createHash("sha256").update(words.join(" ")).digest("hex").slice(0, 16);
}

/**
 * The page's own dateModified from JSON-LD. Only top-level nodes and @graph members:
 * deeper ones belong to other things, such as the articles in a listing.
 */
export function pageDateModified($: cheerio.CheerioAPI): string | undefined {
  let best: { raw: string; time: number } | undefined;
  $('script[type="application/ld+json"]').each((_, el) => {
    let data: unknown;
    try {
      data = JSON.parse($(el).text());
    } catch {
      return;
    }
    const nodes = [data].flat().flatMap((n) => [n, (n as { "@graph"?: unknown } | null)?.["@graph"]].flat());
    for (const n of nodes) {
      const raw = (n as { dateModified?: unknown } | null | undefined)?.dateModified;
      const time = typeof raw === "string" ? lastmodTime(raw.trim()) : null;
      if (time !== null && (!best || time > best.time)) best = { raw: (raw as string).trim(), time };
    }
  });
  return best?.raw;
}

/** What the next audit needs to tell whether a date moved without the text changing. */
export function pageContent(site: SiteSnapshot): PageContent | undefined {
  const hash = site.jsRendered ? null : textFingerprint(site.$);
  if (!hash) return undefined;
  const key = addressKey(site.page.finalUrl);
  const lastmod = site.sitemapPages.find((p) => p.lastmod && addressKey(p.loc) === key)?.lastmod;
  const dateModified = pageDateModified(site.$);
  return { hash, ...(lastmod ? { lastmod } : {}), ...(dateModified ? { dateModified } : {}) };
}
