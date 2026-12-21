import { readFile } from "node:fs/promises";
import path from "node:path";

export type ProviderEnrichmentQueueItem = {
  id: string;
  organizationId?: string;
  organization: string;
  website: string;
  municipality: string;
  province: string;
  status: "pending" | "running" | "complete" | "retry" | "review";
  attempts: number;
  programCount: number;
  candidatesFound?: number;
  firstQueuedAt: string;
  lastRunAt?: string;
  completedAt?: string;
  lastError?: string;
};

const file = path.join(process.cwd(), "data", "provider-enrichment-queue.json");
export async function readProviderEnrichmentQueue(): Promise<ProviderEnrichmentQueueItem[]> { try { return JSON.parse(await readFile(file, "utf8")); } catch { return []; } }
