import { NextResponse } from "next/server";
import { googleSearchLimit, readProviderUsage } from "../../../../lib/discoveryProviderStore";
import { searchGooglePlaces, type SearchArea } from "../../../../lib/discoveryProviders";
import { durableStoreWritable } from "../../../../lib/durableStore";
import { requireDataApiKey, text } from "../../../../lib/security";
import { syncWebsiteLeads, type WebsiteLeadObservation } from "../../../../lib/websiteLeadStore";

export const maxDuration = 60;

const noStore = { headers: { "Cache-Control": "private, no-store" } };
const failure = (error: string, status: number) => NextResponse.json({ error }, { status, ...noStore });

function guard(request: Request) {
  const denied = requireDataApiKey(request);
  if (denied) return denied;
  // Without the database the requests could not be counted.
  return durableStoreWritable() ? null : failure("The database is not available.", 503);
}

async function usage() {
  const { month, day, googleRequests, googleRequestsToday } = await readProviderUsage();
  return { limit: googleSearchLimit(), month, day, googleRequests, googleRequestsToday };
}

function searchArea(value: unknown): SearchArea | undefined {
  if (value === undefined) return undefined;
  const { south, west, north, east } = (value ?? {}) as Record<string, unknown>;
  const edges = [south, west, north, east];
  if (!edges.every((edge) => typeof edge === "number" && Number.isFinite(edge)) || (south as number) >= (north as number) || (west as number) >= (east as number)) throw new Error("The area needs south, west, north and east.");
  return { south, west, north, east } as SearchArea;
}

function observation(value: Record<string, unknown>): WebsiteLeadObservation {
  const region = text(value.region, 150);
  const officialWebsite = text(value.officialWebsite, 500);
  return {
    googlePlaceId: text(value.googlePlaceId, 200, true), name: text(value.name, 200, true), activity: text(value.activity, 100, true),
    address: text(value.address, 500), phone: text(value.phone, 40), googleMapsUrl: text(value.googleMapsUrl, 500),
    municipality: text(value.municipality, 150, true), province: text(value.province, 100, true),
    ...(region ? { region } : {}), ...(officialWebsite ? { officialWebsite } : {}),
  };
}

export async function GET(request: Request) {
  const denied = guard(request); if (denied) return denied;
  return NextResponse.json({ ...(await usage()), keyConfigured: Boolean(process.env.GOOGLE_PLACES_API_KEY) }, noStore);
}

/** "search" sends one Google request and only returns what it finds. "save-leads" stores reviewed leads and sends none. */
export async function POST(request: Request) {
  const denied = guard(request); if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return failure("Send a JSON request.", 400);
  if (body.action === "save-leads") {
    let leads: WebsiteLeadObservation[];
    try {
      if (!Array.isArray(body.leads) || !body.leads.length || body.leads.length > 200) throw new Error("Send 1 to 200 leads.");
      leads = body.leads.map(observation);
    } catch (error) { return failure(error instanceof Error ? error.message : "The leads are invalid.", 400); }
    await syncWebsiteLeads(leads);
    return NextResponse.json({ saved: leads.length }, noStore);
  }
  if (body.action !== "search") return failure("The action must be search or save-leads.", 400);
  const ceiling = googleSearchLimit();
  if (!ceiling) return failure("Google searches are off. Set LOCALPLAY_GOOGLE_SEARCH_LIMIT to allow them.", 503);
  let search: { location: string; province: string; activity: string; area?: SearchArea };
  try { search = { location: text(body.location, 150, true), province: text(body.province, 100, true), activity: text(body.activity, 100, true), area: searchArea(body.area) }; }
  catch (error) { return failure(error instanceof Error ? error.message : "The search is invalid.", 400); }
  try {
    const found = await searchGooglePlaces(search.location, search.province, search.activity, { area: search.area, ceiling });
    if ("unavailable" in found) return failure("The Google Places key is not set.", 503);
    if (found.limited) return NextResponse.json({ error: "The Google limit is reached. No request was sent.", usage: await usage() }, { status: 429, ...noStore });
    return NextResponse.json({ places: found.results, cached: found.cached, usage: await usage() }, noStore);
  } catch (error) {
    // Google's own message can name the project, so it stays in the server log.
    console.error("Google search failed.", error);
    return NextResponse.json({ error: "Google refused the search or did not answer.", usage: await usage() }, { status: 502, ...noStore });
  }
}
