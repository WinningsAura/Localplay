import { mayCountVisit } from "../../../lib/visitorCounter";

/** Tells the page whether to load Vercel's visitor counter. Nothing is saved. */
export async function GET(request: Request) {
  return Response.json({ count: mayCountVisit(request.headers, process.env.VERCEL_ENV) }, { headers: { "Cache-Control": "private, no-store" } });
}
