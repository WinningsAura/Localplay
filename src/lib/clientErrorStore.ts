import { readDocument, updateDocument } from "./durableStore";
export type ClientErrorRecord = { key: string; component: string; source: string; message: string; path: string; occurrences: number; firstSeenAt: string; lastSeenAt: string };
const empty = async (): Promise<ClientErrorRecord[]> => [];
export const readClientErrors = () => readDocument("client-errors", empty);
export function recordClientError(input: Pick<ClientErrorRecord, "key" | "component" | "source" | "message" | "path">) {
  return updateDocument("client-errors", empty, (items) => { const now = new Date().toISOString(); const current = items.find((item) => item.key === input.key); if (current) { current.occurrences += 1; current.lastSeenAt = now; } else items.push({ ...input, occurrences: 1, firstSeenAt: now, lastSeenAt: now }); return items.slice(-500); });
}
