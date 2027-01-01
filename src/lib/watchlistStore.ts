import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { programId, type WatchedProgram } from "./watchlist";
import type { AlertBaselines, ProgramAlert } from "./watchlistAlerts";
import { readDocument, updateDocument, writeDocument } from "./durableStore";

export type Subscriber = {
  id: string;
  email: string;
  verifiedAt?: string;
  consentedAt: string;
  verificationHash?: string;
  verificationExpiresAt?: string;
  /** Written by an earlier version, which knew only one browser. */
  sessionHash?: string;
  /** One for each browser where the visitor confirmed their email. */
  sessionHashes?: string[];
  watchlist: WatchedProgram[];
  pendingWatchlist?: WatchedProgram[];
  /** Written by an earlier version of the alerts and no longer used. */
  notifiedSnapshots?: Record<string, string>;
  alertBaselines?: AlertBaselines;
  waitingAlerts?: ProgramAlert[];
  waitingAlertId?: string;
  /** The Sunday whose weekly summary this person already has. */
  weeklyKey?: string;
  weeklyOff?: boolean;
  analyticsId?: string;
};

const file = path.join(process.cwd(), "data", "watchlist-subscribers.json");
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export const token = () => randomBytes(32).toString("base64url");
export const tokenHash = digest;
export function unsubscribeToken(id: string) {
  const secret = process.env.LOCALPLAY_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("LOCALPLAY_AUTH_SECRET must contain at least 32 characters.");
  return createHmac("sha256", secret).update(`unsubscribe:${id}`).digest("base64url");
}
export function validUnsubscribeToken(id: string, supplied: string) { return same(unsubscribeToken(id), supplied); }

function same(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function readSubscribers(): Promise<Subscriber[]> {
  return readDocument("watchlist-subscribers", async () => { try { return JSON.parse(await readFile(file, "utf8")); } catch { return []; } });
}

export async function writeSubscribers(items: Subscriber[]) {
  await writeDocument("watchlist-subscribers", items);
}
export const updateSubscribers = (update: (items: Subscriber[]) => Subscriber[] | Promise<Subscriber[]>) =>
  updateDocument("watchlist-subscribers", async () => { try { return JSON.parse(await readFile(file, "utf8")); } catch { return []; } }, update);

export function subscriberBySession(items: Subscriber[], raw: string | undefined) {
  if (!raw) return undefined;
  const hashed = tokenHash(raw);
  return items.find((item) => [item.sessionHash, ...(item.sessionHashes || [])].some((hash) => hash && same(hash, hashed)));
}

export function subscriberByVerification(items: Subscriber[], raw: string) {
  const hashed = tokenHash(raw);
  return items.find((item) => item.verificationHash && same(item.verificationHash, hashed));
}

export const maximumWatched = 100;
const maximumBrowsers = 10;

/** Adds programs and never drops earlier ones. Returns how many did not fit. */
export function addPrograms(subscriber: Subscriber, programs: WatchedProgram[]) {
  let left = 0;
  for (const program of programs) {
    const id = programId(program);
    const known = subscriber.alertBaselines?.[id]?.program.id;
    // A browser can send the copy it saved before the listing changed.
    if (subscriber.watchlist.some((item) => item.id === id || item.id === known)) continue;
    if (subscriber.watchlist.length >= maximumWatched) left += 1;
    else subscriber.watchlist.push({ ...program, id });
  }
  return left;
}

/** The saved program behind an id, which may be older than the listing's latest change. */
export function savedProgram(subscriber: Subscriber, id: string) {
  const known = subscriber.alertBaselines?.[id]?.program.id;
  return subscriber.watchlist.find((item) => item.id === id) || subscriber.watchlist.find((item) => item.id === known);
}

export function removeProgram(subscriber: Subscriber, id: string) {
  const removed = savedProgram(subscriber, id);
  if (!removed) return;
  subscriber.watchlist = subscriber.watchlist.filter((item) => item !== removed);
  for (const [key, baseline] of Object.entries(subscriber.alertBaselines || {})) if (key === id || key === removed.id || baseline.program.id === removed.id) delete subscriber.alertBaselines![key];
  subscriber.waitingAlerts = subscriber.waitingAlerts?.filter(({ program }) => program.id !== removed.id);
}

/** Turns alerts on, joins the new programs to the earlier ones and remembers this browser beside the others. */
export function confirmSubscriber(subscriber: Subscriber, session: string, now = new Date()) {
  subscriber.verifiedAt = now.toISOString();
  addPrograms(subscriber, subscriber.pendingWatchlist || []);
  subscriber.sessionHashes = [...(subscriber.sessionHash ? [subscriber.sessionHash] : []), ...(subscriber.sessionHashes || []), tokenHash(session)].slice(-maximumBrowsers);
  delete subscriber.sessionHash; delete subscriber.pendingWatchlist; delete subscriber.verificationHash; delete subscriber.verificationExpiresAt;
}

export const watchlistCookie = "localplay_watchlist";
export const watchlistCookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 24 * 365 };
