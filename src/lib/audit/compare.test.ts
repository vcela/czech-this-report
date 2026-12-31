process.env.AUDIT_ALLOW_PRIVATE = "1"; // must stay above the imports: the test server runs on this machine
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import * as cheerio from "cheerio";
import { applyPsi } from "./applyPsi";
import { ev, finding, passed } from "./build";
import { runSeoChecks } from "./checks/seo";
import { compareReports, sameAddress, scoreComparable, type Comparison } from "./compare";
import { pageContent, pageDateModified, textFingerprint } from "./content";
import { fetchSite, type SiteSnapshot } from "./fetcher";
import type { PsiResult } from "./psi";
import { rescore } from "./score";
import { lastmodTime, parseSitemap, type SitemapUrl } from "./sitemap";
import type { Report } from "./types";

const report = (bad: string[], ok: string[], over: Partial<Report> = {}): Report =>
  rescore({
    id: "x", url: "https://example.com/", finalUrl: "https://example.com/", siteTitle: null, createdAt: "", overall: 0, durationMs: 0,
    pillars: {} as Report["pillars"], perf: { source: "psi" }, a11y: { axeViolationCount: 0, axePassCount: 0, conformance: "aa", automatedCoverageNote: true },
    findings: bad.map((id) => finding(id, [ev("now", "teď")])), passed: ok.map(passed), ...over,
  });
const states = (c: Comparison) => Object.fromEntries(c.changes.map((x) => [x.checkId, x.trend ? `${x.state}:${x.trend}` : x.state]));
const diff = (now: Report, prev: Report) => states(compareReports(now, prev));

const psi = (performanceScore: number, contrastFailed = false): PsiResult => ({
  perf: { source: "psi", performanceScore }, contrast: { failed: contrastFailed, total: 1, nodes: [] }, targetSize: { failed: false, total: 0, nodes: [] }, screenshot: null,
});

test("every state of a finding", () => {
  const prev = report(["seo-title-missing", "seo-h1-missing", "seo-privacy-policy-missing"], ["seo-noindex"]);
  const now = report(["seo-h1-missing", "seo-noindex", "seo-sitemap-lastmod"], ["seo-title-missing"]);
  assert.deepEqual(diff(now, prev), {
    "seo-title-missing": "fixed", "seo-h1-missing": "persists", "seo-noindex": "broken",
    "seo-privacy-policy-missing": "unverified", "seo-sitemap-lastmod": "new", // a check added between the audits
  });
  assert.equal(compareReports(now, prev).changes.find((c) => c.checkId === "seo-h1-missing")!.finding!.evidence[0].cs, "teď");
  assert.equal(scoreComparable(compareReports(now, prev), now, "seo"), false);
  assert.equal(scoreComparable(compareReports(now, prev), now, "ai"), true);
});

test("PageSpeed: pending claims nothing, unavailable is unverified, unchanged is unchanged", () => {
  const raw = report(["seo-h1-missing"], ["seo-noindex"], { perf: { source: "pending" } });
  const slow = applyPsi(raw, psi(30, true));
  assert.deepEqual(diff(raw, slow), { "seo-h1-missing": "persists", "seo-cwv-poor": "waiting", "a11y-contrast": "waiting" });
  assert.equal(scoreComparable(compareReports(raw, slow), raw, "seo"), false);
  assert.deepEqual(diff(applyPsi(raw, null), slow), { "seo-h1-missing": "persists", "seo-cwv-poor": "unverified", "a11y-contrast": "unverified" });
  assert.deepEqual(diff(applyPsi(raw, psi(30, true)), slow), { "seo-h1-missing": "persists", "seo-cwv-poor": "persists", "a11y-contrast": "persists" });
  // the first audit had no speed test: a slow page is news to us, not to the website
  assert.deepEqual(diff(slow, applyPsi(raw, null)), { "seo-h1-missing": "persists", "seo-cwv-poor": "new", "a11y-contrast": "new" });
});

test("two degrees of slowness are one problem", () => {
  const raw = report([], [], { perf: { source: "pending" } });
  const [poor, middling, fast] = [30, 70, 95].map((n) => applyPsi(raw, psi(n)));
  assert.deepEqual(diff(middling, poor), { "seo-cwv-improve": "persists:better" });
  assert.deepEqual(diff(poor, middling), { "seo-cwv-poor": "persists:worse" });
  assert.deepEqual(diff(fast, poor), { "seo-cwv-poor": "fixed" });
  assert.deepEqual(diff(fast, middling), { "seo-cwv-improve": "fixed" });
  assert.deepEqual(diff(middling, fast), { "seo-cwv-improve": "broken" });
});

