/** Compares a fresh reading of a town's booking site with the programs LocalPlay shows now. */
export type ListedProgram = { title: string; org: string; municipality: string; place: string; time: string; age: string; price: string; availability?: string; url: string };
type ChangedField = "price" | "time" | "age" | "place";
export type ProgramChange<T> = { before: T; after: T; fields: ChangedField[] };
export type TownChanges<T> = { before: number; after: number; added: T[]; removed: T[]; finished: T[]; changed: ProgramChange<T>[]; spaces: number };
export type Reading = "complete" | "partial" | "unread";

/** What the "Check Simcoe programs" workflow reads. A test keeps the two in step. */
export const activeNetSites: Record<string, { town: string; shards: number }> = {
  townofbwg: { town: "Bradford West Gwillimbury", shards: 1 },
  activeinnisfil: { town: "Innisfil", shards: 1 },
  cityoforillia: { town: "Orillia", shards: 2 },
  barrie: { town: "Barrie", shards: 6 },
};
export const otherTowns = ["Penetanguishene", "Clearview", "Essa", "New Tecumseth", "Springwater", "Tiny", "Tay", "Severn", "Wasaga Beach"];

const datePattern = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}\b/g;
/** Turns "January 4, 2027" into "2027-01-04", so dates can be compared as text. */
const isoDate = (value: string) => new Date(`${value} 12:00 UTC`).toISOString().slice(0, 10);
const plain = (value = "") => value.toLowerCase().replace(/\s+/g, " ").trim();

const lastDate = (time: string) => (time.match(datePattern) || []).map(isoDate).sort().pop() || "";

/**
 * Leaves out what moves by itself: the window a timetable was seen for, the order of the days, and
 * the first date once it has passed, because booking sites then show the next class instead.
 */
export function sameTime(before: string, after: string, today: string) {
  const parts = (time: string) => {
    const steady = time.replace(/(?: · )?Timetable seen for .*$/, "");
    const slots = plain(steady.split(/(?: · |^)(?:Dates from|Starts) [A-Z][a-z]+ \d{1,2}, \d{4}/)[0]).split(" | ").sort().join(" | ");
    const dates = (steady.match(datePattern) || []).map(isoDate).sort();
    return { slots, first: dates[0] || "", last: dates[dates.length - 1] || "" };
  };
  const [old, fresh] = [parts(before), parts(after)];
  // LocalPlay lists ice times one year ahead, so that far end moves with the calendar.
  const yearAhead = new Date(Date.parse(today) + 340 * 86_400_000).toISOString().slice(0, 10);
  const sameEnd = old.last === fresh.last || (old.last > yearAhead && fresh.last > yearAhead);
  return old.slots === fresh.slots && sameEnd && (old.first === fresh.first || (old.first !== "" && old.first <= today));
}

export function hasFinished(program: Pick<ListedProgram, "time">, today: string) {
  if (/Timetable seen for/.test(program.time)) return false;
  const last = lastDate(program.time);
  // A class whose last session was earlier today is already gone from the booking site.
  return last !== "" && last <= today;
}

/** The booking number, when the link has one. Search links and catalogue pages are shared by many programs. */
function bookingId(url: string) {
  return url.match(/\/search\/detail\/\d+|[?&](?:courseId|classId|programId)=[\w-]+/i)?.[0].replace(/^[?&]/, "").toLowerCase() || "";
}

export function compareTown<T extends ListedProgram>(before: T[], after: T[], today: string): TownChanges<T> {
  const same = (field: ChangedField, first: T, second: T) => field === "time" ? sameTime(first.time, second.time, today) : plain(first[field]) === plain(second[field]);
  const base = (program: T) => [program.org, program.title, program.place].map(plain).join("|");
  const hours = (program: T) => plain(program.time.split(/ · (?:Dates from|Starts|Timetable seen)/)[0]).split(" | ").sort().join(" | ");
  const time = (program: T) => `${hours(program)}|${lastDate(program.time.replace(/Timetable seen for .*$/, ""))}`;
  // From the surest match to the loosest, so a class that only changed its price is not "removed and added".
  const keys: ((program: T) => string)[] = [
    (program) => [base(program), plain(program.age), time(program), plain(program.price)].join("|"),
    (program) => bookingId(program.url) && `${plain(program.org)}|${bookingId(program.url)}`,
    (program) => [base(program), plain(program.age), time(program)].join("|"),
    (program) => [base(program), plain(program.age), plain(program.price)].join("|"),
    (program) => [base(program), plain(program.age)].join("|"),
    base,
  ];
  const pairs: [T, T][] = [];
  let old = before;
  let fresh = after;
  for (const key of keys) {
    const waiting = new Map<string, T[]>();
    for (const program of fresh) { const name = key(program); if (name) waiting.set(name, [...(waiting.get(name) || []), program]); }
    const matched = new Set<T>();
    old = old.filter((program) => {
      const found = waiting.get(key(program))?.shift();
      if (!found) return true;
      pairs.push([program, found]);
      matched.add(found);
      return false;
    });
    fresh = fresh.filter((program) => !matched.has(program));
  }
  const changed = pairs.map(([first, second]) => ({ before: first, after: second, fields: (["price", "time", "age", "place"] as const).filter((field) => !same(field, first, second)) }));
  return {
    before: before.length, after: after.length, added: fresh,
    removed: old.filter((program) => !hasFinished(program, today)),
    finished: old.filter((program) => hasFinished(program, today)),
    changed: changed.filter((change) => change.fields.length),
    spaces: pairs.filter(([first, second]) => plain(first.availability) !== plain(second.availability)).length,
  };
}

