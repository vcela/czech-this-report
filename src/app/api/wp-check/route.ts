import { NextRequest, NextResponse } from "next/server";
import { assertPublicHost, normalizeUrl } from "@/lib/audit/fetcher";
import { AuditError } from "@/lib/audit/run";
import { isLocale } from "@/lib/i18n";
import { clientIp, rateLimited } from "@/lib/rateLimit";
import { logUse } from "@/lib/usage";
import { NotWordPress, checkWordPress } from "@/lib/wpCheck";

export const maxDuration = 120;

const MAX_CONCURRENT = 3;
let running = 0;

/** Runs the check and returns it. Nothing about the website is stored: the result would be a list of its weak spots. */
export async function POST(req: NextRequest) {
  const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
  if (rateLimited("wp-check", clientIp(req.headers), 6)) return fail("rate-limit", 429);
  if (running >= MAX_CONCURRENT) return fail("busy", 429);

  let url: string;
  let locale: string;
  try {
    const body = Object(await req.json()) as { url?: unknown; locale?: unknown; mine?: unknown };
    if (typeof body.url !== "string" || body.url.length > 2000) throw new Error();
    if (body.mine !== true) return fail("consent", 400);
    url = normalizeUrl(body.url);
    assertPublicHost(url);
    locale = String(body.locale);
  } catch {
    return fail("invalid-url", 400);
  }

  running++;
  try {
    const result = await checkWordPress(url, isLocale(locale) ? locale : "en");
    logUse("wp-check");
    return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof NotWordPress) return fail("not-wordpress", 422);
    if (e instanceof AuditError) return fail(e.code, 422);
    return fail("unreachable", 422); // DNS, timeout, refused
  } finally {
    running--;
  }
}
