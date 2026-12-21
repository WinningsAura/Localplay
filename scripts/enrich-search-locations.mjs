import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { activitySearchTerms } from "./activity-taxonomy.mjs";

const root = path.resolve(import.meta.dirname, "..");
const dataPath = (name) => path.join(root, "data", name);
const queueFile = dataPath("location-enrichment-queue.json");
const reportFile = dataPath("location-enrichment-status.json");
const cronSecret = process.env.LOCALPLAY_CRON_SECRET || "";
const configuredUrl = (process.env.LOCALPLAY_PUBLIC_URL || "http://localhost:3010").replace(/\/$/, "");
const fallbackUrl = "http://localhost:3010";
const programTarget = Number(process.env.LOCALPLAY_ENRICHMENT_PROGRAM_TARGET || 30);
const organizationTarget = Number(process.env.LOCALPLAY_ENRICHMENT_ORGANIZATION_TARGET || 12);
const batchSize = Math.max(1, Number(process.env.LOCALPLAY_ENRICHMENT_BATCH_SIZE || 1));
const activityBatchSize = Math.max(1, Number(process.env.LOCALPLAY_ENRICHMENT_ACTIVITY_BATCH_SIZE || 25));
const dryRun = process.env.LOCALPLAY_ENRICHMENT_DRY_RUN === "1";
const geocodeOnly = process.env.LOCALPLAY_ENRICHMENT_GEOCODE_ONLY === "1";
const retryDelayMs = 24 * 60 * 60 * 1000;
const sparseRefreshMs = 7 * retryDelayMs;
const requestedCommunity = String(process.env.LOCALPLAY_ENRICHMENT_COMMUNITY || "").trim();
const requestedMunicipality = String(process.env.LOCALPLAY_ENRICHMENT_MUNICIPALITY || "").trim();
const requestedProvince = String(process.env.LOCALPLAY_ENRICHMENT_PROVINCE || "").trim();
const requestedPriority = String(process.env.LOCALPLAY_ENRICHMENT_PRIORITY || "").trim();

