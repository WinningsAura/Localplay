import rows from "../../data/nearby-places.json";
import { matchesActivity } from "./activityCategories";
import { distanceKm, type Coordinates } from "./geo";

/** A club, arena, studio or community centre from OpenStreetMap. See data/README.md for its licence. Server only: the file is large. */
export type NearbyPlace = { id: string; name: string; activities: string[]; latitude: number; longitude: number; address: string; town: string; province: string; phone: string; website: string };

const places: NearbyPlace[] = (rows as unknown as [string, string, string[], number, number, string, string, string, string, string][])
  .map(([id, name, activities, latitude, longitude, address, town, province, phone, website]) => ({ id, name, activities, latitude, longitude, address, town, province, phone, website }));
const byId = new Map(places.map((place) => [place.id, place]));

export const placeById = (id: string) => byId.get(id);

/** The closest places for an activity, or the closest of any kind when none offers it. */
export function nearbyPlaces(point: Coordinates, activity = "", limit = 24, radiusKm = 50) {
  const near = places
    // A quick band first, so only some places need an exact distance.
    .filter((place) => Math.abs(place.latitude - point.latitude) <= radiusKm / 110)
    .map((place) => ({ ...place, distanceKm: Math.round(distanceKm(point, place) * 10) / 10 }))
    .filter((place) => place.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
  const matching = near.filter((place) => matchesActivity(place.activities[0], activity, `${place.activities.join(" ")} ${place.name}`));
  return { matchedActivity: matching.length > 0, places: (matching.length ? matching : near).slice(0, limit) };
}
