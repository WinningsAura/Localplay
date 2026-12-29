import { NextResponse } from "next/server";
import { nearbyPlaces } from "../../../lib/nearbyPlaces";
import { clientKey, rateLimit } from "../../../lib/security";

export function GET(request: Request) {
  const blocked = rateLimit(`nearby:${clientKey(request)}`, 60, 10 * 60_000); if (blocked) return blocked;
  const params = new URL(request.url).searchParams;
  const latitude = Number(params.get("latitude") || NaN), longitude = Number(params.get("longitude") || NaN);
  if (!(Math.abs(latitude) <= 90) || !(Math.abs(longitude) <= 180)) return NextResponse.json({ error: "A location is required." }, { status: 400 });
  return NextResponse.json(nearbyPlaces({ latitude, longitude }, (params.get("activity") || "").trim().slice(0, 100)), { headers: { "Cache-Control": "public, s-maxage=86400" } });
}
