import { createHash, randomUUID } from "node:crypto";
import { lookup } from "node:dns/promises";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import puppeteer from "puppeteer-core";

const root = path.resolve(import.meta.dirname, "..");
const dataPath = (name) => path.join(root, "data", name);
const queueFile = dataPath("provider-enrichment-queue.json");
const reportFile = dataPath("provider-enrichment-status.json");
const chrome = process.env.LOCALPLAY_CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const batchSize = Math.max(1, Number(process.env.LOCALPLAY_PROVIDER_ENRICHMENT_BATCH_SIZE || 2));
const pageLimit = Math.max(3, Number(process.env.LOCALPLAY_PROVIDER_PAGE_LIMIT || 12));
const dryRun = process.env.LOCALPLAY_PROVIDER_ENRICHMENT_DRY_RUN === "1";
const dayMs = 24 * 60 * 60 * 1000;

async function json(name, fallback = []) { try { return JSON.parse(await readFile(dataPath(name), "utf8")); } catch { return fallback; } }
async function atomicWrite(file, value) { await mkdir(path.dirname(file), { recursive: true }); const temporary = `${file}.${process.pid}.tmp`; await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8"); await rename(temporary, file); }
function normalized(value) { return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
function host(value) { try { return new URL(String(value)).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } }
function privateAddress(address) { return /^(?:127\.|10\.|0\.|169\.254\.|192\.168\.|::1$|fc|fd|fe80)/i.test(address) || /^172\.(?:1[6-9]|2\d|3[01])\./.test(address); }
async function assertPublicUrl(value) {
  const parsed = new URL(value); if (!/^https?:$/.test(parsed.protocol) || /^(?:localhost|.*\.local)$/i.test(parsed.hostname)) throw new Error("Unsafe provider URL.");
  const addresses = await lookup(parsed.hostname, { all: true }); if (!addresses.length || addresses.some((item) => privateAddress(item.address))) throw new Error("Provider URL resolves to a private address.");
}
function queueId(item) { return item.id || createHash("sha256").update(`${normalized(item.name)}|${host(item.website)}|${normalized(item.municipality)}`).digest("hex").slice(0, 20); }
function programKey(item) { return `${String(item.url || "").replace(/\/$/, "").toLowerCase()}|${normalized(item.title)}`; }
function checkedDate() { return new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date()); }
function presentation(value) {
  const text = normalized(value);
  if (/hockey/.test(text)) return ["Hockey", "🏒", "#e6edff"];
  if (/swim|aquatic|water polo/.test(text)) return ["Swimming", "🏊", "#dff5f1"];
  if (/soccer|football/.test(text)) return ["Soccer", "⚽", "#e8f3d9"];
  if (/basketball/.test(text)) return ["Basketball", "🏀", "#fff2c9"];
  if (/dance|ballet/.test(text)) return ["Dance", "💃🕺", "#eee9ff"];
  if (/coding|robot|python|minecraft|stem|unreal|programming/.test(text)) return ["Coding and Robotics", "🤖", "#e6edff"];
  if (/gymnast/.test(text)) return ["Gymnastics", "🤸", "#eee9ff"];
  if (/martial|karate|taekwondo|judo|jiu jitsu/.test(text)) return ["Martial Arts", "🥋", "#fff2c9"];
  if (/music|piano|guitar|singing/.test(text)) return ["Music", "🎵", "#eee9ff"];
  if (/art|paint|craft|pottery/.test(text)) return ["Arts", "🎨", "#ffe9e3"];
  if (/camp/.test(text)) return ["Camps", "🏕️", "#e8f3d9"];
  return ["Recreation", "👧👦", "#e6edff"];
}
function clean(value, limit = 220) { return String(value || "").replace(/\s+/g, " ").trim().slice(0, limit); }
function priceFrom(text, offer) {
  const offered = offer && (offer.price || offer.lowPrice) ? `$${offer.price || offer.lowPrice}${offer.priceCurrency ? ` ${offer.priceCurrency}` : ""}` : "";
  return offered || clean(text.match(/(?:from\s+)?\$\s?\d{1,5}(?:\.\d{2})?(?:\s*(?:\+\s*(?:HST|tax)|per\s+(?:month|session|class|week|course)))?/i)?.[0]) || "See current fee";
}
function ageFrom(text, audience) {
  const value = clean(audience?.suggestedMinAge && audience?.suggestedMaxAge ? `Ages ${audience.suggestedMinAge}–${audience.suggestedMaxAge}` : audience?.audienceType);
  return value || clean(text.match(/(?:ages?\s*\d{1,2}\s*(?:–|-|to)\s*\d{1,2}|grades?\s*[Kk0-9]{1,2}\s*(?:–|-|to)\s*[0-9]{1,2}|(?:children|kids|youth)\s+ages?\s+\d{1,2}(?:\s*(?:–|-|to)\s*\d{1,2})?)/i)?.[0]) || "See source for age details";
}
function timeFrom(text, item) {
  const dates = [item?.startDate && `Starts ${item.startDate}`, item?.endDate && `ends ${item.endDate}`].filter(Boolean).join(" · ");
  if (dates) return clean(dates);
  const line = text.split(/\n+/).map((value) => clean(value, 300)).find((value) => /\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?:day)?s?\b/i.test(value) && /\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i.test(value));
  return line || "See source for current schedule";
}
function flattenLd(value, output = []) { if (Array.isArray(value)) value.forEach((item) => flattenLd(item, output)); else if (value && typeof value === "object") { output.push(value); if (value["@graph"]) flattenLd(value["@graph"], output); } return output; }

