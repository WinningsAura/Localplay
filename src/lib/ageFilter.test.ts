import assert from "node:assert/strict";
import test from "node:test";
import { ageBands, ageLimits, matchesAgeBand, seniorsFirst } from "./ageFilter";

const joins = (age: string) => ageBands.map((band) => band.value).filter((band) => matchesAgeBand(age, band)).join(" ");

test("the choices run from under 1 to 17, then adults and seniors", () => {
  assert.deepEqual(ageBands.slice(0, 3).map((band) => band.label), ["Under 1", "1 year", "2 years"]);
  assert.deepEqual(ageBands.slice(17).map((band) => band.label), ["17 years", "Adults 18+", "Senior citizens", "Age not listed"]);
});

test("choosing an age finds every program that person can join", () => {
  for (const age of ["Ages 3–5", "Ages 5–12", "Ages 3+", "All ages", "Ages 5 and under", "Ages 5½–8", "Children", "Family programs"]) assert.ok(matchesAgeBand(age, "5"), age);
  for (const age of ["Ages 6–12", "Ages 2–4", "24–36 months", "Ages 18+", "See source for age details"]) assert.ok(!matchesAgeBand(age, "5"), age);
  assert.equal(joins("Ages 3–5"), "3 4 5");
  assert.equal(joins("4–24 months"), "0 1 2");
  assert.equal(joins("Age: 6 to 8 y 11m"), "6 7 8");
  assert.equal(joins("Ages 16+"), "16 17 adults seniors");
  assert.equal(joins("Ages 18+"), "adults seniors");
  assert.equal(joins("Ages 55+"), "adults seniors");
  assert.equal(joins("Ages 3–19").endsWith("17"), true);
  assert.equal(joins("Youth, adults and 55+ options"), "13 14 15 16 17 adults seniors");
  assert.equal(joins("See source for age details"), "not-listed");
});

test("unusual wording is read correctly", () => {
  const cases: [string, [number, number]][] = [
    ["Grades 3–5", [8, 11]], ["K–Grade 1", [5, 7]], ["Age: 18m to 30m", [1.5, 2.5]], ["U7 - U9", [5, 8]], ["U9", [0, 8]],
    ["Ages 10 through adult", [10, Infinity]], ["Children, teens and adults", [5, Infinity]],
    ["Preschool children, with an adult", [0, 12]], ["Older adults", [55, Infinity]],
  ];
  for (const [text, limits] of cases) assert.deepEqual(ageLimits(text), limits, text);
  assert.deepEqual(ageLimits("Born 2016–2018", 2026), [8, 10]);
});

test("programs made for seniors come first within the searched town", () => {
  const programs = [{ age: "Ages 18+", exactLocationMatch: true }, { age: "Ages 55+", exactLocationMatch: true }, { age: "Ages 60+" }];
  assert.deepEqual(seniorsFirst(programs, "seniors").map((program) => program.age), ["Ages 55+", "Ages 18+", "Ages 60+"]);
  assert.equal(seniorsFirst(programs, "adults"), programs);
});
