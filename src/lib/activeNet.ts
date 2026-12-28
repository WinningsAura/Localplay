import { activityFromTitle } from "./oshawaCatalogue";

type Centre = { name: string; address1?: string | null; latitude?: number; longitude?: number };
export type ActiveNetActivity = {
  id: string;
  item: { name: string; ages: string; days_of_week: string; time_range: string; date_range_start: string; date_range_end: string };
  detail: { space_status?: string; category?: string | null; sub_category?: string | null; other_info?: { sessions?: number }; centers?: Centre[] };
  price: { free?: boolean; estimate_price?: string; prices?: { details: { price: string; description: string }[] }[] };
};

const days: Record<string, string> = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };
const longDate = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });

function age(value: string) {
  const range = value.replace(/&#189;/g, "½").match(/^At least (\d+½?) but less than (\d+)(y \d+m.*)?$/i);
  if (range) {
    // "Less than 13" and "less than 12y 11m 4w" both mean the oldest child is 12.
    const oldest = Number(range[2]) - (range[3] ? 0 : 1);
    if (oldest >= 98) return `Ages ${range[1]}+`;
    return oldest > parseInt(range[1], 10) ? `Ages ${range[1]}–${oldest}` : `Age ${range[1]}`;
  }
  const open = value.match(/^(\d+) and up$/i);
  return open ? `Ages ${open[1]}+` : "See source for age details";
}

function availability(status = "") {
  if (/full|wait/i.test(status)) return "Waitlist / full";
  if (/closed/i.test(status)) return "Closed";
  const openings = status.match(/(\d+) openings? remaining/i)?.[1];
  return openings === undefined ? "Check availability" : Number(openings) === 0 ? "Waitlist / full" : `${openings} ${openings === "1" ? "space" : "spaces"}`;
}

function cost(price: ActiveNetActivity["price"]) {
  const estimate = price.estimate_price?.trim() || "";
  // The first fee that isn't a discount is what a local resident pays.
  const fee = price.prices?.flatMap((group) => group.details).find((line) => /^\$\d/.test(line.price) && !/non-?resident|discount/i.test(line.description));
  if (fee) return Number(fee.price.replace(/[$,]/g, "")) === 0 ? "Free" : `${fee.price}${/resident/i.test(fee.description) ? " for residents" : ""}`;
  if (/^\$\d/.test(estimate)) return estimate;
  // Some sites flag a program as free while the fee itself says "Contact for more details".
  return price.free && /^(?:free)?$/i.test(estimate) ? "Free" : "See current fee";
}

/** Turns an ActiveNet activity into a LocalPlay program using only what the booking site states. */
export function programFromActivity(entry: ActiveNetActivity, where: { site: string; org: string; municipality: string; province: string; community?: string }) {
  const { item, detail, price } = entry;
  const centre = detail.centers?.[0];
  const dayNames = item.days_of_week.split(/[,\s]+/).filter(Boolean).map((day) => days[day] || day).join(", ");
  const hours = item.time_range.replace(/\bNoon\b/i, "12:00 PM").replace(/\s*-\s*/, "–");
  const dates = [item.date_range_start && `Starts ${longDate(item.date_range_start)}`, item.date_range_end && item.date_range_end !== item.date_range_start && `ends ${longDate(item.date_range_end)}`];
  const sessions = detail.other_info?.sessions;
  const byTitle = activityFromTitle(item.name);
  const titleActivity = byTitle.activity === "Recreation" ? activityFromTitle(`${detail.sub_category || ""} ${detail.category || ""}`) : byTitle;
  return {
    title: item.name.trim(), org: where.org, province: where.province, municipality: where.municipality, ...(where.community ? { community: where.community } : {}),
    url: `https://anc.ca.apm.activecommunities.com/${where.site}/activity/search/detail/${entry.id}`,
    ...titleActivity,
    place: [centre?.name, centre?.address1, where.community && `Village of ${where.community}`].filter(Boolean).join(", "),
    time: [dayNames, hours, ...dates].filter(Boolean).join(" · ") || "See source for current schedule",
    age: age(item.ages.trim()),
    price: cost(price),
    availability: availability(detail.space_status),
    source: "Official ActiveNet catalogue",
    ...(sessions ? { sessionCount: sessions } : {}),
    ...(centre?.latitude && centre.longitude ? { latitude: centre.latitude, longitude: centre.longitude } : {}),
  };
}

/** Lists a class once when the town books each of its time slots separately. */
export function groupActivities(entries: ActiveNetActivity[], where: Parameters<typeof programFromActivity>[1]) {
  const groups = new Map<string, { entry: ActiveNetActivity; program: ReturnType<typeof programFromActivity> }[]>();
  for (const original of entries) {
    // Innisfil numbers its slots: "1. Drop-In Pickleball", "2. Drop-In Pickleball".
    const entry = { ...original, item: { ...original.item, name: original.item.name.replace(/^\d+\.\s+/, "").replace(/\s+/g, " ") } };
    const program = programFromActivity(entry, where);
    const key = [program.title, program.place, program.age, program.price].join("|").toLowerCase();
    groups.set(key, [...(groups.get(key) || []), { entry, program }]);
  }
  return [...groups.values()].map((group) => {
    const { program } = group[0];
    if (group.length === 1) return program;
    const slots = [...new Set(group.map((item) => item.program.time.split(" · Starts ")[0]))];
    const starts = group.map(({ entry }) => entry.item.date_range_start).filter(Boolean).sort();
    const ends = group.map(({ entry }) => entry.item.date_range_end).filter(Boolean).sort();
    const dates = starts.length && ends.length ? ` · Dates from ${longDate(starts[0])} to ${longDate(ends[ends.length - 1])}` : "";
    const states = new Set(group.map((item) => item.program.availability));
    const open = group.some((item) => /space/.test(item.program.availability));
    return {
      ...program,
      url: `https://anc.ca.apm.activecommunities.com/${where.site}/activity/search?onlineSiteId=0&activity_select_param=2&activity_keyword=${encodeURIComponent(program.title)}&viewMode=list`,
      time: `${slots.join(" | ")}${dates}`,
      availability: states.size === 1 && !open ? program.availability : open ? "Open" : "Check availability",
      sessionCount: slots.length,
    };
  });
}
