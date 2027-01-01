import { NextResponse } from "next/server";
import { consumeDurableRateLimit } from "../../../../lib/durableStore";
import { isDaytime } from "../../../../lib/torontoTime";
import { runWatchlistAlerts } from "../../../../lib/watchlistAlertRun";

export const maxDuration = 60;
const everyMs = 25 * 60_000;
let startedAt = 0;

/**
 * Called by free timers, which hold no password. That is safe because a call can only start the usual check, at most
 * once every 25 minutes however often it is called, and the answer says nothing about anyone's watchlist.
 */
export async function POST(request: Request) {
  const answer = (started: boolean) => NextResponse.json({ ok: true, started }, { headers: { "Cache-Control": "no-store" } });
  if (!isDaytime(new Date()) || Date.now() - startedAt < everyMs) return answer(false);
  try {
    if ((await consumeDurableRateLimit("watchlist-check", everyMs)).count > 1) return answer(false);
    startedAt = Date.now();
    await runWatchlistAlerts(process.env.LOCALPLAY_PUBLIC_URL || new URL(request.url).origin);
    return answer(true);
  } catch (error) {
    console.error("The watchlist check failed.", error instanceof Error ? error.message : "");
    return NextResponse.json({ error: "The watchlist check could not finish." }, { status: 503 });
  }
}