async function json(name, fallback = []) { try { return JSON.parse(await readFile(dataPath(name), "utf8")); } catch { return fallback; } }
async function atomicWrite(file, value) { await mkdir(path.dirname(file), { recursive: true }); const temporary = `${file}.${process.pid}.tmp`; await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o600 }); await rename(temporary, file); }
function normalized(value) { return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("en-CA").replace(/[^a-z0-9]+/g, " ").trim(); }
function canonicalMunicipality(value) { return normalized(value) === "bradford" ? "Bradford West Gwillimbury" : String(value || "").trim(); }
const targetLocations = new Set(String(process.env.LOCALPLAY_ENRICHMENT_LOCATIONS || "").split("|").map(canonicalMunicipality).map(normalized).filter(Boolean));
function titleCase(value) { return String(value || "").trim().replace(/\s+/g, " ").replace(/\b\p{L}/gu, (letter) => letter.toLocaleUpperCase("en-CA")); }
function idFor(location, province, community = "") { return createHash("sha256").update(`${normalized(location)}|${normalized(province)}${community ? `|${normalized(community)}` : ""}`).digest("hex").slice(0, 20); }
function providerKey(item) { try { return new URL(String(item.website || item.url)).hostname.replace(/^www\./, "").toLowerCase(); } catch { return normalized(item.name || item.org); } }
function coverage(location, province, programs, organizations, community = "") {
  const canonicalLocation = canonicalMunicipality(location);
  const samePlace = (item) => {
    const municipalityMatches = normalized(canonicalMunicipality(item.municipality)) === normalized(canonicalLocation) && (!province || !item.province || normalized(item.province) === normalized(province));
    if (!municipalityMatches || !community) return municipalityMatches;
    const communityText = normalized(`${item.community || ""} ${item.place || ""} ${item.address || ""}`);
    return normalized(item.community) === normalized(community) || communityText.includes(normalized(community));
  };
  const locationPrograms = programs.filter(samePlace);
  const locationOrganizations = organizations.filter(samePlace);
  const programDomains = new Set(locationPrograms.map(providerKey).filter(Boolean));
  const programNames = new Set(locationPrograms.map((item) => normalized(item.org)).filter(Boolean));
  const awaitingOrganizations = locationOrganizations.filter((item) => {
    const domain = providerKey(item);
    return !(domain && programDomains.has(domain)) && !programNames.has(normalized(item.name));
  });
  return {
    programCount: new Set(locationPrograms.map((item) => `${String(item.url || "").toLowerCase()}|${normalized(item.title)}`)).size,
    organizationCount: new Set(locationPrograms.map(providerKey).filter(Boolean)).size,
    awaitingProgramEnrichmentCount: awaitingOrganizations.length,
    awaitingProgramEnrichmentOrganizations: [...new Set(awaitingOrganizations.map((item) => String(item.name || "Unnamed organization").trim()))].sort((left, right) => left.localeCompare(right, "en-CA")),
  };
}
function canonicalLocation(search, programs, organizations) {
  const entered = normalized(search.locationInput);
  const candidates = [...programs, ...organizations].filter((item) => normalized(item.municipality) === entered);
  const match = (search.province ? candidates.find((item) => normalized(item.province) === normalized(search.province)) : candidates[0]) || candidates[0];
  return { location: canonicalMunicipality(match?.municipality || titleCase(search.locationInput)), province: String(match?.province || search.province || "").trim(), latitude: Number(match?.latitude), longitude: Number(match?.longitude) };
}
async function request(baseUrl, pathname, options = {}) { const response = await fetch(`${baseUrl}${pathname}`, { ...options, signal: AbortSignal.timeout(70_000) }); if (!response.ok) throw new Error(`${response.status} ${await response.text()}`.slice(0, 500)); return response.json(); }
async function activeBaseUrl() { const urls = [...new Set([configuredUrl, fallbackUrl])]; for (const url of urls) { try { await request(url, "/api/geocode?q=Toronto"); return url; } catch {} } throw new Error(`LocalPlay is not reachable at ${urls.join(" or ")}.`); }
const preferredMunicipalities = new Map([
  ["langley|british columbia", "township of langley"],
  ["metro vancouver a|british columbia", "electoral area a metro vancouver"],
  ["cape breton|nova scotia", "cape breton regional municipality"],
  ["west hants|nova scotia", "region of windsor and west hants municipality"],
  ["greater sudbury grand sudbury|ontario", "greater sudbury"],
  ["kings subd a|nova scotia", "municipality of the county of kings"],
]);
function locationCandidateScore(candidate, item, index) {
  const entered = normalized(item.location);
  const municipality = normalized(candidate.municipality);
  const preferred = preferredMunicipalities.get(`${entered}|${normalized(item.province)}`);
  let score = -index / 100;
  if (municipality === entered) score += 100;
  if (preferred && municipality === preferred) score += 200;
  if (municipality.includes(entered) || entered.includes(municipality)) score += 40;
  if (["administrative", "city", "town", "municipality"].includes(normalized(candidate.addressType))) score += 15;
  if (normalized(candidate.category) === "boundary") score += 10;
  score += Number(candidate.importance) || 0;
  return score;
}
async function resolveLocation(baseUrl, item) {
  if (item.province && Number.isFinite(item.latitude) && Number.isFinite(item.longitude)) return item;
  const preferred = preferredMunicipalities.get(`${normalized(item.location)}|${normalized(item.province)}`);
  const result = await request(baseUrl, `/api/geocode?q=${encodeURIComponent([preferred || item.location, item.province].filter(Boolean).join(", "))}`);
  const candidates = result.candidates || [result];
  const eligible = item.province ? candidates.filter((candidate) => normalized(candidate.province) === normalized(item.province)) : candidates;
  if (!eligible.length) throw new Error("Location not found in the requested province.");
  const selected = eligible.map((candidate, index) => ({ candidate, score: locationCandidateScore(candidate, item, index) })).sort((left, right) => right.score - left.score)[0].candidate;
  return { ...item, location: canonicalMunicipality(item.location), province: selected.province, region: selected.region || "", latitude: Number(selected.latitude), longitude: Number(selected.longitude) };
}

