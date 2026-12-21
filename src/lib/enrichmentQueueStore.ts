import { readFile } from "node:fs/promises";
import path from "node:path";

export type EnrichmentQueueItem = {
  id: string;
  location: string;
  community?: string;
  province: string;
  region?: string;
  firstSearchedAt: string;
  lastSearchedAt: string;
  status: "pending" | "running" | "complete" | "retry" | "review";
  attempts: number;
  lastRunAt?: string;
  nextAttemptAt?: string;
  completedAt?: string;
  lastError?: string;
  programCount: number;
  organizationCount: number;
  awaitingProgramEnrichmentCount?: number;
  awaitingProgramEnrichmentOrganizations?: string[];
  activitySearchCompleted?: number;
  activitySearchTotal?: number;
  providersFoundActivities?: number;
  noProviderActivities?: number;
  exhaustiveSearchComplete?: boolean;
  activitySearchResults?: Record<string, { status: "providers-found" | "no-providers"; searchedAt: string; programCandidates: number; organizationCandidates: number }>;
};

const file = path.join(process.cwd(), "data", "location-enrichment-queue.json");

export async function readEnrichmentQueue(): Promise<EnrichmentQueueItem[]> {
  try { return JSON.parse(await readFile(file, "utf8")); } catch { return []; }
}
