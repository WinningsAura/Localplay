import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { groupActivities, type ActiveNetActivity } from "../src/lib/activeNet";
import { ageFromTitle, publishedDropInFee } from "../src/lib/dropInFees";
import { activityFromTitle } from "../src/lib/oshawaCatalogue";

/**
 * Rebuilds data/simcoe-programs.json (and bwg-active-programs.json for Bradford) from saved readings of the towns' booking sites:
 * "ACTIVITY {json}" lines from read-activenet-centres.ts, "PROGRAM {json}" lines from
 * refresh-simcoe-programs.mjs, and .json lists of programs copied from a town's own guide.
 * A town with no reading keeps the programs it already has.
 * npx tsx scripts/build-simcoe-programs.ts <folder of readings>
 */
type Program = { title: string; org: string; url: string; activity: string; municipality: string; province: string; place: string; time: string; age: string; price: string; availability: string; emoji: string; accent: string; source: string; sessionCount?: number; latitude?: number; longitude?: number; checked?: string; tag?: string };

const output = path.join(process.cwd(), "data", "simcoe-programs.json");
const bradford = path.join(process.cwd(), "data", "bwg-active-programs.json");
const activeNetTowns: Record<string, { org: string; municipality: string; latitude: number; longitude: number }> = {
  townofbwg: { org: "Town of Bradford West Gwillimbury", municipality: "Bradford West Gwillimbury", latitude: 44.1142, longitude: -79.5617 },
  activeinnisfil: { org: "Town of Innisfil", municipality: "Innisfil", latitude: 44.3009, longitude: -79.611 },
  barrie: { org: "City of Barrie", municipality: "Barrie", latitude: 44.3894, longitude: -79.6903 },
  cityoforillia: { org: "City of Orillia", municipality: "Orillia", latitude: 44.6082, longitude: -79.4197 },
};
// Cancelled classes, and bookings that nobody joins as an activity.
const notAnActivity = /\bca[nm]cell?ed\b|\bbirthday part(?:y|ies)\b|\bvolunteer program\b|\breservation request\b|1:1 support|^assistant instructors$|\bbooths?\b|\bvendors?\b|\bstaff\b|\bmeal kits?\b|\bgift cards?\b|\blocker\b|\brentals?\b|\bpermits?\b|\bvolunteer application\b|\bsneak peek\b|\binclusion intake\b|\bintake request\b|\bholiday special\b/i;

function tidyAge(value: string) {
  const text = value.replace(/^Ages?:?\s*/i, "").replace(/,\s*(?:Co-?ed|Mixed)\.?$/i, "").trim();
  // Penetanguishene writes "5y" for "5+ Years" and leaves "-" when it gives no age.
  if (!/\d|age|adult|senior|child|grade|parent|tot|youth/i.test(text)) return "See source for age details";
  const recDesk = text.match(/^(\d+)y(?:\s*-\s*(\d+)y)?$/);
  if (recDesk) return recDesk[2] ? `Ages ${recDesk[1]}–${recDesk[2]}` : `Ages ${recDesk[1]}+`;
  const range = text.match(/^(\d+)\s*(?:to|-|–)\s*(\d+)(?:\s*(?:years|yrs?)\.?(?: old)?)?$/i);
  if (/^0\s*\+$/.test(text) || (range && range[1] === "0" && Number(range[2]) >= 98)) return "All ages";
  if (range) return Number(range[2]) >= 98 ? `Ages ${range[1]}+` : `Ages ${range[1]}–${range[2]}`;
  const open = text.match(/^(\d+)\s*(?:years|yrs?)?\s*(?:\+|and (?:up|over))\s*(?:years)?$/i);
  return open ? `Ages ${open[1]}+` : /^see program/i.test(text) ? "See source for age details" : value.trim();
}

function tidyPrice(value: string) {
  if (/^\$0(?:\.00)?$/.test(value)) return "Free";
  return value.replace(/^\$0(?:\.00)? \/ (?=\$)/, "Free or ").replace(/ \/ (?=\$)/, " or ");
}

const longDate = (year: string, month: string, day: string) => new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  .toLocaleDateString("en-CA", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });

/** "Beeton Memorial Arena - Hall - Beeton Memorial Arena" names the building twice. */
function tidyPlace(value: string) {
  const parts = value.split(/\s+- /).map((part) => part.trim());
  if (parts.length > 1 && parts[0].toLowerCase() === parts[parts.length - 1].toLowerCase()) parts.pop();
  return parts.join(" - ");
}

