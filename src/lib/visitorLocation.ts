/** "manual" is only in older records, which saved the searched place as the visitor's location. */
export type VisitorLocationSource = "manual" | "browser" | "network" | "unavailable";

const decoded = (value: string | null) => { try { return decodeURIComponent(value || "").trim(); } catch { return ""; } };

/**
 * Where a visitor is: the town they chose to share, or else the approximate city that Vercel derives
 * from their internet connection. The IP address itself is not read or stored.
 */
export function visitorLocation(headers: Headers, shared: string): { userLocation: string; locationSource: VisitorLocationSource } {
  if (shared) return { userLocation: shared, locationSource: "browser" };
  const code = decoded(headers.get("x-vercel-ip-country")).toUpperCase();
  const country = /^[A-Z]{2}$/.test(code) ? new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code : "";
  const place = [decoded(headers.get("x-vercel-ip-city")), decoded(headers.get("x-vercel-ip-country-region")), country].filter(Boolean).join(", ").slice(0, 300);
  return place ? { userLocation: place, locationSource: "network" } : { userLocation: "Location unavailable", locationSource: "unavailable" };
}

/** What the admin table shows. */
export function describeVisitorLocation(search: { userLocation: string; locationSource: VisitorLocationSource }) {
  if (search.locationSource === "manual") return { place: "Not recorded", note: "Older search" };
  if (search.locationSource === "browser") return { place: search.userLocation, note: "Shared by the visitor" };
  if (search.locationSource === "network") return { place: search.userLocation, note: "Approximate, from internet connection" };
  return { place: "Location unavailable", note: "Not shared by the visitor" };
}
