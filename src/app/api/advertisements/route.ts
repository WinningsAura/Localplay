import { NextResponse } from "next/server";
import { readBundledAdvertisements } from "../../../lib/advertisementStore";
const norm = (v = "") =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
export async function GET(request: Request) {
  const url = new URL(request.url);
  const slot = url.searchParams.get("slot");
  if (!slot)
    return NextResponse.json(
      { error: "An advertisement slot is required." },
      { status: 400 },
    );
  const community = norm(url.searchParams.get("community") || "");
  const province = norm(url.searchParams.get("province") || "");
  const rotation = url.searchParams.get("rotation") || "0";
  const now = Date.now();
  const matches = (await readBundledAdvertisements()).filter(
    (x) =>
      x.slot === slot &&
      x.active &&
      (!x.startsAt || Date.parse(x.startsAt) <= now) &&
      (!x.endsAt || Date.parse(x.endsAt) >= now) &&
      (!community || norm(x.community) === community) &&
      (!province || norm(x.province) === province),
  );
  if (!matches.length) {
    return new NextResponse(null, {
      status: 204,
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
      },
    });
  }
  // FNV-1a gives a stable, well-distributed campaign for each visitor/rotation.
  const key = `${community}|${province}|${rotation}`;
  let hash = 2166136261;
  for (const character of key) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  const index = (hash >>> 0) % matches.length;
  const publicAd = { ...matches[index], ownerEmail: undefined };
  return NextResponse.json(publicAd, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
    },
  });
}
