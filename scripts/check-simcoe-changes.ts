import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { activeNetSites, changeReport, compareTown, hasNews, otherTowns, reasonToHold, type ListedProgram, type Reading, type TownReport } from "../src/lib/programChanges";

/**
 * Rebuilds the town files from saved readings, keeps the current programs of any town whose reading
 * looks incomplete, and writes a report of what would change.
 * npx tsx scripts/check-simcoe-changes.ts <folder of readings> <output folder>
 */
const files = ["simcoe-programs.json", "bwg-active-programs.json"].map((name) => path.join(process.cwd(), "data", name));
const load = async (): Promise<ListedProgram[][]> => Promise.all(files.map(async (file) => JSON.parse(await readFile(file, "utf8"))));

async function main() {
  const [readings, output] = process.argv.slice(2);
  if (!readings || !output) throw new Error("Give the folder of readings and an output folder.");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date());
  const names = await readdir(readings);
  const usable = await mkdtemp(path.join(tmpdir(), "simcoe-"));
  const status = new Map<string, Reading>();

  for (const [site, { town, shards }] of Object.entries(activeNetSites)) {
    const parts = Array.from({ length: shards }, (_, index) => `activenet-${site}-${index + 1}.log`);
    let read = 0;
    let failed = 0;
    let whole = true;
    for (const part of parts) {
      const text = names.includes(part) ? await readFile(path.join(readings, part), "utf8") : "";
      const summary = text.split("\n").find((line) => line.startsWith("SUMMARY {"));
      if (!summary) { whole = false; break; }
      failed += JSON.parse(summary.slice(8)).failed;
      read += text.split("\n").filter((line) => line.startsWith("ACTIVITY {")).length;
    }
    const reading: Reading = !whole || !read || failed > read * 0.05 ? "unread" : failed ? "partial" : "complete";
    status.set(town, reading);
    if (reading !== "unread") for (const part of parts) await copyFile(path.join(readings, part), path.join(usable, part));
  }
  for (const town of otherTowns) {
    const part = `town-${town.replace(/ /g, "-")}.log`;
    const text = names.includes(part) ? await readFile(path.join(readings, part), "utf8") : "";
    status.set(town, /^PROGRAM \{/m.test(text) ? "complete" : "unread");
    if (status.get(town) === "complete") await copyFile(path.join(readings, part), path.join(usable, part));
  }

  const before = await load();
  if ([...status.values()].some((reading) => reading !== "unread")) execFileSync(process.execPath, ["--import", "tsx", "scripts/build-simcoe-programs.ts", usable], { stdio: ["ignore", "ignore", "inherit"] });
  const after = await load();
  const reports: TownReport<ListedProgram>[] = [];
  for (const [town, reading] of status) {
    const index = town === activeNetSites.townofbwg.town ? 1 : 0;
    const current = before[index].filter((program) => program.municipality === town);
    const fresh = after[index].filter((program) => program.municipality === town);
    if (reading === "unread") { reports.push({ town, reading, held: "", kept: 0, changes: null }); continue; }
    const changes = compareTown(current, fresh, today);
    const held = reasonToHold(changes, current, fresh);
    // When a few entries could not be read, a missing program may still be running.
    const kept = !held && reading === "partial" ? changes.removed.splice(0) : [];
    const others = after[index].filter((program) => program.municipality !== town);
    if (held) after[index] = [...others, ...current];
    else if (kept.length) after[index] = [...others, ...fresh, ...kept];
    reports.push({ town, reading, held, kept: kept.length, changes });
  }
  const news = reports.some(hasNews);
  // Towns stay in their current order, so the saved difference shows only real changes.
  const result = (news ? after : before).map((programs, index) => {
    const order = [...new Set(before[index].map((program) => program.municipality))];
    const place = (program: ListedProgram) => order.includes(program.municipality) ? order.indexOf(program.municipality) : order.length;
    return [...programs].sort((first, second) => place(first) - place(second));
  });
  await mkdir(output, { recursive: true });
  for (const [index, file] of files.entries()) {
    await writeFile(file, `${JSON.stringify(result[index], null, 2)}\n`);
    await copyFile(file, path.join(output, path.basename(file)));
  }
  const when = new Intl.DateTimeFormat("en-CA", { dateStyle: "long", timeStyle: "short", timeZone: "America/Toronto" }).format(new Date());
  await writeFile(path.join(output, "report.md"), changeReport(reports, when));
  await writeFile(path.join(output, "news.txt"), news ? "yes" : "no");
  const unread = reports.filter((report) => report.reading === "unread").map((report) => report.town);
  console.log(JSON.stringify({ news, unread, held: reports.filter((report) => report.held).map((report) => `${report.town}: ${report.held}`) }));
  if (unread.length > status.size / 2) throw new Error("More than half of the towns could not be read.");
}
main().catch((error) => { console.error(error); process.exit(1); });
