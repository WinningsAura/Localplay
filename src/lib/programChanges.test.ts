import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { activeNetSites, changeReport, compareTown, hasFinished, hasNews, otherTowns, reasonToHold, type ListedProgram } from "./programChanges";

const today = "2027-01-10";
const program = (extra: Partial<ListedProgram> = {}): ListedProgram => ({
  title: "Yoga", org: "City of Barrie", municipality: "Barrie", place: "East Bayfield", age: "Ages 18+", price: "$50.00", availability: "5 spaces",
  time: "Monday · 6:00 PM–7:00 PM · Starts January 4, 2027 · ends March 8, 2027", url: "https://example.test/activity/search/detail/1", ...extra,
});
const counts = (before: ListedProgram[], after: ListedProgram[]) => { const c = compareTown(before, after, today); return [c.added.length, c.changed.length, c.finished.length, c.removed.length, c.spaces]; };

test("an identical reading is not news", () => {
  assert.deepEqual(counts([program()], [program()]), [0, 0, 0, 0, 0]);
});

test("a new price is a change, not a removal and an addition", () => {
  const { changed } = compareTown([program()], [program({ price: "$55.00" })], today);
  assert.deepEqual(changed.map((change) => change.fields), [["price"]]);
  assert.deepEqual(counts([program()], [program({ price: "$55.00" })]), [0, 1, 0, 0, 0]);
});

test("a renamed class with the same booking number is matched", () => {
  assert.deepEqual(counts([program()], [program({ title: "Gentle yoga", time: "Tuesday · 6:00 PM–7:00 PM" })]), [0, 1, 0, 0, 0]);
});

test("different booking numbers of one class are matched by their times", () => {
  const late = { time: "Friday · 8:00 PM–9:00 PM", url: "https://example.test/activity/search/detail/2" };
  assert.deepEqual(counts([program(), program(late)], [program({ ...late, availability: "Waitlist / full" }), program()]), [0, 0, 0, 0, 1]);
});

test("a missing class is finished once its dates have passed, otherwise removed", () => {
  const over = program({ title: "Skating", url: "", time: "Monday · Starts January 4, 2027 · ends January 5, 2027" });
  assert.deepEqual(counts([program(), over], []), [0, 0, 1, 1, 0]);
  assert.equal(hasFinished({ time: "Monday · Timetable seen for January 4, 2027" }, today), false);
});

test("a timetable window or a start that has passed is not a change", () => {
  const seen = (dates: string) => program({ time: `Monday · 6:00 AM–7:00 AM · Timetable seen for ${dates}` });
  assert.deepEqual(counts([seen("January 4, 2027")], [seen("January 11, 2027 to January 18, 2027")]), [0, 0, 0, 0, 0]);
  const from = (date: string) => program({ time: `Monday · 6:00 PM · Dates from ${date} to March 8, 2027` });
  assert.deepEqual(counts([from("January 2, 2027")], [from("January 9, 2027")]), [0, 0, 0, 0, 0]);
  assert.deepEqual(counts([from("January 2, 2027")], [program({ time: "Monday · 6:00 PM · Starts January 11, 2027 · ends March 8, 2027" })]), [0, 0, 0, 0, 0]);
  assert.deepEqual(counts([program({ time: "Monday · 6:00 PM | Friday · 8:00 PM" })], [program({ time: "Friday · 8:00 PM | Monday · 6:00 PM" })]), [0, 0, 0, 0, 0]);
  assert.deepEqual(counts([from("January 11, 2027")], [from("January 18, 2027")]), [0, 1, 0, 0, 0]);
});

test("the far end of a year-round booking may move", () => {
  const until = (date: string) => program({ time: `Wednesday · 9:30 AM · Starts January 6, 2027 · ends ${date}` });
  assert.deepEqual(counts([until("December 29, 2027")], [until("January 5, 2028")]), [0, 0, 0, 0, 0]);
  assert.deepEqual(counts([until("March 3, 2027")], [until("March 10, 2027")]), [0, 1, 0, 0, 0]);
});

test("holds back a reading that lost many programs or prices", () => {
  const many = Array.from({ length: 20 }, (_, index) => program({ title: `Class ${index}`, url: "" }));
  const held = (after: ListedProgram[]) => reasonToHold(compareTown(many, after, today), many, after);
  assert.match(held([]), /no programs/);
  assert.match(held(many.slice(0, 10)), /10 of 20/);
  assert.match(held(many.map((entry) => ({ ...entry, price: "See current fee" }))), /without a price/);
  assert.equal(held(many.slice(0, 18)), "");
});

test("the report quotes town text and stays within the issue limit", () => {
  const before = [program()];
  const after = [program({ price: "$55.00" }), ...Array.from({ length: 900 }, (_, index) => program({ title: `@someone [x](http://bad.test) \`${index}\``, url: "" }))];
  const report = { town: "Barrie", reading: "complete" as const, held: "", kept: 0, changes: compareTown(before, after, today) };
  const text = changeReport([report], "January 10, 2027");
  assert.ok(hasNews(report));
  assert.match(text, /price `\$50\.00` → `\$55\.00`/);
  assert.match(text, /- `@someone \[x\]\(http:\/\/bad\.test\) 0`/);
  assert.match(text, /more lines did not fit/);
  assert.ok(text.length <= 60_000);
});

test("the workflow reads the same towns as the comparison", async () => {
  const workflow = await readFile(".github/workflows/simcoe-programs.yml", "utf8");
  const read: Record<string, number> = {};
  for (const [, site, parts] of workflow.matchAll(/\{ site: (\w+), part: \d+, parts: (\d+) \}/g)) { read[site] = (read[site] || 0) + 1; assert.equal(Number(parts), activeNetSites[site].shards); }
  assert.deepEqual(read, Object.fromEntries(Object.entries(activeNetSites).map(([site, { shards }]) => [site, shards])));
  assert.deepEqual(workflow.match(/town: \[(.+)\]/)?.[1].split(", "), otherTowns);
});
