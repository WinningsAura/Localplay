import puppeteer from "puppeteer-core";
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { enrichActiveNetPrograms } from "./active-net-details.mjs";
import { stopUnlessAllowed } from "./listing-overwrite-guard.mjs";

stopUnlessAllowed();

const root = path.resolve(import.meta.dirname, "..");
const dataFile = path.join(root, "data", "bwg-active-programs.json");
const statusFile = path.join(root, "data", "listing-refresh-status.json");
const catalogueUrl = "https://anc.ca.apm.activecommunities.com/townofbwg/activity/search?onlineSiteId=0&activity_select_param=2&viewMode=list";
const chrome = process.env.LOCALPLAY_CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const previous = JSON.parse(await readFile(dataFile, "utf8"));
const previousByTitle = new Map(previous.map((program) => [program.title, program]));
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
let programs;
try {
  const page = await browser.newPage();
  await page.goto(catalogueUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.waitForSelector('a[href*="Activity_Search/"]', { timeout: 30_000 });
  let stable = 0, previousCount = 0;
  for (let attempt = 0; attempt < 80 && stable < 4; attempt += 1) {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await new Promise((resolve) => setTimeout(resolve, 750));
    const count = await page.$$eval('a[href*="Activity_Search/"]', (links) => links.length);
    stable = count === previousCount ? stable + 1 : 0; previousCount = count;
  }
  const groups = await page.evaluate(() => {
    const result = {};
    for (const link of document.querySelectorAll('a[href*="Activity_Search/"]')) {
      const name = link.textContent.trim().replace(/^\*/, "");
      const lines = (link.closest("li") || link.parentElement?.parentElement?.parentElement)?.innerText.split("\n").map((item) => item.trim()).filter(Boolean) || [];
      const codeAndAge = lines[1] || "";
      const details = codeAndAge.split("/").map((item) => item.trim()).filter(Boolean);
      const age = details[1] || codeAndAge;
      const status = details.slice(2).join(" / ");
      const place = lines[2] && lines[2] !== "N/A" ? lines[2] : "BWG Leisure Centre";
      const schedule = [lines[3], lines[4]].filter(Boolean).join(" · ");
      result[name] ||= { name, url: link.href, ages: [], places: [], sessions: [], statuses: [] };
      if (age && !result[name].ages.includes(age)) result[name].ages.push(age);
      if (place && !result[name].places.includes(place)) result[name].places.push(place);
      if (schedule && !result[name].sessions.includes(schedule)) result[name].sessions.push(schedule);
      if (status && !result[name].statuses.includes(status)) result[name].statuses.push(status);
    }
    return Object.values(result);
  });
  if (groups.length < 100) throw new Error(`Sanity check failed: only ${groups.length} grouped ActiveNet activities were found.`);
  function availability(statuses) {
    const normalized = statuses.map((status) => status.toLowerCase());
    const openings = normalized.flatMap((status) => [...status.matchAll(/openings?\s+(\d+|unlimited)/g)].map((match) => match[1]));
    if (openings.includes("unlimited")) return "Open";
    const available = openings.map(Number).filter((value) => Number.isFinite(value) && value > 0);
    if (available.some((value) => value > 3)) return "Open";
    if (available.length) return "Limited spots";
    if (normalized.some((status) => /wait\s*list|waitlist/.test(status))) return "Waitlist";
    if (openings.length && openings.every((value) => Number(value) === 0)) return "Full";
    if (normalized.some((status) => /cancelled|canceled/.test(status))) return "Cancelled";
    if (normalized.some((status) => /registration (?:opens|begins)|not yet open/.test(status))) return "Registration opens soon";
    if (normalized.some((status) => /registration closed|closed/.test(status))) return "Registration closed";
    return "Check availability";
  }
  const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
  programs = groups.map((group) => {
    const old = previousByTitle.get(group.name);
    const activity = old?.activity || "Recreation";
    const status = availability(group.statuses);
    return { tag: `${activity.toUpperCase()} · ${status.toUpperCase()}`, title: group.name, org: "Town of Bradford West Gwillimbury", place: group.places.join(" / "), time: group.sessions.slice(0, 3).join(" | ") + (group.sessions.length > 3 ? ` | +${group.sessions.length - 3} more sessions` : ""), age: group.ages.join(" / ") || "See program details", price: "See current fee", accent: old?.accent || "#e6edff", emoji: old?.emoji || "🎯", url: group.url, checked, activity, province: "Ontario", municipality: "Bradford West Gwillimbury", latitude: 44.1168, longitude: -79.6163, source: "ActiveNet public catalogue", sessionCount: group.sessions.length, availability: status };
  });
  programs = await enrichActiveNetPrograms(programs);
} finally { await browser.close(); }

const trackedFields = [
  "tag", "org", "place", "time", "age", "price", "accent", "emoji", "url",
  "activity", "province", "municipality", "latitude", "longitude", "source", "sessionCount", "availability",
];
const currentTitles = new Set(programs.map((program) => program.title));
const addedListings = programs
  .filter((program) => !previousByTitle.has(program.title))
  .map((program) => ({ title: program.title, org: program.org }));
const changedListings = programs.flatMap((program) => {
  const old = previousByTitle.get(program.title);
  if (!old) return [];
  const changedFields = trackedFields.filter(
    (field) => JSON.stringify(old[field] ?? null) !== JSON.stringify(program[field] ?? null),
  );
  return changedFields.length ? [{ title: program.title, org: program.org, changedFields }] : [];
});
const removedListings = previous
  .filter((program) => !currentTitles.has(program.title))
  .map((program) => ({ title: program.title, org: program.org }));

const temporary = `${dataFile}.tmp`;
await writeFile(temporary, `${JSON.stringify(programs, null, 2)}\n`, "utf8");
await rename(temporary, dataFile);

function programId(program) { const value = `${program.org}|${program.title}`.toLowerCase(); let hash = 2166136261; for (let index = 0; index < value.length; index += 1) { hash ^= value.charCodeAt(index); hash = Math.imul(hash, 16777619); } return `program-${(hash >>> 0).toString(36)}`; }
const watched = (program) => ({ id: programId(program), title: program.title, org: program.org, place: program.place, time: program.time, age: program.age, price: program.price, url: program.url, tag: program.tag, checked: program.checked });
const currentIds = new Set(programs.map(programId));
const removedIds = previous.map(programId).filter((id) => !currentIds.has(id));

const sourceTexts = await Promise.all(["src/app/page.tsx", "src/data/bwgMunicipalPrograms.ts"].map((file) => readFile(path.join(root, file), "utf8")));
const urls = new Set([...programs.map((program) => program.url), ...sourceTexts.flatMap((text) => text.match(/https:\/\/[^"'\s]+/g) || [])]);
const failures = [];
const pendingUrls = [...urls];
async function verifySources() {
  while (pendingUrls.length) {
    const url = pendingUrls.shift();
    try { const response = await fetch(url, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(8_000), headers: { "User-Agent": "LocalPlay listing verifier/1.0" } }); if (!response.ok && response.status !== 405) failures.push({ url, status: response.status }); }
    catch (error) { failures.push({ url, error: error instanceof Error ? error.message : "Request failed" }); }
  }
}
await Promise.all(Array.from({ length: 32 }, verifySources));

const publicUrl = process.env.LOCALPLAY_PUBLIC_URL;
const cronSecret = process.env.LOCALPLAY_CRON_SECRET;
let notifications = null;
if (publicUrl && cronSecret) {
  try { const response = await fetch(`${publicUrl}/api/watchlist/notify`, { method: "POST", headers: { Authorization: `Bearer ${cronSecret}`, "Content-Type": "application/json" }, body: JSON.stringify({ programs: programs.map(watched), removedIds }) }); notifications = await response.json(); }
  catch (error) { notifications = { error: error instanceof Error ? error.message : "Notification request failed" }; }
}
const status = {
  completedAt: new Date().toISOString(),
  timeZone: "America/Toronto",
  activePrograms: programs.length,
  previousActivePrograms: previous.length,
  addedPrograms: addedListings.length,
  changedPrograms: changedListings.length,
  unchangedPrograms: programs.length - addedListings.length - changedListings.length,
  removedPrograms: removedListings.length,
  changes: {
    added: addedListings,
    updated: changedListings,
    removed: removedListings,
  },
  sourceUrlsChecked: urls.size,
  sourceFailures: failures,
  notifications,
};
await writeFile(statusFile, `${JSON.stringify(status, null, 2)}\n`, "utf8");
console.log(JSON.stringify(status));
