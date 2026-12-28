/**
 * Visits the official pages of programs that lack an age, price or schedule and prints what the
 * pages say. It changes nothing: each finding is one "RESULT {json}" line to review and then save
 * through /api/admin/data.
 *
 * LOCALPLAY_DETAILS_MUNICIPALITY  limit to one town; empty means every town
 * LOCALPLAY_DETAILS_SHARD         for example "1/4", to split the websites between parallel jobs
 */
import { readFileSync } from "node:fs";
import { chromium, type BrowserContext } from "playwright";
import { assertPublicHttpUrl } from "../src/lib/playwrightExtractor";
import { ageFromTitle, detailsFromPage, isMissing, robotsAllow, type DetailField, type PageSnapshot } from "../src/lib/programDetails";

type Program = { discoveryId: string; title: string; url: string; municipality: string; age?: string; price?: string; time?: string };

const agent = "ProgramDetailsBot";
const userAgent = `Mozilla/5.0 (compatible; ${agent}/1.0)`;
const workers = 8;
const pauseMs = 2_500;
const pagesPerSite = 60;
const longestCrawlDelay = 20;
/** Directories and resellers. Their details are second-hand, so they are not used as a source. */
const unofficial = /(?:^|\.)(?:findglocal|camps|campmatch|kidsprograms|kidsplaysports|chamberofcommerce|inquiremap|summer-camp-planner|sportscampscanada|localdanceschools|kidzapp|dojoatlas|dojos|activekids|relocatecanada|canadapickleballcourts|picklefinder|wheree|pickleball-courts|facebook|instagram|youtube|yelp|eventbrite|canadadances|yellowpages|tripadvisor|reddit|linkedin|x|twitter|tiktok)\.(?:com|ca|net|org)$/i;

const town = (process.env.LOCALPLAY_DETAILS_MUNICIPALITY || "").trim().toLowerCase();
const [shard, shards] = (process.env.LOCALPLAY_DETAILS_SHARD || "1/1").split("/").map(Number);
if (!(shard >= 1 && shards >= shard)) throw new Error("LOCALPLAY_DETAILS_SHARD must look like 1/4.");
const file = process.env.LOCALPLAY_DETAILS_FILE || "data/discovered-programs.json";
const programs = (JSON.parse(readFileSync(file, "utf8")) as Program[]).filter((item) => !town || item.municipality.trim().toLowerCase() === town);

const counts: Record<string, number> = {};
const count = (name: string, by = 1) => { counts[name] = (counts[name] || 0) + by; };
const report = (value: object) => console.log(`RESULT ${JSON.stringify(value)}`);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const site = (value: string) => new URL(value).hostname.toLowerCase().replace(/^www\./, "");
const shardOf = (value: string) => [...value].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7) % shards + 1;

const sites = new Map<string, Map<string, { program: Program; missing: DetailField[] }[]>>();
for (const program of programs) {
  let missing = (["age", "price", "time"] as const).filter((field) => isMissing(program[field])) as DetailField[];
  let host = "";
  try { host = site(program.url); } catch { count("invalidUrl"); }
  if (shardOf(host) !== shard) continue;
  count("programs");
  if (!missing.length) { count("alreadyComplete"); continue; }
  const age = missing.includes("age") ? ageFromTitle(program.title) : null;
  if (age) {
    report({ id: program.discoveryId, url: program.url, title: program.title, ...age });
    count("ageFromTitle");
    missing = missing.filter((field) => field !== "age");
  }
  if (!missing.length || !host) continue;
  if (unofficial.test(host)) { count("skippedDirectory"); continue; }
  const url = new URL(program.url); url.hash = "";
  const pages = sites.get(host) || new Map();
  pages.set(url.href, [...(pages.get(url.href) || []), { program, missing }]);
  sites.set(host, pages);
}

/** Runs in the page. Written as text so the build tool cannot add helpers the page does not have. */
const readPage = `(() => {
  const root = document.body;
  if (!root) return { title: document.title, lines: [], structured: [] };
  const structured = [...document.querySelectorAll('script[type="application/ld+json"]')].slice(0, 40).map((item) => (item.textContent || "").slice(0, 200000));
  root.querySelectorAll('nav,footer,aside,script,style,noscript,svg,iframe,[role=navigation],[role=contentinfo],[aria-hidden=true]').forEach((item) => item.remove());
  root.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach((item) => { item.textContent = "\\u0001" + item.tagName[1] + (item.textContent || "").replace(/\\s+/g, " ").trim(); });
  return { title: document.title, structured, lines: (root.innerText || "").slice(0, 200000).split("\\n").map((line) => line.replace(/\\s+/g, " ").trim()).filter(Boolean) };
})()`;

