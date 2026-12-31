import type { SiteSnapshot } from "../fetcher";
import type { Finding, PassedCheck } from "../types";
import { ev, evRaw, finding, passed } from "../build";
import { analyzeConsent } from "../cookies";
import { robotsAllows } from "../robots";
import { lastmodTime } from "../sitemap";

export interface SeoResult {
  findings: Finding[];
  passed: PassedCheck[];
}

export function runSeoChecks(site: SiteSnapshot): SeoResult {
  const f: Finding[] = [];
  const p: PassedCheck[] = [];
  const { $, page } = site;
  const finalUrl = page.finalUrl;

  /* ---- title ---- */
  const title = $("head > title").first().text().trim();
  if (!title) {
    f.push(finding("seo-title-missing", [evRaw(`URL: ${finalUrl}`)]));
  } else {
    p.push(passed("seo-title-missing"));
    if (title.length < 15 || title.length > 65) {
      f.push(
        finding("seo-title-length", [
          ev(
            `Current title (${title.length} characters): “${title}”`,
            `Aktuální titulek (${title.length} znaků): „${title}“`
          ),
        ])
      );
    } else {
      p.push(passed("seo-title-length"));
    }
  }

  /* ---- meta description ---- */
  const desc = $('head meta[name="description"]').attr("content")?.trim() ?? "";
  if (!desc) {
    f.push(finding("seo-meta-description-missing", [evRaw(`URL: ${finalUrl}`)]));
  } else {
    p.push(passed("seo-meta-description-missing"));
    if (desc.length < 50 || desc.length > 165) {
      f.push(
        finding("seo-meta-description-length", [
          ev(
            `Current description (${desc.length} characters): “${desc.slice(0, 180)}”`,
            `Aktuální popisek (${desc.length} znaků): „${desc.slice(0, 180)}“`
          ),
        ])
      );
    } else {
      p.push(passed("seo-meta-description-length"));
    }
  }

  /* ---- cookie / privacy controls ---- */
  const links = $("a[href]")
    .map((_, el) => ({ text: $(el).text().trim(), href: $(el).attr("href") ?? "" }))
    .get();
  const consent = analyzeConsent({
    html: site.page.html,
    bodyText: $("body").text(),
    links,
    setCookieNames: site.page.setCookieNames,
  });

  // What we can honestly say from server HTML alone: whether tracking is loaded,
  // and whether ANY consent tooling left a trace. A banner that only exists after
  // JavaScript runs is invisible to us, so we never claim "the banner is missing"
  // when we found consent markup, wording, a CMP vendor or consent mode — and we
  // stay quiet altogether on a page whose content is client-rendered (or that
  // served us a bot wall), because there the whole footer is invisible too.
  if (!consent.needsConsent || consent.hasConsentTooling) {
    p.push(passed("seo-cookie-consent"));
  } else if (consent.navigable) {
    f.push(
      finding("seo-cookie-consent", [
        ev(
          `Tracking that needs consent was loaded straight from the HTML: ${consent.trackers.join(", ")}.`,
          `Přímo v HTML se načítá sledování, které vyžaduje souhlas: ${consent.trackers.join(", ")}.`
        ),
        ev(
          "No consent tool was found in the markup – no known CMP (Cookiebot, OneTrust, Usercentrics, Complianz, …), no consent-mode wiring, no banner container, no accept/reject wording and no scripts held back until consent.",
          "V HTML nebyl nalezen žádný nástroj pro souhlas – žádná známá lišta (Cookiebot, OneTrust, Usercentrics, Complianz, …), žádné consent mode, žádný kontejner banneru, žádný text pro přijetí/odmítnutí ani skripty pozdržené do udělení souhlasu."
        ),
        ...(consent.cookiePolicyLink
          ? [
              ev(
                `The page does link a cookie page (${consent.cookiePolicyLink}), but a link alone is not a consent control.`,
                `Stránka sice odkazuje na informace o cookies (${consent.cookiePolicyLink}), ale samotný odkaz není nástroj pro souhlas.`
              ),
            ]
          : []),
        ev(
          "We read the page without running JavaScript. If your banner is injected at runtime (typically from Google Tag Manager), open the site in a private window and check it yourself – and make sure the tracking above really waits for the visitor's choice.",
          "Stránku čteme bez spuštění JavaScriptu. Pokud se vaše lišta vykresluje až za běhu (typicky z Google Tag Manageru), otevřete web v anonymním okně a ověřte to sami – a hlavně zkontrolujte, že sledování výše opravdu čeká na volbu návštěvníka."
        ),
      ])
    );
  }

  if (consent.preConsentCookies.length > 0) {
    f.push(
      finding("seo-cookie-preconsent", [
        ev(
          `The first response set these tracking cookies before anyone could agree: ${consent.preConsentCookies.join(", ")}.`,
          `Už první odpověď serveru nastavila tyto sledovací cookies dřív, než mohl kdokoli souhlasit: ${consent.preConsentCookies.join(", ")}.`
        ),
        ev(
          "We sent no cookies and clicked nothing, so these were set with no consent at all.",
          "Neposlali jsme žádné cookies a na nic neklikli, takže byly nastaveny zcela bez souhlasu."
        ),
      ])
    );
  } else {
    p.push(passed("seo-cookie-preconsent"));
  }

  if (!consent.privacyPolicyLink && consent.navigable) {
    f.push(
      finding("seo-privacy-policy-missing", [
        ev(
          `None of the ${links.length} links on this page point to a privacy policy (checked Czech and English wording and URLs: ochrana osobních údajů, zásady zpracování, privacy, GDPR, …).`,
          `Žádný z ${links.length} odkazů na stránce nevede na zásady ochrany osobních údajů (hledali jsme česky i anglicky, v textu i v URL: ochrana osobních údajů, zásady zpracování, privacy, GDPR, …).`
        ),
      ])
    );
  } else if (consent.privacyPolicyLink) {
    p.push(passed("seo-privacy-policy-missing"));
  }

  /* ---- headings ---- */
  const h1s = $("h1");
  if (h1s.length === 0 && site.jsRendered) {
    // unknown: the heading may be added by a script
  } else if (h1s.length === 0) {
    f.push(finding("seo-h1-missing", [evRaw(`URL: ${finalUrl}`)]));
  } else {
    p.push(passed("seo-h1-missing"));
    if (h1s.length > 1) {
      const texts = h1s
        .map((_, el) => $(el).text().trim().slice(0, 60))
        .get()
        .slice(0, 5);
      f.push(
        finding("seo-h1-multiple", [
          ev(`Found ${h1s.length} H1 headings:`, `Nalezeno ${h1s.length} nadpisů H1:`),
          ...texts.map((t) => evRaw(`• “${t}”`)),
        ])
      );
    } else {
      p.push(passed("seo-h1-multiple"));
    }
  }

  const headings = $("h1,h2,h3,h4,h5,h6")
    .map((_, el) => ({ level: Number(el.tagName[1]), text: $(el).text().trim().slice(0, 50) }))
    .get();
  const skips: string[] = [];
  for (let i = 1; i < headings.length; i++) {
    if (headings[i].level > headings[i - 1].level + 1) {
      skips.push(
        `H${headings[i - 1].level} (“${headings[i - 1].text}”) → H${headings[i].level} (“${headings[i].text}”)`
      );
    }
  }
  if (headings.length > 1) {
    if (skips.length > 0) {
      f.push(
        finding("seo-heading-hierarchy", [
          ev(
            `${skips.length} skipped level(s), e.g.:`,
            `Přeskočené úrovně (${skips.length}×), např.:`
          ),
          ...skips.slice(0, 4).map((s) => evRaw(`• ${s}`)),
        ])
      );
    } else {
      p.push(passed("seo-heading-hierarchy"));
    }
  }

  /* ---- indexability ---- */
  const robotsMeta = $('meta[name="robots" i], meta[name="googlebot" i]')
    .map((_, el) => $(el).attr("content")?.toLowerCase() ?? "")
    .get()
    .join(", ");
  const xRobots = (page.headers["x-robots-tag"] ?? "").toLowerCase();
  const noindex = (v: string) => /\b(noindex|none)\b/.test(v);
  if (noindex(robotsMeta) || noindex(xRobots)) {
    f.push(
      finding("seo-noindex", [
        noindex(robotsMeta)
          ? evRaw(`<meta name="robots" content="${robotsMeta}">`)
          : evRaw(`HTTP header: X-Robots-Tag: ${xRobots}`),
      ])
    );
  } else {
    p.push(passed("seo-noindex"));
  }

  const pagePath = new URL(finalUrl).pathname;
  if (!robotsAllows(site.robotsTxt, "Googlebot", pagePath)) {
    f.push(
      finding("seo-robots-blocks-all", [
        ev(`robots.txt forbids Googlebot to read ${pagePath}`, `robots.txt zakazuje Googlebotu číst ${pagePath}`),
      ])
    );
  } else {
    p.push(passed("seo-robots-blocks-all"));
  }

  /* ---- sitemap ---- */
  if (site.sitemapUrls.length === 0) {
    f.push(
      finding("seo-sitemap-missing", [
        ev(
          `Checked: ${site.sitemapCheckedUrls.join(", ")} – none returned a valid sitemap.`,
          `Zkontrolováno: ${site.sitemapCheckedUrls.join(", ")} – žádná adresa nevrátila platnou sitemapu.`
        ),
      ])
    );
  } else {
    p.push(passed("seo-sitemap-missing"));
    const inRobots = site.robotsTxt ? /^\s*sitemap:/im.test(site.robotsTxt) : false;
    if (!inRobots) {
      f.push(
        finding("seo-sitemap-not-in-robots", [
          ev(
            `Sitemap found at ${site.sitemapUrls[0]}, but robots.txt has no “Sitemap:” line.`,
            `Sitemapa nalezena na ${site.sitemapUrls[0]}, ale robots.txt neobsahuje řádek „Sitemap:“.`
          ),
        ])
      );
    } else {
      p.push(passed("seo-sitemap-not-in-robots"));
    }
    sitemapDates(site, f, p);
  }

  /* ---- canonical ---- */
  const canonical = $('head link[rel="canonical"]').attr("href");
  if (!canonical) {
    f.push(finding("seo-canonical-missing", [evRaw(`URL: ${finalUrl}`)]));
  } else {
    p.push(passed("seo-canonical-missing"));
  }

  /* ---- HTTPS ---- */
  if (!finalUrl.startsWith("https://")) {
    f.push(evHttps(finalUrl));
  } else {
    p.push(passed("seo-https-missing"));
    if (site.httpRedirects === false) {
      f.push(
        finding("seo-http-no-redirect", [
          ev(
            `${finalUrl.replace("https://", "http://")} loads without redirecting to HTTPS.`,
            `${finalUrl.replace("https://", "http://")} se načte bez přesměrování na HTTPS.`
          ),
        ])
      );
    } else if (site.httpRedirects === true) {
      p.push(passed("seo-http-no-redirect"));
    }
    const hsts = page.headers["strict-transport-security"];
    if (!hsts) {
      f.push(
        finding("seo-hsts-missing", [
          ev(
            "The Strict-Transport-Security response header is not set.",
            "Hlavička odpovědi Strict-Transport-Security není nastavena."
          ),
        ])
      );
    } else {
      p.push(passed("seo-hsts-missing"));
    }
  }

  /* ---- viewport / mobile ---- */
  const viewport = $('head meta[name="viewport"]').attr("content") ?? "";
  if (!viewport) {
    f.push(finding("seo-viewport-missing", [evRaw(`URL: ${finalUrl}`)]));
  } else {
    p.push(passed("seo-viewport-missing"));
  }

  /* ---- Open Graph ---- */
  const ogTitle = $('head meta[property="og:title"]').attr("content");
  const ogImage = $('head meta[property="og:image"]').attr("content");
  if (!ogTitle && !ogImage) {
    f.push(
      finding("seo-og-missing", [
        ev(
          "No og:title, og:description or og:image meta tags found.",
          "Nenalezeny meta značky og:title, og:description ani og:image."
        ),
      ])
    );
  } else {
    p.push(passed("seo-og-missing"));
  }

  /* ---- favicon ---- */
  const favicon = $('head link[rel~="icon"], head link[rel="shortcut icon"], head link[rel="apple-touch-icon"]').length;
  if (favicon === 0 && !site.faviconIco) {
    f.push(
      finding("seo-favicon-missing", [
        ev(
          "No <link rel=\"icon\"> in <head> and no /favicon.ico file.",
          "V <head> není <link rel=\"icon\"> a neexistuje ani soubor /favicon.ico."
        ),
      ])
    );
  } else {
    p.push(passed("seo-favicon-missing"));
  }

  /* ---- compression ---- */
  const encoding = page.headers["content-encoding"] ?? "";
  if (!/gzip|br|zstd|deflate/.test(encoding)) {
    f.push(
      finding("seo-compression-missing", [
        ev(
          `Response Content-Encoding header: ${encoding || "(none)"} for a ${Math.round(page.htmlBytes / 1024)} kB page.`,
          `Hlavička odpovědi Content-Encoding: ${encoding || "(žádná)"} u stránky o velikosti ${Math.round(page.htmlBytes / 1024)} kB.`
        ),
      ])
    );
  } else {
    p.push(passed("seo-compression-missing"));
  }

  /* ---- TTFB ---- */
  if (page.ttfbMs > 1500) {
    f.push(
      finding("seo-ttfb-slow", [
        ev(
          `Server response took ${(page.ttfbMs / 1000).toFixed(1)} s (good is under 0.8 s). Measured once from our server; a repeat scan may vary.`,
          `Odpověď serveru trvala ${(page.ttfbMs / 1000).toFixed(1).replace(".", ",")} s (dobrá hodnota je do 0,8 s). Měřeno jednorázově z našeho serveru; opakovaný sken se může lišit.`
        ),
      ])
    );
  } else {
    p.push(passed("seo-ttfb-slow"));
  }

  /* ---- HTML size ---- */
  if (page.htmlBytes > 400_000) {
    f.push(
      finding("seo-html-too-large", [
        ev(
          `HTML size: ${Math.round(page.htmlBytes / 1024)} kB (typical pages are under 100 kB).`,
          `Velikost HTML: ${Math.round(page.htmlBytes / 1024)} kB (běžné stránky mají do 100 kB).`
        ),
      ])
    );
  } else {
    p.push(passed("seo-html-too-large"));
  }

  /* ---- internal links ---- */
  const bare = (h: string) => h.replace(/^www\./, "");
  const host = bare(new URL(finalUrl).hostname);
  const internal = $("a[href]")
    .map((_, el) => $(el).attr("href")!)
    .get()
    .filter((href) => {
      try {
        const u = new URL(href, finalUrl);
        return bare(u.hostname) === host && u.pathname !== new URL(finalUrl).pathname;
      } catch {
        return false;
      }
    });
  if (site.jsRendered) {
    // unknown: the menu may be added by a script
  } else if (internal.length < 3) {
    f.push(
      finding("seo-internal-links-few", [
        ev(
          `Only ${internal.length} internal link(s) found on the page.`,
          `Na stránce jsme našli jen ${internal.length} interních odkazů.`
        ),
      ])
    );
  } else {
    p.push(passed("seo-internal-links-few"));
  }

  return { findings: f, passed: p };
}

