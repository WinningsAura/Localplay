import { randomUUID } from "node:crypto";
import type { RecordChange } from "./dataChanges";
import { readDocument, updateDocument } from "./durableStore";

export type DataChange = { id: string; at: string; collection: string; action: string; undoneAt?: string; changes: RecordChange[] };

const key = "data-change-log";
const maximumEntries = 50;
const empty = async (): Promise<DataChange[]> => [];

export const readDataChanges = () => readDocument(key, empty);

export async function recordDataChange(entry: Pick<DataChange, "collection" | "action" | "changes">) {
  const saved: DataChange = { id: randomUUID(), at: new Date().toISOString(), ...entry };
  await updateDocument(key, empty, (entries) => [saved, ...entries].slice(0, maximumEntries));
  return saved.id;
}

export const markDataChangeUndone = (id: string) =>
  updateDocument(key, empty, (entries) => entries.map((entry) => entry.id === id ? { ...entry, undoneAt: new Date().toISOString() } : entry));
