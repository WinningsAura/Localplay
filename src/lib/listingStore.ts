import { readFile } from "node:fs/promises";
import path from "node:path";
import { readDocument, updateDocument, writeDocument } from "./durableStore";

export type Listing = {
  id: string;
  sourceSubmissionId: string;
  ownerEmail?: string;
  icon: string;
  name: string;
  programTitle?: string;
  activity: string;
  address: string;
  province: string;
  municipality: string;
  postalCode: string;
  phone: string;
  email?: string;
  website: string;
  schedule?: string;
  age?: string;
  price?: string;
  availability?: string;
  updatedAt?: string;
  latitude?: number;
  longitude?: number;
};

const key = "listings";
const file = path.join(process.cwd(), "data", "listings.json");

export async function readBundledListings(): Promise<Listing[]> {
  try { return JSON.parse(await readFile(file, "utf8")); } catch { return []; }
}

export const readListings = () => readDocument(key, readBundledListings);
export const writeListings = (items: Listing[]) => writeDocument(key, items);
export const updateListings = (update: (items: Listing[]) => Listing[] | Promise<Listing[]>) =>
  updateDocument(key, readBundledListings, update);
