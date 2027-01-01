import { watchedProgram, type WatchedProgram } from "./watchlist";
import type { Program } from "../components/ProgramComparison";

export type Change = { label: string; before: string; after: string };
export type ProgramAlert = { program: WatchedProgram; kind: "changed" | "session-gone" | "removed"; changes: Change[] };
/** What we last knew about a saved program, kept under the id it was saved with. */
export type AlertBaseline = { program: WatchedProgram; source: number; missingSince?: string; reported?: "session-gone" | "removed" };
export type AlertBaselines = Record<string, AlertBaseline>;

/** A program must stay missing this long before we say so, in case one check read an incomplete list. */
const missingGraceMs = 20 * 60 * 60 * 1000;

const plain = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
const nameKey = (program: Pick<Program, "org" | "title">) => `${plain(program.org)}|${plain(program.title)}`;
const plainUrl = (value: string) => value.trim().replace(/\/+$/, "").toLowerCase();
const placeholder = /^$|^(?:see (?:current|source|official|website)|contact (?:the )?organizer|check |date not provided|not (?:provided|listed))/i;

const statusOf = (tag: string) => tag.split(" · ").slice(1).join(" · ").trim().toUpperCase();

/** What to tell people about spaces. Null means the listing does not say. */
export function availability(tag: string) {
  const status = statusOf(tag);
  if (!status || status.startsWith("CHECK")) return null;
  if (status.includes("CANCEL")) return "Cancelled";
  if (/WAITLIST|FULL|^0 SPACE/.test(status)) return "Full or waitlist only";
  if (status.includes("CLOSED")) return "Registration closed";
  if (status.startsWith("LIMITED")) return "Limited spots";
  const places = Number(status.match(/^(\d+) SPACE/)?.[1]);
  if (places) return `${places <= 2 ? "Only " : ""}${places} ${places === 1 ? "place" : "places"} left`;
  if (status.includes("OPEN")) return "Spaces available";
  return status.charAt(0) + status.slice(1).toLowerCase();
}

/** 0 open, 1 five or fewer places, 2 the last two, 3 cannot register. */
function pressure(tag: string) {
  const status = statusOf(tag);
  if (/CANCEL|WAITLIST|FULL|CLOSED|^0 SPACE/.test(status)) return 3;
  const places = Number(status.match(/^(\d+) SPACE/)?.[1]);
  return places ? (places <= 2 ? 2 : places <= 5 ? 1 : 0) : status.startsWith("LIMITED") ? 1 : 0;
}

/** Counts move all day, so only news worth acting on is reported: few left, last places, full, or open again. */
function availabilityNews(before: string, after: string) {
  const was = availability(before), now = availability(after);
  if (!now || was === now) return false;
  if (!was) return true;
  const from = pressure(before), to = pressure(after);
  return from === 3 || to === 3 || to > from;
}

export function changesBetween(before: WatchedProgram, after: WatchedProgram): Change[] {
  const changes: Change[] = [];
  for (const [label, field] of [["Schedule", "time"], ["Location", "place"], ["Price", "price"], ["Ages", "age"]] as const) {
    // Losing a detail is not news: the new listing just no longer says.
    if (plain(before[field]) !== plain(after[field]) && !placeholder.test(after[field].trim())) changes.push({ label, before: before[field] || "Not listed", after: after[field] });
  }
  if (availabilityNews(before.tag, after.tag)) changes.push({ label: "Availability", before: availability(before.tag) || "Not listed", after: availability(after.tag)! });
  if (plainUrl(before.url) !== plainUrl(after.url)) changes.push({ label: "Registration page", before: before.url, after: after.url });
  return changes;
}

/** Keeps a detail we knew when the new listing stopped giving it, so its return is not reported as a change. */
function remember(before: WatchedProgram, after: WatchedProgram): WatchedProgram {
  const kept = { ...after };
  for (const field of ["time", "place", "price", "age"] as const) if (placeholder.test(after[field].trim())) kept[field] = before[field];
  if (!availability(after.tag)) kept.tag = before.tag;
  // One place freed up and taken again, such as 5, 6, 5, is not news twice.
  const from = pressure(before.tag), to = pressure(after.tag);
  const places = Number(statusOf(after.tag).match(/^(\d+) SPACE/)?.[1] || Infinity);
  if (from < 3 && to < from && places < (from === 2 ? 4 : 8)) kept.tag = before.tag;
  return kept;
}

const changeShownMs = 7 * 24 * 60 * 60_000;

/** The newest details with what they were before, so a saved list can say "8 places left, was 9". */
function withChanges(before: WatchedProgram, after: WatchedProgram, now: Date): WatchedProgram {
  const changed = Object.fromEntries(Object.entries(before.changed || {}).filter(([, change]) => now.getTime() - Date.parse(change.at) < changeShownMs)) as NonNullable<WatchedProgram["changed"]>;
  const was = availability(before.tag), is = availability(after.tag);
  if (was && is && was !== is) changed.places = { before: was, at: now.toISOString() };
  for (const field of ["price", "time", "place"] as const) {
    if (plain(before[field]) !== plain(after[field]) && ![before, after].some((item) => !item[field].trim() || placeholder.test(item[field].trim()))) changed[field] = { before: before[field], at: now.toISOString() };
  }
  return { ...after, ...(Object.keys(changed).length ? { changed } : {}) };
}