test("a page that turned empty without JavaScript fixes nothing", () => {
  const full = report(["a11y-img-alt", "seo-h1-missing", "ai-faq-missing"], []);
  const shell = report(["ai-js-rendered"], ["a11y-img-alt"], { jsRendered: true });
  assert.deepEqual(diff(shell, full), { "ai-js-rendered": "new", "a11y-img-alt": "unverified", "seo-h1-missing": "unverified", "ai-faq-missing": "unverified" });
  assert.equal(diff(full, shell)["a11y-img-alt"], "new");
});

test("only reports of one address are compared", () => {
  const at = (url: string, finalUrl = url) => ({ url, finalUrl });
  assert.ok(sameAddress(at("http://example.com", "https://www.example.com/"), at("https://example.com/#x")));
  assert.ok(sameAddress(at("https://example.com/en"), at("https://example.com/", "https://example.com/en/")));
  assert.ok(!sameAddress(at("https://example.com/a"), at("https://example.com/b")));
  assert.ok(!sameAddress(at("https://example.com/?id=1"), at("https://example.com/?id=2")));
  assert.ok(!sameAddress(at("https://example.com/"), at("https://example.org/")));
});

test("sitemap parser and dates", () => {
  const s = parseSitemap(`<urlset xmlns="x"><url><loc> https://a.cz/?a=1&amp;b=2 </loc><lastmod>2026-01-02</lastmod></url><url><loc><![CDATA[https://a.cz/b]]></loc><lastmod></lastmod></url><url><loc>https://a.cz/cut`)!;
  assert.deepEqual(s.urls, [{ loc: "https://a.cz/?a=1&b=2", lastmod: "2026-01-02" }, { loc: "https://a.cz/b" }]);
  assert.deepEqual(parseSitemap("<sitemapindex><sitemap><loc>https://a.cz/1.xml</loc></sitemap></sitemapindex>"), { children: ["https://a.cz/1.xml"], urls: [] });
  assert.equal(parseSitemap("<html>"), null);
  const started = Date.now();
  parseSitemap("<urlset>" + "<url><loc>".repeat(50_000));
  assert.ok(Date.now() - started < 1000, "a hostile file must not hang the parser");

  assert.equal(lastmodTime("2026-01-02T10:00:00+01:00"), Date.UTC(2026, 0, 2, 9));
  assert.equal(lastmodTime("2026-01-02T10:00:00.123Z"), Date.UTC(2026, 0, 2, 10));
  assert.equal(lastmodTime("2026"), Date.UTC(2026, 0, 1));
  for (const bad of ["2026-02-30", "2026-13-01", "01.02.2026", "2026-01-02 10:00", "yesterday"]) assert.equal(lastmodTime(bad), null, bad);
});

const TEXT = "Vyrábíme ruční keramiku z české hlíny a prodáváme ji v malé dílně na kraji města ".repeat(4);
const snapshot = (html: string, sitemapPages: SitemapUrl[] = [], over: Partial<SiteSnapshot> = {}): SiteSnapshot => ({
  requestedUrl: "https://example.com/",
  page: { ok: true, status: 200, finalUrl: "https://example.com/", html, headers: {}, ttfbMs: 1, htmlBytes: 1, setCookieNames: [] },
  $: cheerio.load(html), robotsTxt: null, robotsStatus: 200, sitemapUrls: ["https://example.com/sitemap.xml"], sitemapCheckedUrls: [],
  sitemapPages, sitemapIncomplete: false, llmsTxt: null, httpRedirects: true, faviconIco: true, jsRendered: false, ...over,
});

