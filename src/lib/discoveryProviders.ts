import { readProviderCache, reserveProviderUsage, writeProviderCache } from "./discoveryProviderStore";
import { durableStoreConfigured } from "./durableStore";
import { operatingLimits } from "./operatingLimits";
import { assertPublicHttpUrl, type ExtractionEvidence } from "./playwrightExtractor";

export type GooglePlaceCandidate = {
  id: string;
  name: string;
  address: string;
  latitude?: number;
  longitude?: number;
  primaryType?: string;
  types: string[];
  googleMapsUrl?: string;
  officialWebsite?: string;
  phone?: string;
  businessStatus?: string;
};

export type TavilyCandidate = {
  title: string;
  url: string;
  content: string;
  rawContent: string;
  score: number;
  providerPhone?: string;
  providerEmail?: string;
  evidence?: ExtractionEvidence[];
  extractionMethod?: "direct-html" | "structured-catalog" | "playwright-rendered" | "tavily-crawl";
};

type GoogleResponse = {
  places?: Array<{
    id?: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    location?: { latitude?: number; longitude?: number };
    primaryType?: string;
    types?: string[];
    googleMapsUri?: string;
    websiteUri?: string;
    nationalPhoneNumber?: string;
    businessStatus?: string;
  }>;
  error?: { message?: string };
};

type TavilyResponse = {
  results?: Array<{
    title?: string;
    url?: string;
    content?: string;
    raw_content?: string | null;
    score?: number;
  }>;
  detail?: string;
};

type TavilyCrawlResponse = {
  base_url?: string;
  results?: Array<{ url?: string; raw_content?: string | null }>;
  usage?: { credits?: number };
  detail?: string | { error?: string };
};

const GOOGLE_CACHE_MS = 30 * 86_400_000;
const TAVILY_CACHE_MS = 14 * 86_400_000;
const DIRECT_CACHE_MS = 24 * 60 * 60 * 1000;
const excludedHosts = /(?:^|\.)(?:facebook|instagram|youtube|youtu|x|twitter|tiktok|yelp|tripadvisor|mapquest|nextdoor|wikipedia|pinterest)\./i;

async function safeOfficialFetch(value: string, init: RequestInit = {}) {
  let current = value;
  for (let redirects = 0; redirects <= 5; redirects += 1) {
    await assertPublicHttpUrl(current);
    const response = await fetch(current, { ...init, redirect: "manual" });
    if (response.status < 300 || response.status >= 400) return response;
    const location = response.headers.get("location");
    if (!location) return response;
    current = new URL(location, current).toString();
  }
  throw new Error("Official website exceeded the redirect limit.");
}

function mergeCandidates(...groups: TavilyCandidate[][]) {
  const merged = new Map<string, TavilyCandidate>();
  for (const item of groups.flat()) {
    const key = item.url.replace(/\/$/, "");
    const existing = merged.get(key);
    if (!existing) { merged.set(key, item); continue; }
    const preferred = (item.evidence?.length || 0) * 2_000 + item.rawContent.length >= (existing.evidence?.length || 0) * 2_000 + existing.rawContent.length ? item : existing;
    const other = preferred === item ? existing : item;
    const rawContent = [...new Set([preferred.rawContent, other.rawContent].filter(Boolean))].join("\n\n").slice(0, 30_000);
    merged.set(key, {
      ...other, ...preferred, rawContent, content: rawContent.slice(0, 2_000),
      evidence: [...new Map([...(existing.evidence || []), ...(item.evidence || [])].map((entry) => [`${entry.field}|${entry.value}|${entry.sourceUrl}`, entry])).values()],
    });
  }
  return [...merged.values()];
}

function normalizedKey(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

export function discoveryProvidersConfigured() {
  return Boolean(operatingLimits.paidDiscovery && durableStoreConfigured && process.env.GOOGLE_PLACES_API_KEY);
}

export function trustedWebUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return false;
    return !excludedHosts.test(url.hostname);
  } catch { return false; }
}

