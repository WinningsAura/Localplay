import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { appendSearchAnalytics } from "../../../lib/searchAnalyticsStore";
import { clientKey, rateLimit, requireSameOrigin, text } from "../../../lib/security";
import { operatingLimits } from "../../../lib/operatingLimits";

export async function POST(request: Request) {
  const invalidOrigin = requireSameOrigin(request); if (invalidOrigin) return invalidOrigin;
  if (!operatingLimits.analyticsWrites) return NextResponse.json({ ok: true, recorded: false }, { status: 202 });
  const blocked = rateLimit(`search-input:${clientKey(request)}`, 120, 60 * 60 * 1000); if (blocked) return blocked;
  try {
    const body = await request.json();
    const locationSource = ["manual", "browser", "unavailable"].includes(body.locationSource) ? body.locationSource : "unavailable";
    await appendSearchAnalytics({ id: randomUUID(), searchedAt: new Date().toISOString(), activity: text(body.activity, 100), locationInput: text(body.locationInput, 150), age: text(body.age, 50), programType: text(body.programType, 50), province: text(body.province, 100), userLocation: text(body.userLocation, 300), locationSource });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch { return NextResponse.json({ error: "Unable to record search." }, { status: 400 }); }
}
