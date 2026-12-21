import { createHash } from "node:crypto";
import { readListings } from "../src/lib/listingStore";
import { readDiscoveredPrograms, updateDiscoveredPrograms, type StoredProgram } from "../src/lib/discoveredProgramStore";
import { addDiscoveryReviewCandidates } from "../src/lib/discoveryReviewStore";
import { qualityGateDiscovery } from "../src/lib/discoveryQualityGate";
import { extractRenderedProvider } from "../src/lib/playwrightExtractor";
import { hasExactAge, hasPublishedPrice, hasSpecificSchedule, programQualityScore } from "../src/lib/programQuality";
import type { GooglePlaceCandidate } from "../src/lib/discoveryProviders";

const municipalityInput = String(process.env.LOCALPLAY_ENRICHMENT_MUNICIPALITY || "").trim();
const provinceInput = String(process.env.LOCALPLAY_ENRICHMENT_PROVINCE || "Ontario").trim();
const dryRun = process.env.LOCALPLAY_ENRICHMENT_DRY_RUN === "1";
const providerLimit = Math.max(1, Math.min(100, Number(process.env.LOCALPLAY_PLAYWRIGHT_PROVIDER_LIMIT || 100)));

if (!municipalityInput) throw new Error("LOCALPLAY_ENRICHMENT_MUNICIPALITY is required.");

function normalized(value: unknown) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function canonicalMunicipality(value: string) {
  return normalized(value) === "bradford" ? "Bradford West Gwillimbury" : value.trim();
}

function host(value: string) {
  try { return new URL(value).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; }
}

function validOfficialWebsite(value: string) {
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) && !/(?:facebook|instagram|youtube|findglocal|chamberofcommerce|canadadances|dojos)\./i.test(url.hostname);
  } catch { return false; }
}

function metrics(programs: StoredProgram[]) {
  const exactAge = (value: StoredProgram) => !/see official source/i.test(value.age || "") && /\d|grade|adult|preschool|toddler|youth|child|kids?|teen/i.test(`${value.age || ""} ${value.title || ""}`);
  const schedule = (value: StoredProgram) => !/see official source/i.test(value.time || "") && /\b(?:mon|tue|wed|thu|fri|sat|sun)(?:day)?\b|\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b|\b(?:starts?|ends?|weekly|session|fall|winter|spring|summer)\b/i.test(value.time || "");
  const price = (value: StoredProgram) => !/see official source/i.test(value.price || "") && /\$\s*\d|\bfree\b/i.test(value.price || "");
  const total = programs.length;
  const pct = (count: number) => total ? Number((count * 100 / total).toFixed(1)) : 0;
  return { total, exactAge: pct(programs.filter(exactAge).length), schedule: pct(programs.filter(schedule).length), price: pct(programs.filter(price).length), fullyDetailed: pct(programs.filter((item) => exactAge(item) && schedule(item) && price(item)).length) };
}

function publicationSafe(program: StoredProgram) {
  const genericTitle = /^(?:ontario|pop up events|child program|youth program|teens? & adult bjj|weekly training schedule)$/i.test(program.title)
    || /(?:book your free trial|first class is free|ready to get started|got questions|most up to date pricing|^schedule:|level up your body and mind|swimming lessons for everyone|brazilian jiujitsu martial arts in innisfil)/i.test(program.title);
  if (genericTitle) return null;
  if (normalized(municipalityInput) === "innisfil" && /barrie/i.test(new URL(program.url).pathname)) return null;
  const unsupportedFree = program.price && /\bfree\b/i.test(program.price) && !program.evidence?.some((item) => item.field === "price" && /(?:price|cost|fee|registration)\s*(?::|is)?\s*free|free\s+(?:program|admission|registration)/i.test(item.quote));
  const sanitized = unsupportedFree ? { ...program, price: "See official source", evidence: program.evidence?.filter((item) => item.field !== "price") } : program;
  const supportedCoreDetails = [hasExactAge(sanitized), hasSpecificSchedule(sanitized), hasPublishedPrice(sanitized)].filter(Boolean).length;
  return supportedCoreDetails >= 2 ? sanitized : null;
}

async function main() {
const municipality = canonicalMunicipality(municipalityInput);
const [listings, existingPrograms] = await Promise.all([readListings(), readDiscoveredPrograms()]);
const sameMunicipality = (value: unknown) => canonicalMunicipality(String(value || "")) === municipality;
const beforePrograms = existingPrograms.filter((item) => sameMunicipality(item.municipality));
const candidates = listings
  .filter((item) => sameMunicipality(item.municipality) && normalized(item.province || provinceInput) === normalized(provinceInput) && validOfficialWebsite(item.website))
  .filter((item, index, all) => all.findIndex((other) => host(other.website) === host(item.website)) === index)
  .slice(0, providerLimit);

const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
const accepted: StoredProgram[] = [];
const review = [];
const providers = [];

for (const listing of candidates) {
  const provider: GooglePlaceCandidate = {
    id: listing.sourceSubmissionId || listing.id || createHash("sha256").update(`${listing.name}|${listing.website}`).digest("hex").slice(0, 20),
    name: listing.name,
    address: listing.address || municipality,
    types: [],
    officialWebsite: listing.website,
    phone: listing.phone || undefined,
  };
  try {
    const rendered = await extractRenderedProvider({ website: listing.website, providerName: listing.name });
    const gated = qualityGateDiscovery({ places: [provider], pages: rendered.results, location: municipality, province: provinceInput, activity: listing.activity || "Recreation", checked });
    const publishable = gated.programs.map(publicationSafe).filter((item): item is StoredProgram => Boolean(item));
    accepted.push(...publishable);
    review.push(...gated.review);
    providers.push({ name: listing.name, website: listing.website, status: "complete", pagesVisited: rendered.pagesVisited, jsonResponsesCaptured: rendered.jsonResponsesCaptured, loadMoreClicks: rendered.loadMoreClicks, candidates: rendered.results.length, accepted: publishable.length, quarantined: gated.review.length + gated.programs.length - publishable.length });
  } catch (error) {
    providers.push({ name: listing.name, website: listing.website, status: "failed", error: error instanceof Error ? error.message : String(error), pagesVisited: 0, jsonResponsesCaptured: 0, loadMoreClicks: 0, candidates: 0, accepted: 0, quarantined: 0 });
  }
}

let finalPrograms = existingPrograms;
if (!dryRun) {
  finalPrograms = await updateDiscoveredPrograms((current) => {
    const byIdentity = new Map(current.map((item) => [`${String(item.url || "").toLowerCase()}|${normalized(item.title)}`, item]));
    for (const item of accepted) {
      const key = `${String(item.url || "").toLowerCase()}|${normalized(item.title)}`;
      const existing = byIdentity.get(key);
      if (!existing || programQualityScore(item) > programQualityScore(existing)) byIdentity.set(key, item);
    }
    return [...byIdentity.values()];
  });
  await addDiscoveryReviewCandidates(review);
}

const afterPrograms = finalPrograms.filter((item) => sameMunicipality(item.municipality));
console.log(JSON.stringify({ municipality, province: provinceInput, dryRun, googlePlacesUsed: false, tavilyUsed: false, providersAttempted: candidates.length, providersCompleted: providers.filter((item) => item.status === "complete").length, providersFailed: providers.filter((item) => item.status === "failed").length, acceptedPrograms: accepted.length, quarantinedCandidates: review.length, before: metrics(beforePrograms), after: metrics(afterPrograms), providers }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
