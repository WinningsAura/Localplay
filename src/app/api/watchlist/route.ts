import { NextRequest, NextResponse } from "next/server";
import { requireSameOrigin, text, webUrl } from "../../../lib/security";
import { readSubscribers, subscriberBySession, updateSubscribers } from "../../../lib/watchlistStore";
import type { WatchedProgram } from "../../../lib/watchlist";

async function current(request: NextRequest) {
  const items = await readSubscribers();
  return { items, subscriber: subscriberBySession(items, request.cookies.get("localplay_watchlist")?.value) };
}
export async function GET(request: NextRequest) {
  const { subscriber } = await current(request);
  return subscriber ? NextResponse.json({ verified: true, email: subscriber.email.replace(/^(.{2}).*(@.*)$/, "$1***$2"), watchlist: subscriber.watchlist }) : NextResponse.json({ verified: false, watchlist: [] });
}
export async function PUT(request: NextRequest) {
  const originError = requireSameOrigin(request); if (originError) return originError;
  const body = await request.json();
  if (!Array.isArray(body.watchlist) || body.watchlist.length > 100) return NextResponse.json({ error: "Invalid watchlist." }, { status: 400 });
  try {
    const watchlist = body.watchlist.map((value: Record<string, unknown>): WatchedProgram => ({ id: text(value.id, 100, true), title: text(value.title, 200, true), org: text(value.org, 200, true), place: text(value.place, 300), time: text(value.time, 1000), age: text(value.age, 200), price: text(value.price, 100), url: webUrl(value.url), tag: text(value.tag, 100), checked: text(value.checked, 100) }));
    const raw = request.cookies.get("localplay_watchlist")?.value; let found = false;
    await updateSubscribers((items) => { const subscriber = subscriberBySession(items, raw); if (!subscriber) return items; subscriber.watchlist = watchlist; found = true; return items; });
    if (!found) return NextResponse.json({ error: "Verify your email first." }, { status: 401 });
    return NextResponse.json({ ok: true });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid watchlist." }, { status: 400 }); }
}
export async function DELETE(request: NextRequest) {
  const originError = requireSameOrigin(request); if (originError) return originError;
  const raw = request.cookies.get("localplay_watchlist")?.value;
  await updateSubscribers((items) => { const subscriber = subscriberBySession(items, raw); return subscriber ? items.filter((item) => item.id !== subscriber.id) : items; });
  const response = NextResponse.json({ ok: true });
  response.cookies.delete("localplay_watchlist");
  return response;
}
