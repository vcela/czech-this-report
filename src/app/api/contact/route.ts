import { NextRequest, NextResponse } from "next/server";
import { getReport, saveLead } from "@/lib/db";
import { isLocale } from "@/lib/i18n";
import { TO_EMAIL, sendMail } from "@/lib/mail";
import { leadMail } from "@/lib/mails";
import { logUse } from "@/lib/usage";
import { clientIp, rateLimited } from "@/lib/rateLimit";

const str = (v: unknown) => (typeof v === "string" ? v : "");

export async function POST(req: NextRequest) {
  if (rateLimited("contact", clientIp(req.headers), 5)) {
    return NextResponse.json({ error: "rate-limit" }, { status: 429 });
  }
  let body: Record<string, unknown>;
  try {
    body = Object(await req.json());
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  // honeypot field — bots fill it, humans never see it
  if (body.website) {
    return NextResponse.json({ ok: true });
  }
  const name = str(body.name).replace(/\s+/g, " ").trim().slice(0, 200);
  const email = str(body.email).trim().slice(0, 200);
  const message = str(body.message).trim().slice(0, 5000);
  if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const reportId = typeof body.reportId === "string" ? body.reportId.slice(0, 20) : undefined;

  try {
    saveLead({ reportId, name, email, message });
    logUse("lead");
  } catch (error) {
    console.error("Failed to save contact lead", error);
    return NextResponse.json({ error: "storage_error" }, { status: 500 });
  }

  // The lead is safely stored above regardless of e-mail outcome, so a
  // Resend failure (missing key, API error) must not fail the request.
  const locale = str(body.locale);
  const report = reportId ? getReport(reportId) : null;
  await sendMail(
    TO_EMAIL,
    leadMail({
      locale: isLocale(locale) ? locale : "en",
      name,
      email,
      message,
      report: report ? { id: report.id, host: new URL(report.finalUrl).hostname.replace(/^www\./, "") } : undefined,
    }),
    email
  );

  return NextResponse.json({ ok: true });
}