export type SearchArea = { south: number; west: number; north: number; east: number };

/** One request returns up to 20 places and is never retried. An area leaves out places beyond its edges. */
export async function searchGooglePlaces(location: string, province: string, activity = "", options: { area?: SearchArea; ceiling?: number } = {}) {
  const { area, ceiling } = options;
  const focus = activity || "recreation sports clubs classes camps community programs";
  const query = `${focus} organizations classes registration in ${location}, ${province || "Canada"}`;
  const cacheKey = `v4:${normalizedKey(query)}${area ? `|${JSON.stringify(area)}` : ""}`;
  const cached = await readProviderCache<GooglePlaceCandidate[]>("google", cacheKey);
  if (cached) return { results: cached, cached: true, limited: false };
  if (!process.env.GOOGLE_PLACES_API_KEY) return { results: [], cached: false, limited: false, unavailable: true };
  const reservation = await reserveProviderUsage("google", 1, ceiling);
  if (!reservation.allowed) return { results: [], cached: false, limited: true };

  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": process.env.GOOGLE_PLACES_API_KEY,
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.primaryType,places.types,places.googleMapsUri,places.websiteUri,places.nationalPhoneNumber,places.businessStatus",
    },
    body: JSON.stringify({
      textQuery: query, pageSize: 20, languageCode: "en", regionCode: "CA",
      ...(area ? { locationRestriction: { rectangle: { low: { latitude: area.south, longitude: area.west }, high: { latitude: area.north, longitude: area.east } } } } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await response.json() as GoogleResponse;
  if (!response.ok) throw new Error(data.error?.message || `Google Places returned ${response.status}.`);
  const results = (data.places || []).map((place) => ({
    id: String(place.id || ""),
    name: String(place.displayName?.text || "").trim(),
    address: String(place.formattedAddress || "").trim(),
    ...(Number.isFinite(place.location?.latitude) ? { latitude: Number(place.location?.latitude) } : {}),
    ...(Number.isFinite(place.location?.longitude) ? { longitude: Number(place.location?.longitude) } : {}),
    ...(place.primaryType ? { primaryType: place.primaryType } : {}),
    types: Array.isArray(place.types) ? place.types.map(String) : [],
    ...(place.googleMapsUri ? { googleMapsUrl: place.googleMapsUri } : {}),
    ...(place.websiteUri && trustedWebUrl(place.websiteUri) ? { officialWebsite: place.websiteUri } : {}),
    ...(place.nationalPhoneNumber ? { phone: place.nationalPhoneNumber } : {}),
    ...(place.businessStatus ? { businessStatus: place.businessStatus } : {}),
  })).filter((place) => place.id && place.name && place.businessStatus !== "CLOSED_PERMANENTLY");
  await writeProviderCache("google", cacheKey, results, GOOGLE_CACHE_MS);
  return { results, cached: false, limited: false };
}

export async function searchTavily(location: string, province: string, activity: string, providers: GooglePlaceCandidate[]) {
  const providerNames = providers.slice(0, 8).map((provider) => `"${provider.name}"`).join(" OR ");
  const officialDomains = [...new Set(providers.flatMap((provider) => {
    try { return provider.officialWebsite ? [new URL(provider.officialWebsite).hostname.replace(/^www\./, "")] : []; } catch { return []; }
  }))].slice(0, 20);
  const query = [
    `official ${activity || "recreation sports classes camps"} programs registration in ${location} ${province} Canada`,
    providerNames && `providers ${providerNames}`,
    "schedule ages fees registration",
  ].filter(Boolean).join(" ");
  const cacheKey = `v3:${normalizedKey(`${query}|${officialDomains.join(",")}`)}`;
  const cached = await readProviderCache<TavilyCandidate[]>("tavily", cacheKey);
  if (cached) return { results: cached, cached: true, limited: false };
  if (!process.env.TAVILY_API_KEY) return { results: [], cached: false, limited: false, unavailable: true };
  const reservation = await reserveProviderUsage("tavily");
  if (!reservation.allowed) return { results: [], cached: false, limited: true };

  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Authorization": `Bearer ${process.env.TAVILY_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      search_depth: "basic",
      topic: "general",
      max_results: 10,
      chunks_per_source: 3,
      include_answer: false,
      include_images: false,
      include_raw_content: "markdown",
      ...(officialDomains.length ? { include_domains: officialDomains } : {}),
      exclude_domains: ["facebook.com", "instagram.com", "youtube.com", "yelp.ca", "tripadvisor.ca", "wikipedia.org"],
    }),
    signal: AbortSignal.timeout(25_000),
  });
  const data = await response.json() as TavilyResponse;
  if (!response.ok) throw new Error(data.detail || `Tavily returned ${response.status}.`);
  const results = (data.results || []).map((item) => ({
    title: String(item.title || "").trim(),
    url: String(item.url || "").trim(),
    content: String(item.content || "").trim(),
    rawContent: String(item.raw_content || "").slice(0, 6_000).trim(),
    score: Number(item.score || 0),
  })).filter((item) => item.title && trustedWebUrl(item.url) && item.score >= 0.2);
  await writeProviderCache("tavily", cacheKey, results, TAVILY_CACHE_MS);
  return { results, cached: false, limited: false };
}

