import { readFile } from "node:fs/promises";
import path from "node:path";
import { readDocument, updateDocument, writeDocument } from "./durableStore";

export type Advertisement = {
  id: string;
  ownerType: "admin" | "organizer";
  ownerEmail?: string;
  kind: "program" | "generic";
  listingId?: string;
  slot: string;
  community: string;
  province: string;
  headline: string;
  body: string;
  imageUrl?: string;
  targetUrl: string;
  alt: string;
  active: boolean;
  startsAt?: string;
  endsAt?: string;
  createdAt: string;
};
const file = path.join(process.cwd(), "data", "advertisements.json");
export async function readBundledAdvertisements(): Promise<Advertisement[]> {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return [];
  }
}
export async function readAdvertisements(): Promise<Advertisement[]> {
  return readDocument("advertisements", readBundledAdvertisements);
}
export async function writeAdvertisements(items: Advertisement[]) {
  await writeDocument("advertisements", items);
}
export const updateAdvertisements = (update: (items: Advertisement[]) => Advertisement[] | Promise<Advertisement[]>) =>
  updateDocument("advertisements", async () => { try { return JSON.parse(await readFile(file, "utf8")); } catch { return []; } }, update);
