import { NextResponse } from "next/server";
import type { Program } from "../../../../components/ProgramComparison";
import { readLivePrograms } from "../../../../lib/livePrograms";
import { placeById } from "../../../../lib/nearbyPlaces";
import { clientKey, distributedRateLimit, rateLimit } from "../../../../lib/security";

export const maxDuration = 15;

const day = 86_400;
const recent = new Map<string, { until: number; programs: Promise<Program[]> }>();

/** Reads one place's own website. Visitors choose a place from our list and can never supply an address. */
export async function GET(request: Request, { params }: { params: Promise<{ place: string }> }) {
  const place = placeById((await params).place);
  if (!place?.website) return NextResponse.json({ error: "Place not found." }, { status: 404 });
  let entry = recent.get(place.id);
  if (!entry || entry.until <= Date.now()) {
    const blocked = rateLimit(`live:${clientKey(request)}`, 40, 10 * 60_000) || await distributedRateLimit("live-programs-all", 3_000, day * 1000);
    if (blocked) return blocked;
    if (recent.size > 500) recent.clear();
    entry = { until: Date.now() + day * 1000, programs: readLivePrograms(place) };
    recent.set(place.id, entry);
  }
  const programs = await entry.programs;
  // Vercel keeps the answer, so a site is read about once a week, or the next day when nothing was found.
  return NextResponse.json({ programs }, { headers: { "Cache-Control": `public, s-maxage=${programs.length ? 7 * day : day}` } });
}
