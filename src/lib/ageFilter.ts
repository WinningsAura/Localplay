/** Choices in the results page's Age filter. A program can fit several of them. */
export const ageBands = [
  { value: "preschool", label: "Babies and preschool (0–4)" },
  { value: "children", label: "Children (5–12)" },
  { value: "teens", label: "Teens (13–17)" },
  { value: "adults", label: "Adults (18+)" },
  { value: "seniors", label: "Older adults only (50+)" },
  { value: "not-listed", label: "Age not listed" },
] as const;

const years: Record<string, [number, number]> = { preschool: [0, 4], children: [5, 12], teens: [13, 17] };

const people: [RegExp, [number, number]][] = [
  [/\b(?:preschool(?:ers?)?|toddlers?|bab(?:y|ies)|infants?)\b/, [0, 4]],
  [/\b(?:child|children|kids?|juniors?)\b/, [5, 12]],
  [/\b(?:youth|teens?)\b/, [13, 17]],
  [/(?<!older )\badults?\b/, [18, Infinity]],
  [/\b(?:seniors?|older adults?)\b/, [55, Infinity]],
];

/** The youngest and oldest age a program states, or null when it does not say. */
export function ageLimits(value: string, referenceYear = new Date().getFullYear()): [number, number] | null {
  const text = value.toLowerCase().replace(/[–—]/g, "-").replace(/½/g, ".5")
    // An adult who comes along does not make it an adult program.
    .replace(/,?\s*with (?:an |a )?(?:adult|parent|caregiver)s?\b/g, "").replace(/\bparents? and\b/g, "")
    // "2 y 6m" is 2.5 years and "18m" is 1.5 years.
    .replace(/(\d+)\s*y\s*(\d+)\s*m\b/g, (_, y, m) => (Number(y) + Number(m) / 12).toFixed(2))
    .replace(/\b(?:jk|sk|k|kindergarten)\b(?=\s*(?:-|to)\s*grade)/g, "grade 0").replace(/-\s*grade/g, "-")
    .replace(/(\d+)\s*m\b/g, "$1 months").replace(/(\d+)\s*y\b/g, "$1 years");
  if (/\b(?:all|various|mixed|multiple)\b.*\bages?\b|\bfamil(?:y|ies)\b/.test(text)) return [0, Infinity];
  const born = [...text.matchAll(/\b(20\d{2})\b/g)].map((match) => Number(match[1]));
  if (born.length) return [referenceYear - Math.max(...born), referenceYear - Math.min(...born)];
  const grades = text.match(/\bgrades?\s*(\d{1,2})(?:\s*(?:-|to)\s*(\d{1,2}))?/);
  if (grades) return [Number(grades[1]) + 5, Number(grades[2] || grades[1]) + 6];
  const teams = [...text.matchAll(/\bu\s*-?\s*(\d{1,2})\b/g)].map((match) => Number(match[1]));
  if (teams.length) return [teams.length > 1 ? Math.min(...teams) - 2 : 0, Math.max(...teams) - 1];
  const months = /^mo/;
  const range = text.match(/(\d+(?:\.\d+)?)\s*(months?|mos?|years?|yrs?)?\s*(?:-|to|through)\s*(?:(\d+(?:\.\d+)?)\s*(months?|mos?|years?|yrs?)?|adults?\b)/);
  if (range) {
    const last = months.test(range[4] || ""), first = months.test(range[2] || "") || (!range[2] && last);
    return [Number(range[1]) / (first ? 12 : 1), range[3] ? Number(range[3]) / (last ? 12 : 1) : Infinity];
  }
  const under = text.match(/\bunder\s+(\d{1,2})\b/);
  if (under) return [0, Number(under[1]) - 1];
  const upTo = text.match(/\bup to\s+(\d{1,2})\b|\b(\d{1,2})\s*(?:years?\s*)?(?:and|&)\s*(?:under|younger)\b/);
  if (upTo) return [0, Number(upTo[1] || upTo[2])];
  const named = people.filter(([words]) => words.test(text)).map(([, limits]) => limits);
  const single = text.match(/(\d+(?:\.\d+)?)\s*(months?|mos?|years?|yrs?)?\s*(\+|(?:and|&)\s*(?:up|over|older))?/);
  if (single) {
    const age = Number(single[1]) / (months.test(single[2] || "") ? 12 : 1);
    // "Youth, adults and 55+ options" starts with the youth, not at 55.
    if (single[3]) return [Math.min(age, ...named.map(([youngest]) => youngest)), Infinity];
    return [age, age];
  }
  if (!named.length) return null;
  return [Math.min(...named.map(([youngest]) => youngest)), Math.max(...named.map(([, oldest]) => oldest))];
}

export function matchesAgeBand(value: string, band: string) {
  if (!band) return true;
  const limits = ageLimits(value);
  if (band === "not-listed") return !limits;
  if (!limits) return false;
  const [youngest, oldest] = limits;
  // "Ages 3–19" is a children's program, so an adult program must accept people in their twenties.
  if (band === "adults") return oldest >= 20;
  if (band === "seniors") return youngest >= 50;
  const wanted = years[band];
  // Someone is 4 until they turn 5, so "24–59 months" and "Ages 4–5" both suit a 4-year-old.
  return Boolean(wanted) && youngest < wanted[1] + 1 && oldest >= wanted[0];
}
