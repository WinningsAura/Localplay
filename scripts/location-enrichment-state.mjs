import { readFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const queue = JSON.parse(await readFile(path.join(root, "data", "location-enrichment-queue.json"), "utf8"));
const now = Date.now();
const remaining = queue
  .filter((item) => item.priority === "top-250-relocation-market" && Number(item.activitySearchCompleted) < 196 && ["pending", "retry", "running"].includes(item.status))
  .sort((left, right) => Number(left.relocationRank) - Number(right.relocationRank) || String(left.firstSearchedAt || "").localeCompare(String(right.firstSearchedAt || "")));
const ready = remaining.filter((item) => !item.nextAttemptAt || Date.parse(item.nextAttemptAt) <= now);
const nextDue = remaining.filter((item) => item.nextAttemptAt).sort((left, right) => Date.parse(left.nextAttemptAt) - Date.parse(right.nextAttemptAt))[0];
const compact = (item) => item && ({ location: item.location, province: item.province, rank: item.relocationRank, completed: Number(item.activitySearchCompleted) || 0, nextAttemptAt: item.nextAttemptAt || "" });
process.stdout.write(JSON.stringify({ remainingCount: remaining.length, readyCount: ready.length, next: compact(ready[0]), nextDue: compact(nextDue) }));
