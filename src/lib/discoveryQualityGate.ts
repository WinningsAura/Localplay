import { createHash, randomUUID } from "node:crypto";
import type { StoredProgram } from "./discoveredProgramStore";
import type { GooglePlaceCandidate, TavilyCandidate } from "./discoveryProviders";
import type { ExtractionEvidence } from "./playwrightExtractor";
import { programQualityScore } from "./programQuality";

export type DiscoveryReviewCandidate = {
  id: string;
  location: string;
  province: string;
  activity: string;
  title: string;
  url: string;
  organization?: string;
  reasons: string[];
  observedAt: string;
  source: "google-places+official-extraction";
};

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}

function matchingProvider(candidate: TavilyCandidate, providers: GooglePlaceCandidate[]) {
  const candidateHost = new URL(candidate.url).hostname.replace(/^www\./, "").toLowerCase();
  return providers.find((provider) => {
    if (!provider.officialWebsite) return false;
    try {
      const officialHost = new URL(provider.officialWebsite).hostname.replace(/^www\./, "").toLowerCase();
      return candidateHost === officialHost || candidateHost.endsWith(`.${officialHost}`) || officialHost.endsWith(`.${candidateHost}`);
    } catch { return false; }
  });
}

function presentation(value: string): [string, string, string] {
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
  if (/fitness|yoga/.test(text)) return ["Fitness", "💪", "#fff2c9"];
  if (/music|musique/.test(text)) return ["Music", "🎵", "#eee9ff"];
  if (/art|paint|craft/.test(text)) return ["Arts", "🎨", "#ffe9e3"];
  if (/tennis|pickleball|racquet/.test(text)) return ["Racquet Sports", "🎾", "#e8f3d9"];
  if (/climb/.test(text)) return ["Climbing", "🧗", "#fff2c9"];
  if (/cycling|bike/.test(text)) return ["Cycling", "🚲", "#dff5f1"];
  if (/camp/.test(text)) return ["Camps", "🏕️", "#e8f3d9"];
  return ["Recreation", "👧👦", "#e6edff"];
}

function extractPrice(value: string) {
  const match = value.match(/(?:\$\s?\d{1,5}(?:\.\d{2})?(?:\s*(?:\+\s*(?:HST|tax)|per\s+(?:session|class|week|month)))?|\bfree\b)/i);
  return match?.[0]?.replace(/\s+/g, " ").trim() || "";
}

function extractAge(value: string) {
  const match = value.match(/(?:ages?\s*(?:of\s*)?\d{1,2}\s*(?:[-–—]|to)\s*\d{1,2}|ages?\s*\d{1,2}\+?|\b\d{1,2}\s*(?:mos?|months?|yrs?|years?)?\s*(?:[-–—]|to)\s*\d{1,2}\s*(?:mos?|months?|yrs?|years?)\b|\b\d{1,2}\+?\s*(?:mos?|months?|yrs?|years?)\b|grades?\s*[K\d]{1,2}\s*(?:[-–—]|to)\s*\d{1,2}|(?:preschool|toddler|children|kids|youth|teen|adult|senior)s?(?:\s+ages?)?)/i);
  return match?.[0]?.replace(/\s+/g, " ").trim() || "";
}

function extractSchedule(value: string) {
  const dayTime = value.match(/\b(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)(?:s)?\b[^\n.!?]{0,100}?\b(?:\d{1,2}:\d{2}\s*(?:a\.?m\.?|p\.?m\.?)?(?:\s*(?:[-–—]|to)\s*\d{1,2}:\d{2}\s*(?:a\.?m\.?|p\.?m\.?)?)?|\d{1,2}\s*(?:a\.?m\.?|p\.?m\.?)(?:\s*(?:[-–—]|to)\s*\d{1,2}\s*(?:a\.?m\.?|p\.?m\.?))?)/i);
  if (dayTime) return dayTime[0].replace(/\s+/g, " ").trim();
  const season = value.match(/(?:starts?|runs?|session)\s+(?:on\s+)?(?:January|February|March|April|May|June|July|August|September|October|November|December|Fall|Winter|Spring|Summer)[^\n.!?]{0,100}/i);
  return season?.[0]?.replace(/\s+/g, " ").trim() || "";
}

