import { NextRequest, NextResponse } from "next/server";
import { AuditError } from "@/lib/audit/run";
import { auditSlotFree } from "@/lib/audit/isolate";
import { assertPublicHost, normalizeUrl } from "@/lib/audit/fetcher";
import { startAudit } from "@/lib/startAudit";
import { clientIp, rateLimited } from "@/lib/rateLimit";

export const maxDuration = 120;

/**
 * Answers with one JSON object per line while the audit runs:
 * {"step":"files"} … then {"id":"…"} or {"error":"…"}.
 * Mistakes known in advance still come back as a plain 400/429.
 */
export async function POST(req: NextRequest) {
  const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
  if (rateLimited("audit", clientIp(req.headers), 10)) return fail("rate-limit", 429);
  // concurrency cap lives in isolate.ts (shared with scheduled site audits)
  if (!auditSlotFree()) return fail("busy", 429);

  let url: string;
  let prevId: string | undefined;
  try {
    const body = (await req.json()) as { url?: unknown; prevId?: unknown };
    if (typeof body.url !== "string" || body.url.length > 2000) throw new Error();
    url = normalizeUrl(body.url);
    assertPublicHost(url);
    if (typeof body.prevId === "string") prevId = body.prevId.slice(0, 20);
  } catch {
    return fail("invalid-url", 400);
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const line = (o: object) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(o) + "\n"));
        } catch {
          /* the visitor left; the audit still finishes and is stored */
        }
      };
      try {
        const { report } = await startAudit(url, { prevId, source: "public", onStep: (step) => line({ step }) });
        line({ id: report.id });
      } catch (e) {
        // anything that isn't ours is a network failure (DNS, timeout, refused)
        line({ error: e instanceof AuditError ? e.code : "unreachable" });
      }
      try {
        controller.close();
      } catch {
        /* already closed */
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
}
