import { randomUUID } from "node:crypto";
import { after, NextResponse } from "next/server";
import { clientKey, rateLimit, requireSameOrigin, text } from "../../../lib/security";
import { readBundledDiscoveredPrograms, updateDiscoveredPrograms, type StoredProgram } from "../../../lib/discoveredProgramStore";
import { readBundledListings, readListings, updateListings } from "../../../lib/listingStore";
import { crawlTavilyProviders, discoveryProvidersConfigured, searchGooglePlaces } from "../../../lib/discoveryProviders";
import { qualityGateDiscovery } from "../../../lib/discoveryQualityGate";
import { addDiscoveryReviewCandidates } from "../../../lib/discoveryReviewStore";
import { programQualityScore } from "../../../lib/programQuality";
import { syncWebsiteLeads } from "../../../lib/websiteLeadStore";
import { enrichmentAllowed } from "../../../lib/operatingLimits";

const internalDiscoverySecret = randomUUID();
type DiscoveryJob = { status: "running" | "complete" | "error"; progress: number; completedPasses: number; totalPasses: number };
const discoveryJobs = new Map<string, DiscoveryJob>();
export const maxDuration = 300;

function locationKey(location: string, province = "") {
  return `${location.trim().toLowerCase()}|${province.trim().toLowerCase()}`;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const location = url.searchParams.get("location")?.trim() || "";
  const province = url.searchParams.get("province")?.trim() || "";
  if (!location) return NextResponse.json({ error: "Location is required." }, { status: 400 });
  const programs = await readBundledDiscoveredPrograms();
  const organizations = await readBundledListings();
  const matches = (value: unknown) => String(value || "").trim().toLowerCase() === location.toLowerCase();
  const job = discoveryJobs.get(locationKey(location, province));
  return NextResponse.json({
    status: job?.status || "complete",
    progress: job?.progress ?? 100,
    completedPasses: job?.completedPasses ?? 0,
    totalPasses: job?.totalPasses ?? 0,
    programs: programs.filter((item) => matches(item.municipality)),
    organizationCount: organizations.filter((item) => matches(item.municipality)).length,
  });
}

function decode(value: string) {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " ")
    .replace(/&#(?:x([0-9a-f]+)|(\d+));?/gi, (entity, hex: string | undefined, decimal: string | undefined) => {
      const codePoint = Number.parseInt(hex || decimal || "", hex ? 16 : 10);
      try { return Number.isFinite(codePoint) && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity; } catch { return entity; }
    })
    .replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&apos;/gi, "'").replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/\s+/g, " ").trim();
}
function values(xml: string, tag: string) {
  return [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, "gi"))].map((match) => decode(match[1]));
}

type SearchResult = { title: string; url: string; description: string };

