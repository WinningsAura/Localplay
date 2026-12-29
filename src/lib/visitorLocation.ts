/** "manual" is only in older records, which saved the searched place as the visitor's location. */
export type VisitorLocationSource = "manual" | "browser" | "network" | "unavailable";

const decoded = (value: string | null) => { try { return decodeURIComponent(value || "").trim(); } catch { return ""; } };

/**
 * Quebec limits technology that identifies, locates or profiles people unless they turn it on. A
 * Canadian connection with no province is treated the same way, because it could be in Quebec.
 */
export function mayBeInQuebec(headers: Headers) {
  const region = decoded(headers.get("x-vercel-ip-country-region")).toUpperCase();
  return decoded(headers.get("x-vercel-ip-country")).toUpperCase() === "CA" && (!region || region === "QC");
}

/**
 * Where a visitor is: the town they chose to share, or else the approximate city that Vercel derives
 * from their internet connection. The IP address itself is not read or stored. Nothing is estimated for Quebec.
 */
export function visitorLocation(headers: Headers, shared: string): { userLocation: string; locationSource: VisitorLocationSource } {
  if (shared) return { userLocation: shared, locationSource: "browser" };
  const code = decoded(headers.get("x-vercel-ip-country")).toUpperCase();
  const region = decoded(headers.get("x-vercel-ip-country-region")).toUpperCase();
  if (mayBeInQuebec(headers)) return { userLocation: "Location unavailable", locationSource: "unavailable" };
  const country = /^[A-Z]{2}$/.test(code) ? new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code : "";
  const place = [decoded(headers.get("x-vercel-ip-city")), region, country].filter(Boolean).join(", ").slice(0, 300);
  return place ? { userLocation: place, locationSource: "network" } : { userLocation: "Location unavailable", locationSource: "unavailable" };
}

/**
 * LocalPlay covers Canada only, so searches from elsewhere, which include search-engine robots, are
 * not counted. An unknown country is not treated as foreign.
 */
export function isOutsideCanada(headers: Headers) {
  const country = decoded(headers.get("x-vercel-ip-country")).toUpperCase();
  return Boolean(country) && country !== "CA";
}

/** Whether a saved search was estimated to come from another country, before those stopped being recorded. */
export function searchedOutsideCanada(search: { userLocation: string; locationSource: VisitorLocationSource }) {
  return search.locationSource === "network" && !/(^|, )Canada$/.test(search.userLocation);
}

/** What the admin table shows. */
export function describeVisitorLocation(search: { userLocation: string; locationSource: VisitorLocationSource }) {
  if (search.locationSource === "manual") return { place: "Not recorded", note: "Older search" };
  if (search.locationSource === "browser") return { place: search.userLocation, note: "Shared by the visitor" };
  if (search.locationSource === "network") return { place: search.userLocation, note: "Approximate, from internet connection" };
  return { place: "Location unavailable", note: "Not shared by the visitor" };
}
