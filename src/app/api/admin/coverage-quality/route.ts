import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireAdmin } from "../../../../lib/security";
import { canadianLocation } from "../../../../lib/canadianLocations";
import { hasAvailability, hasExactAge, hasOfficialSource, hasPublishedPrice, hasSpecificSchedule, programQualityScore, type QualityProgram } from "../../../../lib/programQuality";
import { ontarioCommunityMatches, ontarioCommunityReference } from "../../../../lib/ontarioCommunities";
import { readDiscoveredPrograms } from "../../../../lib/discoveredProgramStore";
import { readListings } from "../../../../lib/listingStore";

type Listing = { name?: string; address?: string; website?: string; municipality?: string; province?: string; region?: string };
async function json<T>(name: string): Promise<T[]> { try { return JSON.parse(await readFile(path.join(process.cwd(), "data", name), "utf8")); } catch { return []; } }
async function text(name: string) { try { return await readFile(path.join(process.cwd(), "data", name), "utf8"); } catch { return ""; } }
function csvLine(line: string) { const fields: string[] = []; let value = ""; let quoted = false; for (let index = 0; index < line.length; index++) { const char = line[index]; if (char === '"' && quoted && line[index + 1] === '"') { value += '"'; index++; } else if (char === '"') quoted = !quoted; else if (char === "," && !quoted) { fields.push(value); value = ""; } else value += char; } fields.push(value); return fields; }
function csvObjects(value: string) { const lines = value.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean); if (!lines.length) return [] as Record<string, string>[]; const headers = csvLine(lines[0]); return lines.slice(1).map((line) => Object.fromEntries(csvLine(line).map((field, index) => [headers[index], field]))); }
function ontarioRegion(division: string) { return ({ Durham: "Regional Municipality of Durham", Halton: "Regional Municipality of Halton", Peel: "Regional Municipality of Peel", York: "Regional Municipality of York", Simcoe: "Simcoe County", Ottawa: "City of Ottawa", Toronto: "City of Toronto", Hamilton: "City of Hamilton", "Greater Sudbury / Grand Sudbury": "City of Greater Sudbury" } as Record<string, string>)[division] || division; }
const normalized = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("en-CA");
function domain(value: unknown) { try { return new URL(String(value || "")).hostname.replace(/^www\./, "").toLocaleLowerCase("en-CA"); } catch { return ""; } }
function organizationKey(item: { url?: string; website?: string; org?: string; name?: string }) { return domain(item.website || item.url) || normalized(String(item.name || item.org || "").trim()); }
function communityMatches(municipality: string, community: string, value: string) { return ontarioCommunityMatches(municipality, value).includes(community) || normalized(value).includes(normalized(community)); }
const percentage = (count: number, total: number) => total ? Number((count * 100 / total).toFixed(1)) : 0;