/** Room for time zones: "tomorrow" in Auckland is still today in Prague. */
const FUTURE_MS = 86_400_000;
/** Fewer pages with one date prove nothing. */
const MIN_SAME_DATES = 5;

/** <lastmod> is optional, so a page without it is never an error. */
function sitemapDates(site: SiteSnapshot, f: Finding[], p: PassedCheck[]) {
  if (!site.sitemapPages.length) return;
  const all = site.sitemapPages.length;
  const dated = site.sitemapPages.flatMap((x) => (x.lastmod ? [{ ...x, lastmod: x.lastmod, time: lastmodTime(x.lastmod) }] : []));
  const unreadable = dated.filter((x) => x.time === null);
  const future = dated.filter((x) => x.time !== null && x.time > Date.now() + FUTURE_MS);
  if (unreadable.length || future.length) {
    const examples = (list: typeof dated) => list.slice(0, 3).map((x) => evRaw(`• ${x.loc}: ${x.lastmod.slice(0, 60)}`));
    f.push(
      finding("seo-sitemap-lastmod", [
        ...(unreadable.length
          ? [ev(`Unreadable dates: ${unreadable.length} (addresses we read: ${all}).`, `Nečitelná data: ${unreadable.length} (načtených adres: ${all}).`), ...examples(unreadable)]
          : []),
        ...(future.length
          ? [ev(`Dates in the future: ${future.length} (addresses we read: ${all}).`, `Data v budoucnosti: ${future.length} (načtených adres: ${all}).`), ...examples(future)]
          : []),
      ])
    );
  } else if (!site.sitemapIncomplete) p.push(passed("seo-sitemap-lastmod"));

  const times = dated.flatMap((x) => x.time ?? []);
  // A generator that stamps "now" on every page takes a moment, hence the minute.
  const spread = times.reduce((a, b) => Math.max(a, b), -Infinity) - times.reduce((a, b) => Math.min(a, b), Infinity);
  if (spread > 60_000 || (!dated.length && !site.sitemapIncomplete)) p.push(passed("seo-sitemap-lastmod-same"));
  else if (times.length >= MIN_SAME_DATES && !site.sitemapIncomplete) {
    const sample = dated.find((x) => x.time !== null)!.lastmod;
    f.push(
      finding("seo-sitemap-lastmod-same", [
        ev(`All dated addresses we read (${times.length}) have the same time: ${sample}`, `Všechny načtené adresy s datem (${times.length}) mají stejný čas: ${sample}`),
      ])
    );
  }
}

function evHttps(finalUrl: string): Finding {
  return finding("seo-https-missing", [
    ev(`The site is served from ${finalUrl}`, `Web běží na adrese ${finalUrl}`),
  ]);
}