/** One basic search, one credit, never retried. Domains keep it to the businesses' own sites. */
export async function searchTavilyPages(query: string, domains: string[], ceiling: number) {
  if (!process.env.TAVILY_API_KEY) return { results: [], limited: false, unavailable: true };
  if (!(await reserveProviderUsage("tavily", 1, ceiling)).allowed) return { results: [], limited: true };
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.TAVILY_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      query, search_depth: "basic", topic: "general", max_results: 10, include_answer: false, include_images: false, include_raw_content: "markdown",
      ...(domains.length ? { include_domains: domains } : {}),
    }),
    signal: AbortSignal.timeout(25_000),
  });
  const data = await response.json() as TavilyResponse;
  if (!response.ok) throw new Error(`Tavily returned ${response.status}.`);
  return {
    results: (data.results || []).map((item) => ({ title: String(item.title || "").trim(), url: String(item.url || "").trim(), content: String(item.content || "").trim(), rawContent: String(item.raw_content || "").slice(0, 20_000).trim(), score: Number(item.score || 0) })).filter((item) => trustedWebUrl(item.url)),
    limited: false,
  };
}

function configuredInteger(name: string, fallback: number, maximum: number) {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.min(maximum, Math.floor(parsed)) : fallback;
}

export function pageTitle(rawContent: string, url: string) {
  const heading = rawContent.match(/^#{1,2}\s+([^\n]{3,180})/m)?.[1]?.replace(/\s+/g, " ").trim();
  if (heading) return heading;
  try {
    const part = new URL(url).pathname.split("/").filter(Boolean).at(-1) || new URL(url).hostname;
    return decodeURIComponent(part).replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 180);
  } catch { return "Official program page"; }
}