function extractAvailability(value: string) {
  if (/\b(?:sold out|out of stock|registration closed|wait\s*list|waitlist|full)\b/i.test(value)) return /wait\s*list|waitlist/i.test(value) ? "Waitlist" : "Full";
  if (/\b(?:open for registration|registration open|in stock|spaces? available|spots? available|available now)\b/i.test(value)) return "Open";
  return "";
}

function segmentEvidence(text: string, sourceUrl: string, values: { price: string; age: string; schedule: string; availability: string }) {
  const fields: Array<[ExtractionEvidence["field"], string]> = [["price", values.price], ["age", values.age], ["schedule", values.schedule], ["availability", values.availability]];
  return fields.flatMap(([field, value]) => {
    if (!value) return [];
    const index = text.toLowerCase().indexOf(value.toLowerCase());
    const quote = index >= 0 ? text.slice(Math.max(0, index - 100), Math.min(text.length, index + value.length + 160)).replace(/\s+/g, " ").trim() : value;
    return [{ field, value, sourceUrl, quote: quote.slice(0, 360) }];
  });
}

function activityAliases(activity: string) {
  const value = normalize(activity);
  const aliases = new Set(value.split(" ").filter((word) => word.length >= 4 && !/^(and|sports?|community|activities|programs?)$/.test(word)));
  if (/martial/.test(value)) ["karate", "taekwondo", "judo", "jiu jitsu", "martial arts"].forEach((item) => aliases.add(item));
  if (/gymnast/.test(value)) ["gymnastics", "gymnastique", "tumbling"].forEach((item) => aliases.add(item));
  if (/coding|robot/.test(value)) ["coding", "robotics", "programming", "stem"].forEach((item) => aliases.add(item));
  if (/tennis|racquet/.test(value)) ["tennis", "pickleball", "racquet", "badminton"].forEach((item) => aliases.add(item));
  if (/climb|cycl/.test(value)) ["climbing", "bouldering", "cycling", "bike"].forEach((item) => aliases.add(item));
  if (/yoga|fitness/.test(value)) ["yoga", "fitness", "pilates", "conditioning"].forEach((item) => aliases.add(item));
  if (/preschool/.test(value)) ["preschool", "toddler", "parent and tot"].forEach((item) => aliases.add(item));
  return [...aliases];
}

