import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const queueFile = path.join(root, "data", "location-enrichment-queue.json");
const priority = process.argv[2] || "";
const staleBefore = Date.now() - 30 * 60 * 1000;
const queue = JSON.parse(await readFile(queueFile, "utf8"));
let recovered = 0;

for (const item of queue) {
  if (item.status !== "running" || (priority && item.priority !== priority)) continue;
  const lastActivity = Date.parse(item.lastAttemptAt || item.lastSearchedAt || item.firstSearchedAt || 0);
  if (Number.isFinite(lastActivity) && lastActivity > staleBefore) continue;
  item.status = "retry";
  item.nextAttemptAt = new Date().toISOString();
  item.lastError = item.lastError || "Recovered after an interrupted enrichment worker.";
  recovered += 1;
}

if (recovered) {
  const temporary = `${queueFile}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(queue, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  await rename(temporary, queueFile);
  console.log(`RECOVERED ${recovered} stale enrichment record(s)`);
}
