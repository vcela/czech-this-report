import assert from "node:assert/strict";
import { test } from "node:test";
import * as cheerio from "cheerio";
import { robotsAllows } from "./robots";
import { applyPsi } from "./applyPsi";
import { parsePsi } from "./psi";
import { scorePillar } from "./score";
import { finding } from "./build";
import { runAiChecks } from "./checks/ai";
import { runA11yChecks } from "./checks/a11y";
import { isBotWall, isJsRendered, type FetchedPage, type SiteSnapshot } from "./fetcher";
import { detectWordPress, versionStatus } from "./wordpress";
import type { Report } from "./types";

test("robots.txt follows RFC 9309", () => {
  const grouped = "User-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /\n\nUser-agent: *\nDisallow: /admin\n";
  assert.equal(robotsAllows(grouped, "GPTBot"), false);
  assert.equal(robotsAllows(grouped, "claudebot"), false);
  assert.equal(robotsAllows(grouped, "Googlebot"), true);
  assert.equal(robotsAllows(grouped, "Googlebot", "/admin/x"), false);
  // several agents above one group, `*` not the last one
  assert.equal(robotsAllows("User-agent: *\nUser-agent: Foo\nDisallow: /", "Googlebot"), false);
  // longest match wins, Allow wins a tie, empty Disallow allows
  assert.equal(robotsAllows("User-agent: *\nDisallow: /\nAllow: /cs", "x", "/cs/a"), true);
  assert.equal(robotsAllows("User-agent: *\nDisallow: /a\nAllow: /a", "x", "/a"), true);
  assert.equal(robotsAllows("User-agent: *\nDisallow:", "x"), true);
  // merged groups, wildcards, anchors
  assert.equal(robotsAllows("User-agent: x\nAllow: /b\nUser-agent: x\nDisallow: /", "x", "/a"), false);
  assert.equal(robotsAllows("User-agent: *\nDisallow: /*.pdf$", "x", "/a/b.pdf"), false);
  assert.equal(robotsAllows("User-agent: *\nDisallow: /*.pdf$", "x", "/a/b.pdf?x"), true);
  assert.equal(robotsAllows(null, "x"), true);
});

const page = (html: string, over: Partial<FetchedPage> = {}): FetchedPage => ({
  ok: true, status: 200, finalUrl: "https://example.com/", html, headers: { "content-type": "text/html" },
  ttfbMs: 100, htmlBytes: html.length, setCookieNames: [], ...over,
});
const site = (html: string, robotsTxt: string | null = null): SiteSnapshot => {
  const p = page(html);
  const $ = cheerio.load(html);
  return {
    requestedUrl: p.finalUrl, page: p, $, robotsTxt, robotsStatus: 200, sitemapUrls: [], sitemapCheckedUrls: [], sitemapPages: [], sitemapIncomplete: false,
    llmsTxt: null, httpRedirects: true, faviconIco: false, jsRendered: isJsRendered($),
  };
};

test("bot walls and client-rendered pages are recognised", () => {
  assert.equal(isBotWall(page("x", { ok: false, status: 403, headers: { "cf-mitigated": "challenge" } })), true);
  assert.equal(isBotWall(page("<title>Just a moment...</title><script>window._cf_chl_opt={}</script>")), true);
  assert.equal(isBotWall(page("<h1>Hello</h1>")), false);
  assert.equal(isJsRendered(cheerio.load('<div id="root"></div><script src="/a.js"></script>')), true);
  assert.equal(isJsRendered(cheerio.load(`<div id="root"><p>${"word ".repeat(200)}</p></div><script src="/a.js"></script>`)), false);
});

test("search bots and training bots are reported apart; nested JSON-LD counts", () => {
  const ids = (r: { findings: { checkId: string }[] }) => r.findings.map((f) => f.checkId);
  assert.ok(ids(runAiChecks(site("<p>x</p>", "User-agent: GPTBot\nDisallow: /"))).includes("ai-training-blocked"));
  assert.ok(!ids(runAiChecks(site("<p>x</p>", "User-agent: GPTBot\nDisallow: /"))).includes("ai-crawlers-blocked"));
  assert.ok(ids(runAiChecks(site("<p>x</p>", "User-agent: *\nDisallow: /"))).includes("ai-crawlers-blocked"));
  const nested = `<script type="application/ld+json">{"@type":"WebPage","publisher":{"@type":"Organization","sameAs":["https://x.y"]}}</script>`;
  const r = ids(runAiChecks(site(nested)));
  assert.ok(!r.includes("ai-org-schema-missing") && !r.includes("ai-sameas-missing"));
});

