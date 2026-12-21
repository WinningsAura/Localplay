import { randomUUID } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const listingFile = path.join(process.cwd(), "data", "listings.json");
const programFile = path.join(process.cwd(), "data", "discovered-programs.json");
const listings = JSON.parse(await readFile(listingFile, "utf8"));
const programs = JSON.parse(await readFile(programFile, "utf8"));
const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());

for (const item of listings) if (String(item.municipality).toLowerCase() === "hamilton") {
  item.municipality = "Hamilton"; item.province = "Ontario";
  if (item.name === "City of Hamilton") { item.activity = "Swimming, fitness, sports, camps and drop-in recreation"; item.website = "https://www.hamilton.ca/things-do/recreation"; }
}
for (const item of programs) if (String(item.municipality).toLowerCase() === "hamilton") {
  item.municipality = "Hamilton"; item.province = "Ontario"; if (item.place === "hamilton") item.place = "Hamilton";
}

const organization = (name, activity, address, postalCode, phone, website) => ({
  id: randomUUID(), sourceSubmissionId: "hamilton-verified-backfill", icon: "📍", name, activity,
  address, province: "Ontario", municipality: "Hamilton", postalCode, phone, website,
  source: "Official provider website — verify current details with provider",
});
const organizationAdditions = [
  organization("Hamilton Gymnastic Academy", "Recreational and competitive gymnastics, camps and parties", "1330 Sandhill Drive, Ancaster", "L9G 4V5", "(905) 648-3308", "https://www.hamiltongymnastics.ca/"),
  organization("Manjak's Gymnastics", "Recreational gymnastics and camps", "30 Harlowe Road", "L8W 3R6", "(905) 385-5981", "https://manjaks.uplifterinc.com/"),
  organization("Bricks 4 Kidz Hamilton", "STEM, engineering, coding, robotics, camps and workshops", "Hamilton", "", "(289) 426-3066", "https://bricks4kidz.ca/ontario-hamilton/"),
  organization("Impulse Performance Arts", "Children's dance", "Hamilton", "", "", "https://www.impulseperformancearts.com/"),
  organization("Passion To Fitness", "Gymnastics, tumbling, ninja and camps", "600 Upper Wellington Street", "L9A 3P9", "", "https://passiontofitness.com/"),
  organization("SportHamilton", "Community sport clubs and organizations", "PO Box 57060, Jackson Station, 2 King Street West", "L8P 4W9", "", "https://www.sporthamilton.com/sport-clubs"),
];
const listingKeys = new Set(listings.map((item) => `${String(item.name).toLowerCase()}|${String(item.municipality).toLowerCase()}`));
const newOrganizations = organizationAdditions.filter((item) => !listingKeys.has(`${item.name.toLowerCase()}|hamilton`));

const program = (title, org, activity, age, time, price, url, emoji = "🎯") => ({
  discoveryId: randomUUID(), tag: `${activity.toUpperCase()} · CHECK AVAILABILITY`, title, org, place: "Hamilton",
  time, age, price, accent: "#e6edff", emoji, url, checked, activity, province: "Ontario", municipality: "Hamilton",
  source: "Official provider website — verify current details with provider",
});
const programAdditions = [
  program("Recreational gymnastics", "Hamilton Gymnastic Academy", "Gymnastics", "Children", "See current recreational schedule", "See current fee", "https://www.hamiltongymnastics.ca/", "🤸"),
  program("Competitive gymnastics", "Hamilton Gymnastic Academy", "Gymnastics", "Children and youth", "Assessment and team schedule through provider", "See current fee", "https://www.hamiltongymnastics.ca/", "🤸"),
  program("Summer and March Break gymnastics camps", "Hamilton Gymnastic Academy", "Camps", "Children", "Seasonal camps", "See current fee", "https://www.hamiltongymnastics.ca/", "🏕️"),
  program("Recreational gymnastics term", "Manjak's Gymnastics", "Gymnastics", "Multiple ability levels", "Sep 2026–Jun 2027", "See current fee", "https://manjaks.uplifterinc.com/", "🤸"),
  program("Summer gymnastics camps", "Manjak's Gymnastics", "Camps", "Children", "Weekly summer registration", "See current fee", "https://manjaks.uplifterinc.com/", "🏕️"),
  program("Coding and robotics programs", "Bricks 4 Kidz Hamilton", "Coding", "Children and youth", "See provider for upcoming sessions", "See current fee", "https://bricks4kidz.ca/ontario-hamilton/", "🤖"),
  program("STEM camps and workshops", "Bricks 4 Kidz Hamilton", "Educational", "Children and youth", "Seasonal and after-school options", "See current fee", "https://bricks4kidz.ca/ontario-hamilton/", "🧱"),
  program("Children's dance programs", "Impulse Performance Arts", "Dance", "Children", "2026–2027 season registration open", "See current fee", "https://www.impulseperformancearts.com/", "💃"),
  program("Gymnastics and tumbling", "Passion To Fitness", "Gymnastics", "Children and youth", "See current schedule", "See current fee", "https://passiontofitness.com/", "🤸"),
  program("Ninja programs", "Passion To Fitness", "Ninja", "Children and youth", "See current schedule", "See current fee", "https://passiontofitness.com/", "🥷"),
  program("Drop-in badminton", "City of Hamilton", "Badminton", "Youth, adults and 55+ options", "See program finder for dates and facilities", "Drop-in fee or recreation pass", "https://www.hamilton.ca/things-do/recreation/programs/drop-programs", "🏸"),
  program("Drop-in pickleball", "City of Hamilton", "Pickleball", "Youth and adults", "See program finder for dates and facilities", "Drop-in fee or recreation pass", "https://www.hamilton.ca/things-do/recreation/programs/drop-programs", "🏓"),
  program("Drop-in basketball, soccer and volleyball", "City of Hamilton", "Sports", "Youth and adults", "See program finder for dates and facilities", "Drop-in fee or recreation pass", "https://www.hamilton.ca/things-do/recreation/programs/drop-programs", "🏀"),
  program("Swimming lessons, sports and fitness programs", "City of Hamilton", "Recreation", "All ages and abilities", "Seasonal registration", "See current fee", "https://www.hamilton.ca/things-do/recreation", "🏊"),
];
const programKeys = new Set(programs.map((item) => `${item.url}|${String(item.title).trim().toLowerCase()}`));
const newPrograms = programAdditions.filter((item) => !programKeys.has(`${item.url}|${item.title.trim().toLowerCase()}`));
const listingTemporary = `${listingFile}.tmp`; const programTemporary = `${programFile}.tmp`;
await writeFile(listingTemporary, JSON.stringify([...listings, ...newOrganizations], null, 2) + "\n", "utf8"); await rename(listingTemporary, listingFile);
await writeFile(programTemporary, JSON.stringify([...programs, ...newPrograms], null, 2) + "\n", "utf8"); await rename(programTemporary, programFile);
console.log(JSON.stringify({ organizationsAdded: newOrganizations.length, programsAdded: newPrograms.length }, null, 2));
