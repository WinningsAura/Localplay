import { NextRequest, NextResponse } from "next/server";
import { requireSameOrigin } from "../../../lib/security";
import { cleanPrograms } from "../../../lib/watchlistInput";
import { addPrograms, maximumWatched, readSubscribers, removeProgram, subscriberBySession, updateSubscribers, watchlistCookie, watchlistCookieOptions, type Subscriber } from "../../../lib/watchlistStore";

const noStore = { headers: { "Cache-Control": "private, no-store" } };
const view = (subscriber: Subscriber) => ({ verified: true, email: subscriber.email.replace(/^(.{2}).*(@.*)$/, "$1***$2"), weekly: !subscriber.weeklyOff, watchlist: subscriber.watchlist });

export async function GET(request: NextRequest) {
  const raw = request.cookies.get(watchlistCookie)?.value;
  const subscriber = raw ? subscriberBySession(await readSubscribers(), raw) : undefined;
  if (!subscriber) return NextResponse.json({ verified: false, watchlist: [] }, noStore);
  const response = NextResponse.json(view(subscriber), noStore);
  // Every visit keeps this browser recognized for another year.
  response.cookies.set(watchlistCookie, raw!, watchlistCookieOptions);
  return response;
}

/** Adds or removes single programs, so a browser with an old or empty list can never erase the others. */
export async function POST(request: NextRequest) {
  const originError = requireSameOrigin(request); if (originError) return originError;
  const raw = request.cookies.get(watchlistCookie)?.value;
  const unknown = () => NextResponse.json({ error: "Confirm your email first." }, { status: 401, ...noStore });
  if (!raw) return unknown();
  try {
    const body = await request.json() as { add?: unknown; remove?: unknown; weekly?: unknown };
    const add = body.add === undefined ? [] : cleanPrograms(body.add);
    const remove = typeof body.remove === "string" ? body.remove.slice(0, 100) : "";
    let found: Subscriber | undefined; let left = 0;
    await updateSubscribers((items) => {
      found = subscriberBySession(items, raw);
      if (!found) return items;
      left = addPrograms(found, add);
      if (remove) removeProgram(found, remove);
      if (typeof body.weekly === "boolean") found.weeklyOff = !body.weekly;
      return items;
    });
    if (!found) return unknown();
    if (left) return NextResponse.json({ error: `You can save up to ${maximumWatched} programs. Remove one to add another.`, ...view(found) }, { status: 409, ...noStore });
    return NextResponse.json(view(found), noStore);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid watchlist." }, { status: 400, ...noStore });
  }
}

export async function DELETE(request: NextRequest) {
  const originError = requireSameOrigin(request); if (originError) return originError;
  const raw = request.cookies.get(watchlistCookie)?.value;
  await updateSubscribers((items) => { const subscriber = subscriberBySession(items, raw); return subscriber ? items.filter((item) => item.id !== subscriber.id) : items; });
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(watchlistCookie);
  return response;
}
