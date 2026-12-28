import assert from "node:assert/strict";
import test from "node:test";
import { groupActivities, programFromActivity, type ActiveNetActivity } from "./activeNet";

const where = { site: "ottawa", org: "City of Ottawa", municipality: "Ottawa", province: "Ontario", community: "Richmond" };
const entry: ActiveNetActivity = {
  id: "182044",
  item: { name: "Gymnastics – Rhythmic – Child", ages: "At least 6 but less than 13", days_of_week: "Sun", time_range: "11:15 AM - Noon", date_range_start: "2027-01-10", date_range_end: "2027-03-07" },
  detail: { space_status: "3 openings remaining", other_info: { sessions: 8 }, centers: [{ name: "Richmond Memorial Community Centre", address1: "6095 Perth Street", latitude: 45.1954, longitude: -75.8376 }] },
  price: { free: false, prices: [{ details: [{ price: "$88.34", description: "Non-resident" }, { price: "10.00%", description: "Discount for 65 or more years old (Resident)" }, { price: "$70.67", description: "Resident" }] }] },
};

test("turns an ActiveNet activity into a program", () => {
  const program = programFromActivity(entry, where);
  assert.equal(program.activity, "Gymnastics");
  assert.equal(program.age, "Ages 6–12");
  assert.equal(program.price, "$70.67 for residents");
  assert.equal(program.time, "Sunday · 11:15 AM–12:00 PM · Starts January 10, 2027 · ends March 7, 2027");
  assert.equal(program.place, "Richmond Memorial Community Centre, 6095 Perth Street, Village of Richmond");
  assert.equal(program.availability, "3 spaces");
  assert.equal(program.sessionCount, 8);
});

test("handles open ages, one-year ranges and full classes", () => {
  const change = (item: Partial<ActiveNetActivity["item"]>, space_status = "Full") => programFromActivity({ ...entry, item: { ...entry.item, ...item }, detail: { ...entry.detail, space_status } }, where);
  assert.equal(change({ ages: "50 and up" }).age, "Ages 50+");
  assert.equal(change({ ages: "At least 4 but less than 5" }).age, "Age 4");
  assert.equal(change({}).availability, "Waitlist / full");
  assert.equal(change({}, "1 opening remaining").availability, "1 space");
});

test("does not invent missing details", () => {
  const program = programFromActivity({ ...entry, item: { ...entry.item, ages: "" }, detail: {}, price: {} }, where);
  assert.deepEqual([program.age, program.price, program.availability], ["See source for age details", "See current fee", "Check availability"]);
});

test("reads ages written with months, and open-ended ranges", () => {
  const ageOf = (ages: string) => programFromActivity({ ...entry, item: { ...entry.item, ages } }, where).age;
  assert.equal(ageOf("At least 8 but less than 12y 11m 4w"), "Ages 8–12");
  assert.equal(ageOf("At least 1&#189; but less than 3y 11m 4w"), "Ages 1½–3");
  assert.equal(ageOf("At least 13 but less than 99y 11m "), "Ages 13+");
  assert.equal(ageOf("At least 18 but less than 100"), "Ages 18+");
  assert.equal(ageOf("Any"), "All ages");
  assert.equal(ageOf("Less than 120"), "All ages");
  assert.equal(ageOf("Less than 5y 11m 4w"), "Ages 5 and under");
  assert.equal(ageOf("Grades: 9th - 12th"), "Grades 9–12");
});

test("shows a drop-in's range of fees for residents", () => {
  const price = { prices: [{ details: [{ price: "$12.60", description: "Adult Non-Resident" }, { price: "$8.40", description: "Adult Resident" }, { price: "$7.09", description: "Senior Resident" }] }] };
  assert.equal(programFromActivity({ ...entry, price }, where).price, "From $7.09 for residents ($7.09–$8.40)");
});

test("shortens a long timetable but still names every day", () => {
  const slot = (id: number, days_of_week: string) => ({ ...entry, id: String(id), item: { ...entry.item, days_of_week, time_range: `${id}:00 PM - ${id}:30 PM` } });
  const [program] = groupActivities([1, 2, 3, 4, 5, 6, 7, 8].map((id) => slot(id, id === 8 ? "Sat" : "Mon")), where);
  assert.match(program.time, /Monday · 6:00 PM–6:30 PM \| \+2 more times, including Saturday · Dates from/);
  assert.equal(program.sessionCount, 8);
});

test("reads fees from the description only when they are labelled", () => {
  const priceOf = (catalog_description: string) => programFromActivity({ ...entry, price: {}, detail: { ...entry.detail, catalog_description } }, where).price;
  assert.equal(priceOf("<p>Drop-in fees listed below.</p><p>Adult (18-59) - $4.75</p><p>Senior (60+) - $4.00</p>"), "From $4.00 ($4.00–$4.75)");
  assert.equal(priceOf("Fees: Child (0-12) - $3.75"), "$3.75");
  assert.equal(priceOf("Drop‑In Fees (No change for 2026) Child (4–12): $4.25 Adult (18–59): $5.50"), "From $4.25 ($4.25–$5.50)");
  assert.equal(priceOf("Cost for lunch only is $7 pp."), "See current fee");
});

test("uses the category and room when the title and building do not say", () => {
  const item = { ...entry.item, name: "Preschool 2", location: { label: "Leisure Pool" } };
  const program = programFromActivity({ ...entry, item, detail: { category: "Aquatics", sub_category: "Preschool" } }, { ...where, community: undefined });
  assert.deepEqual([program.activity, program.place], ["Swimming", "Leisure Pool"]);
});

test("shows Free only when the fee does not say otherwise", () => {
  const priceOf = (price: ActiveNetActivity["price"]) => programFromActivity({ ...entry, price }, where).price;
  assert.equal(priceOf({ free: true, estimate_price: "Free", prices: [] }), "Free");
  assert.equal(priceOf({ free: true, estimate_price: "Contact for more details!", prices: [] }), "See current fee");
  assert.equal(priceOf({ free: false, estimate_price: "$3.00", prices: [] }), "$3.00");
});

test("lists a class once when its time slots are booked separately", () => {
  const second = { ...entry, id: "2", item: { ...entry.item, name: "2. Gymnastics – Rhythmic – Child", days_of_week: "Mon", date_range_end: "2027-03-08" }, detail: { ...entry.detail, space_status: "Full" } };
  const other = { ...entry, id: "3", item: { ...entry.item, ages: "18 and up" } };
  const town = { site: "activeinnisfil", org: "Town of Innisfil", municipality: "Innisfil", province: "Ontario" };
  const [grouped, single] = groupActivities([entry, second, other], town);
  assert.equal(grouped.time, "Monday, Sunday · 11:15 AM–12:00 PM · Dates from January 10, 2027 to March 8, 2027");
  assert.equal(grouped.availability, "Open");
  assert.equal(grouped.sessionCount, 2);
  assert.equal(grouped.place, "Richmond Memorial Community Centre, 6095 Perth Street");
  assert.equal(single.age, "Ages 18+");
});
