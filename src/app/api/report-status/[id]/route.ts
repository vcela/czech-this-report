import { getReport } from "@/lib/db";

/** Whether PageSpeed is still running; an unknown report counts as finished. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return Response.json({ pending: getReport(id)?.perf.source === "pending" }, { headers: { "cache-control": "no-store" } });
}
