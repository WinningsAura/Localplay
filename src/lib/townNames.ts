/** Villages people search by, and the official town (in Ontario) that runs their programs. */
const towns: Record<string, string> = {
  bradford: "Bradford West Gwillimbury",
  alliston: "New Tecumseth",
  beeton: "New Tecumseth",
  tottenham: "New Tecumseth",
};
/** Offered in the search box; Barrhaven, Stittsville and Richmond are parts of Ottawa, and Richmond says so because British Columbia has one too. Bradford is left out, because typing it already finds the official name. */
export const searchableVillages = ["Alliston", "Beeton", "Tottenham", "Barrhaven", "Stittsville", "Richmond, Ottawa"];

const villageName = (value: string) => value.trim().toLowerCase().replace(/,\s*(?:on|ontario)$/, "");

/** The official town for a searched village, or undefined when the name is not one of these villages. */
export const townForVillage = (location: string): string | undefined => towns[villageName(location)];

/** Older listings say "Bradford"; the town's own programs say "Bradford West Gwillimbury". Both are shown under the official name. */
export function withOfficialTown<T extends { municipality: string; province: string }>(record: T): T {
  const town = record.province.trim().toLowerCase() === "ontario" ? townForVillage(record.municipality) : undefined;
  return town ? { ...record, municipality: town } : record;
}

/** Whether a record is in the searched place: it names the place, or belongs to the searched village's town. */
export function isInPlace(record: { place?: string; address?: string; municipality: string; province: string }, location: string) {
  const query = villageName(location);
  const names = `${record.place ?? ""} ${record.address ?? ""} ${record.municipality} ${record.province}`.toLowerCase();
  // "Richmond" is a village in Ottawa and a city in British Columbia, not Richmond Hill.
  const parts = query.split(",").map((part) => part.trim());
  const searched = parts[0] === "richmond" ? names.replaceAll("richmond hill", "") : names;
  // "Richmond, Ottawa" has to name both.
  return parts.every((part) => searched.includes(part))
    || (record.province.toLowerCase() === "ontario" && record.municipality === townForVillage(query));
}
