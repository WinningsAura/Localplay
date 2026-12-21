import { randomUUID } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const file = path.join(process.cwd(), "data", "listings.json");
const listings = JSON.parse(await readFile(file, "utf8"));
const rejectedHosts = new Set([
  "www.barrie.ca", "www.tourismbarrie.com", "www.qssweb.com",
  "www.visitniagaracanada.com", "niagarafalls.ca", "www.orillia.ca",
  "oshawa.org", "www.wasagabeach.com", "www.todocanada.ca",
  "www.orilliamatters.com", "www.springwaternews.ca", "www.destinationontario.com",
  "ottawatourism.ca",
]);
const retained = listings.filter((item) => {
  if (item.sourceSubmissionId !== "online-discovery") return true;
  try { return !rejectedHosts.has(new URL(item.website).hostname.toLowerCase()); }
  catch { return true; }
});

const directory = (name, activity, municipality, website, province = "Ontario") => ({
  id: randomUUID(), sourceSubmissionId: "private-organization-backfill", icon: "📍",
  name, activity, address: municipality, province, municipality, postalCode: "", phone: "",
  website, source: "Official organization or municipal club directory — verify with provider",
});

const additions = [
  directory("South Simcoe United FC", "Soccer", "New Tecumseth", "https://www.newtecumseth.ca/live-here/community-leagues-and-clubs/"),
  directory("County FC Academy", "Soccer", "New Tecumseth", "https://www.newtecumseth.ca/live-here/community-leagues-and-clubs/"),
  directory("705 Soccer Academy", "Soccer", "New Tecumseth", "https://www.newtecumseth.ca/live-here/community-leagues-and-clubs/"),
  directory("New Tecumseth & District Skating Club", "Skating", "New Tecumseth", "https://www.newtecumseth.ca/live-here/community-leagues-and-clubs/"),
  directory("Alliston Tennis Club", "Tennis", "New Tecumseth", "https://www.newtecumseth.ca/live-here/community-leagues-and-clubs/"),
  directory("Georgian Bay Minor Hockey Association", "Hockey", "Penetanguishene", "https://www.penetanguishene.ca/recreation-and-culture/recreation-programs/"),
  directory("Penetanguishene Skating Club", "Skating", "Penetanguishene", "https://www.penetanguishene.ca/recreation-and-culture/recreation-programs/"),
  directory("Southern Shores Volleyball Club", "Volleyball", "Penetanguishene", "https://www.penetanguishene.ca/recreation-and-culture/recreation-programs/"),
  directory("Midland/Penetanguishene Ball Hockey", "Ball Hockey", "Penetanguishene", "https://www.penetanguishene.ca/recreation-and-culture/recreation-programs/"),
  directory("Springwater United Soccer Academy", "Soccer", "Springwater", "https://www.springwater.ca/recreation-culture/sport-groups-and-associations/"),
  directory("Elmvale Skating Club", "Skating", "Springwater", "https://www.springwater.ca/recreation-culture/sport-groups-and-associations/"),
  directory("Elmvale Minor Baseball", "Baseball", "Springwater", "https://www.springwater.ca/recreation-culture/sport-groups-and-associations/"),
  directory("Rad Adventures Mountain Biking", "Cycling", "Springwater", "https://www.springwater.ca/recreation-culture/sport-groups-and-associations/"),
  directory("Barrie Soccer Club", "Soccer", "Barrie", "https://barriesoccer.com/"),
  directory("Barrie Curling Club", "Curling", "Barrie", "https://barriecurlingclub.com/"),
  directory("Clearview Soccer Club", "Soccer", "Clearview", "https://clearviewsoccerclub.com/"),
  directory("Orillia District Soccer Club", "Soccer", "Orillia", "https://orilliasoccer.com/"),
  directory("Oshawa Kicks Soccer Club", "Soccer", "Oshawa", "https://www.oshawakicks.com/"),
  directory("Wasaga Beach Soccer Club", "Soccer", "Wasaga Beach", "https://www.wasagasoccer.com/forparents"),
  directory("Markham Soccer Club", "Soccer", "Markham", "https://www.markhamsoccer.org/adult_programs/house-league/"),
  directory("Koi Taekwondo", "Taekwondo", "Bradford West Gwillimbury", "https://www.koitkd.ca/"),
  directory("BMS Karate School", "Karate", "Bradford West Gwillimbury", "https://bmskarate.com/"),
  directory("Paradigm Martial Arts", "Martial Arts", "Bradford West Gwillimbury", "https://paradigmmartialarts.com/"),
  directory("Delfs' Martial Arts & Health Club", "Martial Arts", "Bradford West Gwillimbury", "https://www.delfs.ca/what-we-do"),
  directory("Genesis Gymnastics", "Gymnastics", "Bradford West Gwillimbury", "https://genesisgymnastics.ca/"),
];

const key = (item) => `${item.name.trim().toLowerCase()}|${item.municipality.trim().toLowerCase()}`;
const existing = new Set(retained.map(key));
const uniqueAdditions = additions.filter((item) => !existing.has(key(item)));
const temporary = `${file}.tmp`;
await writeFile(temporary, JSON.stringify([...retained, ...uniqueAdditions], null, 2) + "\n", "utf8");
await rename(temporary, file);

const programsFile = path.join(process.cwd(), "data", "discovered-programs.json");
const storedPrograms = JSON.parse(await readFile(programsFile, "utf8"));
const programs = storedPrograms.filter((item) => {
  try { return !rejectedHosts.has(new URL(item.url).hostname.toLowerCase()); }
  catch { return true; }
});
const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
const program = (title, org, activity, age, website) => ({
  discoveryId: randomUUID(), tag: `${activity.toUpperCase()} · CHECK AVAILABILITY`, title, org,
  place: "Bradford West Gwillimbury", time: "See provider for the current class schedule", age,
  price: "See current fee", accent: "#e6edff", emoji: "🥋", url: website, checked, activity,
  province: "Ontario", municipality: "Bradford West Gwillimbury",
  source: "Official provider website — verify current details with provider",
});
const programAdditions = [
  program("Taekwondo classes", "Koi Taekwondo", "Taekwondo", "Children, teens and adults", "https://www.koitkd.ca/"),
  program("Traditional Shotokan karate", "BMS Karate School", "Karate", "Ages 4 to adult", "https://bmskarate.com/"),
  program("Kids, teen and adult martial arts", "Paradigm Martial Arts", "Martial Arts", "Children, teens and adults", "https://paradigmmartialarts.com/"),
  program("Traditional martial arts lessons", "Delfs' Martial Arts & Health Club", "Martial Arts", "Family programs", "https://www.delfs.ca/what-we-do"),
  program("Recreational gymnastics classes", "Genesis Gymnastics", "Gymnastics", "Children", "https://genesisgymnastics.ca/"),
];
const programUrls = new Set(programs.map((item) => item.url));
const newPrograms = programAdditions.filter((item) => !programUrls.has(item.url));
const programsTemporary = `${programsFile}.tmp`;
await writeFile(programsTemporary, JSON.stringify([...programs, ...newPrograms], null, 2) + "\n", "utf8");
await rename(programsTemporary, programsFile);
console.log(JSON.stringify({ removedLowQualityOrganizations: listings.length - retained.length, removedLowQualityPrograms: storedPrograms.length - programs.length, organizationsAdded: uniqueAdditions.length, programsAdded: newPrograms.length }, null, 2));
