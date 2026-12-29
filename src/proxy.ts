import { NextResponse, after } from "next/server";
import type { NextRequest } from "next/server";

const LOCALES = ["en", "cs"];

/** Where our own measuring script is served from (see the root layout). */
const SELF = "https://report.czech-this.com";
const DEV = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";

/**
 * Pages rendered per request (account, sign-in, reports) get a nonce, so an
 * injected inline script can't run where there is a session or text from other
 * people's websites. The public pages are prerendered for speed and can't carry
 * a nonce, hence 'unsafe-inline' there; they show nothing but our own copy.
 */
function csp(nonce: string | null): string {
  return [
    "default-src 'self'",
    `script-src 'self' ${nonce ? `'nonce-${nonce}'` : "'unsafe-inline'"} ${SELF}${DEV}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self' ${SELF}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

const BOTS = /Googlebot|bingbot|SeznamBot|Applebot|YandexBot|DuckDuckBot|OAI-SearchBot|ChatGPT-User|GPTBot|PerplexityBot|Perplexity-User|Claude-SearchBot|Claude-User|ClaudeBot|meta-externalagent|CCBot|Bytespider|Amazonbot/i;

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Czech Th!s Report crawler log; the key is secret, so it lives in env.
  const ua = request.headers.get("user-agent") ?? "";
  const botsKey = process.env.CTR_BOTS_KEY;
  if (botsKey && BOTS.test(ua)) {
    after(() =>
      fetch("https://report.czech-this.com/api/bots", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          s: "xErIOegcCsWG",
          k: botsKey,
          ua,
          ip: (request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for"))?.split(",")[0]?.trim() ?? "",
          path: pathname,
        }),
      }).catch(() => {})
    );
  }

  const hasLocale = LOCALES.some(
    (l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`)
  );
  if (hasLocale) {
    const [, locale, section] = pathname.split("/");
    // Saves a visitor without a session the trip through a loading screen; the real check is requireUser().
    if (section === "dashboard" && !request.cookies.has("ctr_session")) {
      const login = request.nextUrl.clone();
      login.pathname = `/${locale}/login`;
      login.search = "";
      return NextResponse.redirect(login, 307);
    }
    const perRequest = section === "dashboard" || section === "login" || section === "report" || section === "r";
    const policy = csp(perRequest ? btoa(crypto.randomUUID()) : null);
    const headers = new Headers(request.headers);
    // Next reads the nonce from here and puts it on its own scripts.
    if (perRequest) headers.set("content-security-policy", policy);
    const res = NextResponse.next({ request: { headers } });
    res.headers.set("content-security-policy", policy);
    return res;
  }

  // Prefer Czech for Czech/Slovak browsers, English otherwise
  const accept = request.headers.get("accept-language") ?? "";
  const locale = /^(cs|sk)\b/i.test(accept.split(",")[0] ?? "") ? "cs" : "en";
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url, 308);
}

export const config = {
  matcher: [
    // everything except api, static assets and metadata files
    "/((?!api|_next|favicon\\.ico|icon\\.svg|robots\\.txt|sitemap\\.xml|og\\.png|.*\\.(?:png|jpg|svg|webp|ico|txt|xml|js)).*)",
  ],
};
