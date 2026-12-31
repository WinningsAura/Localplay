import assert from "node:assert/strict";
import test from "node:test";
import { ageBands, ageLimits, matchesAgeBand } from "./ageFilter";

const bands = (age: string) => ageBands.map((band) => band.value).filter((band) => matchesAgeBand(age, band));

test("each way of writing an age lands in the right groups", () => {
  assert.deepEqual(bands("Ages 3–5"), ["preschool", "children"]);
  assert.deepEqual(bands("Ages 6–12"), ["children"]);
  assert.deepEqual(bands("4–24 months"), ["preschool"]);
  assert.deepEqual(bands("Ages 2½–5"), ["preschool", "children"]);
  assert.deepEqual(bands("Ages 13–17"), ["teens"]);
  assert.deepEqual(bands("Ages 3–19"), ["preschool", "children", "teens"]);
  assert.deepEqual(bands("Ages 16+"), ["teens", "adults"]);
  assert.deepEqual(bands("Ages 18+"), ["adults"]);
  assert.deepEqual(bands("Ages 55+"), ["adults", "seniors"]);
  assert.deepEqual(bands("All ages"), ["preschool", "children", "teens", "adults"]);
  assert.deepEqual(bands("See source for age details"), ["not-listed"]);
  assert.deepEqual(bands("Children, teens and adults"), ["children", "teens", "adults"]);
  assert.deepEqual(bands("Youth, adults and 55+ options"), ["teens", "adults"]);
  assert.deepEqual(bands("Older adults"), ["adults", "seniors"]);
  assert.deepEqual(bands("Preschool children, with an adult"), ["preschool", "children"]);
  assert.deepEqual(bands("Age: 6 to 12 y 11m"), ["children"]);
  assert.deepEqual(bands("Ages 10 through adult"), ["children", "teens", "adults"]);
  assert.deepEqual(ageLimits("Grades 3–5"), [8, 11]);
  assert.deepEqual(ageLimits("Age: 18m to 30m"), [1.5, 2.5]);
  assert.deepEqual(ageLimits("U7 - U9"), [5, 8]);
  assert.deepEqual(ageLimits("K–Grade 1"), [5, 7]);
  assert.deepEqual(ageLimits("U9"), [0, 8]);
  assert.deepEqual(ageLimits("Born 2016–2018", 2026), [8, 10]);
});