const unpriced = (programs: ListedProgram[]) => programs.filter((program) => /^See /.test(program.price)).length;

/** Why a reading should not replace what is shown now, or "" when it looks sound. */
export function reasonToHold<T extends ListedProgram>(changes: TownChanges<T>, before: T[], after: T[]) {
  if (before.length && !after.length) return "The site returned no programs.";
  const continuing = before.length - changes.finished.length;
  if (changes.removed.length > Math.max(5, continuing * 0.3)) return `${changes.removed.length} of ${continuing} current programs were missing.`;
  if (unpriced(after) - unpriced(before) > Math.max(5, after.length * 0.2)) return `Programs without a price rose from ${unpriced(before)} to ${unpriced(after)}.`;
  return "";
}

export type TownReport<T> = { town: string; reading: Reading; held: string; kept: number; changes: TownChanges<T> | null };

export const hasNews = <T>(report: TownReport<T>) => Boolean(report.changes && !report.held && (report.changes.added.length || report.changes.removed.length || report.changes.finished.length || report.changes.changed.length || report.changes.spaces));

/** Town text goes inside code marks, so it cannot add links, mentions or formatting to the report. */
const quote = (value: string, limit = 160) => { const text = value.replace(/[`\s]+/g, " ").trim(); return `\`${(text.length > limit ? `${text.slice(0, limit - 1)}…` : text) || "blank"}\``; };

export function changeReport<T extends ListedProgram>(reports: TownReport<T>[], when: string, limit = 60_000) {
  const total = (pick: (changes: TownChanges<T>) => number) => reports.reduce((sum, report) => sum + (report.changes && !report.held ? pick(report.changes) : 0), 0);
  const lines = [
    `Read ${when} from the towns' public booking sites. **Nothing changes on LocalPlay until you approve it.**`, "",
    `**${total((c) => c.added.length)}** new, **${total((c) => c.changed.length)}** changed, **${total((c) => c.finished.length)}** finished, **${total((c) => c.removed.length)}** no longer listed. Spaces changed for **${total((c) => c.spaces)}**.`, "",
  ];
  const attention = reports.filter((report) => report.held || report.reading !== "complete");
  if (attention.length) lines.push("### Needs a look", "", ...attention.map((report) => `- **${report.town}:** ${report.held ? `${report.held} Its current programs were kept.` : report.reading === "unread" ? "Could not be read in full. Its current programs were kept." : `A few entries could not be read. ${report.kept} missing ${report.kept === 1 ? "program was" : "programs were"} kept.`}`), "");
  lines.push("| Town | Now | After | New | Changed | Finished | No longer listed | Spaces changed |", "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
  for (const { town, held, kept, changes } of reports) lines.push(changes && !held ? `| ${town} | ${changes.before} | ${changes.after + kept} | ${changes.added.length} | ${changes.changed.length} | ${changes.finished.length} | ${changes.removed.length} | ${changes.spaces} |` : `| ${town} | kept as is | | | | | | |`);
  lines.push("", "Newmarket, Oro-Medonte and Midland are not checked here. Collingwood and Ramara need a sign-in.", "");
  let size = lines.join("\n").length;
  let left = 0;
  const add = (line: string) => { if (size + line.length + 1 > limit - 200) { left += 1; return; } size += line.length + 1; lines.push(line); };
  const sections: [string, (changes: TownChanges<T>) => string[]][] = [
    ["Changed", (changes) => changes.changed.map(({ before, after, fields }) => `- ${quote(after.title)}: ${fields.map((field) => `${field} ${quote(before[field])} → ${quote(after[field])}`).join("; ")}`)],
    ["No longer listed", (changes) => changes.removed.map((program) => `- ${quote(program.title)} ${quote(program.time)}`)],
    ["New", (changes) => changes.added.map((program) => `- ${quote(program.title)} ${quote(program.time)} ${quote(program.price)}`)],
    ["Finished", (changes) => changes.finished.map((program) => `- ${quote(program.title)}`)],
  ];
  for (const [name, list] of sections) for (const { town, held, changes } of reports) {
    const items = changes && !held ? list(changes) : [];
    if (items.length) add(`\n### ${name}: ${town}\n`);
    items.forEach(add);
  }
  if (left) lines.push("", `${left} more lines did not fit.`);
  return `${lines.join("\n")}\n`;
}