async function searchBingRss(query: string): Promise<SearchResult[]> {
  try {
    const response = await fetch(`https://www.bing.com/search?format=rss&q=${encodeURIComponent(query)}`, {
      headers: { "User-Agent": "LocalPlay/1.0 public program discovery" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) return [];
    const xml = await response.text();
    return (xml.match(/<item>[\s\S]*?<\/item>/gi) ?? []).map((item) => ({
      title: values(item, "title")[0] || "Local recreation program",
      url: values(item, "link")[0] || "",
      description: values(item, "description")[0] || "See the source page for current program details.",
    })).filter((item) => /^https?:\/\//i.test(item.url));
  } catch { return []; }
}

async function searchDuckDuckGo(query: string): Promise<SearchResult[]> {
  try {
    const response = await fetch("https://html.duckduckgo.com/html/", {
      method: "POST",
      headers: {
        ...browserHeaders,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ q: query }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) return [];
    const html = await response.text();
    const results: SearchResult[] = [];
    for (const match of html.matchAll(/<a[^>]*class=["'][^"']*result__a[^"']*["'][^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      let url = decode(match[1]);
      try {
        const parsed = new URL(url, "https://html.duckduckgo.com");
        url = parsed.searchParams.get("uddg") || parsed.toString();
      } catch { continue; }
      if (!/^https?:\/\//i.test(url)) continue;
      const after = html.slice((match.index ?? 0) + match[0].length, (match.index ?? 0) + match[0].length + 4_000);
      const snippet = after.match(/class=["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|div)>/i)?.[1] || "";
      results.push({ title: cleanHtml(match[2]), url, description: cleanHtml(snippet) });
    }
    return [...new Map(results.map((item) => [item.url, item])).values()];
  } catch { return []; }
}
function presentation(value: string) {
  const text = value.toLowerCase();
  if (/hockey/.test(text)) return ["Hockey", "🏒", "#e6edff"];
  if (/swim|natation|aqua/.test(text)) return ["Swimming", "🏊", "#dff5f1"];
  if (/soccer|football/.test(text)) return ["Soccer", "⚽", "#e8f3d9"];
  if (/basketball/.test(text)) return ["Basketball", "🏀", "#fff2c9"];
  if (/skating/.test(text)) return ["Skating", "⛸️", "#e6edff"];
  if (/gymnast/.test(text)) return ["Gymnastics", "🤸", "#eee9ff"];
  if (/martial|karate|taekwondo|judo|jiu.?jitsu/.test(text)) return ["Martial Arts", "🥋", "#fff2c9"];
  if (/coding|robot|programming|stem|artificial intelligence|\bai\b/.test(text)) return ["Coding and Robotics", "🤖", "#e6edff"];
  if (/dance|danse/.test(text)) return ["Dance", "💃🕺", "#eee9ff"];
  if (/fitness|mise en forme|conditionnement|yoga/.test(text)) return ["Fitness", "💪", "#fff2c9"];
  if (/music|musique/.test(text)) return ["Music", "🎵", "#eee9ff"];
  if (/art|paint|craft/.test(text)) return ["Arts", "🎨", "#ffe9e3"];
  if (/tennis|pickleball|racquet/.test(text)) return ["Racquet Sports", "🎾", "#e8f3d9"];
  if (/climb/.test(text)) return ["Climbing", "🧗", "#fff2c9"];
  if (/cycling|bike/.test(text)) return ["Cycling", "🚲", "#dff5f1"];
  if (/camp/.test(text)) return ["Camps", "🏕️", "#e8f3d9"];
  return ["Recreation", "👧👦", "#e6edff"];
}

function providerOrganizationName(title: string, url: string, location: string) {
  let fallback = "Local program provider";
  try { fallback = new URL(url).hostname.replace(/^www\./, ""); } catch {}
  const generic = /^(home|accueil|registration|inscription|register|programmes?|programs?|cours|classes|camps?|fitness|fall\b|winter\b|spring\b|summer\b|sports and recreation|sports et loisirs|sign in|login|pdf)\b/i;
  const organization = /\b(club|centre|center|academy|acad[ée]mie|studio|school|[ée]cole|association|soccer|gymnastics|gymnastique|dance|danse|martial arts|arts martiaux|fitness|aquatics|natation|swimming|sports|circus|cirque|ymca)\b/i;
  const candidates = title.split(/\s+[|–—-]\s+/).map((part) => part.trim()).filter((part) => part.length >= 3 && part.length <= 100 && !generic.test(part));
  return candidates.find((part) => organization.test(part)) || candidates.find((part) => part.includes(" ") && part.toLowerCase().includes(location.toLowerCase())) || fallback;
}

function providerHost(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, "").toLowerCase(); } catch { return url.toLowerCase(); }
}

const browserHeaders = { "User-Agent": "Mozilla/5.0 (compatible; LocalPlay/1.0; +https://localplay.ca)" };

function cleanHtml(value: string) {
  return decode(value.replace(/<br\s*\/?\s*>/gi, " ").replace(/<[^>]+>/g, " "));
}

function absoluteLinks(html: string, base: string) {
  const links: string[] = [];
  for (const match of html.matchAll(/href=["']([^"'#]+)["']/gi)) {
    try { links.push(new URL(decode(match[1]), base).toString()); } catch {}
  }
  return [...new Set(links)];
}

async function fetchPage(url: string, timeout = 4_000) {
  try {
    let current = url;
    const cookies = new Map<string, string>();
    for (let redirects = 0; redirects < 8; redirects += 1) {
      const cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
      const response = await fetch(current, { headers: { ...browserHeaders, ...(cookie ? { Cookie: cookie } : {}) }, signal: AbortSignal.timeout(timeout), redirect: "manual" });
      const setCookie = response.headers.get("set-cookie") || "";
      for (const match of setCookie.matchAll(/(?:^|,\s*)([A-Za-z_][\w.-]*)=([^;,]+)/g)) cookies.set(match[1], match[2]);
      if (response.status >= 300 && response.status < 400) {
        const next = response.headers.get("location");
        if (!next) return "";
        current = new URL(next, current).toString();
        continue;
      }
      if (!response.ok || !(response.headers.get("content-type") || "").includes("text/html")) return "";
      return await response.text();
    }
    return "";
  } catch { return ""; }
}

function field(block: string, label: string) {
  const match = block.match(new RegExp(`${label}\\s*:?\\s*<\\/[^>]+>\\s*<[^>]+[^>]*>([\\s\\S]{0,300}?)<\\/`, "i"));
  return match ? cleanHtml(match[1]) : "";
}

function intelligenzCourses(html: string, pageUrl: string, location: string, province: string, checked: string, activityQuery: string) {
  const courses: StoredProgram[] = [];
  for (const detail of html.matchAll(/href=["']([^"']*\/booking\/CourseDetails\/(\d+)[^"']*)["']/gi)) {
    const before = html.slice(Math.max(0, (detail.index ?? 0) - 12_000), detail.index);
    const names = [...before.matchAll(/data-course-name=["']([^"']+)["']/gi)];
    const headings = [...before.matchAll(/<h[2-5][^>]*>([\s\S]{1,250}?)<\/h[2-5]>/gi)];
    const title = decode(names.at(-1)?.[1] || cleanHtml(headings.at(-1)?.[1] || ""));
    if (!title || /program registration|courses/i.test(title)) continue;
    const href = new URL(decode(detail[1]), pageUrl).toString();
    const nearby = before.slice(-7_000);
    const [category, emoji, accent] = presentation(`${activityQuery} ${title}`);
    const spaces = field(nearby, "Spaces");
    const start = field(nearby, "From");
    const end = field(nearby, "To");
    const dayRows = [...nearby.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => cleanHtml(m[1])).filter(Boolean);
    const money = [...nearby.matchAll(/\$\s*([0-9]+(?:\.[0-9]{2})?)/g)].at(-1)?.[0];
    const age = field(nearby, "Age(?:s)?") || "See source for age details";
    const schedule = [start && `Starts ${start}`, end && `ends ${end}`, dayRows.slice(-5, -2).join(" · ")].filter(Boolean).join(" · ");
    courses.push({
      discoveryId: `catalog-${new URL(href).hostname}-${detail[2]}`, tag: `${category.toUpperCase()} · ${spaces === "0" ? "WAITLIST / FULL" : spaces ? `${spaces} SPACES` : "CHECK AVAILABILITY"}`,
      title, org: /oshawa/i.test(pageUrl) ? "City of Oshawa" : new URL(pageUrl).hostname.replace(/^www\./, ""), place: dayRows.at(-2) || dayRows.at(-1) || location,
      time: schedule || "See source for current schedule", age, price: money || "See current fee", accent, emoji, url: href, checked,
      activity: activityQuery || category, province, municipality: location, source: "Official registration catalogue",
    });
  }
  return [...new Map(courses.map((course) => [course.url, course])).values()];
}

async function expandOfficialCatalogs(sourceUrls: string[], location: string, province: string, checked: string, activity: string) {
  const municipalitySlug = location.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const candidates = [...new Set([
    ...sourceUrls.slice(0, 8),
    `https://register.${municipalitySlug}.ca`,
    `https://www.${municipalitySlug}.ca`,
  ])];
  const sourcePages = await Promise.all(candidates.map(async (url) => ({ url, html: await fetchPage(url) })));
  const seedLinks = sourcePages.flatMap(({ url, html }) => absoluteLinks(html, url)).filter((url) =>
    /register\.|registration|active.*online|\/category\/browse\//i.test(url) && !/facebook|instagram|youtube|twitter/i.test(url));
  const directCatalogs = sourcePages.filter(({ url, html }) => html && /\/category\/browse\/|Program Registration/i.test(html) && /register\.|registration/i.test(url)).map(({ url }) => url);
  const seeds = [...new Set([...directCatalogs, ...seedLinks])].slice(0, 8);
  const queue = [...seeds];
  const visited = new Set<string>();
  const courses: StoredProgram[] = [];
  // Keep interactive searches responsive. A deep catalogue import belongs in
  // the scheduled refresh job, not in a user's request/response cycle.
  while (queue.length && visited.size < 24 && courses.length < 300) {
    const batch = queue.splice(0, 8).filter((url) => !visited.has(url));
    batch.forEach((url) => visited.add(url));
    const pages = await Promise.all(batch.map(async (url) => ({ url, html: await fetchPage(url) })));
    for (const { url, html } of pages) {
      if (!html) continue;
      courses.push(...intelligenzCourses(html, url, location, province, checked, activity));
      const host = new URL(url).host;
      for (const link of absoluteLinks(html, url)) {
        if (new URL(link).host === host && /\/category\/browse\//i.test(link) && !visited.has(link) && !queue.includes(link)) queue.push(link);
      }
    }
  }
  return [...new Map(courses.map((course) => [course.url, course])).values()].slice(0, 300);
}

export async function POST(request: Request) {
  const invalidOrigin = requireSameOrigin(request); if (invalidOrigin) return invalidOrigin;
  const authorization = request.headers.get("authorization");
  const scheduledPass = Boolean(process.env.LOCALPLAY_CRON_SECRET) && authorization === `Bearer ${process.env.LOCALPLAY_CRON_SECRET}`;
  const internalPass = request.headers.get("x-localplay-discovery") === internalDiscoverySecret || scheduledPass;
  if (!enrichmentAllowed(internalPass)) {
    return NextResponse.json(
      { error: "Online enrichment is disabled. Use the authorized bounded batch workflow." },
      { status: 503, headers: { "Retry-After": "86400" } },
    );
  }
  if (!internalPass) {
    const blocked = rateLimit(`discover-v3:${clientKey(request)}`, 30, 60 * 60 * 1000); if (blocked) return blocked;
  }
  try {
    const body = await request.json();
    const location = text(body.location, 150, true);
    const community = text(body.community, 150);
    const activity = text(body.activity, 100);
    const province = text(body.province, 100);
    const region = text(body.region, 150);
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    const coordinates = Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : {};
    const geography = { ...(region ? { region } : {}), ...(community ? { community } : {}) };
    const searchLocation = community ? `"${community}" "${location}"` : `"${location}"`;
    const query = [activity, searchLocation, province, "recreation programs classes registration", "Canada"].filter(Boolean).join(" ");
    const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
    const normalizedSearchText = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const municipalityAliases: Record<string, string[]> = {
      "bradford west gwillimbury": ["bradford"],
      "innisfil": ["alcona", "bell ewart", "big bay point", "churchill", "cookstown", "gilford", "innisfil heights", "lefroy", "sandy cove", "stroud"],
      "new tecumseth": ["alliston", "beeton", "tottenham"],
    };
    const normalizedMunicipality = normalizedSearchText(location);
    const locationPhrases = community
      ? [normalizedSearchText(community)]
      : [normalizedMunicipality, ...(municipalityAliases[normalizedMunicipality] || [])];
    const matchesRequestedPlace = (value: string) => {
      const normalizedValue = normalizedSearchText(value);
      return locationPhrases.some((phrase) => phrase && normalizedValue.includes(phrase));
    };
    const provinceCodes: Record<string, string> = { alberta: "AB", "british columbia": "BC", manitoba: "MB", "new brunswick": "NB", "newfoundland and labrador": "NL", "northwest territories": "NT", "nova scotia": "NS", nunavut: "NU", ontario: "ON", "prince edward island": "PE", quebec: "QC", saskatchewan: "SK", yukon: "YT" };
    const matchesRequestedProvince = (address: string) => {
      const normalizedProvince = normalizedSearchText(province);
      if (!normalizedProvince) return false;
      if (normalizedSearchText(address).includes(normalizedProvince)) return true;
      const code = provinceCodes[normalizedProvince];
      return Boolean(code && new RegExp(`\\b${code}\\b`, "i").test(address));
    };
    if (discoveryProvidersConfigured()) {
      const google = await searchGooglePlaces(location, province, activity);
      const localPlaces = google.results.filter((place) => matchesRequestedPlace(place.address) && matchesRequestedProvince(place.address));
      await syncWebsiteLeads(localPlaces.map((place) => ({
        googlePlaceId: place.id,
        name: place.name,
        activity: activity || place.primaryType || "Recreation",
        address: place.address,
        phone: place.phone || "",
        googleMapsUrl: place.googleMapsUrl || "",
        municipality: location,
        province,
        ...(region ? { region } : {}),
        ...(place.officialWebsite ? { officialWebsite: place.officialWebsite } : {}),
      })));
      const activityWords = normalizedSearchText(activity).split(" ").filter((word) => word.length >= 4 && !/^(and|sports?|community|activities)$/.test(word));
      const relevantPlaces = activityWords.length
        ? localPlaces.filter((place) => activityWords.some((word) => normalizedSearchText(`${place.name} ${place.primaryType || ""} ${place.types.join(" ")}`).includes(word)))
        : localPlaces;
      const tavily = await crawlTavilyProviders(location, province, activity, relevantPlaces.length ? relevantPlaces : localPlaces);
      const gated = qualityGateDiscovery({
        places: localPlaces,
        pages: tavily.results,
        location,
        province,
        region,
        community,
        activity,
        checked,
      });
      await addDiscoveryReviewCandidates(gated.review);

      const programKey = (item: Pick<StoredProgram, "url" | "title">) => `${item.url}|${item.title.trim().toLowerCase()}`;
      let next: StoredProgram[] = [];
      await updateDiscoveredPrograms((stored) => {
        const providerHosts = new Set(gated.organizations.flatMap(({ provider }) => { try { return provider.officialWebsite ? [new URL(provider.officialWebsite).hostname.replace(/^www\./, "").toLowerCase()] : []; } catch { return []; } }));
        const sameProviderPass = (item: StoredProgram) => {
          if (item.municipality.toLowerCase() !== location.toLowerCase() || item.activity.toLowerCase() !== activity.toLowerCase()) return false;
          try { return providerHosts.has(new URL(item.url).hostname.replace(/^www\./, "").toLowerCase()); } catch { return false; }
        };
        const byIdentity = new Map(stored.filter((item) => !sameProviderPass(item)).map((item) => [programKey(item), item]));
        for (const item of gated.programs) {
          const key = programKey(item);
          const existing = byIdentity.get(key);
          if (!existing || programQualityScore(item) > programQualityScore(existing)) byIdentity.set(key, item);
        }
        next = [...byIdentity.values()];
        return next;
      });

      const organizations = gated.organizations.map(({ provider, url, email }) => ({
        id: randomUUID(),
        sourceSubmissionId: `google-places:${provider.id}`,
        icon: presentation(`${activity} ${provider.name} ${provider.primaryType || ""}`)[1],
        name: provider.name,
        activity: activity || presentation(`${provider.name} ${provider.primaryType || ""}`)[0],
        address: provider.address || community || location,
        province,
        municipality: location,
        postalCode: "",
        phone: provider.phone || "",
        ...(email ? { email } : {}),
        website: url,
        ...geography,
        ...(Number.isFinite(provider.latitude) ? { latitude: provider.latitude } : {}),
        ...(Number.isFinite(provider.longitude) ? { longitude: provider.longitude } : {}),
        source: "Official organization website — Google Places + Tavily verified",
      }));
      if (organizations.length) {
        await updateListings((items) => {
          const byProvider = new Map(items.map((item) => [item.sourceSubmissionId || `${item.name.toLowerCase()}|${item.municipality.toLowerCase()}|${item.website}`, item]));
          for (const organization of organizations) byProvider.set(organization.sourceSubmissionId, organization);
          return [...byProvider.values()];
        });
      }
      if (!internalPass) discoveryJobs.set(locationKey(location, province), { status: "complete", progress: 100, completedPasses: 0, totalPasses: 0 });

      return NextResponse.json({
        programs: gated.programs,
        organizations,
        background: false,
        progress: 100,
        provider: {
          google: { cached: google.cached, limited: google.limited, candidates: google.results.length },
          tavily: { mode: "direct-first-with-playwright-and-tavily-fallback", cached: tavily.cached, limited: tavily.limited, candidates: tavily.results.length, providerCandidates: tavily.providerCandidates, directProviders: tavily.directProviders, playwrightProviders: tavily.playwrightProviders, tavilyFallbackProviders: tavily.tavilyFallbackProviders, providersCrawled: tavily.providersCrawled, reservedCredits: tavily.reservedCredits, failures: tavily.failures },
          publishedPrograms: gated.programs.length,
          quarantinedCandidates: gated.review.length,
        },
      });
    }
    const rssResults = (await searchBingRss(query)).filter((item) => {
      const content = `${item.title} ${item.description} ${item.url}`.toLowerCase();
      const locationMatch = matchesRequestedPlace(content);
      const programMatch = /\b(program|programme|recreation|loisir|registration|inscription|register|class|classe|cours|camp|sport|swim|natation|fitness|dance|danse|hockey|soccer|basketball)\b/.test(content);
      const excluded = /wikipedia|tripadvisor|mapquest|travel guide|things to do/.test(content);
      return locationMatch && programMatch && !excluded;
    });
    // A municipal recreation query naturally ranks the city site first. Run
    // separate provider-focused searches so clubs, studios, academies, leagues
    // and other independent organizations are discovered as well.
    const providerQueries = [
      [searchLocation, activity, "sports clubs academies lessons registration", province, "Canada"].filter(Boolean).join(" "),
      [searchLocation, activity, "private recreation organizations classes camps", province, "Canada"].filter(Boolean).join(" "),
      [searchLocation, activity, "community clubs associations activity providers directory", province, "Canada"].filter(Boolean).join(" "),
      // Search the registration platforms themselves. These queries make the
      // discovery pass independent of whether a municipal page happens to rank
      // well for a generic web search.
      [searchLocation, activity, "site:activecommunities.com Activity_Search"].filter(Boolean).join(" "),
      [searchLocation, activity, "site:perfectmind.com BookMe4"].filter(Boolean).join(" "),
      [searchLocation, activity, "site:amilia.com programs registration"].filter(Boolean).join(" "),
      // Local umbrella organizations and directories often expose providers
      // that do not rank for the generic recreation query.
      [searchLocation, activity, "community association recreation programs", province].filter(Boolean).join(" "),
      [searchLocation, activity, "parks recreation official program registration", province].filter(Boolean).join(" "),
      query,
    ];
    const [duckResults, providerRssResults] = await Promise.all([
      Promise.all(providerQueries.map(searchDuckDuckGo)).then((results) => results.flat()),
      Promise.all(providerQueries.map(searchBingRss)).then((results) => results.flat()),
    ]);
    const hostCounts = new Map<string, number>();
    const searchResults = [...new Map([...duckResults, ...providerRssResults, ...rssResults].map((item) => [item.url, item])).values()]
      .filter((item) => {
        const content = `${item.title} ${item.description} ${item.url}`.toLowerCase();
        const relevant = matchesRequestedPlace(content) &&
          /program|programme|recreation|loisir|registration|inscription|register|course|cours|class|classe|camp|sport|swim|natation|fitness|danse|dance|hockey|soccer|basketball|gymnastique|musique|th[ée][aâ]tre|robotique|escalade/i.test(content) &&
          !/wikipedia|tripadvisor|mapquest|travel guide|things to do|tourism|destination|local news|registrar|studentregistration|umanitoba|pinkerton\.com|pinkertons\.ca|yelp\.|facebook\.|instagram\.|nextdoor\.|school-ranking\.|ourkids\.|durhamregion\.|issuu\.|citylaws\.|todocanada\.|orilliamatters\.|springwaternews\.|qssweb\.|oshawa\.org/.test(content);
        if (!relevant) return false;
        const host = providerHost(item.url);
        const count = hostCounts.get(host) ?? 0;
        if (count >= 2) return false;
        hostCounts.set(host, count + 1);
        return true;
      });
    const providerResults: StoredProgram[] = searchResults.slice(0, scheduledPass ? 180 : 60).map(({ title, url, description }) => {
      const [category, emoji, accent] = presentation(`${activity} ${title} ${description}`);
      const org = providerOrganizationName(title, url, location);
      return { discoveryId: randomUUID(), tag: `${category.toUpperCase()} · CHECK AVAILABILITY`, title, org, place: community || location, time: "See source for current schedule", age: "See source for age details", price: "See current fee", accent, emoji, url, checked, activity: activity || category, province, municipality: location, ...geography, ...coordinates, source: "Online discovery — verify with provider" };
    }).filter((item) => /^https?:\/\//.test(item.url));
    const catalogPrograms = await expandOfficialCatalogs(providerResults.map((item) => item.url), location, province, checked, activity);
    const programKey = (item: Pick<StoredProgram, "url" | "title">) => `${item.url}|${item.title.trim().toLowerCase()}`;
    const discovered = [...new Map([...catalogPrograms, ...providerResults].map((item) => [programKey(item), item])).values()];
    let next: StoredProgram[] = [];
    await updateDiscoveredPrograms((stored) => {
    const byUrl = new Map(stored.map((item) => [programKey(item), item]));
    for (const item of discovered) {
      const key = programKey(item);
      const existing = byUrl.get(key);
      if (!existing) byUrl.set(key, item);
      else if (existing.org !== item.org) {
        byUrl.set(key, { ...existing, org: item.org, activity: item.activity });
      }
    }
    next = [...byUrl.values()]; return next;
    });

    const listings = await readListings();
    const existingProviders = new Set(listings.map((item) => `${providerHost(String(item.website))}|${String(item.municipality).toLowerCase()}`));
    const organizations = [...new Map(providerResults.map((program) => [providerHost(program.url), {
      id: randomUUID(), sourceSubmissionId: "online-discovery", icon: program.emoji, name: program.org,
      activity: program.activity, address: community || location, province, municipality: location, postalCode: "", phone: "",
      website: program.url, ...geography, ...coordinates, source: "Online discovery — verify with provider",
    }])).values()].filter((item) => !existingProviders.has(`${providerHost(item.website)}|${location.toLowerCase()}`));
    if (organizations.length) await updateListings((items) => [...items, ...organizations]);
    const key = locationKey(location, province);
    const locationPrograms = next.filter((item) => item.municipality.trim().toLowerCase() === location.toLowerCase());
    const locationOrganizations = [...listings, ...organizations].filter((item) => String(item.municipality).trim().toLowerCase() === location.toLowerCase());
    const needsDeepDiscovery = !internalPass && (locationPrograms.length < 30 || locationOrganizations.length < 12);
    if (needsDeepDiscovery && discoveryJobs.get(key)?.status !== "running") {
      const origin = new URL(request.url).origin;
      const deepActivities = ["Martial Arts", "Gymnastics", "Dance", "Music and Arts", "Coding and Robotics", "Tennis and Racquet Sports", "Climbing and Cycling", "Yoga and Fitness", "Preschool Activities", "Community Sports Clubs"];
      discoveryJobs.set(key, { status: "running", progress: 10, completedPasses: 0, totalPasses: deepActivities.length });
      after(async () => {
        try {
          for (const [index, deepActivity] of deepActivities.entries()) {
            await fetch(`${origin}/api/discover-programs`, {
              method: "POST",
              headers: { "Content-Type": "application/json", Origin: origin, "x-localplay-discovery": internalDiscoverySecret },
              body: JSON.stringify({ location, province, activity: deepActivity, latitude: Number.isFinite(latitude) ? latitude : undefined, longitude: Number.isFinite(longitude) ? longitude : undefined }),
              signal: AbortSignal.timeout(45_000),
            }).catch(() => undefined);
            const completedPasses = index + 1;
            discoveryJobs.set(key, { status: "running", progress: 10 + Math.round((completedPasses / deepActivities.length) * 90), completedPasses, totalPasses: deepActivities.length });
          }
          discoveryJobs.set(key, { status: "complete", progress: 100, completedPasses: deepActivities.length, totalPasses: deepActivities.length });
        } catch {
          const current = discoveryJobs.get(key);
          discoveryJobs.set(key, { status: "error", progress: current?.progress ?? 10, completedPasses: current?.completedPasses ?? 0, totalPasses: deepActivities.length });
        }
      });
    } else if (!needsDeepDiscovery && !internalPass) discoveryJobs.set(key, { status: "complete", progress: 100, completedPasses: 0, totalPasses: 0 });
    return NextResponse.json({ programs: discovered, organizations, background: needsDeepDiscovery, progress: needsDeepDiscovery ? 10 : 100 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to discover programs." }, { status: 503 });
  }
}
