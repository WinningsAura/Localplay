/** How a recorded search began. Records saved before this was added have no value. */
export type SearchEntryKind = "typed" | "link" | "robot";

export const searchEntryLabels = { typed: "Typed search", link: "Opened a link", robot: "Likely robot", unknown: "Unknown" } as const;
export type SearchEntryLabel = keyof typeof searchEntryLabels;

export const entryOf = (search: { entry?: SearchEntryKind }): SearchEntryLabel => search.entry || "unknown";

export function countEntries(searches: { entry?: SearchEntryKind }[]) {
  const counts: Record<SearchEntryLabel, number> = { typed: 0, link: 0, robot: 0, unknown: 0 };
  for (const search of searches) counts[entryOf(search)] += 1;
  return counts;
}

/** Robots that say so. One that pretends to be an ordinary browser cannot be told apart. "Cubot" is a phone brand. */
const robotAgent = /(?<!cu)bot(?![a-z])|crawl|spider|slurp|headless|lighthouse|phantomjs|externalhit|mediapartners|bingpreview|google-|googleother|python|curl\//i;

/** The browser's name is only read here; it is not saved. */
export function entryKind(userAgent: string | null, reported: { typed?: unknown; automated?: unknown }): SearchEntryKind {
  if (!userAgent || robotAgent.test(userAgent) || reported.automated === true) return "robot";
  return reported.typed === true ? "typed" : "link";
}

const key = "localplay:typed-search";
const lifetime = 2 * 60 * 1000;
const same = (first: string, second: string) => first.trim() === second.trim();

/** Notes, in this tab only, that the search form was submitted. The results page reads it once. */
export function noteTypedSearch(activity: string, location: string) {
  try { sessionStorage.setItem(key, JSON.stringify({ activity, location, at: Date.now() })); } catch { /* Counted as a link. */ }
}

export function takeTypedSearch(activity: string, location: string) {
  try {
    const note = JSON.parse(sessionStorage.getItem(key) || "null");
    sessionStorage.removeItem(key);
    return Boolean(note) && Date.now() - note.at < lifetime && same(note.activity, activity) && same(note.location, location);
  } catch { return false; }
}
