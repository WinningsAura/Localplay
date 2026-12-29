import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runWatchlistAlerts } from "../../../../lib/watchlistAlertRun";

export const maxDuration = 60;

/** Vercel sends CRON_SECRET with its scheduled request. The listing refresh sends LOCALPLAY_CRON_SECRET. */
function authorized(request: Request) {
  const supplied = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer /, "") || "");
  return [process.env.CRON_SECRET, process.env.LOCALPLAY_CRON_SECRET].some((secret) => {
    const expected = Buffer.from(secret || "");
    return expected.length >= 16 && expected.length === supplied.length && timingSafeEqual(expected, supplied);
  });
}

async function run(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, ...await runWatchlistAlerts(process.env.LOCALPLAY_PUBLIC_URL || new URL(request.url).origin) });
  } catch (error) {
    console.error("The watchlist alert check failed.", error instanceof Error ? error.message : "");
    return NextResponse.json({ error: "The watchlist check could not finish." }, { status: 503 });
  }
}

export const GET = run;
/** Any posted program list is ignored: alerts always compare with what visitors currently see. */
export const POST = run;
