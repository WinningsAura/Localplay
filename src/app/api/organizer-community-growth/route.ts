import { readFile } from "node:fs/promises";
import path from "node:path";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readSession } from "../../../lib/organizerAuth";
import { readListings } from "../../../lib/listingStore";

type Listing = { ownerEmail?: string; municipality?: string; province?: string };
type Estimate = { community: string; province: string; dguid: string; population: Record<string, number> };

const estimatesFile = path.join(process.cwd(), "data", "canada-csd-population-2020-2025.json");
const years = [2021, 2022, 2023, 2024, 2025];

function normalize(value = "") {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
}

const provinceAliases: Record<string, string> = {
  ab: "alberta", bc: "britishcolumbia", mb: "manitoba", nb: "newbrunswick", nl: "newfoundlandandlabrador",
  ns: "novascotia", nt: "northwestterritories", nu: "nunavut", on: "ontario", pe: "princeedwardisland",
  qc: "quebec", pq: "quebec", sk: "saskatchewan", yt: "yukon",
};

const communityAliases: Record<string, string> = {
  "ontario|bradford": "bradfordwestgwillimbury",
  "ontario|bondhead": "bradfordwestgwillimbury",
  "ontario|gilford": "innisfil",
  "ontario|newtonrobinson": "bradfordwestgwillimbury",
};

function provinceKey(value = "") {
  const key = normalize(value);
  return provinceAliases[key] || key;
}

export async function GET() {
  const email = await readSession((await cookies()).get("lp_organizer")?.value);
  if (!email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [listings, estimates] = await Promise.all([
    readListings() as Promise<Listing[]>,
    readFile(estimatesFile, "utf8").then((value) => JSON.parse(value.replace(/^\uFEFF/, "")) as Estimate[]).catch(() => []),
  ]);

  const communities = new Map<string, { community: string; province: string }>();
  listings.filter((item) => item.ownerEmail?.toLowerCase() === email).forEach((item) => {
    if (!item.municipality?.trim()) return;
    const province = item.province?.trim() || "";
    communities.set(`${normalize(item.municipality)}|${provinceKey(province)}`, { community: item.municipality.trim(), province });
  });

  const results = [...communities.values()].map((location) => {
    const locationProvince = provinceKey(location.province);
    const locationCommunity = normalize(location.community);
    const statisticalCommunity = communityAliases[`${locationProvince}|${locationCommunity}`] || locationCommunity;
    const match = estimates.find((item) => normalize(item.community) === statisticalCommunity && provinceKey(item.province) === locationProvince);
    if (!match) return { ...location, available: false, points: [] };
    return {
      community: location.community,
      statisticalArea: match.community,
      province: match.province,
      available: true,
      points: years.map((year) => ({
        year,
        population: match.population[String(year)],
        newResidents: match.population[String(year)] - match.population[String(year - 1)],
      })),
    };
  }).sort((left, right) => left.community.localeCompare(right.community, "en-CA"));

  return NextResponse.json({
    communities: results,
    source: "Statistics Canada, Table 17-10-0155-01",
    sourceUrl: "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1710015501",
    definition: "Estimated net new residents are calculated as the annual change in Statistics Canada’s July 1 population estimates.",
  });
}
