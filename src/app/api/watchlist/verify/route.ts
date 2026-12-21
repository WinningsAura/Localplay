import { NextResponse } from "next/server";
import { subscriberByVerification, token, tokenHash, updateSubscribers } from "../../../../lib/watchlistStore";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = url.searchParams.get("token") || "";
  const session = token(); let verified = false;
  await updateSubscribers((items) => { const subscriber = subscriberByVerification(items, raw); if (!subscriber || !subscriber.verificationExpiresAt || new Date(subscriber.verificationExpiresAt) < new Date()) return items; subscriber.verifiedAt = new Date().toISOString(); subscriber.watchlist = subscriber.pendingWatchlist || subscriber.watchlist; subscriber.sessionHash = tokenHash(session); delete subscriber.pendingWatchlist; delete subscriber.verificationHash; delete subscriber.verificationExpiresAt; verified = true; return items; });
  if (!verified) return NextResponse.redirect(new URL("/watchlist?error=invalid-link", url));
  const response = NextResponse.redirect(new URL("/watchlist?verified=1", url));
  response.cookies.set("localplay_watchlist", session, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return response;
}
