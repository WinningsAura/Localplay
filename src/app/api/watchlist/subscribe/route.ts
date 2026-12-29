import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { email, rateLimit, clientKey, requireSameOrigin, text, webUrl } from "../../../../lib/security";
import { EmailDeliveryError, escapeHtml, sendEmail } from "../../../../lib/email";
import { token, tokenHash, updateSubscribers, type Subscriber } from "../../../../lib/watchlistStore";
import type { WatchedProgram } from "../../../../lib/watchlist";

function cleanPrograms(value: unknown): WatchedProgram[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 100) throw new Error("Choose between 1 and 100 programs.");
  return value.map((item) => {
    const row = item as Record<string, unknown>;
    return { id: text(row.id, 100, true), title: text(row.title, 200, true), org: text(row.org, 200, true), place: text(row.place, 300), time: text(row.time, 1000), age: text(row.age, 200), price: text(row.price, 100), url: webUrl(row.url), tag: text(row.tag, 100), checked: text(row.checked, 100) };
  });
}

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
    await updateSubscribers((items) => {
      let subscriber = items.find((item) => item.email === address);
      if (!subscriber) { subscriber = { id: randomUUID(), email: address, consentedAt: now.toISOString(), watchlist: [], pendingWatchlist: watchlist, notifiedSnapshots: {} } satisfies Subscriber; items.push(subscriber); }
      subscriber.consentedAt = now.toISOString(); subscriber.analyticsId = request.cookies.get("localplay_analytics")?.value; subscriber.pendingWatchlist = watchlist;
      subscriber.verificationHash = tokenHash(rawToken); subscriber.verificationExpiresAt = new Date(now.getTime() + 30 * 60_000).toISOString(); return items;
    });
    const verifyUrl = new URL(`/api/watchlist/verify?token=${encodeURIComponent(rawToken)}`, request.url).toString();
    await sendEmail({ to: address, subject: "Confirm your LocalPlay watchlist", html: `<p>Confirm your email to receive updates for ${watchlist.length} watched ${watchlist.length === 1 ? "listing" : "listings"}.</p><p><a href="${escapeHtml(verifyUrl)}">Confirm my watchlist</a></p><p>This link expires in 30 minutes. If you did not request this, ignore this email.</p>` });
    return NextResponse.json({ ok: true, message: "Check your email to confirm notifications." });
  } catch (error) {
    if (error instanceof EmailDeliveryError) return NextResponse.json({ error: "We couldn’t send the confirmation email, so alerts aren’t on yet. Your saved activities are still on this device. Please try again later." }, { status: 503 });
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to create subscription." }, { status: 400 });
  }
}
