import { NextRequest, NextResponse } from "next/server";
import { clientKey, rateLimit, requireSameOrigin } from "../../../../lib/security";
import { confirmSubscriber, subscriberByVerification, token, updateSubscribers, watchlistCookie, watchlistCookieOptions } from "../../../../lib/watchlistStore";

/** Mail scanners open links, so opening one only leads to a page with a button. */
export function GET(request: NextRequest) {
  return NextResponse.redirect(new URL(`/watchlist/confirm?token=${encodeURIComponent(request.nextUrl.searchParams.get("token") || "")}`, request.url));
}

export async function POST(request: NextRequest) {
  const originError = requireSameOrigin(request); if (originError) return originError;
  const limited = rateLimit(`watchlist-verify:${clientKey(request)}`, 20, 15 * 60_000); if (limited) return limited;
  const body = await request.json().catch(() => null);
  const raw = typeof body?.token === "string" ? body.token.slice(0, 200) : "";
  const session = token(); let confirmed = false;
  try {
    await updateSubscribers((items) => {
      const subscriber = raw ? subscriberByVerification(items, raw) : undefined;
      if (subscriber?.verificationExpiresAt && new Date(subscriber.verificationExpiresAt) >= new Date()) { confirmSubscriber(subscriber, session); confirmed = true; }
      return items;
    });
  } catch { return NextResponse.json({ error: "We couldn’t confirm this right now. Please try again in a few minutes." }, { status: 503 }); }
  if (!confirmed) return NextResponse.json({ error: "This link has expired or was already used. Enter your email on the watchlist page to get a new one." }, { status: 400 });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(watchlistCookie, session, watchlistCookieOptions);
  return response;
}
