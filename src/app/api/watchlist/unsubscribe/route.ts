import { NextRequest, NextResponse } from "next/server";
import { requireSameOrigin } from "../../../../lib/security";
import { removeProgram, updateSubscribers, validUnsubscribeToken, watchlistCookie } from "../../../../lib/watchlistStore";

const allowed = (id: string, supplied: string) => { try { return Boolean(id) && validUnsubscribeToken(id, supplied); } catch { return false; } };

/** Links in emails sent by earlier versions. Mail scanners open links, so opening one only shows a page with a button. */
export function GET(request: NextRequest) {
  return NextResponse.redirect(new URL(`/watchlist/stop${request.nextUrl.search}`, request.url));
}

/** Without a program or "weekly", this stops every email. Mail apps call it that way for their own unsubscribe button. */
export async function POST(request: NextRequest) {
  const originError = requireSameOrigin(request); if (originError) return originError;
  const query = request.nextUrl.searchParams;
  const id = query.get("id") || "", program = query.get("program") || "", weekly = query.get("weekly") === "1";
  if (!allowed(id, query.get("token") || "")) return NextResponse.json({ error: "This link is not complete. Open it again from your email." }, { status: 400 });
  try {
    await updateSubscribers((items) => {
      const subscriber = items.find((item) => item.id === id);
      if (!subscriber) return items;
      if (program) { removeProgram(subscriber, program); return items; }
      if (weekly) { subscriber.weeklyOff = true; return items; }
      return items.filter((item) => item !== subscriber);
    });
  } catch { return NextResponse.json({ error: "We couldn’t save this right now. Please try again in a few minutes." }, { status: 503 }); }
  const response = NextResponse.json({ ok: true });
  if (!program && !weekly) response.cookies.delete(watchlistCookie);
  return response;
}
