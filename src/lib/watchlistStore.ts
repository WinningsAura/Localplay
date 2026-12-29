import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { WatchedProgram } from "./watchlist";
import type { AlertBaselines, ProgramAlert } from "./watchlistAlerts";
import { readDocument, updateDocument, writeDocument } from "./durableStore";

export type Subscriber = {
  id: string;
  email: string;
  verifiedAt?: string;
  consentedAt: string;
  verificationHash?: string;
  verificationExpiresAt?: string;
  sessionHash?: string;
  watchlist: WatchedProgram[];
  pendingWatchlist?: WatchedProgram[];
  /** Written by an earlier version of the alerts and no longer used. */
  notifiedSnapshots?: Record<string, string>;
  alertBaselines?: AlertBaselines;
  waitingAlerts?: ProgramAlert[];
  waitingAlertId?: string;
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
  return items.find((item) => item.sessionHash && same(item.sessionHash, hashed));
}

export function subscriberByVerification(items: Subscriber[], raw: string) {
  const hashed = tokenHash(raw);
  return items.find((item) => item.verificationHash && same(item.verificationHash, hashed));
}
