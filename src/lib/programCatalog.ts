import "server-only";

import activePrograms from "../../data/bwg-active-programs.json";
import simcoePrograms from "../../data/simcoe-programs.json";
import cityPrograms from "../../data/city-programs.json";
import listings from "../../data/listings.json";
import discoveredPrograms from "../../data/discovered-programs.json";
import { bwgMunicipalPrograms } from "../data/bwgMunicipalPrograms";
import { newmarketPrograms } from "../data/newmarketPrograms";
import type { Program } from "../components/ProgramComparison";
import { canonicalActivity, matchesActivity, matchesAgeGroup } from "./activityCategories";
import { distanceKm, recordCoordinates, type Coordinates } from "./geo";
import { isInPlace, withOfficialTown } from "./townNames";
import { programId } from "./watchlist";

const nearbyRadiusKm = 50;
const defaultPageSize = 20;
const maximumPageSize = 50;
type WeekDay = "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday" | "Sunday";
const dayTokens: Record<WeekDay, RegExp> = {
  Monday: /\b(?:mon|monday)\b/i,
  Tuesday: /\b(?:tue|tues|tuesday)\b/i,
  Wednesday: /\b(?:wed|wednesday)\b/i,
  Thursday: /\b(?:thu|thur|thurs|thursday)\b/i,
  Friday: /\b(?:fri|friday)\b/i,
  Saturday: /\b(?:sat|saturday)\b/i,
  Sunday: /\b(?:sun|sunday)\b/i,
};

type OrganizerListing = {
  ownerEmail?: string; name: string; programTitle?: string; activity: string;
  address: string; province: string; municipality: string; phone?: string;
  website: string; schedule?: string; age?: string; price?: string;
  availability?: string; updatedAt?: string;
};

const featuredPrograms: Program[] = [
  { tag: "BASKETBALL · OPEN", title: "U9 Rec — Fall 2026", org: "South Simcoe Basketball Club", place: "Fieldcrest Elementary School", time: "Tuesdays · 8 weeks", age: "Born 2018–2019", price: "$200", accent: "#f28c28", emoji: "🏀", url: "https://ssbasketball.ca/rec/", checked: "Date not provided", activity: "Basketball", province: "Ontario", municipality: "Bradford West Gwillimbury" },
  { tag: "BASKETBALL · OPEN", title: "U10 Rec — Fall/Winter", org: "South Simcoe Basketball Club", place: "Fred C. Cook Public School", time: "Thursdays · 16 weeks", age: "Born 2016–2017", price: "$400", accent: "#f28c28", emoji: "🏀", url: "https://ssbasketball.ca/rec/", checked: "Date not provided", activity: "Basketball", province: "Ontario", municipality: "Bradford West Gwillimbury" },
  { tag: "HOCKEY · OPEN", title: "U5 House League", org: "Bradford Bulldogs", place: "BWG arenas", time: "2026–27 season", age: "Born 2022–2023", price: "$475", accent: "#1842c9", emoji: "🏒", url: "https://southsimcoeminorhockey.ca/Categories/1228/Pages/8521/2026-27_Registration/", checked: "Date not provided", activity: "Hockey", province: "Ontario", municipality: "Bradford West Gwillimbury" },
  { tag: "HOCKEY · LIMITED", title: "U11 Local League", org: "Bradford Bulldogs", place: "BWG arenas", time: "2026–27 · limited availability", age: "Born 2016–2017", price: "$800", accent: "#1842c9", emoji: "🏒", url: "https://southsimcoeminorhockey.ca/Categories/1228/Pages/8521/2026-27_Registration/", checked: "Date not provided", activity: "Hockey", province: "Ontario", municipality: "Bradford West Gwillimbury" },
  { tag: "SWIMMING · OPEN", title: "Group Swim Lessons", org: "BWG Leisure Centre", place: "471 West Park Ave", time: "30 min · 6–10 lessons", age: "Multiple levels", price: "From $59.28", accent: "#0c9b82", emoji: "🏊", url: "https://www.townofbwg.com/recreation-culture/bwg-leisure-centre/swimming/swimming-lessons/", checked: "Date not provided", activity: "Swimming", province: "Ontario", municipality: "Bradford West Gwillimbury" },
  { tag: "BASEBALL · CLOSED", title: "T-Ball House League", org: "Bradford Minor Baseball", place: "Lions Park", time: "Mon–Thu · 6:30–7:30pm", age: "Born 2020–2021", price: "$230", accent: "#be533f", emoji: "⚾", url: "https://bradfordtigers.ca/Pages/3801/Online_Registration/", checked: "Date not provided", activity: "Baseball", province: "Ontario", municipality: "Bradford West Gwillimbury" },
];

