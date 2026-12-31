export type PlaceCandidate = { municipality: string; province: string; region: string; category: string; addressType: string };

const settlement = /^(?:city|town|village|hamlet|municipality|suburb|neighbourhood)$/;
const wideArea = /^(?:county|political|state_district|region|district)$/;
const plain = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** "Kenora District", "Region of Waterloo" and "Town of Essex" become "kenora", "waterloo" and "essex". */
const coreName = (value: string) => plain(value)
  .replace(/^(?:(?:regional |united )?(?:municipality|counties|county|region|district|city|town|township|village) of|ville de|greater)\s+/, "")
  .replace(/\s+(?:county|district|region|\(city\))$/, "");

/**
 * The map service answers "Kenora" with both the city and the district around it. The town is meant
 * when it lies inside the area that shares its name. Simcoe the town is not in Simcoe County, so
 * both of those stay, and so do towns of the same name in different provinces.
 */
export function withoutSurroundingAreas<T extends PlaceCandidate>(candidates: T[], query: string): T[] {
  if (/\b(?:county|district|region)\b/i.test(query)) return candidates;
  const name = coreName(query.split(",")[0]);
  const towns = candidates.filter((item) => settlement.test(item.addressType) && coreName(item.municipality) === name);
  return candidates.filter((item) => !towns.some((town) => {
    if (town === item || town.province !== item.province) return false;
    // A bay or lake that shares the town's name is not a place to search in.
    if (item.category === "natural" || item.category === "waterway") return true;
    return wideArea.test(item.addressType) && coreName(item.municipality) === name && (!town.region || coreName(town.region) === name);
  }));
}
