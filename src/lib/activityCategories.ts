const aliases: Record<string, string> = {
  coding: "Coding and Robotics",
  robotics: "Coding and Robotics",
  "coding and robotics": "Coding and Robotics",
  karate: "Karate",
  "martial arts": "Martial Arts",
  music: "Music",
  "music lessons": "Music",
  recreation: "Recreation",
  "registered recreation": "Recreation",
  soccer: "Soccer",
  "youth soccer": "Soccer",
  volleyball: "Volleyball",
  "youth volleyball": "Volleyball",
  basketball: "Basketball",
  baseball: "Baseball",
  hockey: "Hockey",
  swimming: "Swimming",
  gymnastics: "Gymnastics",
  fitness: "Fitness",
  dance: "Dance",
  camps: "Camps",
};

const umbrellaCategories: Record<string, string[]> = {
  "martial arts": ["martial arts", "karate", "taekwondo", "judo", "jiu jitsu", "kickboxing"],
  fitness: ["fitness", "yoga", "pilates", "crossfit", "strength", "zumba", "gym"],
  "team sports": ["soccer", "basketball", "hockey", "baseball", "softball", "volleyball", "football", "rugby", "lacrosse", "cricket"],
  "more activities": ["dance", "camp", "recreation", "music", "art", "skating", "coding", "robotics", "theatre", "chess", "cycling", "climbing"],
};

function key(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-CA");
}

export function canonicalActivity(value: string) {
  const cleaned = value.trim().replace(/\s+/g, " ");
  return aliases[key(cleaned)] || cleaned;
}

export function matchesActivity(activity: string, query: string, searchableText = "") {
  if (!query.trim()) return true;
  const activityKey = key(canonicalActivity(activity));
  const queryKey = key(canonicalActivity(query));
  if (activityKey === queryKey) return true;
  const searchable = `${activity} ${searchableText}`.toLocaleLowerCase("en-CA");
  const members = umbrellaCategories[key(query)];
  if (members?.some((member) => activityKey === key(canonicalActivity(member)) || searchable.includes(member))) return true;
  return searchable.includes(query.trim().toLocaleLowerCase("en-CA"));
}

function ageRange(value: string, referenceYear: number): [number, number] | null {
  const normalized = value.toLocaleLowerCase("en-CA").replace(/[–—]/g, "-");
  const birthYears = [...normalized.matchAll(/\b(?:born\s*)?(20\d{2})\b/g)].map((match) => Number(match[1]));
  if (birthYears.length) return [referenceYear - Math.max(...birthYears), referenceYear - Math.min(...birthYears)];
  const ages = normalized.match(/\bages?\s*(\d{1,2})(?:\s*(?:-|to)\s*(\d{1,2}))?\s*(\+)?/);
  if (ages) return [Number(ages[1]), ages[3] ? Number.POSITIVE_INFINITY : Number(ages[2] || ages[1])];
  const under = normalized.match(/\bu\s*-?\s*(\d{1,2})\b/);
  if (under) return [0, Math.max(0, Number(under[1]) - 1)];
  return null;
}

export function matchesAgeGroup(value: string, group: string, referenceYear = new Date().getFullYear()) {
  if (!group.trim()) return true;
  const normalized = value.toLocaleLowerCase("en-CA");
  if (group === "Multiple ages") return /\b(?:all ages|multiple|mixed ages|family|various ages)\b/i.test(value);
  const range = ageRange(value, referenceYear);
  if (group === "Children") {
    if (/\b(?:child|children|kid|junior)\b/.test(normalized)) return true;
    return Boolean(range && range[0] <= 10 && range[1] >= 0);
  }
  if (group === "Youth") {
    if (/\b(?:youth|teen)\b/.test(normalized)) return true;
    return Boolean(range && range[0] <= 18 && range[1] >= 11);
  }
  return normalized.includes(group.toLocaleLowerCase("en-CA"));
}