async function visit(context: BrowserContext, url: string): Promise<{ status: string; page?: PageSnapshot }> {
  const page = await context.newPage();
  try {
    const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25_000 });
    const status = response?.status() ?? 0;
    // A refusal is respected: no retries and no attempt to look like someone else.
    if (status === 401 || status === 403 || status === 429 || status === 503) return { status: "refused" };
    if (!response?.ok()) return { status: status === 404 || status === 410 ? "gone" : `http${status}` };
    if (!/html/i.test(response.headers()["content-type"] || "")) return { status: "notAWebPage" };
    if (site(page.url()) !== site(url)) return { status: "movedElsewhere" };
    await page.waitForLoadState("networkidle", { timeout: 6_000 }).catch(() => undefined);
    return { status: "read", page: await page.evaluate(readPage) as PageSnapshot };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return { status: /download/i.test(message) ? "notAWebPage" : /timeout/i.test(message) ? "timeout" : "unreachable" };
  } finally { await page.close().catch(() => undefined); }
}

async function robotsFor(origin: string) {
  try {
    await assertPublicHttpUrl(origin);
    const response = await fetch(`${origin}/robots.txt`, { headers: { "User-Agent": userAgent }, signal: AbortSignal.timeout(15_000) });
    if (response.ok) return /html/i.test(response.headers.get("content-type") || "") ? "" : (await response.text()).slice(0, 500_000);
    return response.status >= 500 || response.status === 429 ? null : "";
  } catch { return null; }
}

async function main() {
  const browser = await chromium.launch();
  const queue = [...sites].sort((left, right) => right[1].size - left[1].size);
  count("sites", queue.length);
  async function work() {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [, pages] = next;
      const context = await browser.newContext({ userAgent, locale: "en-CA", timezoneId: "America/Toronto", acceptDownloads: false });
      const publicHosts = new Map<string, Promise<boolean>>();
      await context.route("**/*", async (route) => {
        const request = route.request();
        if (["image", "font", "media"].includes(request.resourceType())) return route.abort().catch(() => undefined);
        let base = "";
        try { const url = new URL(request.url()); if (/^https?:$/.test(url.protocol)) base = url.origin; } catch { /* Refused below. */ }
        if (base && !publicHosts.has(base)) publicHosts.set(base, assertPublicHttpUrl(base).then(() => true, () => false));
        return (base && await publicHosts.get(base) ? route.continue() : route.abort()).catch(() => undefined);
      });
      try {
        const rules = new Map<string, string | null>();
        let refusals = 0; let visited = 0;
        for (const [href, entries] of pages) {
          const url = new URL(href);
          if (!rules.has(url.origin)) rules.set(url.origin, await robotsFor(url.origin));
          const robots = rules.get(url.origin);
          const { allowed, delay } = robots == null ? { allowed: false, delay: 0 } : robotsAllow(robots, agent, url.pathname + url.search);
          let outcome: Awaited<ReturnType<typeof visit>>;
          if (robots == null) outcome = { status: "unreachable" };
          else if (!allowed || delay > longestCrawlDelay) outcome = { status: "robotsDisallowed" };
          else if (refusals >= 2) outcome = { status: "refused" };
          else if (visited >= pagesPerSite) outcome = { status: "overPageLimit" };
          else {
            if (visited) await wait(Math.max(pauseMs, delay * 1000));
            visited += 1;
            outcome = await visit(context, href);
            if (outcome.status === "refused") refusals += 1;
          }
          count(`page:${outcome.status}`);
          for (const { program, missing } of entries) {
            if (!outcome.page) { count("programsNotRead"); continue; }
            const { found, details, unclear } = detailsFromPage(outcome.page, program.title, missing, new Date(), program.municipality);
            count(found ? "programFoundOnPage" : "programNotClearOnPage");
            for (const detail of details) { count(`${detail.field}FromPage`); report({ id: program.discoveryId, url: program.url, title: program.title, ...detail }); }
            for (const field of unclear) count(`${field}Unclear`);
          }
        }
      } catch { count("siteErrors"); } finally { await context.close().catch(() => undefined); }
    }
  }
  await Promise.all(Array.from({ length: workers }, work));
  await browser.close();
  console.log(`SUMMARY ${JSON.stringify(counts)}`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
