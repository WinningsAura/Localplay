import { NextResponse } from "next/server";
import { readProviderUsage, tavilySearchLimit } from "../../../../lib/discoveryProviderStore";
import { searchTavilyPages } from "../../../../lib/discoveryProviders";
import { durableStoreWritable } from "../../../../lib/durableStore";
import { requireDataApiKey, text } from "../../../../lib/security";

export const maxDuration = 60;

const noStore = { headers: { "Cache-Control": "private, no-store" } };
const failure = (error: string, status: number) => NextResponse.json({ error }, { status, ...noStore });

function guard(request: Request) {
  const denied = requireDataApiKey(request);
  if (denied) return denied;
  // Without the database the credits could not be counted.
  return durableStoreWritable() ? null : failure("The database is not available.", 503);
}

async function usage() {
  const { month, day, tavilyCredits, tavilyCreditsToday } = await readProviderUsage();
  return { limit: tavilySearchLimit(), month, day, tavilyCredits, tavilyCreditsToday };
}

export async function GET(request: Request) {
  const denied = guard(request); if (denied) return denied;
  return NextResponse.json({ ...(await usage()), keyConfigured: Boolean(process.env.TAVILY_API_KEY) }, noStore);
}

/** Sends one Tavily search and only returns what it finds. Nothing is published or saved. */
export async function POST(request: Request) {
  const denied = guard(request); if (denied) return denied;
  const ceiling = tavilySearchLimit();
  if (!ceiling) return failure("Tavily searches are off. Set LOCALPLAY_TAVILY_SEARCH_LIMIT to allow them.", 503);
  let query: string, domains: string[];
  try {
    const body = await request.json() as { query?: unknown; domains?: unknown };
    query = text(body.query, 380, true);
    if (body.domains !== undefined && (!Array.isArray(body.domains) || body.domains.length > 20)) throw new Error("Send up to 20 domains.");
    domains = ((body.domains || []) as unknown[]).map((domain) => text(domain, 200, true).toLowerCase());
    if (!domains.every((domain) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain))) throw new Error("A domain looks like example.ca.");
  } catch (error) { return failure(error instanceof Error ? error.message : "The search is invalid.", 400); }
  try {
    const found = await searchTavilyPages(query, domains, ceiling);
    if ("unavailable" in found) return failure("The Tavily key is not set.", 503);
    if (found.limited) return NextResponse.json({ error: "The Tavily limit is reached. No search was sent.", usage: await usage() }, { status: 429, ...noStore });
    return NextResponse.json({ pages: found.results, usage: await usage() }, noStore);
  } catch (error) {
    console.error("Tavily search failed.", error instanceof Error ? error.message : "");
    return NextResponse.json({ error: "Tavily refused the search or did not answer.", usage: await usage() }, { status: 502, ...noStore });
  }
}