const [searches, discoveredPrograms, bwgPrograms, simcoePrograms, organizations, existingQueue] = await Promise.all([json("search-analytics.json"), json("discovered-programs.json"), json("bwg-active-programs.json"), json("simcoe-programs.json"), json("listings.json"), json("location-enrichment-queue.json")]);
const programs = [...discoveredPrograms, ...bwgPrograms, ...simcoePrograms];
const queueById = new Map(existingQueue.map((item) => [item.id, item]));
if (requestedCommunity && requestedMunicipality) {
  const location = canonicalMunicipality(requestedMunicipality);
  const id = idFor(location, requestedProvince, requestedCommunity);
  const current = queueById.get(id);
  const now = new Date().toISOString();
  const counts = coverage(location, requestedProvince, programs, organizations, requestedCommunity);
  const activitySearchResults = current?.activitySearchResults || {};
  const activitySearchCompleted = activitySearchTerms.filter((activity) => activitySearchResults[activity]).length;
  queueById.set(id, { ...current, id, location, community: requestedCommunity, province: requestedProvince, firstSearchedAt: current?.firstSearchedAt || now, lastSearchedAt: now, status: activitySearchCompleted === activitySearchTerms.length ? "complete" : current?.status === "running" ? "retry" : "pending", attempts: current?.attempts || 0, activitySearchResults, activitySearchCompleted, activitySearchTotal: activitySearchTerms.length, exhaustiveSearchComplete: activitySearchCompleted === activitySearchTerms.length, nextAttemptAt: activitySearchCompleted === activitySearchTerms.length ? current?.nextAttemptAt : now, ...counts });
}
for (const search of searches.filter((item) => item.locationSource === "manual" && String(item.locationInput || "").trim())) {
  const canonical = canonicalLocation(search, programs, organizations);
  const requestedId = idFor(canonical.location, canonical.province);
  const sameLocation = [...queueById.values()].find((item) => !item.community && normalized(canonicalMunicipality(item.location)) === normalized(canonical.location) && (!item.province || !canonical.province || normalized(item.province) === normalized(canonical.province)));
  const current = queueById.get(requestedId) || sameLocation;
  const id = current?.id || requestedId;
  const counts = coverage(canonical.location, canonical.province, programs, organizations, current?.community || "");
  const insufficient = counts.programCount < programTarget || counts.organizationCount < organizationTarget;
  const activitySearchResults = current?.activitySearchResults || {};
  const activitySearchCompleted = activitySearchTerms.filter((activity) => activitySearchResults[activity]).length;
  const exhaustiveSearchComplete = activitySearchCompleted === activitySearchTerms.length;
  const now = new Date().toISOString();
  queueById.set(id, {
    ...current,
    id, location: canonical.location, province: canonical.province,
    ...(Number.isFinite(canonical.latitude) && Number.isFinite(canonical.longitude) ? { latitude: canonical.latitude, longitude: canonical.longitude } : {}),
    firstSearchedAt: current?.firstSearchedAt || search.searchedAt,
    lastSearchedAt: [current?.lastSearchedAt, search.searchedAt].filter(Boolean).sort().at(-1),
    status: current?.status === "running" ? "retry" : exhaustiveSearchComplete ? "complete" : "pending", attempts: current?.attempts || 0,
    ...counts,
    activitySearchResults, activitySearchCompleted, activitySearchTotal: activitySearchTerms.length, exhaustiveSearchComplete,
    ...(!exhaustiveSearchComplete ? { nextAttemptAt: now, completedAt: undefined, lastError: `Exhaustive activity search in progress (${activitySearchCompleted}/${activitySearchTerms.length} activities searched).` } : {}),
    ...(exhaustiveSearchComplete && insufficient && Date.now() - Date.parse(current?.completedAt || "") >= sparseRefreshMs ? { status: "retry", nextAttemptAt: now } : {}),
    ...(exhaustiveSearchComplete && !insufficient ? { status: "complete", completedAt: current?.completedAt || now, nextAttemptAt: new Date(Date.now() + sparseRefreshMs).toISOString(), lastError: undefined } : {}),
  });
}