type Source = { byId: Map<string, WatchedProgram[]>; byName: Map<string, WatchedProgram[]> };
/** Sources in order of authority: a program found in one is never compared with a later one. */
export type AlertCatalog = Source[];

export function alertCatalog(...sources: (readonly Program[])[]): AlertCatalog {
  return sources.map((programs) => {
    const source: Source = { byId: new Map(), byName: new Map() };
    const add = (map: Map<string, WatchedProgram[]>, key: string, value: WatchedProgram) => { const list = map.get(key); if (list) list.push(value); else map.set(key, [value]); };
    for (const program of programs) {
      const watched = watchedProgram(program);
      add(source.byId, watched.id, watched);
      add(source.byName, nameKey(watched), watched);
    }
    return source;
  });
}

function findIn(source: Source, wanted: WatchedProgram): WatchedProgram | "other-sessions" | null {
  const exact = source.byId.get(wanted.id);
  if (exact) return exact.find((item) => !changesBetween(wanted, item).length) || exact[0];
  const named = source.byName.get(nameKey(wanted));
  if (!named) return null;
  if (named.length === 1) return named[0];
  // Several sessions share this name. Only follow the saved one when nothing else could be it.
  for (const same of [
    (item: WatchedProgram) => plain(item.time) === plain(wanted.time) && plain(item.place) === plain(wanted.place),
    (item: WatchedProgram) => plain(item.place) === plain(wanted.place) && plainUrl(item.url) === plainUrl(wanted.url),
    (item: WatchedProgram) => plain(item.time) === plain(wanted.time) && plain(item.age) === plain(wanted.age),
  ]) {
    const matches = named.filter(same);
    if (matches.length === 1) return matches[0];
  }
  return "other-sessions";
}

/** Compares saved programs with the current lists. Returns what to tell the subscriber and what to remember. */
export function checkWatchlist(watchlist: WatchedProgram[], baselines: AlertBaselines, catalog: AlertCatalog, now = new Date()) {
  const next: AlertBaselines = {};
  const alerts: ProgramAlert[] = [];
  const updated = watchlist.map((saved) => {
    const known = baselines[saved.id];
    const wanted = known?.program || saved;
    let source = known?.source ?? -1;
    let found: ReturnType<typeof findIn> = null;
    // Once seen in a list, a leftover copy in a less reliable one does not count.
    const last = known ? known.source : catalog.length - 1;
    for (let index = 0; index <= last && index < catalog.length && !found; index += 1) { found = findIn(catalog[index], wanted); if (found) source = index; }

    if (found && found !== "other-sessions") {
      const changes = changesBetween(wanted, found);
      if (changes.length) alerts.push({ program: found, kind: "changed", changes });
      // Kept under both ids, because a browser may still send the id it saved first.
      next[saved.id] = next[found.id] = { program: { ...remember(wanted, found), id: found.id }, source };
      return withChanges(saved, found, now);
    }
    // Never seen in our lists, such as a one-off search result: its absence says nothing.
    if (!known) return saved;
    const kind = found ? "session-gone" as const : "removed" as const;
    const missingSince = known.missingSince || now.toISOString();
    const due = now.getTime() - Date.parse(missingSince) >= missingGraceMs;
    if (due && !known.reported) alerts.push({ program: known.program, kind, changes: [] });
    next[saved.id] = { ...known, missingSince, reported: known.reported || (due ? kind : undefined) };
    return saved;
  });
  const listed = new Set(updated.map((item) => item.id));
  for (const [id, baseline] of Object.entries(baselines)) if (!next[id] && listed.has(baseline.program.id)) next[id] = next[baseline.program.id] || baseline;
  // The same program can be saved under its old and new id.
  const seen = new Set<string>();
  return {
    alerts: alerts.filter((alert) => { const key = `${alert.program.id}|${alert.kind}`; if (seen.has(key)) return false; seen.add(key); return true; }),
    baselines: next,
    watchlist: [...new Map(updated.map((item) => [item.id, item])).values()],
  };
}

/** Joins alerts still waiting to be sent with newer ones about the same programs. */
export function mergeAlerts(waiting: ProgramAlert[], fresh: ProgramAlert[]): ProgramAlert[] {
  const result = [...waiting];
  for (const alert of fresh) {
    const index = result.findIndex((item) => nameKey(item.program) === nameKey(alert.program) && (item.program.id === alert.program.id || alert.changes.some((change) => item.changes.some((old) => old.label === change.label && old.after === change.before))));
    if (index < 0) { result.push(alert); continue; }
    const changes = result[index].changes.map((change) => ({ ...change }));
    for (const change of alert.changes) { const old = changes.find((item) => item.label === change.label); if (old) old.after = change.after; else changes.push(change); }
    result[index] = { ...alert, changes: changes.filter((change) => change.before !== change.after) };
  }
  return result.filter((alert) => alert.kind !== "changed" || alert.changes.length);
}
