import { randomBytes } from "node:crypto";
import { assertPublicHost, fetchSite, isBotWall, normalizeUrl, type FetchedPage } from "./fetcher";
import { runSeoChecks } from "./checks/seo";
import { runAiChecks } from "./checks/ai";
import { runA11yChecks, warmUpA11y, type A11yResult } from "./checks/a11y";
import { pageContent } from "./content";
import { rescore } from "./score";
import { detectWordPress, versionStatus } from "./wordpress";
import type { AuditErrorCode, AuditStep, Report } from "./types";

// Plain node:crypto rather than nanoid, so this module stays require()-able from
// the audit worker — nanoid v5 is ESM-only and the worker is compiled to CommonJS.
const ID_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
function newId(): string {
  let id = "";
  for (const byte of randomBytes(10)) id += ID_ALPHABET[byte % ID_ALPHABET.length];
  return id;
}

export interface AuditHooks {
  onStep?: (step: AuditStep) => void;
  /** Final address, as soon as it is known: PageSpeed can start while our checks run. */
  onPage?: (page: Pick<FetchedPage, "finalUrl" | "ttfbMs" | "htmlBytes">) => void;
  /** Finished report without the full accessibility test, in case that one takes too long. */
  onFallback?: (report: Report) => void;
  /** Awaited before the accessibility test, which then blocks the process. */
  settle?: () => Promise<void>;
}

/** Everything we measure ourselves. PageSpeed is added later by applyPsi(). */
export async function runAudit(inputUrl: string, prevId?: string, hooks: AuditHooks = {}): Promise<Report> {
  const started = Date.now();
  const url = normalizeUrl(inputUrl);
  assertPublicHost(url);
  hooks.onStep?.("page");

  const site = await fetchSite(url, (page) => {
    if (isBotWall(page)) throw new AuditError(`The site refused our robot (HTTP ${page.status})`, "blocked");
    if (!page.ok) throw new AuditError(`The site responded with HTTP ${page.status}`, "site-error");
    const type = page.headers["content-type"] ?? "";
    if (type ? !/html|xml/i.test(type) : !/^\s*</.test(page.html)) throw new AuditError(`Not a web page: ${type}`, "not-html");
    hooks.onPage?.({ finalUrl: page.finalUrl, ttfbMs: page.ttfbMs, htmlBytes: page.htmlBytes });
    hooks.onStep?.("files");
    warmUpA11y();
  });

  hooks.onStep?.("content");
  const wordpress = detectWordPress(site.page, site.$);
  if (wordpress?.version) wordpress.versionStatus = await versionStatus(wordpress.version);
  const ai = runAiChecks(site);
  const seo = runSeoChecks(site);
  const content = pageContent(site);
  const base = {
    id: newId(),
    url,
    finalUrl: site.page.finalUrl,
    siteTitle: site.$("head > title").first().text().trim() || null,
    createdAt: new Date().toISOString(),
    perf: { source: "pending" as const, ttfbMs: site.page.ttfbMs, htmlBytes: site.page.htmlBytes },
    prevId,
    ...(site.jsRendered ? { jsRendered: true } : {}),
    ...(wordpress ? { wordpress } : {}),
    ...(content ? { content } : {}),
  };
  const build = (a11y: A11yResult): Report =>
    rescore({
      ...base,
      overall: 0,
      pillars: {} as Report["pillars"],
      findings: [...seo.findings, ...ai.findings, ...a11y.findings],
      passed: [...seo.passed, ...ai.passed, ...a11y.passed],
      a11y: a11y.summary,
      durationMs: Date.now() - started,
    });

  hooks.onStep?.("a11y");
  if (hooks.onFallback) hooks.onFallback(build(await runA11yChecks(site, false)));
  await hooks.settle?.();
  return build(await runA11yChecks(site));
}

export class AuditError extends Error {
  constructor(
    message: string,
    public code: AuditErrorCode
  ) {
    super(message);
  }
}
