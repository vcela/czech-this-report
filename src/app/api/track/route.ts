import { NextRequest } from "next/server";
import { clientIp, rateLimited } from "@/lib/rateLimit";
import { countClientView } from "@/lib/clientReports";
import { CLIENT_EVENTS, logUse } from "@/lib/usage";

/** Counts what people do in the tool: only the names listed in usage.ts, never anything about the visitor. */
export async function POST(req: NextRequest) {
  const none = new Response(null, { status: 204 });
  if (rateLimited("track", clientIp(req.headers), 60)) return none;
  const kind = (await req.text().catch(() => "")).slice(0, 40);
  const known = CLIENT_EVENTS.find((k) => k === kind);
  if (known) logUse(known);
  else if (kind.startsWith("client:") && countClientView(kind.slice(7))) logUse("client-view");
  return none;
}