async function inspectPage(page, url, organization) {
  await assertPublicUrl(url);
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 35_000 });
  await page.evaluate(() => window.scrollTo(0, Math.min(document.body.scrollHeight, 5000)));
  const rendered = await page.evaluate(() => ({
    url: location.href,
    title: document.querySelector("h1")?.textContent?.trim() || document.title,
    text: document.body?.innerText?.slice(0, 60_000) || "",
    links: [...document.querySelectorAll("a[href]")].map((link) => ({ href: link.href, text: link.textContent?.trim() || "" })).slice(0, 1200),
    jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map((script) => script.textContent || ""),
  }));
  const items = [];
  for (const raw of rendered.jsonLd) { try { items.push(...flattenLd(JSON.parse(raw))); } catch {} }
  const structured = items.filter((item) => /Event|Course|EducationEvent|SportsEvent|Product/i.test([item["@type"]].flat().join(" ")) && item.name);
  const candidates = structured.map((item) => ({ item, title: clean(item.name), text: clean([item.description, rendered.text].filter(Boolean).join("\n"), 60_000), url: item.url ? new URL(item.url, rendered.url).toString() : rendered.url }));
  const relevantPage = /program|class|lesson|camp|course|registration|schedule|pricing|activity|academy|training/i.test(`${rendered.url} ${rendered.title}`);
  if (!candidates.length && relevantPage) candidates.push({ item: {}, title: clean(rendered.title), text: rendered.text, url: rendered.url });
  const programs = [];
  for (const candidate of candidates) {
    const offer = Array.isArray(candidate.item.offers) ? candidate.item.offers[0] : candidate.item.offers;
    const price = priceFrom(candidate.text, offer);
    const age = ageFrom(candidate.text, candidate.item.audience);
    const time = timeFrom(candidate.text, candidate.item);
    const evidence = [price !== "See current fee", age !== "See source for age details", time !== "See source for current schedule"].filter(Boolean).length;
    if (!candidate.title || evidence < 2) continue;
    const [activity, emoji, accent] = presentation(`${candidate.title} ${organization.activity}`);
    programs.push({ discoveryId: randomUUID(), tag: `${activity.toUpperCase()} · CHECK AVAILABILITY`, title: candidate.title, org: organization.name, place: clean(candidate.item.location?.name || organization.address || organization.municipality), time, age, price, accent, emoji, url: candidate.url, checked: checkedDate(), activity, province: organization.province, municipality: organization.municipality, ...(Number.isFinite(Number(organization.latitude)) ? { latitude: Number(organization.latitude) } : {}), ...(Number.isFinite(Number(organization.longitude)) ? { longitude: Number(organization.longitude) } : {}), source: "Official organization website — automated deep review" });
  }
  return { programs, links: rendered.links.map((link) => link.href).filter((href) => { try { const parsed = new URL(href); return parsed.hostname === new URL(rendered.url).hostname && /program|class|lesson|camp|course|register|schedule|pricing|activity/i.test(`${parsed.pathname} ${parsed.search}`); } catch { return false; } }) };
}