test("a critical finding keeps the pillar out of the green band", () => {
  assert.equal(scorePillar("seo", [finding("seo-noindex", [])]).score, 69);
});

test("axe reports the true number of affected elements", async () => {
  const r = await runA11yChecks(site(`<html lang="cs"><title>t</title><main>${'<img src="a.png">'.repeat(9)}</main></html>`));
  const alt = r.findings.find((f) => f.checkId === "a11y-img-alt");
  assert.match(alt!.evidence[0].en, /: 9$/);
  assert.equal(r.summary.conformance, "below-a");
});

test("PageSpeed data completes a report once, and twice changes nothing", () => {
  const psi = parsePsi({
    loadingExperience: { overall_category: "SLOW", metrics: { LARGEST_CONTENTFUL_PAINT_MS: { percentile: 4100, category: "SLOW" }, CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 12, category: "AVERAGE" } } },
    lighthouseResult: {
      categories: { performance: { score: 0.62 }, accessibility: { score: 0.9 } },
      audits: {
        "largest-contentful-paint": { numericValue: 3900 }, "total-blocking-time": { numericValue: 310 },
        "color-contrast": { score: 0, details: { items: [{ node: { selector: "p.x", explanation: "Ratio 2.1" } }] } },
        "target-size": { score: 1 },
      },
    },
  }, { ttfbMs: 100, htmlBytes: 5 })!;
  assert.equal(psi.perf.tbtMs, 310);
  assert.equal(psi.perf.inpMs, undefined);
  assert.equal(psi.perf.field!.cls, 0.12);
  const base = {
    findings: [], passed: [], pillars: {}, overall: 100, perf: { source: "pending" },
    a11y: { axeViolationCount: 0, axePassCount: 1, conformance: "aa", automatedCoverageNote: true },
  } as unknown as Report;
  const once = applyPsi(base, psi);
  assert.deepEqual(once.findings.map((f) => f.checkId).sort(), ["a11y-contrast", "seo-cwv-poor"]);
  assert.equal(once.a11y.conformance, "a");
  assert.deepEqual(applyPsi(once, psi), once);
});

test("WordPress is recognised from the site's own files only", async () => {
  const wp = (html: string, headers = {}) => detectWordPress(page(html, { headers }), cheerio.load(html));
  assert.deepEqual(
    wp(`<meta name="generator" content="WordPress 6.4.2"><link rel="stylesheet" href="/wp-content/themes/astra/style.css">
        <script src="https://www.example.com/wp-content/plugins/elementor/a.js?ver=3"></script><script src="https://cdn.example.com/wp-content/plugins/contact-form-7/b.js"></script>`),
    { version: "6.4.2", theme: "astra", plugins: ["contact-form-7", "elementor"] }
  );
  assert.equal(wp(`<img src="https://jiny-web.cz/wp-content/plugins/x/a.png"><p>/wp-content/plugins/y/</p>`), null);
  assert.equal(wp(`<meta name="generator" content="Joomla! 5">`), null);
  assert.deepEqual(wp("<p>x</p>", { link: '<https://example.com/wp-json/>; rel="https://api.w.org/"' }), { version: undefined, theme: undefined, plugins: [] });
  assert.equal(wp(`<script src="/wp-includes/js/a.js"></script>`)?.version, undefined);

  const list = async () => new Response(JSON.stringify({ "6.4.2": "insecure", "7.1.2": "latest" }));
  assert.equal(await versionStatus("6.4.2", list), "insecure");
  assert.equal(await versionStatus("9.9", list), undefined);
  assert.equal(await versionStatus("6.4.2", async () => { throw new Error("down"); }), undefined);
});
