import { randomUUID } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const listingFile = path.join(process.cwd(), "data", "listings.json");
const programFile = path.join(process.cwd(), "data", "discovered-programs.json");
const originalListings = JSON.parse(await readFile(listingFile, "utf8"));
const originalPrograms = JSON.parse(await readFile(programFile, "utf8"));
const badHost = (url) => /umanitoba\.ca/i.test(String(url));
const listings = originalListings.filter((item) => !badHost(item.website));
const programs = originalPrograms.filter((item) => !badHost(item.url));
const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());

const org = (name, activity, website, phone = "") => ({ id: randomUUID(), sourceSubmissionId: "aurora-verified-backfill", icon: "📍", name, activity, address: "Aurora", province: "Ontario", municipality: "Aurora", postalCode: "", phone, website, source: "Official organization or Town of Aurora sport directory — verify with provider" });
const source = "https://www.aurora.ca/recreation-arts-and-culture/sport/sport-organizations-serving-aurora/";
const additions = [
  org("Town of Aurora Recreation", "Registered recreation, fitness, arts and drop-in programs", "https://www.aurora.ca/recreation-arts-and-culture/recreation-and-fitness/recreation-programs/"),
  org("Aurora Community Tennis Club", "Tennis", "https://www.auroratennis.ca/", "(905) 727-3719"),
  org("Aurora Ducks Swimming Club", "Competitive and developmental swimming", "https://www.ducksswimming.ca/", "(905) 888-9994"),
  org("Aurora Football Club", "Youth soccer", "https://www.aysc.ca/", "(905) 727-0624"),
  org("Aurora Minor Hockey Association", "Minor hockey", "https://www.auroraminorhockey.com/", "(905) 727-1480"),
  org("Aurora Skating Club", "Learn-to-skate and figure skating", "https://www.auroraskatingclub.com/", "(905) 713-1442"),
  org("Aurora Family Martial Arts", "Martial arts", "https://www.aurorafamilymartialarts.com/", "(905) 713-1774"),
  org("Aurora Barbarians Rugby Club", "Rugby", "https://www.abrfc.ca/"),
  org("Aurora Lawn Bowling Club", "Lawn bowling", "https://www.auroralawnbowlingclub.ca/", "(905) 727-6784"),
  org("Storm Volleyball Club", "Youth volleyball", "https://www.stormvolleyball.ca/"),
  org("Core Training Gymnastics Centre", "Gymnastics, tumbling, trampoline and private lessons", "https://www.coretraininggymnastics.ca/", "(905) 884-4267"),
  org("Canadian Children's Theatre Co.", "Children's theatre", "https://www.canadianchildrenstheatre.com/"),
  org("Aurora Music Academy", "Music lessons, art and summer camps", "https://www.auroramusicacademy.ca/summer-camps"),
  org("Code Ninjas Aurora", "Coding, robotics and digital literacy", "https://www.codeninjas.com/locations/en-ca/on/aurora/"),
  org("Sport Aurora", "Community sports organization directory", "https://www.sportaurora.ca/", "(905) 726-4776"),
];
const keys = new Set(listings.map((item) => `${String(item.name).toLowerCase()}|${String(item.municipality).toLowerCase()}`));
const newOrganizations = additions.filter((item) => !keys.has(`${item.name.toLowerCase()}|aurora`));
const program = (title, organization, activity, url, age = "See provider for age groups") => ({ discoveryId: randomUUID(), tag: `${activity.toUpperCase()} · CHECK AVAILABILITY`, title, org: organization, place: "Aurora", time: "See provider for current schedule", age, price: "See current fee", accent: "#e6edff", emoji: "🎯", url, checked, activity, province: "Ontario", municipality: "Aurora", source: "Official organization or Town of Aurora sport directory — verify with provider" });
const programAdditions = additions.filter((item) => item.name !== "Sport Aurora").map((item) => program(item.activity, item.name, item.activity.split(",")[0], item.website));
programAdditions.push(program("Community sport organizations", "Sport Aurora", "Sports", source, "All ages"));
const programKeys = new Set(programs.map((item) => `${item.url}|${String(item.title).trim().toLowerCase()}`));
const newPrograms = programAdditions.filter((item) => !programKeys.has(`${item.url}|${item.title.trim().toLowerCase()}`));
const listingTemporary = `${listingFile}.tmp`; const programTemporary = `${programFile}.tmp`;
await writeFile(listingTemporary, JSON.stringify([...listings, ...newOrganizations], null, 2) + "\n", "utf8"); await rename(listingTemporary, listingFile);
await writeFile(programTemporary, JSON.stringify([...programs, ...newPrograms], null, 2) + "\n", "utf8"); await rename(programTemporary, programFile);
console.log(JSON.stringify({ falseOrganizationsRemoved: originalListings.length - listings.length, falseProgramsRemoved: originalPrograms.length - programs.length, organizationsAdded: newOrganizations.length, programsAdded: newPrograms.length }, null, 2));
