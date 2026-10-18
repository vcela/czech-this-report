import { NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { getSite } from "@/lib/sites";
import { wordpressPlugin } from "@/lib/setup";

/** The site's WordPress mu-plugin; owner only, because it carries the secret crawler key. */
export async function GET(req: NextRequest) {
  const user = await getUser();
  const site = user && getSite(user.id, req.nextUrl.searchParams.get("site") ?? "");
  if (!site) return new Response("Not found", { status: 404 });
  return new Response(wordpressPlugin(site), {
    headers: {
      "content-type": "application/x-httpd-php; charset=utf-8",
      "content-disposition": 'attachment; filename="czech-this-report.php"',
      "cache-control": "private, no-store",
    },
  });
}
