import assert from "node:assert/strict";
import test from "node:test";
import { ageFromTitle, detailsFromPage, isMissing, robotsAllow, type PageSnapshot } from "./programDetails";

const now = new Date("2026-12-28T00:00:00Z");
const page = (title: string, text: string, structured: unknown[] = []): PageSnapshot => ({
  title, structured: structured.map((item) => JSON.stringify(item)),
  lines: text.trim().split("\n").map((line) => line.trim().replace(/^(#+) /, (_, marks) => `\u0001${marks.length}`)),
});
const read = (snapshot: PageSnapshot, title: string) => Object.fromEntries(detailsFromPage(snapshot, title, ["age", "price", "time"], now).details.map(({ field, value }) => [field, value]));

test("recognizes placeholders", () => {
  for (const value of ["", undefined, "See source for age details", "See current fee", "See provider for current schedule", "Check with provider"]) assert.equal(isMissing(value), true, String(value));
  for (const value of ["$0.00", "Ages 4–12", "Tuesday · 11:15 AM"]) assert.equal(isMissing(value), false, value);
});

test("reads ages stated in a title and ignores other numbers", () => {
  const age = (title: string) => ageFromTitle(title)?.value;
  assert.equal(age("Swimmer - 1 (6-15 yrs)"), "Ages 6–15");
  assert.equal(age("Transition Swimmer (2.5-5 yrs)"), "Ages 2.5–5");
  assert.equal(age("Adult Swimmer - 2 (18 yrs+)"), "Ages 18+");
  assert.equal(age("Adult Kickboxing (16+)"), "Ages 16+");
  assert.equal(age("Parent & Tot (6-24 mos)"), "6–24 months");
  assert.equal(age("Parented Swim (4 mos - 3 yrs)"), "4 months to 3 years");
  assert.equal(age("Instructor Certification (16.5 yrs+)"), "Ages 16.5+");
  assert.equal(age("Basketball (18+ yrs)"), "Ages 18+");
  assert.equal(age("Parent and Tot Swimmer - 1/2 (4-24 mths)"), "4–24 months");
  assert.equal(age("Coding for Grades 3-5"), "Grades 3–5");
  for (const title of ["Private Swim - 30 minutes", "Fall 2026", "10-20 years of experience", "Adult Programs", "Over 50+ activities", "Camps ages 4-6 and ages 7-12"]) assert.equal(age(title), undefined, title);
});

test("reads a page about one program", () => {
  assert.deepEqual(read(page("Junior Judo | City Club", `
    # Junior Judo
    For ages 6 to 12. No experience needed.
    Tuesdays 5:30 - 6:30 pm
    Cost: $145 + HST
    A $25 deposit is required.
    Office hours: Monday 9 am - 5 pm`), "Junior Judo"), { age: "Ages 6–12", price: "$145 + HST", time: "Tuesdays 5:30 - 6:30 pm" });
});

test("uses only the program's own section", () => {
  const snapshot = page("Programs", `
    # Programs
    ## Mini Kickers
    Ages 3 to 5
    $90
    ## Junior Kickers
    Ages 6 to 9
    $120
    Saturdays 9:00 am - 10:00 am`);
  assert.deepEqual(read(snapshot, "Mini Kickers"), { age: "Ages 3–5", price: "$90" });
  assert.deepEqual(read(snapshot, "Junior Kickers"), { age: "Ages 6–9", price: "$120", time: "Saturdays 9:00 am - 10:00 am" });
  assert.equal(detailsFromPage(snapshot, "Teen Kickers", ["price"], now).found, false);
});

test("leaves unclear, old or unrelated values empty", () => {
  const result = detailsFromPage(page("Swim Lessons", "# Swim Lessons\nAges 3 to 5\nAges 6 to 12\n$90\n$140"), "Swim Lessons", ["age", "price"], now);
  assert.deepEqual(result.details, []);
  assert.deepEqual(result.unclear, ["age", "price"]);
  assert.deepEqual(read(page("Summer Camp", "# Summer Camp\nSummer 2024\n$250 per week"), "Summer Camp"), {});
  assert.deepEqual(read(page("Page not found", "# Oops\n$90"), "Junior Judo"), {});
});

test("rejects look-alikes found on real pages", () => {
  assert.deepEqual(read(page("Sports Camps North", "# Sports Camps North\nJuly 5 - 9 2027 4-12 Mon - Fri 8:30 - 9:00am 3:30 - 4:00pm The Yard $405 $355"), "Sports Camps North"), {});
  assert.deepEqual(read(page("Pickle Social Club", "# Pickle Social Club\nStart with a free intro (a $25 value)."), "Pickle Social Club"), {});
  assert.deepEqual(read(page("Ice Centre", "# Ice Centre\nOpen\nMon 7:00am – 12:00 am Tue 7:00am – 12:00 am\nWed 7:00am – 12:00 am\nThu 7:00am – 12:00 am\nSat 7:00am – 12:00 am"), "Ice Centre"), {});
  assert.deepEqual(detailsFromPage(page("Sports | City of Oshawa", "# Sports\nThe indoor league is for adults age 18 and older"), "Sports | City of Oshawa", ["age"], now, "Oshawa").details, []);
});

test("uses structured data only for the same program and only for current dates", () => {
  const event = { "@type": "Event", name: "Winter Skate", startDate: "2027-01-09", endDate: "2027-03-13", typicalAgeRange: "5-9", offers: { price: "99", priceCurrency: "CAD" } };
  assert.deepEqual(read(page("Events", "# Events", [event]), "Winter Skate"), { price: "$99.00", age: "Ages 5–9", time: "January 9, 2027 to March 13, 2027" });
  assert.deepEqual(read(page("Events", "# Events", [{ ...event, startDate: "2026-01-09", endDate: "2026-03-13", offers: { price: 99, priceCurrency: "USD" }, typicalAgeRange: undefined }]), "Winter Skate"), {});
  assert.deepEqual(read(page("Events", "# Events", [event]), "Spring Skate"), {});
});

test("never includes contact details in quotes", () => {
  const [detail] = detailsFromPage(page("Junior Judo", "# Junior Judo\nCost $145 call 905-555-0123 or sam@example.com"), "Junior Judo", ["price"], now).details;
  assert.match(detail.quote, /\[phone\] or \[email\]/);
});

test("follows robots.txt", () => {
  const rules = "User-agent: *\nDisallow: /private\nAllow: /private/open\nCrawl-delay: 5\n\nUser-agent: OtherBot\nDisallow: /";
  assert.deepEqual(robotsAllow(rules, "ProgramDetailsBot", "/programs"), { allowed: true, delay: 5 });
  assert.equal(robotsAllow(rules, "ProgramDetailsBot", "/private/x").allowed, false);
  assert.equal(robotsAllow(rules, "ProgramDetailsBot", "/private/open").allowed, true);
  assert.equal(robotsAllow("User-agent: *\nDisallow: /*.pdf$", "ProgramDetailsBot", "/a.pdf").allowed, false);
  assert.equal(robotsAllow("User-agent: *\nDisallow:", "ProgramDetailsBot", "/a").allowed, true);
  assert.equal(robotsAllow("User-agent: programdetailsbot\nDisallow: /\n\nUser-agent: *\nAllow: /", "ProgramDetailsBot", "/a").allowed, false);
});
