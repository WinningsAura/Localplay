import { createHash } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const queueFile = path.join(root, "data", "location-enrichment-queue.json");
const targets = [
  { location: "Toronto", province: "Ontario", latitude: 43.6532, longitude: -79.3832 },
  { location: "Montréal", province: "Quebec", latitude: 45.5019, longitude: -73.5674 },
  { location: "Calgary", province: "Alberta", latitude: 51.0447, longitude: -114.0719 },
  { location: "Vancouver", province: "British Columbia", latitude: 49.2827, longitude: -123.1207 },
  { location: "Ottawa", province: "Ontario", latitude: 45.4215, longitude: -75.6972 },
];
const normalized = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const idFor = (location, province) => createHash("sha256").update(`${normalized(location)}|${normalized(province)}`).digest("hex").slice(0, 20);
const queue = JSON.parse(await readFile(queueFile, "utf8"));
const now = new Date().toISOString();
for (const target of targets) {
  const existing = queue.find((item) => normalized(item.location) === normalized(target.location) && normalized(item.province) === normalized(target.province));
  if (existing) Object.assign(existing, target, { status: "pending", priority: "top-5-relocation-market", nextAttemptAt: now });
  else queue.push({ id: idFor(target.location, target.province), ...target, firstSearchedAt: now, lastSearchedAt: now, status: "pending", attempts: 0, programCount: 0, organizationCount: 0, priority: "top-5-relocation-market", nextAttemptAt: now });
}
const temporary = `${queueFile}.${process.pid}.tmp`;
await writeFile(temporary, `${JSON.stringify(queue, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
await rename(temporary, queueFile);
console.log(JSON.stringify({ queued: targets }, null, 2));