async function enrich(page, organization) {
  const start = String(organization.website || "");
  if (!/^https?:\/\//i.test(start)) throw new Error("Organization has no valid website.");
  const queue = [start]; const visited = new Set(); const found = [];
  while (queue.length && visited.size < pageLimit) {
    const url = queue.shift(); if (visited.has(url)) continue; visited.add(url);
    try { const result = await inspectPage(page, url, organization); found.push(...result.programs); for (const link of result.links) if (!visited.has(link) && !queue.includes(link)) queue.push(link); } catch {}
  }
  return [...new Map(found.map((item) => [programKey(item), item])).values()];
}

const [organizations, existingPrograms, existingQueue] = await Promise.all([json("listings.json"), json("discovered-programs.json"), json("provider-enrichment-queue.json")]);
const organizationById = new Map(organizations.map((item) => [queueId(item), item]));
const queueById = new Map(existingQueue.map((item) => [item.id, item]));
for (const organization of organizations) {
  const id = queueId(organization); const current = queueById.get(id); const websiteHost = host(organization.website);
  const knownPrograms = existingPrograms.filter((item) => normalized(item.org) === normalized(organization.name) || (websiteHost && host(item.url) === websiteHost));
  const websiteChanged = current && String(current.website || "") !== String(organization.website || "");
  queueById.set(id, { ...current, id, organizationId: organization.id, organization: organization.name, website: organization.website, municipality: organization.municipality, province: organization.province, status: websiteChanged ? "pending" : current?.status === "running" ? "retry" : current?.status || "pending", attempts: current?.attempts || 0, programCount: knownPrograms.length, firstQueuedAt: current?.firstQueuedAt || new Date().toISOString(), ...(websiteChanged ? { nextAttemptAt: new Date().toISOString() } : {}) });
}
const queue = [...queueById.values()]; await atomicWrite(queueFile, queue);
const due = dryRun ? [] : queue.filter((item) => ["pending", "retry"].includes(item.status) ? (!item.nextAttemptAt || Date.parse(item.nextAttemptAt) <= Date.now()) : ["complete", "review"].includes(item.status) && item.nextAttemptAt && Date.parse(item.nextAttemptAt) <= Date.now()).slice(0, batchSize);
const report = { startedAt: new Date().toISOString(), completedAt: "", queuedProviders: queue.length, processedProviders: 0, enrichedProviders: 0, programsAdded: 0, providers: [] };
let browser;
try {
  if (due.length) browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  for (const item of due) {
    const organization = organizationById.get(item.id); item.status = "running"; item.lastRunAt = new Date().toISOString(); item.attempts += 1; delete item.lastError; await atomicWrite(queueFile, queue);
    try {
      const page = await browser.newPage(); page.setDefaultNavigationTimeout(35_000); const programs = await enrich(page, organization); await page.close();
      const currentPrograms = await json("discovered-programs.json"); const byKey = new Map(currentPrograms.map((program) => [programKey(program), program])); let added = 0;
      for (const program of programs) if (!byKey.has(programKey(program))) { byKey.set(programKey(program), program); added += 1; }
      if (added) await atomicWrite(dataPath("discovered-programs.json"), [...byKey.values()]);
      Object.assign(item, { status: programs.length ? "complete" : "review", completedAt: new Date().toISOString(), nextAttemptAt: new Date(Date.now() + 30 * dayMs).toISOString(), programCount: currentPrograms.filter((program) => normalized(program.org) === normalized(organization.name) || host(program.url) === host(organization.website)).length + added, candidatesFound: programs.length });
      if (!programs.length) item.lastError = "No page contained at least two verified details (age, schedule, or price); manual review required.";
      report.programsAdded += added; if (programs.length) report.enrichedProviders += 1;
    } catch (error) { item.status = "retry"; item.lastError = error instanceof Error ? error.message : "Provider enrichment failed."; item.nextAttemptAt = new Date(Date.now() + dayMs).toISOString(); }
    report.processedProviders += 1; report.providers.push({ organization: item.organization, status: item.status, candidatesFound: item.candidatesFound || 0, error: item.lastError }); await atomicWrite(queueFile, queue);
  }
} finally { if (browser) await browser.close(); }
report.completedAt = new Date().toISOString(); await atomicWrite(queueFile, queue); await atomicWrite(reportFile, report); console.log(JSON.stringify(report));