function formatChecked(value?: string) {
  if (!value) return "Date not provided";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date not provided" : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(date);
}

/** Listings an organizer owns and gave a program title, shown as programs. */
export const organizerProgramsFrom = (items: OrganizerListing[]) => items
  .filter((listing) => listing.ownerEmail && listing.programTitle)
  .map<Program>((listing) => ({
    tag: `${listing.activity.toUpperCase()} · ${(listing.availability || "CHECK ORGANIZER").toUpperCase()}`,
    title: listing.programTitle!, org: listing.name, place: listing.address,
    time: listing.schedule || "Contact organizer", age: listing.age || "Contact organizer",
    price: listing.price || "Contact organizer", accent: "#1842c9", emoji: "📍",
    url: listing.website, checked: formatChecked(listing.updatedAt), activity: listing.activity,
    province: listing.province, municipality: listing.municipality, phone: listing.phone,
  }));
const organizerPrograms = organizerProgramsFrom(listings as OrganizerListing[]);

const catalog: readonly Program[] = Object.freeze([
  ...organizerPrograms,
  ...(discoveredPrograms as Program[]).filter((program) => program.municipality.toLowerCase() !== "newmarket"),
  ...newmarketPrograms,
  ...featuredPrograms,
  ...bwgMunicipalPrograms,
  ...(activePrograms as Program[]),
  ...(simcoePrograms as Program[]),
  ...(cityPrograms as Program[]),
].map(withOfficialTown));

export type CatalogAggregates = {
  programCount: number;
  listingCount: number;
  provinceCount: number;
  activityCounts: Record<string, number>;
  provinceCounts: Record<string, number>;
  ageCounts: Record<string, number>;
};

export function getCatalogAggregates(): CatalogAggregates {
  const activityCounts = catalog.reduce<Record<string, number>>((counts, program) => {
    const name = canonicalActivity(program.activity);
    counts[name] = (counts[name] || 0) + 1;
    return counts;
  }, {});
  const provinceCounts = (listings as OrganizerListing[]).reduce<Record<string, number>>((counts, listing) => {
    if (listing.province) counts[listing.province] = (counts[listing.province] || 0) + 1;
    return counts;
  }, {});
  return {
    programCount: catalog.length,
    listingCount: listings.length,
    provinceCount: Object.keys(provinceCounts).length,
    activityCounts,
    provinceCounts,
    ageCounts: {
      Children: catalog.filter((program) => matchesAgeGroup(program.age, "Children")).length,
      Youth: catalog.filter((program) => matchesAgeGroup(program.age, "Youth")).length,
      "Multiple ages": catalog.filter((program) => matchesAgeGroup(program.age, "Multiple ages")).length,
    },
  };
}

export type CatalogSearch = {
  activity?: string; location?: string; province?: string; age?: string; browse?: string;
  program?: string; resultActivity?: string; resultLocation?: string; organizer?: string;
  cost?: string; weekDay?: string; sessions?: string; free?: string;
  latitude?: number; longitude?: number; page?: number; pageSize?: number;
};

