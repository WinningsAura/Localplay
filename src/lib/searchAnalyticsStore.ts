import { readFile } from "node:fs/promises";
import path from "node:path";
import { readDocument, updateDocument } from "./durableStore";
import type { VisitorLocationSource } from "./visitorLocation";

export type SearchEntry = { id: string; searchedAt: string; activity: string; locationInput: string; age: string; programType: string; province: string; userLocation: string; locationSource: VisitorLocationSource };
const file = path.join(process.cwd(), "data", "search-analytics.json");
async function bundled(): Promise<SearchEntry[]> { try { return JSON.parse(await readFile(file, "utf8")); } catch { return []; } }
export const readSearchAnalytics = () => readDocument("search-analytics", bundled);
export const appendSearchAnalytics = (entry: SearchEntry) => updateDocument("search-analytics", bundled, (items) => { items.push(entry); return items.slice(-100_000); });
