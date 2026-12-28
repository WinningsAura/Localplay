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
