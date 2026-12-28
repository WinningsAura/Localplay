/**
 * Drop-in fees that towns publish on their own fee pages, for booking lists that leave the fee out.
 * Only activities the page clearly covers get a fee; anything else keeps "See current fee".
 */
type Rate = { group: string; from: number; to: number; fee: number };
const rates = (child: number | null, youth: number, adult: number, senior: number): Rate[] => [
  ...(child === null ? [] : [{ group: "child", from: 0, to: 12, fee: child }]),
  { group: "youth", from: 13, to: 17, fee: youth }, { group: "adult", from: 18, to: 59, fee: adult }, { group: "senior", from: 60, to: 120, fee: senior },
];

// barrie.ca/Recreation-Fees.pdf, effective June 1, 2026.
const barrie = { fitness: rates(null, 6.2, 7.8, 6.45), gym: rates(2.4, 3.8, 5.1, 2.85), swimming: rates(4.3, 4.85, 5.95, 5.05), skating: rates(2.4, 3.8, 5.1, 2.85) };
// townofbwg.com, BWG Leisure Centre "Membership and Drop-in Rates".
const bradford = { fitness: rates(null, 10, 12, 10), skating: rates(3.75, 4, 4.75, 4) };

const fitnessActivities = new Set(["Fitness", "Yoga", "Pilates", "Dance"]);
const gymActivities = new Set(["Basketball", "Volleyball", "Badminton", "Pickleball"]);

function describe(list: Rate[], age: string) {
  const [low, high] = [...age.matchAll(/\d+/g)].map((match) => Number(match[0]));
  const from = /^Ages \d+(?:\+|–)/.test(age) ? low : 0;
  const to = /^Ages \d+–\d+$/.test(age) ? high : /^Ages \d+ and under$/.test(age) ? low : 120;
  const shown = list.filter((rate) => rate.to >= from && rate.from <= to);
  return shown.length ? `Drop-in: ${shown.map((rate) => `${rate.group} $${rate.fee.toFixed(2)}`).join(", ")}` : undefined;
}

export function publishedDropInFee({ municipality, title, activity, age }: { municipality: string; title: string; activity: string; age: string }) {
  if (/\bFREE\b|^Free /.test(title)) return "Free";
  if (/orientation|open house/i.test(title)) return undefined;
  if (municipality === "Barrie") {
    // Extra holiday sessions are often sponsored, and the sheet's fees may change before the next summer.
    if (/bonus|youth week|\bsummer\b|\bfall\b/i.test(title)) return undefined;
    if (/^55\+.*\bdrop.?in\b/i.test(title)) return "Seniors 55+ membership or $2.85 day pass";
    if (/^55\+|aqua ?fit|after school|preschool/i.test(title)) return undefined;
    if (/\b(?:open|lane|fitness) swim\b|aquafinnin/i.test(title)) return describe(barrie.swimming, age);
    if (/public skate|stick and puck/i.test(title)) return describe(barrie.skating, age);
    if (gymActivities.has(activity)) return describe(barrie.gym, age);
    return fitnessActivities.has(activity) ? describe(barrie.fitness, age) : undefined;
  }
  if (municipality === "Bradford West Gwillimbury") {
    if (/adult shinny/i.test(title)) return "Drop-in: $5.75";
    if (/shinny|stick & puck|aqua/i.test(title)) return undefined;
    // A parent pays the adult rate, so an "and under" age must not hide it.
    if (/\bskat(?:e|ing)\b/i.test(title)) return describe(bradford.skating, /parent/i.test(title) ? "" : age);
    return fitnessActivities.has(activity) ? describe(bradford.fitness, age) : undefined;
  }
  return undefined;
}

/** The booking list often says "all ages" for a class whose own name gives the ages, such as "Adult Skate (18+)". */
export function ageFromTitle(title: string) {
  const range = title.match(/(?:\(|\bages?\s*)(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\s*(?:yrs?|years?)?\b/i);
  if (range) return `Ages ${range[1]}–${range[2]}`;
  const over = title.match(/(?:^|[\s(])(\d{1,2})\s?\+/);
  if (over) return `Ages ${over[1]}+`;
  const under = title.match(/\b(\d{1,2})\s*(?:&|and)\s*under\b/i);
  return under ? `Ages ${under[1]} and under` : undefined;
}
