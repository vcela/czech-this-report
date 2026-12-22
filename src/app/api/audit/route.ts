import { NextRequest, NextResponse } from "next/server";
import { AuditError } from "@/lib/audit/run";
import { auditSlotFree, runAuditIsolated } from "@/lib/audit/isolate";
import { saveReport } from "@/lib/db";
import { clientIp, rateLimited } from "@/lib/rateLimit";

export const maxDuration = 120;

export async function POST(req: NextRequest) {
  if (rateLimited("audit", clientIp(req.headers), 10)) {
    return NextResponse.json({ error: "rate-limit" }, { status: 429 });
  }

  // concurrency cap lives in isolate.ts (shared with scheduled site audits)
  if (!auditSlotFree()) {
    // the client already renders `rate-limit` as "try again in a moment"
    return NextResponse.json({ error: "rate-limit" }, { status: 429 });
  }

  let body: { url?: string; prevId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid-url" }, { status: 400 });
  }
  if (!body.url || typeof body.url !== "string" || body.url.length > 2000) {
    return NextResponse.json({ error: "invalid-url" }, { status: 400 });
  }

  try {
    const report = await runAuditIsolated(
      body.url,
      typeof body.prevId === "string" ? body.prevId.slice(0, 20) : undefined
    );
    saveReport(report);
    return NextResponse.json({ id: report.id });
  } catch (e) {
    if (e instanceof AuditError) {
      return NextResponse.json({ error: e.code, message: e.message }, { status: 422 });
    }
    const msg = e instanceof Error ? e.message : "unknown";
    if (/Unsupported protocol|Invalid hostname|Invalid URL|Private or local/.test(msg)) {
      return NextResponse.json({ error: "invalid-url" }, { status: 400 });
    }
    // fetch failures (DNS, timeout, refused)
    return NextResponse.json({ error: "unreachable" }, { status: 422 });
  }
}