export async function GET(request: Request) {
  const denied = await requireAdmin(request); if (denied) return denied;
  const [discovered, bwg, simcoe, city, listings, hierarchyCsv, elementsCsv] = await Promise.all([readDiscoveredPrograms(), json<QualityProgram>("bwg-active-programs.json"), json<QualityProgram>("simcoe-programs.json"), json<QualityProgram>("city-programs.json"), readListings() as Promise<Listing[]>, text("ontario-location-hierarchy.csv"), text("sgc-2021-elements.csv")]);
  const programs = [...discovered.filter((program) => String(program.municipality).toLowerCase() !== "newmarket"), ...bwg, ...simcoe, ...city];
  const groups = new Map<string, { province: string; region: string; municipality: string; programs: QualityProgram[]; listings: Listing[] }>();
  const group = (municipality = "", province = "", region = "") => { const place = canadianLocation(municipality, province, region); const key = `${place.province}|${place.region}|${place.municipality}`; if (!groups.has(key)) groups.set(key, { ...place, programs: [], listings: [] }); return groups.get(key)!; };
  for (const program of programs) group(program.municipality, program.province, program.region).programs.push(program);
  for (const listing of listings) group(listing.municipality, listing.province, listing.region).listings.push(listing);
  const locations = [...groups.values()].map((item) => {
    const bestBySourceRecord = new Map<string, QualityProgram>();
    for (const program of item.programs) {
      const key = `${String(program.url || "").toLocaleLowerCase("en-CA")}|${normalized(String(program.title || ""))}`;
      const current = bestBySourceRecord.get(key);
      if (!current || programQualityScore(program) > programQualityScore(current)) bestBySourceRecord.set(key, program);
    }
    const sourceDistinctPrograms = [...bestBySourceRecord.values()];
    const quarantinedSourceCount = sourceDistinctPrograms.filter((program) => !hasOfficialSource(program)).length;
    const distinctPrograms = sourceDistinctPrograms.filter(hasOfficialSource);
    const programDomains = new Set(distinctPrograms.map((program) => domain(program.url)).filter(Boolean));
    const programNames = new Set(distinctPrograms.map((program) => normalized(String(program.org || "").trim())).filter(Boolean));
    const organizations = new Set(distinctPrograms.map(organizationKey).filter(Boolean));
    const awaiting = item.listings.filter((listing) => { const listingDomain = domain(listing.website); return !(listingDomain && programDomains.has(listingDomain)) && !programNames.has(normalized(String(listing.name || "").trim())); });
    const total = distinctPrograms.length; const scores = distinctPrograms.map(programQualityScore); const age = distinctPrograms.filter(hasExactAge).length; const schedule = distinctPrograms.filter(hasSpecificSchedule).length; const price = distinctPrograms.filter(hasPublishedPrice).length; const allCore = distinctPrograms.filter((program) => hasExactAge(program) && hasSpecificSchedule(program) && hasPublishedPrice(program)).length;
    return { province: item.province, region: item.region, municipality: item.municipality, programCount: total, organizationCount: organizations.size, awaitingProgramEnrichmentCount: awaiting.length, awaitingProgramEnrichmentOrganizations: [...new Set(awaiting.map((listing) => listing.name).filter(Boolean))].sort(), coverageScore: Math.round(Math.min(total / 30, 1) * 60 + Math.min(organizations.size / 12, 1) * 40), qualityScore: total ? Number((scores.reduce((sum, score) => sum + score, 0) / total).toFixed(1)) : 0, exactAge: percentage(age, total), specificSchedule: percentage(schedule, total), publishedPrice: percentage(price, total), verifiedDetails: percentage(allCore, total), availability: percentage(distinctPrograms.filter(hasAvailability).length, total), officialSource: percentage(distinctPrograms.length, sourceDistinctPrograms.length), quarantinedSourceCount, reviewCount: scores.filter((score) => score < 60).length + quarantinedSourceCount };
  }).sort((left, right) => right.qualityScore - left.qualityScore || right.programCount - left.programCount);
  const hierarchy = csvObjects(hierarchyCsv).map((row) => ({ province: "Ontario", region: ontarioRegion(row.censusDivision), municipality: row.municipality, municipalityCode: row.municipalityCode }));
  const hierarchyCodes = new Set(hierarchy.map((item) => item.municipalityCode));
  const placesByCode = new Map<string, Set<string>>();
  for (const row of csvObjects(elementsCsv)) { if (row.Level !== "4" || row["Element Type Label English"] !== "Place name(s)" || !hierarchyCodes.has(row.Code)) continue; if (!placesByCode.has(row.Code)) placesByCode.set(row.Code, new Set()); placesByCode.get(row.Code)!.add(row["Element Description English"]); }
  const programsByMunicipality = new Map<string, QualityProgram[]>();
  const listingsByMunicipality = new Map<string, Listing[]>();
  for (const program of programs) { const key = normalized(canadianLocation(String(program.municipality || ""), String(program.province || ""), String(program.region || "")).municipality); if (!programsByMunicipality.has(key)) programsByMunicipality.set(key, []); programsByMunicipality.get(key)!.push(program); }
  for (const listing of listings) { const key = normalized(canadianLocation(String(listing.municipality || ""), String(listing.province || ""), String(listing.region || "")).municipality); if (!listingsByMunicipality.has(key)) listingsByMunicipality.set(key, []); listingsByMunicipality.get(key)!.push(listing); }
  const municipalityReference = hierarchy.map(({ province, region, municipality }) => ({ province, region, municipality }));
  const communities = hierarchy.flatMap(({ municipality, municipalityCode, region }) => {
    const knownRegion = canadianLocation(municipality, "Ontario").region;
    const curated = knownRegion === region ? ontarioCommunityReference[municipality] || [] : [];
    const reference = [...new Set([...curated, ...(placesByCode.get(municipalityCode) || [])])].filter((community) => community && community.localeCompare(municipality, "en-CA", { sensitivity: "base" }) !== 0).sort((left, right) => left.localeCompare(right, "en-CA"));
    const municipalityPrograms = programsByMunicipality.get(normalized(municipality)) || [];
    const municipalityListings = listingsByMunicipality.get(normalized(municipality)) || [];
    return reference.map((community) => {
      const matchingPrograms = municipalityPrograms.filter((program) => communityMatches(municipality, community, `${program.title || ""} ${program.org || ""} ${program.place || ""}`));
      const matchingListings = municipalityListings.filter((listing) => communityMatches(municipality, community, `${listing.name || ""} ${listing.address || ""}`));
      const organizations = new Set(matchingPrograms.map(organizationKey).filter(Boolean));
      const programDomains = new Set(matchingPrograms.map((program) => domain(program.url)).filter(Boolean));
      const programNames = new Set(matchingPrograms.map((program) => normalized(String(program.org || "").trim())).filter(Boolean));
      const awaiting = matchingListings.filter((listing) => { const listingDomain = domain(listing.website); return !(listingDomain && programDomains.has(listingDomain)) && !programNames.has(normalized(String(listing.name || "").trim())); });
      return { province: "Ontario", region, municipality, community, programCount: matchingPrograms.length, organizationCount: organizations.size, awaitingProgramEnrichmentCount: awaiting.length, covered: matchingPrograms.length > 0 };
    });
  });
  const valid = locations.filter((item) => item.province !== "Province unresolved" && item.municipality !== "Needs location review");
  return NextResponse.json({ locations, municipalityReference, communities, summary: { provinces: new Set(valid.map((item) => item.province)).size, regions: new Set(valid.map((item) => `${item.province}|${item.region}`)).size, municipalities: new Set(valid.map((item) => `${item.province}|${item.municipality}`)).size, programs: locations.reduce((sum, item) => sum + item.programCount, 0), organizations: locations.reduce((sum, item) => sum + item.organizationCount, 0), awaitingProgramEnrichment: locations.reduce((sum, item) => sum + item.awaitingProgramEnrichmentCount, 0), verifiedDetails: percentage(programs.filter((program) => hasExactAge(program) && hasSpecificSchedule(program) && hasPublishedPrice(program)).length, programs.length), unresolvedLocations: locations.filter((item) => item.province === "Province unresolved" || item.region === "Region unresolved" || item.municipality === "Needs location review").length }, generatedAt: new Date().toISOString() });
}
