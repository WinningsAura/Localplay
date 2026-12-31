import { NextResponse } from "next/server";
import { withoutSurroundingAreas } from "../../../lib/placeCandidates";
import { clientKey, rateLimit } from "../../../lib/security";

type NominatimResult = { lat: string; lon: string; display_name: string; category?: string; type?: string; addresstype?: string; importance?: number; address?: { city?: string; town?: string; village?: string; hamlet?: string; suburb?: string; neighbourhood?: string; municipality?: string; county?: string; state?: string; postcode?: string; country_code?: string } };

function provinceName(value = "") {
  const normalized = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const names: Array<[RegExp, string]> = [[/quebec/, "Quebec"], [/new brunswick/, "New Brunswick"], [/newfoundland/, "Newfoundland and Labrador"], [/prince edward/, "Prince Edward Island"]];
  return names.find(([pattern]) => pattern.test(normalized))?.[1] || value;
}

export async function GET(request: Request) {
  const blocked = rateLimit(`geocode:${clientKey(request)}`, 30, 15 * 60 * 1000);
  if (blocked) return blocked;
  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim();
  const latitudeValue = params.get("lat");
  const longitudeValue = params.get("lon");
  const latitude = Number(latitudeValue);
  const longitude = Number(longitudeValue);
  const reverse = !query && latitudeValue !== null && longitudeValue !== null && Number.isFinite(latitude) && Number.isFinite(longitude);
  if (!query && !reverse) return NextResponse.json({ error: "A location is required." }, { status: 400 });
  if (query && query.length > 200) return NextResponse.json({ error: "The location is too long." }, { status: 400 });

  const endpoint = reverse ? "https://nominatim.openstreetmap.org/reverse" : (process.env.GEOCODING_API_URL ?? "https://nominatim.openstreetmap.org/search");
  const url = new URL(endpoint);
  if (reverse) {
    url.searchParams.set("lat", String(latitude));
    url.searchParams.set("lon", String(longitude));
  } else url.searchParams.set("q", `${query}, Canada`);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", query ? "8" : "1");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("countrycodes", "ca");

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "LocalPlay/0.1 (local activity search)" },
      next: { revalidate: 60 * 60 * 24 * 30 },
    });
    if (!response.ok) throw new Error(`Geocoder returned ${response.status}`);
    const payload = await response.json() as NominatimResult | NominatimResult[];
    const matches = Array.isArray(payload) ? payload : [payload];
    const match = matches[0];
    if (!match) return NextResponse.json({ error: "Location not found." }, { status: 404 });
    const candidate = (item: NominatimResult) => ({
      latitude: Number(item.lat), longitude: Number(item.lon), label: item.display_name,
      municipality: item.address?.town || item.address?.village || item.address?.hamlet || item.address?.suburb || item.address?.neighbourhood || item.address?.city || item.address?.municipality || item.address?.county || query || "",
      province: provinceName(item.address?.state), region: item.address?.county || "", postalCode: item.address?.postcode || "",
      category: item.category || "", type: item.type || "", addressType: item.addresstype || "", importance: Number(item.importance) || 0,
    });
    const found = [...new Map(matches.map((item) => { const value = candidate(item); return [`${value.municipality.toLowerCase()}|${value.province.toLowerCase()}|${value.region.toLowerCase()}`, value]; })).values()];
    const candidates = query ? withoutSurroundingAreas(found, query) : found;
    return NextResponse.json({ ...(query ? candidates[0] : candidate(match)), candidates });
  } catch {
    return NextResponse.json({ error: "Location search is temporarily unavailable." }, { status: 503 });
  }
}
