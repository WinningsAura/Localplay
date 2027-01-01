import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { email, rateLimit, clientKey, requireSameOrigin } from "../../../../lib/security";
import { EmailDeliveryError, sendEmail } from "../../../../lib/email";
import { confirmWatchlistEmail } from "../../../../lib/emailTemplates";
import { token, tokenHash, updateSubscribers, type Subscriber } from "../../../../lib/watchlistStore";
import { cleanPrograms } from "../../../../lib/watchlistInput";

export async function POST(request: NextRequest) {
  const originError = requireSameOrigin(request); if (originError) return originError;
  const limited = rateLimit(`watchlist:${clientKey(request)}`, 5, 15 * 60_000); if (limited) return limited;
  if (process.env.NODE_ENV === "production" && (!process.env.RESEND_API_KEY || !process.env.LOCALPLAY_EMAIL_FROM)) return NextResponse.json({ error: "Email notifications are temporarily unavailable. Your browser watchlist still works." }, { status: 503 });
  try {
    const body = await request.json();
    if (body.consent !== true) throw new Error("Consent is required for email notifications.");
    const address = email(body.email);
    const watchlist = cleanPrograms(body.watchlist);
    const now = new Date();
    const rawToken = token();
    let returning = false;
    await updateSubscribers((items) => {
      let subscriber = items.find((item) => item.email === address);
      if (!subscriber) { subscriber = { id: randomUUID(), email: address, consentedAt: now.toISOString(), watchlist: [] } satisfies Subscriber; items.push(subscriber); }
      returning = Boolean(subscriber.verifiedAt);
      // Until the email is confirmed, this may not be its owner: earlier programs and alerts stay as they are.
      if (!returning) { subscriber.consentedAt = now.toISOString(); subscriber.analyticsId = request.cookies.get("localplay_analytics")?.value; }
      subscriber.pendingWatchlist = watchlist;
      subscriber.verificationHash = tokenHash(rawToken); subscriber.verificationExpiresAt = new Date(now.getTime() + 30 * 60_000).toISOString(); return items;
    });
    const base = new URL(request.url).origin;
    await sendEmail({ to: address, ...confirmWatchlistEmail(watchlist.length, `${base}/watchlist/confirm?token=${encodeURIComponent(rawToken)}`, base, returning) });
    return NextResponse.json({ ok: true, message: "Check your email and open the link in this browser to turn on updates." });
  } catch (error) {
    if (error instanceof EmailDeliveryError) return NextResponse.json({ error: "We couldn’t send the confirmation email, so alerts aren’t on yet. Your saved activities are still on this device. Please try again later." }, { status: 503 });
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to create subscription." }, { status: 400 });
  }
}
