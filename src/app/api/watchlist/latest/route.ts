import { NextResponse } from "next/server";
import { clientKey, rateLimit, requireSameOrigin } from "../../../../lib/security";
import { latestDetails } from "../../../../lib/watchlistAlertRun";
import { cleanPrograms } from "../../../../lib/watchlistInput";

/** Newest details for a list kept only in the visitor's browser. The list is compared and forgotten. */
export async function POST(request: Request) {
  const originError = requireSameOrigin(request); if (originError) return originError;
  const limited = rateLimit(`watchlist-latest:${clientKey(request)}`, 60, 15 * 60_000); if (limited) return limited;
  let programs;
  try { programs = cleanPrograms((await request.json() as { watchlist?: unknown }).watchlist); }
  catch { return NextResponse.json({ error: "Invalid watchlist." }, { status: 400 }); }
  try { return NextResponse.json({ watchlist: await latestDetails(programs) }, { headers: { "Cache-Control": "private, no-store" } }); }
  catch { return NextResponse.json({ error: "The latest details are not available right now." }, { status: 503 }); }
}
