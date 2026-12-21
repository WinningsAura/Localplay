import { createHash } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { activitySearchTerms } from "./activity-taxonomy.mjs";

const root = path.resolve(import.meta.dirname, "..");
const reportFile = path.join(root, "reports", "LocalPlay-Canada-Municipality-Relocation-Data.csv");
const queueFile = path.join(root, "data", "location-enrichment-queue.json");
const manifestFile = path.join(root, "data", "top-250-relocation-markets.json");

function parseCsv(source) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') { field += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else field += character;
    } else if (character === '"') quoted = true;
    else if (character === ",") { row.push(field); field = ""; }
    else if (character === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += character;
  }
  if (field || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  return rows;
}

const normalized = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const idFor = (location, province) => createHash("sha256").update(`${normalized(location)}|${normalized(province)}`).digest("hex").slice(0, 20);
const rows = parseCsv(await readFile(reportFile, "utf8"));
const headers = rows.shift();
const column = (name) => headers.findIndex((header) => normalized(header) === normalized(name));
const provinceIndex = column("Province");
const regionIndex = column("Region / district / county");
const municipalityIndex = column("Municipality");
const newResidentsIndex = headers.findIndex((header) => normalized(header).includes("new residents") && normalized(header).includes("1 year"));
if ([provinceIndex, regionIndex, municipalityIndex, newResidentsIndex].some((index) => index < 0)) throw new Error("The relocation report is missing a required column.");

const municipalityCorrections = new Map([
  ["Montr\uFFFDal", "Montréal"],
  ["Qu\uFFFDbec", "Québec"],
  ["L\uFFFDvis", "Lévis"],
  ["Saint-J\uFFFDr\uFFFDme", "Saint-Jérôme"],
  ["Trois-Rivi\uFFFDres", "Trois-Rivières"],
  ["Ch\uFFFDteauguay", "Châteauguay"],
  ["Sainte-Th\uFFFDr\uFFFDse", "Sainte-Thérèse"],
  ["Sainte-Ad\uFFFDle", "Sainte-Adèle"],
  ["C\uFFFDte-Saint-Luc", "Côte-Saint-Luc"],
  ["Pr\uFFFDvost", "Prévost"],
]);
const ranked = rows
  .map((row) => ({ province: row[provinceIndex]?.trim(), region: row[regionIndex]?.trim(), location: row[municipalityIndex]?.trim(), newResidentsOneYear: Number(row[newResidentsIndex]) }))
  .filter((item) => item.location && item.province && Number.isFinite(item.newResidentsOneYear))
  .map((item) => ({ ...item, location: municipalityCorrections.get(item.location) || item.location }))
  .sort((left, right) => right.newResidentsOneYear - left.newResidentsOneYear || left.location.localeCompare(right.location, "en-CA"));
const targets = [];
const targetKeys = new Set();
for (const item of ranked) {
  const key = `${normalized(item.location)}|${normalized(item.province)}`;
  if (targetKeys.has(key)) continue;
  targetKeys.add(key);
  targets.push({ ...item, rank: targets.length + 1 });
  if (targets.length === 250) break;
}

const queue = JSON.parse(await readFile(queueFile, "utf8"));
const now = new Date().toISOString();
for (const item of queue) {
  const key = `${normalized(item.location)}|${normalized(item.province)}`;
  if (item.priority === "top-250-relocation-market" && !targetKeys.has(key)) {
    delete item.priority;
    delete item.relocationRank;
    delete item.newResidentsOneYear;
  }
}
let added = 0;
let resumed = 0;
let skippedComplete = 0;
for (const target of targets) {
  const existing = queue.find((item) => !item.community && normalized(item.location) === normalized(target.location) && normalized(item.province) === normalized(target.province));
  const complete = existing && Number(existing.activitySearchCompleted) >= activitySearchTerms.length;
  if (complete) {
    Object.assign(existing, { priority: "top-250-relocation-market", relocationRank: target.rank, newResidentsOneYear: target.newResidentsOneYear });
    skippedComplete += 1;
    continue;
  }
  if (existing) {
    Object.assign(existing, { region: existing.region || target.region, status: "pending", priority: "top-250-relocation-market", relocationRank: target.rank, newResidentsOneYear: target.newResidentsOneYear, nextAttemptAt: now });
    resumed += 1;
  } else {
    queue.push({ id: idFor(target.location, target.province), location: target.location, province: target.province, region: target.region, firstSearchedAt: now, lastSearchedAt: now, status: "pending", attempts: 0, programCount: 0, organizationCount: 0, activitySearchResults: {}, activitySearchCompleted: 0, activitySearchTotal: activitySearchTerms.length, exhaustiveSearchComplete: false, priority: "top-250-relocation-market", relocationRank: target.rank, newResidentsOneYear: target.newResidentsOneYear, nextAttemptAt: now });
    added += 1;
  }
}

const writeJson = async (file, value) => { const temporary = `${file}.${process.pid}.tmp`; await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o600 }); await rename(temporary, file); };
await writeJson(queueFile, queue);
await writeJson(manifestFile, targets);
console.log(JSON.stringify({ selected: targets.length, categories: activitySearchTerms.length, added, resumed, skippedComplete, remaining: targets.length - skippedComplete, manifestFile }, null, 2));
