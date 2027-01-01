import { activityFromTitle } from "./oshawaCatalogue";

type Centre = { name: string; address1?: string | null; latitude?: number; longitude?: number };
export type ActiveNetActivity = {
  id: string;
  item: { name: string; ages: string; days_of_week: string; time_range: string; date_range_start: string; date_range_end: string; location?: { label?: string } };
  detail: { space_status?: string; category?: string | null; sub_category?: string | null; catalog_description?: string | null; other_info?: { sessions?: number }; centers?: Centre[] };
  price: { free?: boolean; estimate_price?: string; prices?: { details: { price: string; description: string }[] }[] };
};

const days: Record<string, string> = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };
const weekOrder = Object.values(days);
const longDate = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });

function age(value: string) {
  const range = value.replace(/&#189;/g, "½").match(/^At least (\d+½?) but less than (\d+)(y \d+m.*)?$/i);
  if (range) {
    // "Less than 13" and "less than 12y 11m 4w" both mean the oldest child is 12.
    const oldest = Number(range[2]) - (range[3] ? 0 : 1);
    if (oldest >= 98) return `Ages ${range[1]}+`;
    return oldest > parseInt(range[1], 10) ? `Ages ${range[1]}–${oldest}` : `Age ${range[1]}`;
  }
  if (/^any$/i.test(value)) return "All ages";
  const grades = value.match(/^Grades: (\d+)\w* - (\d+)\w*$/i);
  if (grades) return `Grades ${grades[1]}–${grades[2]}`;
  const under = value.match(/^Less than (\d+)(y \d+m.*)?$/i);
  if (under) return Number(under[1]) >= 98 ? "All ages" : under[2] ? `Ages ${under[1]} and under` : `Under ${under[1]}`;
  const open = value.match(/^(\d+) and up$/i);
  return open ? `Ages ${open[1]}+` : "See source for age details";
}

export function availability(status = "") {
  if (/full|wait/i.test(status)) return "Waitlist / full";
  if (/closed/i.test(status)) return "Closed";
  if (/unlimited/i.test(status)) return "Open";
  const openings = status.match(/(\d+) openings? remaining/i)?.[1];
  return openings === undefined ? "Check availability" : Number(openings) === 0 ? "Waitlist / full" : `${openings} ${openings === "1" ? "space" : "spaces"}`;
}

function priceRange(amounts: number[], who = "") {
  const low = Math.min(...amounts);
  const high = Math.max(...amounts);
  if (high === 0) return "Free";
  return low === high ? `$${low.toFixed(2)}${who}` : `From $${low.toFixed(2)}${who} ($${low.toFixed(2)}–$${high.toFixed(2)})`;
}

export function cost(price: ActiveNetActivity["price"], description = "") {
  const estimate = price.estimate_price?.trim() || "";
  // Drop-ins list a fee for each age group. Discounts and non-resident fees are left out.
  const fees = (price.prices || []).flatMap((group) => group.details).filter((line) => /^\$\d/.test(line.price) && !/non-?resident|discount/i.test(line.description));
  if (fees.length) return priceRange(fees.map((line) => Number(line.price.replace(/[$,]/g, ""))), fees.some((line) => /resident/i.test(line.description)) ? " for residents" : "");
  if (/^\$\d/.test(estimate)) return estimate;
  // Some sites flag a program as free while the fee itself says "Contact for more details".
  if (/^(?:free|no charge)$/i.test(estimate)) return "Free";
  // Bradford prints drop-in fees in the description. Other amounts there, such as lunch, are not the fee.
  const listed = description.replace(/<[^>]+>|&nbsp;/g, " ").split(/\bfees(?: listed below|:)|\bdrop.in fees\b/i).slice(1).join(" ").match(/\$\d+(?:\.\d{2})?/g);
  return listed ? priceRange(listed.map((amount) => Number(amount.slice(1)))) : "See current fee";
}

/** Towns name pool programs by level ("Preschool 2"), so the category says what they are. */
function activityFor(title: string, detail: ActiveNetActivity["detail"]) {
  const named = activityFromTitle(title);
  if (named.activity !== "Recreation") return named;
  const category = detail.category || "";
  if (/aquatic (?:leadership|certification)/i.test(category)) return activityFromTitle("lifeguard");
  if (/aquatics/i.test(category)) return activityFromTitle("swim");
  return activityFromTitle(`${category} ${detail.sub_category || ""}`);
}

/** Joins days that share the same hours: "Monday · 6–7 PM" and "Tuesday · 6–7 PM" become one. */
function mergeSlots(slots: string[]) {
  const byHours = new Map<string, Set<string>>();
  for (const slot of slots) {
    const [dayNames, ...hours] = slot.split(" · ");
    const key = hours.join(" · ");
    byHours.set(key, new Set([...(byHours.get(key) || []), ...dayNames.split(", ")]));
  }
  const startOf = (hours: string) => { const [, hour, minute, half] = hours.match(/^(\d+)(?::(\d+))? ?([AP]M)/i) || []; return hour ? (Number(hour) % 12) * 60 + Number(minute || 0) + (/p/i.test(half) ? 720 : 0) : 0; };
  // Booking sites list slots in a changing order, so they are put in week order here.
  return [...byHours]
    .map(([hours, names]) => ({ hours, days: [...names].sort((a, b) => weekOrder.indexOf(a) - weekOrder.indexOf(b)) }))
    .sort((a, b) => weekOrder.indexOf(a.days[0]) - weekOrder.indexOf(b.days[0]) || startOf(a.hours) - startOf(b.hours) || a.hours.localeCompare(b.hours))
    .map(({ hours, days: names }) => [names.join(", "), hours].filter(Boolean).join(" · "));
}

/** Keeps a long timetable readable, while still naming every day so the weekday filter finds it. */
function shortTimetable(times: string[]) {
  if (times.length <= 7) return times.join(" | ");
  const shown = times.slice(0, 6).join(" | ");
  const otherDays = weekOrder.filter((day) => !shown.includes(day) && times.some((time) => time.includes(day)));
  return `${shown} | +${times.length - 6} more times${otherDays.length ? `, including ${otherDays.join(", ")}` : ""}`;
}

/** Turns an ActiveNet activity into a LocalPlay program using only what the booking site states. */
export function programFromActivity(entry: ActiveNetActivity, where: { site: string; org: string; municipality: string; province: string; community?: string }) {
  const { item, detail, price } = entry;
  const centre = detail.centers?.[0];
  const room = item.location?.label?.trim();
  const dayNames = item.days_of_week.split(/[,\s]+/).filter(Boolean).map((day) => days[day] || day).join(", ");
  const hours = item.time_range.replace(/\bNoon\b/i, "12:00 PM").replace(/\s*-\s*/, "–");
  const dates = [item.date_range_start && `Starts ${longDate(item.date_range_start)}`, item.date_range_end && item.date_range_end !== item.date_range_start && `ends ${longDate(item.date_range_end)}`];
  const sessions = detail.other_info?.sessions;
  return {
    title: item.name.trim(), org: where.org, province: where.province, municipality: where.municipality, ...(where.community ? { community: where.community } : {}),
    url: `https://anc.ca.apm.activecommunities.com/${where.site}/activity/search/detail/${entry.id}`,
    ...activityFor(item.name, detail),
    place: [centre?.name || (room && !/^n\/a$/i.test(room) ? room : where.municipality), centre?.address1, where.community && `Village of ${where.community}`].filter(Boolean).join(", "),
    time: [dayNames, hours, ...dates].filter(Boolean).join(" · ") || "See source for current schedule",
    age: age(item.ages.trim()),
    // "FREE Leisure Swim" still carries the usual fee table, which would contradict its title.
    price: cost(price, /\bfree\b/i.test(item.name) ? "" : detail.catalog_description || ""),
    availability: availability(detail.space_status),
    source: "Official ActiveNet catalogue",
    ...(sessions ? { sessionCount: sessions } : {}),
    ...(centre?.latitude && centre.longitude ? { latitude: centre.latitude, longitude: centre.longitude } : {}),
  };
}

// Cancelled classes, and bookings that nobody joins as an activity.
const notAnActivity = /\bca[nm]cell?ed\b|\bbirthday part(?:y|ies)\b|\bvolunteer program\b|\breservation request\b|1:1 support|^assistant instructors$|\bbooths?\b|\bvendors?\b|\bstaff\b|\bmeal kits?\b|\bgift cards?\b|\blocker\b|\brentals?\b|\bpermits?\b|\bvolunteer application\b|\bsneak peek\b|\binclusion intake\b|\bintake request\b|\bholiday special\b/i;
export const isNotAnActivity = (title: string) => notAnActivity.test(title);

/** Lists a class once when the town books each of its time slots separately. */
export function groupActivities(entries: ActiveNetActivity[], where: Parameters<typeof programFromActivity>[1]) {
  const groups = new Map<string, { entry: ActiveNetActivity; program: ReturnType<typeof programFromActivity> }[]>();
  for (const original of entries) {
    // Bradford stars its drop-ins, and Innisfil numbers the slots: "1. Drop-In Pickleball".
    const name = original.item.name.trim().replace(/^(?:\*|\d+\.\s)\s*/, "").replace(/\s+/g, " ");
    const entry = { ...original, item: { ...original.item, name } };
    const program = programFromActivity(entry, where);
    const key = [program.title, program.place, program.age, program.price].join("|").toLowerCase();
    groups.set(key, [...(groups.get(key) || []), { entry, program }]);
  }
  return [...groups.values()].map((group) => {
    const { program } = group[0];
    if (group.length === 1) return program;
    const slots = [...new Set(group.map((item) => item.program.time.split(" · Starts ")[0]))];
    const starts = group.map(({ entry }) => entry.item.date_range_start).filter(Boolean).sort();
    const ends = group.map(({ entry }) => entry.item.date_range_end || entry.item.date_range_start).filter(Boolean).sort();
    const dates = starts.length && ends.length ? ` · Dates from ${longDate(starts[0])} to ${longDate(ends[ends.length - 1])}` : "";
    const states = new Set(group.map((item) => item.program.availability));
    const open = group.some((item) => /space|^open$/i.test(item.program.availability));
    return {
      ...program,
      url: `https://anc.ca.apm.activecommunities.com/${where.site}/activity/search?onlineSiteId=0&activity_select_param=2&activity_keyword=${encodeURIComponent(program.title)}&viewMode=list`,
      time: `${shortTimetable(mergeSlots(slots))}${dates}`,
      availability: open ? "Open" : states.size === 1 ? program.availability : "Check availability",
      sessionCount: slots.length,
    };
  });
}