function decodeHtml(value: string) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(Number.parseInt(decimal, 10)))
    .replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function contactDetails(html: string) {
  const email = decodeHtml(html.match(/mailto:([^"'?#\s<]+)/i)?.[1] || html.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || "").toLowerCase();
  const phone = decodeHtml(html.match(/tel:([^"'?#<]+)/i)?.[1] || html.match(/(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}/)?.[0] || "");
  return { ...(phone ? { providerPhone: phone } : {}), ...(email ? { providerEmail: email } : {}) };
}

type WooProduct = { name?: string; permalink?: string; short_description?: string; description?: string; prices?: { price?: string; currency_symbol?: string; currency_minor_unit?: number }; categories?: Array<{ name?: string }>; is_in_stock?: boolean; stock_availability?: { text?: string; class?: string } };

async function officialSiteSupplements(website: string, suppliedHomepage = "") {
  try {
    const origin = new URL(website).origin;
    const [homeResponse, productsResponse] = await Promise.all([
      suppliedHomepage ? Promise.resolve(undefined) : safeOfficialFetch(website, { signal: AbortSignal.timeout(20_000) }).catch(() => undefined),
      safeOfficialFetch(`${origin}/wp-json/wc/store/v1/products?per_page=100`, { signal: AbortSignal.timeout(20_000) }).catch(() => undefined),
    ]);
    const homepage = suppliedHomepage || (homeResponse?.ok ? await homeResponse.text() : "");
    const contacts = homepage ? contactDetails(homepage) : {};
    if (!productsResponse?.ok || !(productsResponse.headers.get("content-type") || "").includes("json")) return { contacts, products: [] as TavilyCandidate[] };
    const payload = await productsResponse.json();
    if (!Array.isArray(payload)) return { contacts, products: [] as TavilyCandidate[] };
    const products = (payload as WooProduct[]).slice(0, 100).flatMap((product) => {
      const title = decodeHtml(String(product.name || ""));
      const url = String(product.permalink || "").trim();
      const rawPrice = Number(product.prices?.price);
      const minorUnit = Number(product.prices?.currency_minor_unit ?? 2);
      const description = decodeHtml(`${product.short_description || ""} ${product.description || ""}`);
      const describedPrice = description.match(/\$\s?\d{1,5}(?:\.\d{2})?/)?.[0]?.replace(/\s+/g, "") || "";
      const price = Number.isFinite(rawPrice) && rawPrice > 0 ? `${product.prices?.currency_symbol || "$"}${(rawPrice / (10 ** minorUnit)).toFixed(2)}` : describedPrice || (rawPrice === 0 ? "$0.00" : "");
      const categories = (product.categories || []).map((item) => decodeHtml(String(item.name || ""))).filter(Boolean).join(", ");
      const stockText = decodeHtml(String(product.stock_availability?.text || ""));
      const availability = product.is_in_stock === true ? "Open for registration" : product.is_in_stock === false ? "Sold out" : stockText;
      if (!title || !trustedWebUrl(url)) return [];
      const rawContent = `# ${title}\n\nOfficial class registration\n\n${price}\n\n${availability}\n\n${description}\n\nCategories: ${categories}`.trim();
      return [{ title, url, content: rawContent, rawContent, score: 1, ...contacts, extractionMethod: "structured-catalog" as const }];
    });
    return { contacts, products };
  } catch { return { contacts: {}, products: [] as TavilyCandidate[] }; }
}

type DirectExtraction = { results: TavilyCandidate[]; contacts: { providerPhone?: string; providerEmail?: string }; sufficient: boolean };

const navigationTerms = /(?:programs?|classes|activities|events?|camps?|clinics?|lessons?|courses?|register|registration|enrol|schedule|calendar|pricing|fees?|shop|products?)/i;
const excludedNavigation = /(?:privacy|terms|policy|login|account|cart|checkout|news|blog|sponsor|donat)/i;

export function relevantSameOriginLinks(html: string, base: string) {
  const origin = new URL(base).origin;
  const links: Array<{ url: string; rank: number }> = [];
  for (const match of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      const url = new URL(decodeHtml(match[1]), base);
      const label = decodeHtml(match[2]);
      const evidence = label + " " + url.pathname;
      if (url.origin !== origin || !navigationTerms.test(evidence) || excludedNavigation.test(evidence)) continue;
      url.hash = "";
      const rank = /register|registration|program|class|course/i.test(evidence) ? 2 : 1;
      links.push({ url: url.toString(), rank });
    } catch {}
  }
  return [...new Map(links.sort((a, b) => b.rank - a.rank).map((item) => [item.url, item])).values()];
}

function jsonLdText(html: string) {
  const values: string[] = [];
  const collect = (value: unknown) => {
    if (typeof value === "string" || typeof value === "number") values.push(String(value));
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
  };
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { collect(JSON.parse(match[1])); } catch {}
  }
  return values.join(" | ").slice(0, 8_000);
}

export function pageMarkdown(html: string) {
  const jsonLd = jsonLdText(html);
  const decodedSource = decodeHtml(html);
  const scheduleOptions = [...new Set([...decodedSource.matchAll(/(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)(?:\s+[A-Z]{1,3})?\s+\d{1,2}:\d{2}\s*(?:a\.?m\.?|p\.?m\.?)?\s*(?:[-–—]|to)\s*\d{1,2}:\d{2}\s*(?:a\.?m\.?|p\.?m\.?)?/gi)].map((match) => match[0].replace(/\s+/g, " ").trim()))].slice(0, 30);
  let value = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level: string, text: string) => "\n" + "#".repeat(Number(level)) + " " + decodeHtml(text) + "\n")
    .replace(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi, (_, text: string) => " | " + decodeHtml(text))
    .replace(/<\/(?:tr|p|div|section|article|li)>|<br\s*\/?\s*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .split("\n").map((line) => decodeHtml(line)).filter(Boolean).join("\n");
  if (scheduleOptions.length) value += "\n\nSchedule options: " + scheduleOptions.join(" | ");
  if (jsonLd) value += "\n\nStructured data: " + jsonLd;
  return value.replace(/\n{3,}/g, "\n\n").slice(0, 20_000).trim();
}

function directEvidence(results: TavilyCandidate[], productCount: number) {
  if (productCount > 0) return true;
  return results.some((item) => {
    const text = item.rawContent;
    const program = /program|class|activity|camp|clinic|lesson|course|register|registration/i.test(text);
    const details = [/(?:\$\s?\d|\bfree\b)/i, /(?:ages?|months?|mos?|yrs?|years?|toddler|youth|adult)/i, /(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?:day)?|\d{1,2}:\d{2}/i].filter((pattern) => pattern.test(text)).length;
    return program && details >= 2;
  });
}

async function extractDirectProvider(provider: GooglePlaceCandidate) : Promise<DirectExtraction> {
  if (!provider.officialWebsite) return { results: [], contacts: {}, sufficient: false };
  const pageLimit = configuredInteger("LOCALPLAY_DIRECT_PAGE_LIMIT", 10, 20);
  const homepageResponse = await safeOfficialFetch(provider.officialWebsite, { signal: AbortSignal.timeout(20_000) }).catch(() => undefined);
  if (!homepageResponse?.ok || !(homepageResponse.headers.get("content-type") || "").includes("text/html")) return { results: [], contacts: {}, sufficient: false };
  const homepageUrl = homepageResponse.url || provider.officialWebsite;
  const homepage = await homepageResponse.text();
  const supplements = await officialSiteSupplements(homepageUrl, homepage);
  const contacts = { ...supplements.contacts };
  const productLinks = supplements.products.map((item) => item.url).filter(Boolean);
  const initial = (productLinks.length ? productLinks.map((url) => ({ url, rank: 3 })) : relevantSameOriginLinks(homepage, homepageUrl)).slice(0, pageLimit);
  const fetched = new Map<string, string>();
  const fetchBatch = async (urls: string[]) => Promise.all(urls.map(async (url) => {
    const response = await safeOfficialFetch(url, { signal: AbortSignal.timeout(15_000) }).catch(() => undefined);
    if (!response?.ok || !(response.headers.get("content-type") || "").includes("text/html")) return;
    fetched.set(response.url || url, await response.text());
  }));
  await fetchBatch(initial.map((item) => item.url));
  const next = [...new Map([...fetched].flatMap(([url, html]) => relevantSameOriginLinks(html, url)).map((item) => [item.url, item])).values()]
    .filter((item) => !fetched.has(item.url) && item.url !== homepageUrl)
    .slice(0, Math.max(0, pageLimit - fetched.size));
  if (next.length) await fetchBatch(next.map((item) => item.url));
  const pageResults = [...fetched].flatMap(([url, html]) => {
    const rawContent = pageMarkdown(html);
    if (!rawContent || !navigationTerms.test(rawContent)) return [];
    return [{ title: pageTitle(rawContent, url), url, content: rawContent.slice(0, 2_000), rawContent, score: 1, ...contacts, extractionMethod: "direct-html" as const }];
  });
  const pageByUrl = new Map(pageResults.map((item) => [item.url.replace(/\/$/, ""), item]));
  const preferred = supplements.products.length ? supplements.products.map((product) => {
    const page = pageByUrl.get(product.url.replace(/\/$/, ""));
    if (!page) return product;
    const rawContent = `${product.rawContent}\n\n${page.rawContent}`.slice(0, 20_000);
    return { ...product, content: rawContent.slice(0, 2_000), rawContent };
  }) : pageResults;
  const results = [...new Map(preferred.map((item) => [item.url, item])).values()];
  return { results, contacts, sufficient: directEvidence(results, supplements.products.length) };
}

function officialProviderCandidates(providers: GooglePlaceCandidate[]) {
  const byHost = new Map<string, GooglePlaceCandidate>();
  for (const provider of providers) {
    if (!provider.officialWebsite || !trustedWebUrl(provider.officialWebsite)) continue;
    try {
      const host = new URL(provider.officialWebsite).hostname.replace(/^www\./, "").toLowerCase();
      if (!byHost.has(host)) byHost.set(host, provider);
    } catch { continue; }
  }
  return [...byHost.values()].slice(0, configuredInteger("LOCALPLAY_TAVILY_CRAWL_PROVIDER_LIMIT", 2, 4));
}

async function crawlProvider(location: string, province: string, activity: string, provider: GooglePlaceCandidate) {
  const pageLimit = configuredInteger("LOCALPLAY_TAVILY_CRAWL_PAGE_LIMIT", 5, 10);
  const directKey = `direct-v2:${normalizedKey(`${provider.id}|${provider.officialWebsite}|${activity}|${location}|${province}`)}`;
  const directCached = await readProviderCache<DirectExtraction>("tavily", directKey);
  let direct: DirectExtraction = directCached || { results: [], contacts: {}, sufficient: false };
  if (!directCached) {
    try { direct = await extractDirectProvider(provider); }
    catch (error) { console.warn("Direct official-source extraction failed", error instanceof Error ? error.message : error); }
  }
  if (!directCached) await writeProviderCache("tavily", directKey, direct, DIRECT_CACHE_MS);
  let officialResults = direct.results;
  let officialContacts = direct.contacts;
  let officialSufficient = direct.sufficient;
  let playwrightUsed = false;
  if (!officialSufficient && provider.officialWebsite) {
    try {
      const { extractRenderedProvider, playwrightExtractionEnabled } = await import("./playwrightExtractor");
      if (playwrightExtractionEnabled()) {
        const renderedKey = `playwright-v1:${normalizedKey(`${provider.id}|${provider.officialWebsite}|${activity}|${location}|${province}`)}`;
        const renderedCached = await readProviderCache<Awaited<ReturnType<typeof extractRenderedProvider>>>("tavily", renderedKey);
        const rendered = renderedCached || await extractRenderedProvider({ website: provider.officialWebsite, providerName: provider.name });
        if (!renderedCached) await writeProviderCache("tavily", renderedKey, rendered, DIRECT_CACHE_MS);
        officialResults = mergeCandidates(direct.results, rendered.results);
        officialContacts = { ...direct.contacts, ...rendered.contacts };
        officialSufficient = directEvidence(officialResults, 0);
        playwrightUsed = rendered.results.length > 0;
      }
    } catch (error) {
      console.warn("Playwright official-source extraction failed", error instanceof Error ? error.message : error);
    }
  }
  if (officialSufficient) return { results: officialResults, cached: Boolean(directCached), limited: false, reservedCredits: 0, direct: true, playwrightUsed, fallbackUsed: false, paidCrawl: false };

  const cacheKey = `crawl-v3:${normalizedKey(`${provider.id}|${provider.officialWebsite}|${activity}|${location}|${province}|${pageLimit}`)}`;
  const cached = await readProviderCache<TavilyCandidate[]>("tavily", cacheKey);
  if (cached) {
    const combined = mergeCandidates(officialResults, cached);
    return { results: combined, cached: true, limited: false, reservedCredits: 0, direct: false, playwrightUsed, fallbackUsed: true, paidCrawl: false };
  }
  if (!process.env.TAVILY_API_KEY || !provider.officialWebsite) return { results: officialResults, cached: false, limited: false, reservedCredits: 0, direct: false, playwrightUsed, fallbackUsed: true, paidCrawl: false, unavailable: true };

  const reservedCredits = pageLimit <= 5 ? 3 : 5;
  const reservation = await reserveProviderUsage("tavily", reservedCredits);
  if (!reservation.allowed) return { results: officialResults, cached: false, limited: true, reservedCredits: 0, direct: false, playwrightUsed, fallbackUsed: true, paidCrawl: false };

  const response = await fetch("https://api.tavily.com/crawl", {
    method: "POST",
    headers: { "Authorization": `Bearer ${process.env.TAVILY_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      url: provider.officialWebsite,
      instructions: `Find current ${activity || "recreation"} program, class, lesson, camp, league, clinic, workshop, registration, schedule, age and fee pages for ${provider.name} in ${location}, ${province}. Return actual program or registration pages. Exclude news, blogs, advertising, grants, sponsorships, rentals, policies and general information.`,
      chunks_per_source: 3,
      max_depth: 2,
      max_breadth: 5,
      limit: pageLimit,
      allow_external: false,
      exclude_paths: ["/news(?:/|$)", "/blog(?:/|$)", "/press(?:/|$)", "/advertis", "/grant", "/sponsor", "/privacy", "/terms"],
      extract_depth: "basic",
      format: "markdown",
      include_images: false,
      include_usage: true,
      timeout: 40,
    }),
    signal: AbortSignal.timeout(45_000),
  });
  const data = await response.json() as TavilyCrawlResponse;
  if (!response.ok) {
    const detail = typeof data.detail === "string" ? data.detail : data.detail?.error;
    throw new Error(detail || `Tavily Crawl returned ${response.status}.`);
  }
  const results = (data.results || []).map((item) => {
    const url = String(item.url || "").trim();
    const rawContent = String(item.raw_content || "").slice(0, 12_000).trim();
    return { title: pageTitle(rawContent, url), url, content: rawContent.slice(0, 2_000), rawContent, score: 1, ...officialContacts, extractionMethod: "tavily-crawl" as const };
  }).filter((item) => item.url && item.rawContent && trustedWebUrl(item.url));
  const combined = mergeCandidates(officialResults, results);
  await writeProviderCache("tavily", cacheKey, combined, TAVILY_CACHE_MS);
  return { results: combined, cached: false, limited: false, reservedCredits, reportedCredits: Number(data.usage?.credits || 0), direct: false, playwrightUsed, fallbackUsed: true, paidCrawl: true };
}

export async function crawlTavilyProviders(location: string, province: string, activity: string, providers: GooglePlaceCandidate[]) {
  const selected = officialProviderCandidates(providers);
  const settled = await Promise.allSettled(selected.map((provider) => crawlProvider(location, province, activity, provider)));
  const completed = settled.filter((item): item is PromiseFulfilledResult<Awaited<ReturnType<typeof crawlProvider>>> => item.status === "fulfilled").map((item) => item.value);
  const results = [...new Map(completed.flatMap((item) => item.results).map((item) => [item.url, item])).values()];
  return {
    results,
    cached: selected.length > 0 && completed.length === selected.length && completed.every((item) => item.cached),
    limited: completed.some((item) => item.limited),
    providersCrawled: completed.filter((item) => item.paidCrawl).length,
    directProviders: completed.filter((item) => item.direct).length,
    playwrightProviders: completed.filter((item) => item.playwrightUsed).length,
    tavilyFallbackProviders: completed.filter((item) => item.fallbackUsed).length,
    providerCandidates: selected.length,
    reservedCredits: completed.reduce((total, item) => total + item.reservedCredits, 0),
    failures: settled.filter((item) => item.status === "rejected").length,
  };
}
