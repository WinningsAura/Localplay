import assert from "node:assert/strict";
import test from "node:test";
import { programFromActivity, type ActiveNetActivity } from "./activeNet";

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
