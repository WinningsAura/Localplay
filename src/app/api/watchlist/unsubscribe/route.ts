import { NextResponse } from "next/server";
import { updateSubscribers, validUnsubscribeToken } from "../../../../lib/watchlistStore";

export async function GET(request: Request) {
  const url = new URL(request.url); const id = url.searchParams.get("id") || ""; const supplied = url.searchParams.get("token") || "";
  try {
    if (!id || !validUnsubscribeToken(id, supplied)) throw new Error();
    await updateSubscribers((items) => items.filter((item) => item.id !== id));
    const response = NextResponse.redirect(new URL("/watchlist?unsubscribed=1", url)); response.cookies.delete("localplay_watchlist"); return response;
  } catch { return NextResponse.redirect(new URL("/watchlist?error=invalid-unsubscribe", url)); }
}
