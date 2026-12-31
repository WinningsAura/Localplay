export type Coordinates = { latitude: number; longitude: number };

export function distanceKm(from: Coordinates, to: Coordinates) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const earthRadiusKm = 6371;
  const latitudeDelta = radians(to.latitude - from.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);
  const a = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude))
    * Math.sin(longitudeDelta / 2) ** 2;
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function recordCoordinates(record: { municipality?: string; latitude?: number; longitude?: number }): Coordinates | null {
  if (typeof record.latitude === "number" && typeof record.longitude === "number") return record as Coordinates;
  if (record.municipality?.toLowerCase() === "bradford west gwillimbury") return { latitude: 44.1168, longitude: -79.6163 };
  return null;
}

type PlaceCandidate = Coordinates & { municipality?: string; province?: string; region?: string; addressType?: string };

/** "Kenora" returns the city and the Kenora District around it. Keep the city, so the visitor is not asked to choose between them. */
export function withoutSurroundingDistricts<T extends PlaceCandidate>(candidates: T[], location: string) {
  const wanted = location.trim().toLowerCase();
  const isDistrict = (candidate: T) => candidate.addressType === "county";
  return candidates.filter((district) => !isDistrict(district) || !candidates.some((place) =>
    !isDistrict(place)
    && place.province === district.province
    && Boolean(place.municipality?.toLowerCase().includes(wanted))
    && (place.region === district.municipality || distanceKm(place, district) < 60)));
}
