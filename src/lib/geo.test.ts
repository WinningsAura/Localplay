import assert from "node:assert/strict";
import test from "node:test";
import { withoutSurroundingDistricts } from "./geo";

const place = (municipality: string, addressType: string, region: string, latitude: number, longitude: number, province = "Ontario") => ({ municipality, addressType, region, latitude, longitude, province });
const names = (location: string, candidates: ReturnType<typeof place>[]) => withoutSurroundingDistricts(candidates, location).map((candidate) => candidate.municipality);

test("a city is kept without the district around it", () => {
  assert.deepEqual(names("Kenora", [place("Kenora District", "county", "Kenora District", 54.02, -89.16), place("Kenora", "city", "Kenora District", 49.77, -94.49)]), ["Kenora"]);
  assert.deepEqual(names("Peterborough", [place("Peterborough", "city", "", 44.3, -78.32), place("Peterborough County", "county", "Peterborough County", 44.56, -78.15)]), ["Peterborough"]);
  assert.deepEqual(names("sudbury", [place("Greater Sudbury", "city", "Sudbury District", 46.49, -80.99), place("Sudbury District", "county", "Sudbury District", 47.55, -81.8)]), ["Greater Sudbury"]);
});

test("different places that share a name are still offered", () => {
  assert.deepEqual(names("Simcoe", [place("Simcoe County", "county", "Simcoe County", 44.5, -79.7), place("Simcoe", "town", "Norfolk County", 42.84, -80.3)]), ["Simcoe County", "Simcoe"]);
  assert.deepEqual(names("Waterloo", [place("Waterloo", "political", "Region of Waterloo", 43.48, -80.55), place("Region of Waterloo", "county", "Region of Waterloo", 43.46, -80.52), place("Waterloo", "town", "La Haute-Yamaska", 45.34, -72.52, "Quebec")]), ["Waterloo", "Waterloo"]);
});

test("a district is kept when it is what the visitor asked for", () => {
  assert.deepEqual(names("Kenora District", [place("Kenora District", "county", "Kenora District", 54.02, -89.16), place("Kenora", "city", "Kenora District", 49.77, -94.49)]), ["Kenora District", "Kenora"]);
  assert.deepEqual(names("Halton", [place("Halton Region", "county", "Halton Region", 43.5, -79.88)]), ["Halton Region"]);
});
