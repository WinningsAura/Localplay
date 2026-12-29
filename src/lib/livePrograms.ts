import type { Program } from "../components/ProgramComparison";
import { activityIcon } from "./activityPresentation";
import { pageMarkdown, pageTitle, relevantSameOriginLinks } from "./discoveryProviders";
import { qualityGateDiscovery } from "./discoveryQualityGate";
import type { NearbyPlace } from "./nearbyPlaces";
import { assertPublicHttpUrl } from "./playwrightExtractor";
import { robotsAllow } from "./programDetails";

const agent = "LocalPlayBot/1.0 (+https://www.localplay.ca/contact)";
const totalMs = 9_000;
const extraPages = 3;
const maximumBytes = 1_500_000;
const maximumPrograms = 8;

async function readText(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "", bytes = 0;
  while (bytes < maximumBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength; text += decoder.decode(value, { stream: true });
  }
  await reader.cancel().catch(() => undefined);
  return text;
}

/** Reads pages openly as LocalPlayBot, follows each site's robots.txt and never reaches a private network address. */
function siteReader(signal: AbortSignal) {
  const rules = new Map<string, Promise<string | null>>();
  const request = async (url: string) => { await assertPublicHttpUrl(url); return fetch(url, { redirect: "manual", cache: "no-store", signal, headers: { "User-Agent": agent, Accept: "text/html" } }); };
  const redirectOf = (response: Response) => response.status >= 300 && response.status < 400 ? response.headers.get("location") : null;
  const robots = (origin: string) => {
    if (!rules.has(origin)) rules.set(origin, (async () => {
      let url = `${origin}/robots.txt`;
      for (let hop = 0; hop < 3; hop += 1) {
        const response = await request(url);
        const next = redirectOf(response);
        if (next) { url = new URL(next, url).toString(); continue; }
        if (response.ok) return readText(response);
        // No published rules means reading is allowed. A refusal or a server error does not.
        return response.status === 404 || response.status === 410 ? "" : null;
      }
      return null;
    })().catch(() => null));
    return rules.get(origin)!;
  };
  return async (start: string) => {
    let url = new URL(start);
    for (let hop = 0; hop < 4; hop += 1) {
      const text = await robots(url.origin);
      if (text === null) return null;
      const rule = robotsAllow(text, agent, url.pathname + url.search);
      if (!rule.allowed) return null;
      const response = await request(url.toString());
      const next = redirectOf(response);
      if (next) { url = new URL(next, url); continue; }
      if (!response.ok || !(response.headers.get("content-type") || "").includes("text/html")) return null;
      // A site that asks for a pause between pages gets one page read.
      return { url: url.toString(), html: await readText(response), onePageOnly: rule.delay > 0 };
    }
    return null;
  };
}

/** Turns the pages into programs, keeping only details they state. */
export function programsFromPages(place: NearbyPlace, pages: { url: string; html: string }[], now = new Date()): Program[] {
  const candidates = pages.flatMap(({ url, html }) => {
    const rawContent = pageMarkdown(html);
    return rawContent ? [{ title: pageTitle(rawContent, url), url, content: rawContent.slice(0, 2_000), rawContent, score: 1, extractionMethod: "direct-html" as const }] : [];
  });
  const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(now);
  const { programs } = qualityGateDiscovery({
    // The location comes from the map, so the page does not have to repeat the town.
    places: [{ id: place.id, name: place.name, address: "Mapped place", types: [], officialWebsite: pages[0]?.url }],
    pages: candidates, location: "Mapped place", province: place.province, activity: "", checked,
  });
  return programs.slice(0, maximumPrograms).map((program) => {
    const activity = place.activities.find((item) => program.title.toLowerCase().includes(item.toLowerCase())) || place.activities[0];
    return {
      tag: `${activity.toUpperCase()} · CHECK ORGANIZER`, title: program.title, org: place.name,
      place: [place.address, place.town].filter(Boolean).join(", ") || place.name,
      time: program.time, age: program.age, price: program.price, accent: program.accent,
      emoji: activityIcon({ title: program.title, org: place.name, activity }), url: program.url, checked, activity,
      province: place.province, municipality: place.town, latitude: place.latitude, longitude: place.longitude,
    };
  });
}

export async function readLivePrograms(place: NearbyPlace): Promise<Program[]> {
  if (!place.website) return [];
  const read = siteReader(AbortSignal.timeout(totalMs));
  try {
    const home = await read(place.website);
    if (!home) return [];
    const links = home.onePageOnly ? [] : relevantSameOriginLinks(home.html, home.url).map((link) => link.url).filter((url) => url !== home.url).slice(0, extraPages);
    const more = await Promise.all(links.map((url) => read(url).catch(() => null)));
    return programsFromPages(place, [home, ...more.filter((page) => page !== null)]);
  } catch { return []; }
}