const queue = [...queueById.values()];
await atomicWrite(queueFile, queue);
const due = dryRun ? [] : queue.filter((item) => (item.status === "pending" || item.status === "retry") && (!item.nextAttemptAt || Date.parse(item.nextAttemptAt) <= Date.now()) && (!targetLocations.size || targetLocations.has(normalized(item.location))) && (!requestedCommunity || normalized(item.community) === normalized(requestedCommunity)) && (!requestedPriority || item.priority === requestedPriority)).sort((a, b) => {
  const leftRank = Number(a.relocationRank);
  const rightRank = Number(b.relocationRank);
  if (Number.isFinite(leftRank) && Number.isFinite(rightRank) && leftRank !== rightRank) return leftRank - rightRank;
  if (a.status !== b.status) return a.status === "pending" ? -1 : 1;
  return String(a.firstSearchedAt || "").localeCompare(String(b.firstSearchedAt || ""));
}).slice(0, batchSize);
const report = { startedAt: new Date().toISOString(), completedAt: "", queuedLocations: queue.length, processedLocations: 0, completedLocations: 0, failedLocations: 0, locations: [] };
if (due.length) {
  let baseUrl;
  try { baseUrl = await activeBaseUrl(); } catch (error) { for (const item of due) { item.status = "retry"; item.lastError = error instanceof Error ? error.message : "LocalPlay is unavailable."; item.nextAttemptAt = new Date(Date.now() + retryDelayMs).toISOString(); } }
  if (baseUrl) for (const queued of due) {
    queued.status = "running"; queued.lastRunAt = new Date().toISOString(); queued.attempts += 1; delete queued.lastError; await atomicWrite(queueFile, queue);
    try {
      const item = await resolveLocation(baseUrl, queued);
      Object.assign(queued, { location: item.location, province: item.province, region: item.region || queued.region || "", latitude: item.latitude, longitude: item.longitude });
      if (geocodeOnly) {
        Object.assign(queued, { status: "pending", nextAttemptAt: new Date().toISOString(), lastError: "Geocoding resolved; exhaustive activity search pending." });
        report.locations.push({ location: queued.location, community: queued.community || "", province: queued.province, status: queued.status, programCount: queued.programCount, organizationCount: queued.organizationCount, activitySearchCompleted: queued.activitySearchCompleted || 0, activitySearchTotal: activitySearchTerms.length });
        report.processedLocations += 1;
        await atomicWrite(queueFile, queue);
        continue;
      }
      queued.activitySearchResults ||= {};
      const pendingActivities = activitySearchTerms.filter((activity) => !queued.activitySearchResults[activity]).slice(0, activityBatchSize);
      for (const activity of pendingActivities) {
        const result = await request(baseUrl, "/api/discover-programs", { method: "POST", headers: { Authorization: `Bearer ${cronSecret}`, Origin: baseUrl, "Content-Type": "application/json" }, body: JSON.stringify({ location: item.location, community: queued.community || "", province: item.province, region: item.region || queued.region || "", latitude: item.latitude, longitude: item.longitude, activity }) });
        const programCandidates = Array.isArray(result.programs) ? result.programs.length : 0;
        const organizationCandidates = Array.isArray(result.organizations) ? result.organizations.length : 0;
        queued.activitySearchResults[activity] = { status: programCandidates || organizationCandidates ? "providers-found" : "no-providers", searchedAt: new Date().toISOString(), programCandidates, organizationCandidates };
        await atomicWrite(queueFile, queue);
      }
      const [nextDiscoveredPrograms, nextBwgPrograms, nextSimcoePrograms, nextOrganizations] = await Promise.all([json("discovered-programs.json"), json("bwg-active-programs.json"), json("simcoe-programs.json"), json("listings.json")]);
      const nextPrograms = [...nextDiscoveredPrograms, ...nextBwgPrograms, ...nextSimcoePrograms];
      const nextCoverage = coverage(item.location, item.province, nextPrograms, nextOrganizations, queued.community || "");
      const activitySearchCompleted = activitySearchTerms.filter((activity) => queued.activitySearchResults[activity]).length;
      const exhaustiveSearchComplete = activitySearchCompleted === activitySearchTerms.length;
      const providersFound = activitySearchTerms.filter((activity) => queued.activitySearchResults[activity]?.status === "providers-found").length;
      const noProviderActivities = activitySearchTerms.filter((activity) => queued.activitySearchResults[activity]?.status === "no-providers").length;
      Object.assign(queued, nextCoverage, { activitySearchCompleted, activitySearchTotal: activitySearchTerms.length, providersFoundActivities: providersFound, noProviderActivities, exhaustiveSearchComplete }, exhaustiveSearchComplete
        ? { status: "complete", completedAt: new Date().toISOString(), nextAttemptAt: new Date(Date.now() + sparseRefreshMs).toISOString(), lastError: undefined }
        : { status: "pending", nextAttemptAt: new Date().toISOString(), lastError: `Exhaustive activity search in progress (${activitySearchCompleted}/${activitySearchTerms.length} activities searched).` });
      if (exhaustiveSearchComplete) report.completedLocations += 1;
    } catch (error) { const message = error instanceof Error ? error.message : "Enrichment failed."; queued.status = message.startsWith("Location needs admin review:") ? "review" : "retry"; queued.lastError = message; queued.nextAttemptAt = new Date(Date.now() + retryDelayMs).toISOString(); report.failedLocations += 1; }
    report.processedLocations += 1; report.locations.push({ location: queued.location, community: queued.community || "", province: queued.province, status: queued.status, programCount: queued.programCount, organizationCount: queued.organizationCount, activitySearchCompleted: queued.activitySearchCompleted, activitySearchTotal: queued.activitySearchTotal, providersFoundActivities: queued.providersFoundActivities, noProviderActivities: queued.noProviderActivities, awaitingProgramEnrichmentCount: queued.awaitingProgramEnrichmentCount, awaitingProgramEnrichmentOrganizations: queued.awaitingProgramEnrichmentOrganizations, error: queued.lastError }); await atomicWrite(queueFile, queue);
  }
}
report.completedAt = new Date().toISOString();
await atomicWrite(queueFile, queue);
await atomicWrite(reportFile, report);
console.log(JSON.stringify(report));