function segmentPrograms(candidate: TavilyCandidate) {
  const source = candidate.rawContent || candidate.content;
  const tableSource = `${candidate.title}\n${candidate.content}\n${source}`;
  const cells = tableSource.split("|").map((cell) => cell.replace(/[#*_`]/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
  const tableSegments: Array<{ title: string; text: string }> = [];
  for (let index = 1; index < cells.length; index += 1) {
    if (!extractAge(cells[index])) continue;
    const rawTitle = cells[index - 1];
    const title = rawTitle.slice(0, rawTitle.indexOf("![") >= 0 ? rawTitle.indexOf("![") : undefined).replace(/^[.\-–—\s]+|[.\-–—\s]+$/g, "").slice(0, 120);
    if (title.length < 3 || /^(age|ages|location|program|programs|camp|camps|course|courses)$/i.test(title)) continue;
    tableSegments.push({ title, text: cells.slice(index - 1, Math.min(cells.length, index + 6)).join(" | ") });
  }
  const headings = source.split(/\n(?=#{1,4}\s+)/).map((segment) => segment.trim()).filter(Boolean);
  const relevant = headings.filter((segment) => /program|class|course|camp|lesson|league|clinic|workshop|registration|register|schedule|ages?|fee|\$|\bfree\b/i.test(segment));
  const headingSegments = (relevant.length ? relevant : [source]).slice(0, 12).map((segment) => {
    const heading = segment.match(/^#{1,4}\s+([^\n]{3,160})/)?.[1]?.replace(/\s+/g, " ").trim();
    const title = (heading || candidate.title.split(/\s+[|–—]\s+/)[0]).replace(/^[#*_`\s]+|[#*_`\s]+$/g, "").trim().slice(0, 120);
    return { title, text: segment.slice(0, 8_000) };
  });
  return [...new Map([...tableSegments, ...headingSegments].map((segment) => [`${normalize(segment.title)}|${segment.text.slice(0, 80)}`, segment])).values()].slice(0, 20);
}

export function qualityGateDiscovery(input: {
  places: GooglePlaceCandidate[];
  pages: TavilyCandidate[];
  location: string;
  province: string;
  region?: string;
  community?: string;
  activity: string;
  checked: string;
}) {
  const programs: StoredProgram[] = [];
  const review: DiscoveryReviewCandidate[] = [];
  const organizationUrls = new Map<string, { provider: GooglePlaceCandidate; url: string; email?: string }>();
  const normalizedLocation = normalize(input.location);
  const municipalityAliases: Record<string, string[]> = {
    "bradford west gwillimbury": ["Bradford"],
    "innisfil": ["Alcona", "Bell Ewart", "Big Bay Point", "Churchill", "Cookstown", "Gilford", "Innisfil Heights", "Lefroy", "Sandy Cove", "Stroud"],
    "new tecumseth": ["Alliston", "Beeton", "Tottenham"],
  };
  const localityTerms = [input.community, input.location, ...(municipalityAliases[normalizedLocation] || [])].filter(Boolean).map((value) => normalize(String(value))).filter((value) => value.length >= 4);

  for (const page of input.pages) {
    const provider = matchingProvider(page, input.places);
    const pageText = normalize(`${page.title} ${page.content} ${page.rawContent.slice(0, 12_000)}`);
    const pagePath = new URL(page.url).pathname.toLowerCase();
    const editorialPage = /\/(?:news|blog|events?|press|stories)(?:\/|$)/.test(pagePath) || /\b(?:news|blog|press release|customer appreciation|client appreciation|bbq|photo gallery)\b/i.test(page.title);
    const providerAddress = normalize(provider?.address || "");
    const localityVerified = localityTerms.some((term) => pageText.includes(term) || providerAddress.includes(term));
    const reasons: string[] = [];
    if (!provider) reasons.push("No Google Places organization match");
    if (!localityVerified) reasons.push("Locality is not supported by the source page");
    if (editorialPage) reasons.push("Editorial or event page is not a program listing");
    if (!/program|class|course|camp|lesson|league|clinic|workshop|registration|register/i.test(pageText)) reasons.push("No distinct program evidence");
    if (reasons.length) {
      review.push({ id: randomUUID(), location: input.location, province: input.province, activity: input.activity, title: page.title, url: page.url, ...(provider ? { organization: provider.name } : {}), reasons, observedAt: new Date().toISOString(), source: "google-places+official-extraction" });
      continue;
    }
    let publishedForOrganization = false;
    for (const segment of segmentPrograms(page)) {
      const segmentTitle = normalize(segment.title);
      const pageActivityContext = normalize(`${provider!.name} ${page.title} ${pagePath}`);
      const aliases = activityAliases(input.activity);
      const titleMatchesActivity = aliases.some((alias) => segmentTitle.includes(normalize(alias)));
      const pageMatchesActivity = aliases.some((alias) => pageActivityContext.includes(normalize(alias)));
      const activityVerified = !aliases.length || titleMatchesActivity || pageMatchesActivity;
      const editorialTitle = /\b(?:news|blog|hosts?|hosted|appreciation|bbq|photos?|press|announcement|grand opening)\b/i.test(segment.title);
      const nonProgramTitle = /\b(?:advertising|grant|support program|types? of support|scholarship|sponsorship|facility rental|recreation events?|park bench dedication|heritage register|fee assistance|become a program instructor)\b/i.test(segment.title)
        || /^(?:fall|winter|spring|summer)(?:\s+\d{4})?\s+gymnastics registration$/i.test(segment.title)
        || /^(?:header\b|standings$|schedule$|webpage$|https?:|\$?\d+(?:\.\d+)?(?:\s+per\s+person)?$|programs? and fees$|how do i join\??$|explore other\b|about our\b)/i.test(segment.title)
        || segment.title.length > 100;
      const price = extractPrice(segment.text);
      const age = extractAge(segment.text);
      const schedule = extractSchedule(segment.text);
      const availability = extractAvailability(segment.text);
      const evidence = segmentEvidence(segment.text, page.url, { price, age, schedule, availability });
      const details = [price, age, schedule].filter(Boolean).length;
      if (editorialTitle || nonProgramTitle || !activityVerified || details < 2 || segment.title.length < 3 || /^(home|programs?|program registration|registration|register|recreation)$/i.test(segment.title)) {
        review.push({ id: randomUUID(), location: input.location, province: input.province, activity: input.activity, title: segment.title || page.title, url: page.url, organization: provider!.name, reasons: [editorialTitle ? "Editorial content is not a program listing" : nonProgramTitle ? "Non-program civic or commercial content" : !activityVerified ? "Program does not match the requested activity" : details < 2 ? "Fewer than two supported program details" : "Program title is too generic"], observedAt: new Date().toISOString(), source: "google-places+official-extraction" });
        continue;
      }
      const [category, emoji, accent] = presentation(`${input.activity} ${segment.title} ${segment.text}`);
      const program: StoredProgram = {
        discoveryId: `verified-${createHash("sha256").update(`${provider!.id}|${page.url}|${segment.title}`).digest("hex").slice(0, 32)}`,
        tag: `${category.toUpperCase()} · ${availability ? availability.toUpperCase() : "CHECK ORGANIZER"}`,
        title: segment.title,
        org: provider!.name,
        place: provider!.address || input.community || input.location,
        time: schedule || "See official source",
        age: age || "See official source",
        price: price || "See official source",
        accent,
        emoji,
        url: page.url,
        checked: input.checked,
        activity: input.activity || category,
        province: input.province,
        municipality: input.location,
        ...(input.region ? { region: input.region } : {}),
        ...(input.community ? { community: input.community } : {}),
        ...(Number.isFinite(provider!.latitude) ? { latitude: provider!.latitude } : {}),
        ...(Number.isFinite(provider!.longitude) ? { longitude: provider!.longitude } : {}),
        source: `Official organization website — ${page.extractionMethod === "playwright-rendered" ? "Playwright rendered" : page.extractionMethod === "structured-catalog" ? "structured catalog" : page.extractionMethod === "tavily-crawl" ? "Tavily fallback" : "direct extraction"} verified`,
        ...(evidence.length ? { evidence } : {}),
        ...(availability ? { availability } : {}),
        ...(page.providerPhone || provider!.phone ? { phone: page.providerPhone || provider!.phone } : {}),
        ...(page.providerEmail ? { email: page.providerEmail } : {}),
      };
      if (programQualityScore(program) >= 60) {
        programs.push(program);
        publishedForOrganization = true;
      }
      else review.push({ id: randomUUID(), location: input.location, province: input.province, activity: input.activity, title: segment.title, url: page.url, organization: provider!.name, reasons: ["Quality score below publication threshold"], observedAt: new Date().toISOString(), source: "google-places+official-extraction" });
    }
    if (publishedForOrganization) organizationUrls.set(provider!.id, { provider: { ...provider!, ...(page.providerPhone ? { phone: page.providerPhone } : {}) }, url: provider!.officialWebsite || page.url, ...(page.providerEmail ? { email: page.providerEmail } : {}) });
  }

  return {
    programs: [...new Map(programs.map((program) => [`${program.url}|${normalize(program.title)}`, program])).values()],
    organizations: [...organizationUrls.values()],
    review: [...new Map(review.map((item) => [`${item.url}|${normalize(item.title)}|${item.reasons.join("|")}`, item])).values()].slice(0, 200),
  };
}
