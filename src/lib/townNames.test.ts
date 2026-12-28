import assert from "node:assert/strict";
import test from "node:test";
import { isInPlace, townForVillage, withOfficialTown } from "./townNames";

test("Bradford is shown under its official name, only in Ontario", () => {
  assert.equal(withOfficialTown({ municipality: "Bradford", province: "Ontario" }).municipality, "Bradford West Gwillimbury");
  assert.equal(withOfficialTown({ municipality: "Bradford West Gwillimbury", province: "Ontario" }).municipality, "Bradford West Gwillimbury");
  assert.equal(withOfficialTown({ municipality: "Alliston", province: "Prince Edward Island" }).municipality, "Alliston");
});

test("a village search covers its whole town and nothing else", () => {
  const rink = { place: "Tottenham Community & Fitness Centre", municipality: "New Tecumseth", province: "Ontario" };
  assert.equal(isInPlace(rink, "Alliston"), true);
  assert.equal(isInPlace(rink, "alliston, ON"), true);
  assert.equal(isInPlace(rink, "Barrie"), false);
  assert.equal(isInPlace({ municipality: "Bradford West Gwillimbury", province: "Ontario" }, "Bradford"), true);
  assert.equal(townForVillage("Barrie"), undefined);
});

test("a Richmond search leaves out Richmond Hill, and a part of Ottawa finds its own programs", () => {
  const pool = { place: "Bayview Hill Pool", municipality: "Richmond Hill", province: "Ontario" };
  assert.equal(isInPlace(pool, "Richmond"), false);
  assert.equal(isInPlace(pool, "Richmond Hill"), true);
  assert.equal(isInPlace({ place: "Richmond Memorial Community Centre", municipality: "Ottawa", province: "Ontario" }, "Richmond"), true);
  const village = { place: "Curling Club, Village of Richmond", municipality: "Ottawa", province: "Ontario" };
  assert.equal(isInPlace(village, "Richmond, Ottawa, ON"), true);
  assert.equal(isInPlace(pool, "Richmond, Ottawa, ON"), false);
  assert.equal(isInPlace({ place: "Olympic Oval", municipality: "Richmond", province: "British Columbia" }, "Richmond, Ottawa, ON"), false);
  assert.equal(isInPlace({ place: "Walter Baker Sports Centre, Barrhaven", municipality: "Ottawa", province: "Ontario" }, "Richmond, Ottawa, ON"), false);
  const rink = { place: "Walter Baker Sports Centre, Barrhaven", municipality: "Ottawa", province: "Ontario" };
  assert.equal(isInPlace(rink, "Barrhaven"), true);
  assert.equal(isInPlace(rink, "Stittsville"), false);
});
