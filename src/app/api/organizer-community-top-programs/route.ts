import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readSession } from "../../../lib/organizerAuth";
import { readProgramInterest } from "../../../lib/programInterestStore";
import { readListings } from "../../../lib/listingStore";

type Listing = {
  ownerEmail?: string;
  municipality?: string;
  province?: string;
};

function normalize(value = "") {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/gi, "")
    .toLowerCase();
}

const provinceAliases: Record<string, string[]> = {
  ontario: ["ontario", "on"], quebec: ["quebec", "qc", "pq"], alberta: ["alberta", "ab"], britishcolumbia: ["britishcolumbia", "bc"],
  manitoba: ["manitoba", "mb"], saskatchewan: ["saskatchewan", "sk"], novascotia: ["novascotia", "ns"], newbrunswick: ["newbrunswick", "nb"],
  newfoundlandandlabrador: ["newfoundlandandlabrador", "nl"], princeedwardisland: ["princeedwardisland", "pe"], yukon: ["yukon", "yt"],
  northwestterritories: ["northwestterritories", "nt"], nunavut: ["nunavut", "nu"],
};
function matchesProvince(place: string, province: string) {
  const normalizedPlace = normalize(place);
  const target = normalize(province);
  const mentioned = Object.entries(provinceAliases).find(([, aliases]) => aliases.some((alias) => normalizedPlace.endsWith(alias) || normalizedPlace.includes(`${alias}canada`)))?.[0];
  return !mentioned || mentioned === target;
}

export async function GET() {
  const email = await readSession((await cookies()).get("lp_organizer")?.value);
  if (!email)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const listings = await readListings() as Listing[];
  const communities = new Map<
    string,
    { community: string; province: string }
  >();
  listings
    .filter((item) => item.ownerEmail?.toLowerCase() === email)
    .forEach((item) => {
      if (!item.municipality?.trim()) return;
      const province = item.province?.trim() || "";
      communities.set(
        `${normalize(item.municipality)}|${normalize(province)}`,
        { community: item.municipality.trim(), province },
      );
    });
  const interest = await readProgramInterest();
  const demand = Object.values(interest.demand);
  const results = [...communities.values()].map((location) => {
    const community = normalize(location.community);
    const aliases =
      community === "bradford"
        ? ["bradford", "bradfordwestgwillimbury", "bwg"]
        : [community];
    const programs = demand
      .filter(({ program }) => {
        const locationText = normalize(`${program.org} ${program.place}`);
        return aliases.some((alias) => locationText.includes(alias)) && matchesProvince(program.place, location.province);
      })
      .map(({ program, ...metrics }) => ({
        id: program.id,
        title: program.title,
        org: program.org,
        ...metrics,
        totalActivity:
          metrics.searchAppearances +
          metrics.detailClicks +
          metrics.watchlistAdds +
          metrics.registrationClicks,
      }))
      .sort(
        (left, right) =>
          right.totalActivity - left.totalActivity ||
          right.registrationClicks - left.registrationClicks ||
          left.title.localeCompare(right.title, "en-CA"),
      )
      .slice(0, 5);
    return { ...location, programs };
  });
  return NextResponse.json({
    communities: results,
    definition:
      "Ranked by total LocalPlay activity: search appearances, detail clicks, watchlist saves and registration-link clicks.",
  });
}
