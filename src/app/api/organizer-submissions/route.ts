import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { clientKey, email, phone, postalCode, rateLimit, requireAdminOrDataApiKey, requireSameOrigin, text, webUrl } from "../../../lib/security";
import { readDocument, updateDocument } from "../../../lib/durableStore";
import { updateListings, type Listing } from "../../../lib/listingStore";

type Submission = {
  id: string; submittedAt: string; organization: string; contactName: string;
  email: string; phone: string; website: string; activities: string; location: string; province: string; municipality: string; postalCode: string;
  status: "pending" | "approved" | "rejected"; notes: string;
  programTitle: string; schedule: string; age: string; price: string; availability: string;
};

const directory = path.join(process.cwd(), "data");
const file = path.join(directory, "organizer-submissions.csv");

function parseRow(row: string) {
  const fields: string[] = [];
  let value = "", quoted = false;
  for (let index = 0; index < row.length; index++) {
    const char = row[index];
    if (char === '"' && quoted && row[index + 1] === '"') { value += '"'; index++; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { fields.push(value); value = ""; }
    else value += char;
  }
  fields.push(value);
  return fields;
}

async function bundledSubmissions(): Promise<Submission[]> {
  try {
    const content = await readFile(file, "utf8");
    return content.split(/\r?\n/).filter(Boolean).map((row) => {
      const values = parseRow(row);
      const program = { programTitle: values[14] || "", schedule: values[15] || "", age: values[16] || "", price: values[17] || "", availability: values[18] || "Check organizer" };
      if (values.length >= 14) return { id: values[0], submittedAt: values[1], organization: values[2], contactName: values[3], email: values[4], website: values[5], activities: values[6], location: values[7], province: values[8], municipality: values[9], postalCode: values[10], status: values[11] as Submission["status"], notes: values[12], phone: values[13], ...program };
      if (values.length >= 13) return { id: values[0], submittedAt: values[1], organization: values[2], contactName: values[3], email: values[4], website: values[5], activities: values[6], location: values[7], province: values[8], municipality: values[9], postalCode: values[10], status: values[11] as Submission["status"], notes: values[12], phone: "", ...program };
      if (values.length >= 12) return { id: values[0], submittedAt: values[1], organization: values[2], contactName: values[3], email: values[4], website: values[5], activities: values[6], location: values[7], province: values[8], municipality: values[9], postalCode: "", status: values[10] as Submission["status"], notes: values[11], phone: "", ...program };
      if (values.length >= 10) return { id: values[0], submittedAt: values[1], organization: values[2], contactName: values[3], email: values[4], website: values[5], activities: values[6], location: values[7], province: "", municipality: "", postalCode: "", status: values[8] as Submission["status"], notes: values[9], phone: "", ...program };
      const [submittedAt, organization, contactName, email, website, activities, location] = values;
      return { id: `legacy-${submittedAt}`, submittedAt, organization, contactName, email, website, activities, location, province: "", municipality: "", postalCode: "", status: "pending", notes: "", phone: "", programTitle: "", schedule: "", age: "", price: "", availability: "Check organizer" };
    });
  } catch { return []; }
}
const getSubmissions = () => readDocument("organizer-submissions", bundledSubmissions);

export async function GET(request: Request) {
  const denied = await requireAdminOrDataApiKey(request);
  if (denied) return denied;
  return NextResponse.json(await getSubmissions());
}

export async function POST(request: Request) {
  try {
    const blocked = rateLimit(`submission:${clientKey(request)}`, 5, 60 * 60 * 1000);
    if (blocked) return blocked;
    const invalidOrigin = requireSameOrigin(request);
    if (invalidOrigin) return invalidOrigin;
    const body = await request.json();
    const organization = text(body.organization, 150, true);
    const contactName = text(body.contactName, 150, true);
    const contactEmail = email(body.email);
    const website = webUrl(body.website);
    if (body.listingMethod === "website-import" && !website) {
      throw new Error("Enter your website domain name.");
    }
    const activities = text(body.activity ?? body.activities, 100, true);
    const location = text(body.location, 500, true);
    const method = body.listingMethod === "website-import" ? "Website import requested" : "Manual entry";
    const manual = body.listingMethod !== "website-import";
    const submission: Submission = { id: randomUUID(), submittedAt: new Date().toISOString(), organization, contactName, email: contactEmail, phone: phone(body.phone, true), website, activities, location, province: text(body.province, 100, true), municipality: text(body.municipality, 150, true), postalCode: postalCode(body.postalCode, true), status: "pending", notes: method,
      programTitle: text(body.programTitle, 200, manual), schedule: text(body.schedule, 250, manual), age: text(body.age, 150, manual), price: text(body.price, 100, manual), availability: text(body.availability, 40) || "Check organizer" };
    await updateDocument("organizer-submissions", bundledSubmissions, (items) => [...items, submission]);
    return NextResponse.json({ ok: true });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to save submission" }, { status: 400 }); }
}

export async function PATCH(request: Request) {
  try {
    const denied = await requireAdminOrDataApiKey(request);
    if (denied) return denied;
    const invalidOrigin = requireSameOrigin(request);
    if (invalidOrigin) return invalidOrigin;
    const body = await request.json();
    let updated: Submission | undefined;
    const allowed = ["organization", "contactName", "email", "phone", "website", "activities", "location", "province", "municipality", "postalCode", "notes", "programTitle", "schedule", "age", "price", "availability"] as const;
    const requestedStatus = ["pending", "approved", "rejected"].includes(body.status) ? body.status as Submission["status"] : undefined;
    let candidate: Submission | undefined;
    const current = await getSubmissions();
    candidate = current.find((item) => item.id === body.id);
    if (!candidate) return NextResponse.json({ error: "Submission not found" }, { status: 404 });
    candidate = { ...candidate };
    for (const field of allowed) if (typeof body[field] === "string") candidate[field] = body[field];
    candidate.organization = text(candidate.organization, 150, true);
    candidate.contactName = text(candidate.contactName, 150, true);
    candidate.email = email(candidate.email);
    candidate.phone = phone(candidate.phone, true);
    candidate.website = webUrl(candidate.website);
    candidate.activities = text(candidate.activities, 100, true);
    candidate.location = text(candidate.location, 500, true);
    candidate.province = text(candidate.province, 100, true);
    candidate.municipality = text(candidate.municipality, 150, true);
    candidate.postalCode = postalCode(candidate.postalCode, true);
    candidate.programTitle = text(candidate.programTitle, 200);
    candidate.schedule = text(candidate.schedule, 250);
    candidate.age = text(candidate.age, 150);
    candidate.price = text(candidate.price, 100);
    candidate.availability = text(candidate.availability, 40) || "Check organizer";
    candidate.notes = text(candidate.notes, 2000);
    let priorListings: Listing[] | undefined;
    if (body.action === "approve-and-publish") {
      const listing: Listing = {
        id: "", sourceSubmissionId: candidate.id, ownerEmail: email(candidate.email), icon: "📍",
        name: text(candidate.organization, 150, true), programTitle: text(candidate.programTitle || candidate.activities, 200, true),
        activity: text(candidate.activities, 100, true), address: text(candidate.location, 500, true), province: text(candidate.province, 100, true),
        municipality: text(candidate.municipality, 150, true), postalCode: postalCode(candidate.postalCode, true), phone: phone(candidate.phone, true),
        website: webUrl(candidate.website), schedule: text(candidate.schedule || "Contact organizer", 250, true), age: text(candidate.age || "Contact organizer", 150, true),
        price: text(candidate.price || "Contact organizer", 100, true), availability: text(candidate.availability, 40) || "Check organizer", updatedAt: new Date().toISOString(),
      };
      await updateListings((items) => {
        priorListings = items.map((item) => ({ ...item }));
        const index = items.findIndex((item) => item.sourceSubmissionId === candidate!.id);
        listing.id = index >= 0 ? items[index].id : randomUUID();
        if (index >= 0) items[index] = listing; else items.unshift(listing);
        return items;
      });
      candidate.status = "approved";
    } else if (requestedStatus) {
      candidate.status = requestedStatus;
      if (requestedStatus !== "approved") await updateListings((items) => {
        priorListings = items.map((item) => ({ ...item }));
        return items.filter((item) => item.sourceSubmissionId !== candidate!.id);
      });
    }
    try {
      await updateDocument("organizer-submissions", bundledSubmissions, (submissions) => {
        const index = submissions.findIndex((item) => item.id === body.id); if (index < 0) return submissions;
        submissions[index] = candidate!;
        updated = submissions[index]; return submissions;
      });
    } catch (error) {
      if (priorListings) await updateListings(() => priorListings!);
      throw error;
    }
    return updated ? NextResponse.json(updated) : NextResponse.json({ error: "Submission not found" }, { status: 404 });
  } catch { return NextResponse.json({ error: "Unable to update submission" }, { status: 500 }); }
}
