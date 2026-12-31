import { mayBeInQuebec } from "./visitorLocation";

/** Counts visits to the live site only, and never for visitors who may be in Quebec. */
export function mayCountVisit(headers: Headers, environment: string | undefined) {
  return environment === "production" && !mayBeInQuebec(headers);
}

/**
 * The address Vercel receives: the page only. What follows "?" or "#" can hold a searched town or a
 * password-reset token. Admin and organizer pages are not counted.
 */
export function countedAddress(address: string) {
  const url = new URL(address);
  return /^\/(admin|organizer)(\/|$)/.test(url.pathname) ? null : url.origin + url.pathname;
}
