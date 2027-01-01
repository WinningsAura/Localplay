import type { Program } from "../components/ProgramComparison";

export type WatchedProgram = Pick<
  Program,
  "title" | "org" | "place" | "time" | "age" | "price" | "url" | "tag" | "checked"
> & {
  id: string;
  checkedAt?: string;
  /** What each detail was before its latest change, for a week. */
  changed?: Partial<Record<"places" | "price" | "time" | "place", { before: string; at: string }>>;
};

export const WATCHLIST_STORAGE_KEY = "localplay-watchlist-v1";

export function programId(program: Pick<Program, "title" | "org"> & Partial<Pick<Program, "place" | "time" | "url">>) {
  const value = `${program.org}|${program.title}|${program.place ?? ""}|${program.time ?? ""}|${program.url ?? ""}`.toLowerCase();
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `program-${(hash >>> 0).toString(36)}`;
}

export function normalizeWatchlist(items: WatchedProgram[]) {
  return items.map((item) => ({ ...item, id: programId(item) }));
}

export function watchedProgram(program: Program): WatchedProgram {
  return { id: programId(program), title: program.title, org: program.org, place: program.place, time: program.time, age: program.age, price: program.price, url: program.url, tag: program.tag, checked: program.checked, ...(program.checkedAt ? { checkedAt: program.checkedAt } : {}) };
}
