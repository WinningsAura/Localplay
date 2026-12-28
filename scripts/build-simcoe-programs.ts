import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { groupActivities, type ActiveNetActivity } from "../src/lib/activeNet";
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
const activeNetTowns: Record<string, { org: string; municipality: string }> = {
  townofbwg: { org: "Town of Bradford West Gwillimbury", municipality: "Bradford West Gwillimbury" },
  activeinnisfil: { org: "Town of Innisfil", municipality: "Innisfil" },
  barrie: { org: "City of Barrie", municipality: "Barrie" },
  cityoforillia: { org: "City of Orillia", municipality: "Orillia" },
};
// Bookings that nobody joins as an activity.
const notAnActivity = /\bbooths?\b|\bvendors?\b|\bstaff\b|\bmeal kits?\b|\bgift cards?\b|\blocker\b|\brentals?\b|\bpermits?\b|\bvolunteer application\b|\bsneak peek\b/i;

function tidyAge(value: string) {
  const text = value.replace(/^Ages?:?\s*/i, "").replace(/,\s*(?:Co-?ed|Mixed)\.?$/i, "").trim();
  // Penetanguishene writes "5y" for "5+ Years" and leaves "-" when it gives no age.
  if (!/\d|age|adult|senior|child|grade|parent|tot|youth/i.test(text)) return "See source for age details";
  const recDesk = text.match(/^(\d+)y(?:\s*-\s*(\d+)y)?$/);
  if (recDesk) return recDesk[2] ? `Ages ${recDesk[1]}–${recDesk[2]}` : `Ages ${recDesk[1]}+`;
  const range = text.match(/^(\d+)\s*(?:to|-|–)\s*(\d+)(?:\s*(?:years|yrs?)\.?(?: old)?)?$/i);
  if (range) return Number(range[2]) >= 98 ? `Ages ${range[1]}+` : `Ages ${range[1]}–${range[2]}`;
  const open = text.match(/^(\d+)\s*(?:years|yrs?)?\s*(?:\+|and (?:up|over))\s*(?:years)?$/i);
  return open ? `Ages ${open[1]}+` : /^see program/i.test(text) ? "See source for age details" : value.trim();
}

function tidyPrice(value: string) {
  if (/^\$0(?:\.00)?$/.test(value)) return "Free";
  return value.replace(/^\$0(?:\.00)? \/ (?=\$)/, "Free or ").replace(/ \/ (?=\$)/, " or ");
}

/** Penetanguishene lists "01/07/2027 · Thursday · 9:30 AM · 10:30 AM". */
function tidyTime(value: string) {
  const parts = value.match(/^(\d\d)\/(\d\d)\/(\d{4}) · (.+) · (\d+:\d\d [AP]M) · (\d+:\d\d [AP]M)$/);
  if (!parts) return value;
  const date = new Date(Date.UTC(Number(parts[3]), Number(parts[1]) - 1, Number(parts[2]))).toLocaleDateString("en-CA", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
  return `${parts[4]} · ${parts[5]}–${parts[6]} · Starts ${date}`;
}

function tidy(program: Program): Program {
  const named = activityFromTitle(program.title);
  return { ...program, ...(named.activity === "Recreation" ? {} : named), age: tidyAge(program.age), price: tidyPrice(program.price), time: tidyTime(program.time) };
}

async function main() {
  const folder = process.argv[2];
  if (!folder) throw new Error("Give the folder that holds the readings.");
  const checked = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date());
  const read: Program[] = [];
  const skipped: string[] = [];
  const activities = new Map<string, ActiveNetActivity[]>();
  for (const name of (await readdir(folder)).sort()) {
    const text = await readFile(path.join(folder, name), "utf8");
    if (name.endsWith(".json")) { read.push(...JSON.parse(text)); continue; }
    const lines = text.split("\n");
    read.push(...lines.filter((line) => line.startsWith("PROGRAM {")).map((line) => tidy(JSON.parse(line.slice(8).replace(/(?:\u00a0|\\u00a0)+/g, " ")))));
    const site = lines.find((line) => line.startsWith("SUMMARY {"));
    if (site) activities.set(JSON.parse(site.slice(8)).site, lines.filter((line) => line.startsWith("ACTIVITY {")).map((line) => JSON.parse(line.slice(9))));
  }
  for (const [site, entries] of activities) {
    const town = activeNetTowns[site];
    if (!town) throw new Error(`Add ${site} to the list of ActiveNet towns.`);
    const current = entries.filter((entry) => {
      const last = entry.item.date_range_end || entry.item.date_range_start;
      return !last || last >= today;
    });
    read.push(...groupActivities(current, { site, province: "Ontario", ...town }));
  }
  const usable = read.filter((program) => { const keep = !notAnActivity.test(program.title); if (!keep) skipped.push(program.title); return keep; });
  const programs = [...new Map(usable.map((program) => [`${program.org}|${program.title}|${program.place}|${program.time}|${program.age}`.toLowerCase(), {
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
