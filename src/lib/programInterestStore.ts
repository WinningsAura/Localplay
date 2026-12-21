import { readFile } from "node:fs/promises";
import path from "node:path";
import { readDocument, updateDocument, writeDocument } from "./durableStore";
import type { WatchedProgram } from "./watchlist";

export type ProgramInterest = {
  anonymousWatchlists: Record<string, WatchedProgram[]>;
  searches: Record<string, { program: WatchedProgram; count: number }>;
  demand: Record<string, { program: WatchedProgram; searchAppearances: number; detailClicks: number; watchlistAdds: number; registrationClicks: number }>;
  processedEventIds: Record<string, string>;
};
const file = path.join(process.cwd(), "data", "program-interest.json");
const empty = (): ProgramInterest => ({ anonymousWatchlists: {}, searches: {}, demand: {}, processedEventIds: {} });
async function bundled(): Promise<ProgramInterest> {
  try {
    const value = JSON.parse(await readFile(file, "utf8")); const searches = value.searches || {};
    const demand = value.demand || Object.fromEntries(Object.entries(searches).map(([id, item]) => { const legacy = item as { program: WatchedProgram; count: number }; return [id, { program: legacy.program, searchAppearances: legacy.count, detailClicks: 0, watchlistAdds: 0, registrationClicks: 0 }]; }));
    return { anonymousWatchlists: value.anonymousWatchlists || {}, searches, demand, processedEventIds: value.processedEventIds || {} };
  } catch { return empty(); }
}
export const readProgramInterest = () => readDocument("program-interest", bundled);
export const writeProgramInterest = (value: ProgramInterest) => writeDocument("program-interest", value);
export function recordProgramInterestEvent(_event: Record<string, unknown>, mutate: (value: ProgramInterest) => void) {
  return updateDocument("program-interest", bundled, (value) => { mutate(value); return value; });
}