function numericPrice(price: string) {
  if (/\bfree\b/i.test(price)) return 0;
  const match = price.replace(/,/g, "").match(/\$\s*(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

function sessionCount(program: Program) {
  return program.sessionCount ?? (program.time.includes("|") ? program.time.split("|").length : null);
}

function locationKey(program: Program) {
  return `${program.municipality.trim().toLowerCase()}|${program.province.trim().toLowerCase()}`;
}

function compactProgram(program: Program): Program {
  const result: Program = {
    tag: program.tag, title: program.title, org: program.org, place: program.place,
    time: program.time, age: program.age, price: program.price, accent: program.accent,
    emoji: program.emoji, url: program.url, checked: program.checked, activity: program.activity,
    province: program.province, municipality: program.municipality,
  };
  for (const key of ["community", "phone", "email", "latitude", "longitude", "distanceKm", "exactLocationMatch", "sessionCount"] as const) {
    if (program[key] !== undefined) Object.assign(result, { [key]: program[key] });
  }
  return result;
}

export function searchCatalog(query: CatalogSearch) {
  const location = (query.location || "").trim().toLowerCase();
  const point: Coordinates | null = Number.isFinite(query.latitude) && Number.isFinite(query.longitude)
    ? { latitude: query.latitude!, longitude: query.longitude! }
    : null;
  const base = catalog.map((program) => {
    if (!matchesActivity(program.activity, query.activity || "", `${program.activity} ${program.title} ${program.org}`)) return null;
    if (query.province && program.province.toLowerCase() !== query.province.toLowerCase()) return null;
    if (query.age && !matchesAgeGroup(program.age, query.age)) return null;
    if (query.browse === "listings") return null;
    if (query.program && programId(program) !== query.program) return null;
    if (!location) {
      const coordinates = recordCoordinates(program);
      return point && coordinates ? { ...program, distanceKm: distanceKm(point, coordinates) } : program;
    }
    if (isInPlace(program, location)) return { ...program, exactLocationMatch: true };
    const coordinates = recordCoordinates(program);
    if (!point || !coordinates) return null;
    const distance = distanceKm(point, coordinates);
    return distance <= nearbyRadiusKm ? { ...program, distanceKm: distance } : null;
  }).filter((program): program is Program => Boolean(program)).sort((left, right) => {
    if (left.exactLocationMatch !== right.exactLocationMatch) return left.exactLocationMatch ? -1 : 1;
    return (left.distanceKm ?? Number.POSITIVE_INFINITY) - (right.distanceKm ?? Number.POSITIVE_INFINITY);
  });

  const activities = [...new Set(base.map((program) => canonicalActivity(program.activity)))].sort((a, b) => a.localeCompare(b, "en-CA"));
  const organizers = [...new Set(base.map((program) => program.org.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "en-CA"));
  const locations = [...new Map(base.filter((program) => program.municipality.trim()).map((program) => [locationKey(program), { key: locationKey(program), label: [program.municipality.trim(), program.province.trim()].filter(Boolean).join(", ") }])).values()].sort((a, b) => a.label.localeCompare(b.label, "en-CA"));
  const prices = base.map((program) => numericPrice(program.price)).filter((price): price is number => price !== null);
  const filtered = base.filter((program) => {
    if (query.resultActivity && canonicalActivity(program.activity) !== query.resultActivity) return false;
    if (query.resultLocation && locationKey(program) !== query.resultLocation) return false;
    if (query.organizer && program.org !== query.organizer) return false;
    const price = numericPrice(program.price);
    if (query.free === "1" && price !== 0) return false;
    if (query.cost && (price === null || price > Number(query.cost))) return false;
    if (query.weekDay && dayTokens[query.weekDay as keyof typeof dayTokens] && !dayTokens[query.weekDay as keyof typeof dayTokens].test(program.time)) return false;
    const count = sessionCount(program);
    if (query.sessions === "1" && count !== 1) return false;
    if (query.sessions === "2" && count !== 2) return false;
    if (query.sessions === "3+" && (count === null || count < 3)) return false;
    if (query.sessions === "not-listed" && count !== null) return false;
    return true;
  });
  const pageSize = Math.min(maximumPageSize, Math.max(1, Math.floor(query.pageSize || defaultPageSize)));
  const page = Math.max(1, Math.floor(query.page || 1));
  const start = (page - 1) * pageSize;
  return {
    items: filtered.slice(start, start + pageSize).map(compactProgram),
    total: filtered.length,
    unfilteredTotal: base.length,
    page,
    pageSize,
    hasMore: start + pageSize < filtered.length,
    exactLocationMatch: !location || base.some((program) => program.exactLocationMatch),
    organizerCount: new Set(filtered.map((program) => program.org)).size,
    facets: { activities, organizers, locations, minimumCost: prices.length ? Math.floor(Math.min(...prices)) : 0, maximumCost: prices.length ? Math.ceil(Math.max(...prices)) : 0 },
  };
}

export const publishedPrograms = () => catalog;

export function getProgramById(id: string) {
  return catalog.find((program) => programId(program) === id);
}
