import { readFile } from "node:fs/promises";
import path from "node:path";
import { readDocument, updateDocument } from "./durableStore";
import type { SearchEntryKind } from "./searchEntry";
import type { VisitorLocationSource } from "./visitorLocation";

export type SearchEntry = { id: string; searchedAt: string; activity: string; locationInput: string; age: string; programType: string; province: string; userLocation: string; locationSource: VisitorLocationSource; entry?: SearchEntryKind };
const file = path.join(process.cwd(), "data", "search-analytics.json");
async function bundled(): Promise<SearchEntry[]> { try { return JSON.parse(await readFile(file, "utf8")); } catch { return []; } }

/** Searches are deleted after 12 months, as the privacy notice says. */
export function withinRetention(items: SearchEntry[], now = new Date()) {
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1);
  return items.filter((item) => Date.parse(item.searchedAt) >= cutoff.getTime());
}

export const readSearchAnalytics = async () => withinRetention(await readDocument("search-analytics", bundled));
export const appendSearchAnalytics = (entry: SearchEntry) => updateDocument("search-analytics", bundled, (items) => [...withinRetention(items), entry].slice(-100_000));