/** Penetanguishene lists "01/07/2027 · Thursday · 9:30 AM · 10:30 AM". */
function tidyTime(value: string) {
  const parts = value.match(/^(\d\d)\/(\d\d)\/(\d{4}) · (.+) · (\d+:\d\d [AP]M) · (\d+:\d\d [AP]M)$/);
  // PerfectMind towns write "16/02/2027 - 30/03/2027 · (6  Sessions) · Every Tue · 05:30 pm - 07:00 pm", day first.
  if (!parts) return value.replace(/\s+/g, " ").replace(/\b(\d\d)\/(\d\d)\/(\d{4})\b/g, (_, day, month, year) => longDate(year, month, day))
    // Essa writes the month first, with a short year.
    .replace(/\b(\d{1,2})\/(\d\d)\/(\d\d)\b/g, (_, month, day, year) => longDate(`20${year}`, month, day))
    .replace(/(\d{4}) - (?=[A-Z])/, "$1 to ").replace(/\((\d+) Sessions?\)/i, (_, count) => `${count} session${count === "1" ? "" : "s"}`)
    .replace(/\b0?(\d{1,2}:\d\d [ap]m) - 0?(\d{1,2}:\d\d [ap]m)\b/gi, (_, start, end) => `${start.toUpperCase()}–${end.toUpperCase()}`)
    .replace(/Timetable seen for (.+) to \1$/, "Timetable seen for $1");
  return `${parts[4]} · ${parts[5]}–${parts[6]} · Starts ${longDate(parts[3], parts[1], parts[2])}`;
}

function tidy(program: Program): Program {
  // New Tecumseth starts drop-in names with the building's initials, which the place already gives in full.
  if (program.municipality === "New Tecumseth") program = { ...program, title: program.title.replace(/^(?:NTRC|TCFC|AMA|BMA)\b\s*-?\s*/, "") };
  const named = activityFromTitle(program.title);
  return { ...program, ...(named.activity === "Recreation" ? {} : named), place: tidyPlace(program.place), age: tidyAge(program.age), price: tidyPrice(program.price), time: tidyTime(program.time) };
}

async function main() {
  const folder = process.argv[2];
  if (!folder) throw new Error("Give the folder that holds the readings.");
  const checked = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date());
  const nextYear = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
  const read: Program[] = [];
  const skipped: string[] = [];
  const activities = new Map<string, ActiveNetActivity[]>();
  for (const name of (await readdir(folder)).sort()) {
    const text = await readFile(path.join(folder, name), "utf8");
    if (name.endsWith(".json")) { read.push(...JSON.parse(text)); continue; }
    const lines = text.split("\n");
    read.push(...lines.filter((line) => line.startsWith("PROGRAM {")).map((line) => tidy(JSON.parse(line.slice(8).replace(/(?:\u00a0|\\u00a0)+/g, " ")))));
    const site = lines.find((line) => line.startsWith("SUMMARY {"));
    if (!site) continue;
    const { site: key } = JSON.parse(site.slice(8)) as { site: string };
    const found = lines.filter((line) => line.startsWith("ACTIVITY {")).map((line) => JSON.parse(line.slice(9)) as ActiveNetActivity);
    // A large site is read in parts, so one activity can turn up in two of them.
    activities.set(key, [...new Map([...(activities.get(key) || []), ...found].map((entry) => [entry.id, entry])).values()]);
  }
  for (const [site, entries] of activities) {
    const town = activeNetTowns[site];
    if (!town) throw new Error(`Add ${site} to the list of ActiveNet towns.`);
    const current = entries.filter((entry) => {
      const last = entry.item.date_range_end || entry.item.date_range_start;
      // Barrie lists its ice times years ahead.
      return (!last || last >= today) && entry.item.date_range_start <= nextYear;
    });
    const { latitude, longitude, ...where } = town;
    // Without a building, a program is placed at the centre of its town.
    read.push(...groupActivities(current, { site, province: "Ontario", ...where }).map((program) => ({ latitude, longitude, ...program })));
  }
  // A drop-in timetable covers the coming weeks, so one that stops within days holds only one-off sessions.
  const soon = Date.now() + 4 * 86_400_000;
  const endsSoon = (program: Program) => { const last = program.time.match(/Timetable seen for (?:.+ to )?(.+)$/)?.[1]; return Boolean(last) && Date.parse(last!) < soon; };
  const usable = read.filter((program) => { const keep = !notAnActivity.test(program.title) && !endsSoon(program); if (!keep) skipped.push(program.title); return keep; });
  // Some booking lists leave out a fee or age that the town states elsewhere.
  const complete = usable.map((program) => {
    const age = /^(?:All ages|See )/.test(program.age) ? ageFromTitle(program.title) || program.age : program.age;
    return { ...program, age, price: /^See /.test(program.price) ? publishedDropInFee({ ...program, age }) || program.price : program.price };
  });
  const programs = [...new Map(complete.map((program) => [`${program.org}|${program.title}|${program.place}|${program.time}|${program.age}`.toLowerCase(), {
    ...program, checked, tag: `${program.activity} · ${program.availability}`.toUpperCase(),
  }])).values()];
  const towns = new Set(programs.map((program) => program.municipality));
  const existing: Program[] = JSON.parse(await readFile(output, "utf8"));
  const save = (file: string, records: unknown[]) => writeFile(file, `${JSON.stringify(records, null, 2)}\n`);
  // Bradford has its own file. It used to be in both, which listed its programs twice.
  const inBradford = (program: Program) => program.municipality === "Bradford West Gwillimbury";
  await save(output, [...existing.filter((program) => !towns.has(program.municipality) && !inBradford(program)), ...programs.filter((program) => !inBradford(program))]);
  if (programs.some(inBradford)) await save(bradford, programs.filter(inBradford));
  console.log(JSON.stringify({ programs: programs.length, towns: Object.fromEntries([...towns].map((town) => [town, programs.filter((program) => program.municipality === town).length])), skipped }));
}
main().catch((error) => { console.error(error); process.exit(1); });
