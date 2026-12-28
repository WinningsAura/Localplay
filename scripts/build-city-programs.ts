import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { groupActivities, isNotAnActivity, type ActiveNetActivity } from "../src/lib/activeNet";
import { ageFromTitle } from "../src/lib/dropInFees";

/**
 * Rebuilds data/city-programs.json from saved read-activenet-centres.ts output, for a whole city or
 * chosen parts of one. A place with no reading keeps the programs it already has.
 * npx tsx scripts/build-city-programs.ts <folder of readings>
 */
type Place = { org: string; municipality: string; community?: string; latitude: number; longitude: number; centres?: string[] };
type Program = ReturnType<typeof groupActivities>[number] & { community?: string; checked?: string; tag?: string };

const output = path.join(process.cwd(), "data", "city-programs.json");
const places: Record<string, Place[]> = {
  richmondhill: [{ org: "City of Richmond Hill", municipality: "Richmond Hill", latitude: 43.88, longitude: -79.439 }],
  ottawa: [
    { org: "City of Ottawa", municipality: "Ottawa", community: "Stittsville", latitude: 45.258, longitude: -75.921,
      centres: ["CardelRec Complex (Goulbourn)", "Johnny Leroux Stittsville Community Arena", "Fringewood Community Centre", "Fringewood Park"] },
    { org: "City of Ottawa", municipality: "Ottawa", community: "Barrhaven", latitude: 45.28, longitude: -75.76,
      centres: ["Minto Recreation Complex-Barrhaven", "Walter Baker Sports Centre", "Ken Ross Park", "Larkin Community Building", "Chapman Mills Community Building", "Jockvale Elementary School", "Southpointe Community Building"] },
  ],
};
const key = (program: { municipality: string; community?: string }) => `${program.municipality}|${program.community || ""}`;

async function main() {
  const folder = process.argv[2];
  if (!folder) throw new Error("Give the folder that holds the readings.");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date());
  const checked = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
  const nextYear = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
  const readings = new Map<string, Map<string, ActiveNetActivity & { centre: string }>>();
  for (const name of (await readdir(folder)).sort()) {
    const lines = (await readFile(path.join(folder, name), "utf8")).split("\n");
    const summary = lines.find((line) => line.startsWith("SUMMARY {"));
    if (!summary) throw new Error(`${name} did not finish.`);
    const { site } = JSON.parse(summary.slice(8)) as { site: string };
    const entries = readings.get(site) || new Map();
    for (const line of lines) if (line.startsWith("ACTIVITY {")) { const entry = JSON.parse(line.slice(9)); entries.set(String(entry.id), entry); }
    readings.set(site, entries);
  }
  const programs: Program[] = [];
  const skipped = new Set<string>();
  for (const [site, entries] of readings) {
    for (const { centres, latitude, longitude, ...where } of places[site] || []) {
      const current = [...entries.values()].filter((entry) => {
        if (centres && !centres.includes(entry.centre)) return false;
        const last = entry.item.date_range_end || entry.item.date_range_start;
        if ((last && last < today) || entry.item.date_range_start > nextYear) return false;
        if (!isNotAnActivity(entry.item.name)) return true;
        skipped.add(entry.item.name);
        return false;
      });
      programs.push(...groupActivities(current, { site, province: "Ontario", ...where }).map((program) => {
        const age = /^(?:All ages|See )/.test(program.age) ? ageFromTitle(program.title) || program.age : program.age;
        return {
          latitude, longitude, ...program, age, checked, tag: `${program.activity} · ${program.availability}`.toUpperCase(),
          place: where.community ? program.place.replace(`Village of ${where.community}`, where.community) : program.place,
        };
      }));
    }
  }
  const unique = [...new Map(programs.map((program) => [[program.org, program.title, program.place, program.time, program.age].join("|").toLowerCase(), program])).values()];
  const read = new Set(unique.map(key));
  const existing: Program[] = JSON.parse(await readFile(output, "utf8").catch(() => "[]"));
  await writeFile(output, `${JSON.stringify([...existing.filter((program) => !read.has(key(program))), ...unique], null, 2)}\n`);
  console.log(JSON.stringify({ programs: Object.fromEntries([...read].map((place) => [place, unique.filter((program) => key(program) === place).length])), skipped: [...skipped] }));
}
main().catch((error) => { console.error(error); process.exit(1); });