test("sitemap dates: unreadable, future, all the same, optional", () => {
  const pages = (...dates: (string | undefined)[]) => dates.map((lastmod, i) => ({ loc: `https://example.com/${i}`, lastmod }));
  const run = (p: SitemapUrl[], over: Partial<SiteSnapshot> = {}) => {
    const r = runSeoChecks(snapshot("<p>x</p>", p, over));
    const of = (id: string) => (r.findings.some((f) => f.checkId === id) ? "bad" : r.passed.some((x) => x.checkId === id) ? "ok" : "none");
    return [of("seo-sitemap-lastmod"), of("seo-sitemap-lastmod-same")];
  };
  const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
  assert.deepEqual(run(pages(undefined, undefined)), ["ok", "ok"]);
  assert.deepEqual(run(pages("2026-01-01", "2026-02-01")), ["ok", "ok"]);
  assert.deepEqual(run(pages("nesmysl", "2026-02-01")), ["bad", "none"]);
  assert.deepEqual(run(pages("2026-01-01", inHours(12))), ["ok", "ok"]);
  assert.deepEqual(run(pages("2026-01-01", inHours(48))), ["bad", "ok"]);
  assert.deepEqual(run(pages(...Array(5).fill("2026-01-01"))), ["ok", "bad"]);
  assert.deepEqual(run(pages(...Array(4).fill("2026-01-01"))), ["ok", "none"]);
  assert.deepEqual(run([]), ["none", "none"]);
  // part of the sitemaps didn't load: neither a pass nor a guess
  assert.deepEqual(run(pages(...Array(5).fill("2026-01-01")), { sitemapIncomplete: true }), ["none", "none"]);
});

test("a date that moved without the text", () => {
  const html = (extra: string, modified: string, text = TEXT) =>
    `<header>menu</header><main><p>${text}</p><p>${extra}</p></main><script type="application/ld+json">{"@graph":[{"@type":"WebPage","dateModified":"${modified}","hasPart":{"dateModified":"2030-01-01"}}]}</script>`;
  const at = (h: string, lastmod: string) => report([], [], { content: pageContent(snapshot(h, [{ loc: "http://www.example.com", lastmod }])) });
  const prev = at(html("Dnes je pondělí 4. ledna 2027, 1 254 návštěv, před 3 dny", "2026-01-01"), "2026-01-01");
  const moved = (now: Report) => compareReports(now, prev).movedDates.map((d) => d.source);
  const today = "Dnes je úterý 5. února 2027, 1 301 návštěv, před 1 dnem";
  assert.deepEqual(moved(at(html(today, "2026-03-01"), "2026-02-01")), ["sitemap", "schema"]);
  assert.deepEqual(moved(at(html(today, "2026-01-01"), "2026-01-01")), []);
  assert.deepEqual(moved(at(html(today, "2025-01-01"), "2025-01-01")), [], "a date that went back claims no update");
  assert.deepEqual(moved(at(html(today, "2026-03-01", TEXT + "Nově i glazury."), "2026-02-01")), []);
  assert.deepEqual(moved(report([], [])), [], "reports from before have no fingerprint");
  assert.equal(pageDateModified(cheerio.load(html("", "2026-01-01"))), "2026-01-01");
  assert.equal(textFingerprint(cheerio.load("<p>krátký text</p>")), null);
});

test("sitemaps are read within limits and a failed one is admitted", async () => {
  const hits: string[] = [];
  let broken = false;
  const server = createServer((req, res) => {
    const path = req.url!;
    hits.push(path);
    const base = `http://${req.headers.host}`;
    if (path === "/") return res.setHeader("content-type", "text/html").end(`<p>${TEXT}</p>`);
    if (path === "/robots.txt") return res.end("Sitemap: /index.xml");
    if (path === "/index.xml") return res.end(`<sitemapindex>${[...Array(9).keys()].map((i) => `<sitemap><loc>${base}/s${i}.xml</loc></sitemap>`).join("")}<sitemap><loc>https://example.org/x.xml</loc></sitemap></sitemapindex>`);
    if (broken && path === "/s1.xml") return res.writeHead(500).end();
    if (path === "/s0.xml") return res.end(`<urlset>${`<url><loc>${base}/a</loc></url>`.repeat(50_000)}</urlset>`);
    if (/^\/s\d/.test(path)) return res.end(`<urlset><url><loc>${base}/</loc><lastmod>2026-01-01</lastmod></url></urlset>`);
    res.writeHead(404).end();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  try {
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
    const site = await fetchSite(url);
    assert.deepEqual(site.sitemapUrls, [`${url}index.xml`]);
    assert.equal(hits.filter((h) => /^\/s\d/.test(h)).length, 5);
    assert.ok(site.sitemapPages.length > 1000 && site.sitemapPages.length < 20_000, String(site.sitemapPages.length));
    assert.equal(site.sitemapIncomplete, false);
    assert.equal(pageContent(site)!.lastmod, "2026-01-01");
    broken = true;
    assert.equal((await fetchSite(url)).sitemapIncomplete, true);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
