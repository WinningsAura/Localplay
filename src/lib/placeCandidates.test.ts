import assert from "node:assert/strict";
import test from "node:test";
import { withoutSurroundingAreas } from "./placeCandidates";

const place = (municipality: string, region: string, addressType: string, province = "Ontario", category = "boundary") => ({ municipality, region, addressType, province, category });
const kept = (query: string, ...places: ReturnType<typeof place>[]) => withoutSurroundingAreas(places, query).map((item) => `${item.municipality}, ${item.province}`);

test("a town is chosen over the district or county around it", () => {
  const kenora = [place("Kenora District", "Kenora District", "county"), place("Kenora", "Kenora District", "city")];
  for (const query of ["Kenora", "kenora", "Kenora, ON", "Kenora, Ontario"]) assert.deepEqual(kept(query, ...kenora), ["Kenora, Ontario"]);
  assert.deepEqual(kept("Peterborough", place("Peterborough", "", "city"), place("Peterborough County", "Peterborough County", "county")), ["Peterborough, Ontario"]);
  assert.deepEqual(kept("Sudbury", place("Greater Sudbury", "Sudbury District", "city"), place("Sudbury District", "Sudbury District", "county")), ["Greater Sudbury, Ontario"]);
  assert.deepEqual(kept("Essex", place("Essex County", "Essex County", "political"), place("Town of Essex", "Essex County", "town")), ["Town of Essex, Ontario"]);
});

test("a bay named after the town is left out", () => {
  assert.deepEqual(kept("Parry Sound", place("Parry Sound District", "Parry Sound District", "county"), place("Parry Sound", "Parry Sound District", "town"), place("Carling Township", "Parry Sound District", "bay", "Ontario", "natural")), ["Parry Sound, Ontario"]);
});

test("still asks when the places are really different", () => {
  assert.equal(kept("Simcoe", place("Simcoe County", "Simcoe County", "county"), place("Simcoe", "Norfolk County", "town")).length, 2);
  assert.equal(kept("Perth", place("Perth County", "Perth County", "county"), place("Perth", "Lanark County", "town")).length, 2);
  assert.deepEqual(kept("Cochrane", place("Cochrane District", "Cochrane District", "county"), place("Town of Cochrane", "", "town", "Alberta"), place("Cochrane", "Cochrane District", "town")), ["Town of Cochrane, Alberta", "Cochrane, Ontario"]);
});

test("a county or district that was asked for by name is kept", () => {
  assert.equal(kept("Kenora District", place("Kenora District", "Kenora District", "county"), place("Kenora", "Kenora District", "city")).length, 2);
  assert.deepEqual(kept("Norfolk", place("Norfolk County", "Norfolk County", "county")), ["Norfolk County, Ontario"]);
});
