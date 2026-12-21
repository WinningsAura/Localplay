import { randomUUID } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const listingFile = path.join(process.cwd(), "data", "listings.json");
const programFile = path.join(process.cwd(), "data", "discovered-programs.json");
const listings = JSON.parse(await readFile(listingFile, "utf8"));
const programs = JSON.parse(await readFile(programFile, "utf8"));
const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());

for (const item of listings) {
  if (String(item.municipality).toLowerCase() === "brossard") {
    item.municipality = "Brossard";
    item.province = "Quebec";
    if (item.name === "Ville de Brossard") {
      item.activity = "Swimming, racquet sports, fitness, arts, music and recreation";
      item.website = "https://brossard.ca/en/topics/activities-and-registration/";
    }
  }
}
for (const item of programs) {
  if (String(item.municipality).toLowerCase() === "brossard") {
    item.municipality = "Brossard";
    item.province = "Quebec";
    item.place = item.place === "brossard" ? "Brossard" : item.place;
  }
}

const organization = (name, activity, address, postalCode, phone, website) => ({
  id: randomUUID(), sourceSubmissionId: "brossard-verified-backfill", icon: "📍", name, activity,
  address, province: "Quebec", municipality: "Brossard", postalCode, phone, website,
  source: "Official provider website — verify current details with provider",
});
const organizationAdditions = [
  organization("CantoBrossard", "Cantonese, robotics, programming, chess, arts and camps", "102-4 rue de la Place-du-Commerce", "J4W 3B3", "(579) 886-8923", "https://www.cantobrossard.ca/"),
  organization("Sani Sport Brossard", "Tennis, pickleball, gym, fitness and yoga", "7777 boul. Marie-Victorin", "J4W 1B3", "(450) 465-7220", "https://www.sani.ca/"),
  organization("INDB Brossard", "Multisport, badminton, pickleball and yoga", "Brossard", "", "", "https://lndbbrossard.com/activities/"),
  organization("Studios iNovation", "Dance", "Brossard", "", "", "https://instudios.dance/"),
  organization("Rose Bloc Brossard", "Climbing and yoga", "Brossard", "", "", "https://fqme.qc.ca/centre_escalade/rose-bloc-brossard/"),
  organization("L'Esprit Sportif", "Racquet sports and fitness", "8505 boulevard Taschereau", "J4Y 3B5", "", "https://lespritsportif.playbypoint.com/"),
];
const listingKeys = new Set(listings.map((item) => `${String(item.name).toLowerCase()}|${String(item.municipality).toLowerCase()}`));
const newOrganizations = organizationAdditions.filter((item) => !listingKeys.has(`${item.name.toLowerCase()}|brossard`));

const program = (title, org, activity, age, time, price, url, emoji = "🎯") => ({
  discoveryId: randomUUID(), tag: `${activity.toUpperCase()} · CHECK AVAILABILITY`, title, org,
  place: "Brossard", time, age, price, accent: "#e6edff", emoji, url, checked, activity,
  province: "Quebec", municipality: "Brossard", source: "Official provider website — verify current details with provider",
});
const programAdditions = [
  program("Robotics and RoboCode classes", "CantoBrossard", "Robotics", "Children and youth", "See provider for current session schedule", "See current fee", "https://www.cantobrossard.ca/fr/club-steam/robotic", "🤖"),
  program("Children's Cantonese classes", "CantoBrossard", "Educational", "Children", "Saturdays, Sep 19, 2026–Jun 5, 2027", "$595–$735 regular fee", "https://www.cantobrossard.ca/children-classes", "📚"),
  program("Cantonese immersion summer camp", "CantoBrossard", "Camps", "Children", "Weekly, Jul 6–Aug 28, 2026", "$280 per week", "https://www.cantobrossard.ca/summer-camp", "🏕️"),
  program("Tennis lessons", "Sani Sport Brossard", "Tennis", "Juniors and adults", "Private lessons and scheduled programs", "See lesson or court rates", "https://www.sani.ca/tennis/lecons-privees", "🎾"),
  program("Pickleball and racquet membership", "Sani Sport Brossard", "Pickleball", "Youth and adults", "Open during club hours", "See current membership fee", "https://www.sani.ca/abonnements/abonnements", "🏓"),
  program("Fitness and yoga classes", "Sani Sport Brossard", "Fitness", "Youth, adults and seniors", "See current class schedule", "$13 member / $16 non-member single class", "https://www.sani.ca/abonnements/abonnements", "🧘"),
  program("Children's multisport", "INDB Brossard", "Multisport", "Children", "See provider for current schedule", "See current fee", "https://lndbbrossard.com/activities/", "⚽"),
  program("Children's pickleball", "INDB Brossard", "Pickleball", "Children", "See provider for current schedule", "See current fee", "https://lndbbrossard.com/activities/", "🏓"),
  program("Chair yoga", "INDB Brossard", "Yoga", "Adults and seniors", "See provider for current schedule", "See current fee", "https://lndbbrossard.com/activities/", "🧘"),
  program("Dance classes", "Studios iNovation", "Dance", "See provider for age groups", "See provider for current schedule", "See current fee", "https://instudios.dance/", "💃"),
  program("Bouldering and climbing", "Rose Bloc Brossard", "Climbing", "See provider for age groups", "See provider for current schedule", "See current fee", "https://fqme.qc.ca/centre_escalade/rose-bloc-brossard/", "🧗"),
  program("Badminton and adult league", "Ville de Brossard", "Badminton", "Adults; open-play options available", "See municipal schedule", "See current fee", "https://brossard.ca/activites-sportives/badminton/", "🏸"),
  program("Swimming and aquatic fitness", "Ville de Brossard", "Swimming", "Preschool, children, teens and adults", "See municipal schedule", "See current fee", "https://brossard.ca/en/topics/activities-and-registration/", "🏊"),
  program("Dance, visual arts and music", "Ville de Brossard", "Arts", "Multiple age groups", "See municipal schedule", "See current fee", "https://brossard.ca/en/topics/artistic-and-cultural-activities/", "🎨"),
];
const programKeys = new Set(programs.map((item) => `${item.url}|${String(item.title).trim().toLowerCase()}`));
const newPrograms = programAdditions.filter((item) => !programKeys.has(`${item.url}|${item.title.trim().toLowerCase()}`));

const listingTemporary = `${listingFile}.tmp`;
const programTemporary = `${programFile}.tmp`;
await writeFile(listingTemporary, JSON.stringify([...listings, ...newOrganizations], null, 2) + "\n", "utf8");
await rename(listingTemporary, listingFile);
await writeFile(programTemporary, JSON.stringify([...programs, ...newPrograms], null, 2) + "\n", "utf8");
await rename(programTemporary, programFile);
console.log(JSON.stringify({ organizationsAdded: newOrganizations.length, programsAdded: newPrograms.length }, null, 2));
