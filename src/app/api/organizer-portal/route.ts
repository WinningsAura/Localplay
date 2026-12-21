import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readSession } from "../../../lib/organizerAuth";
import { readListings, updateListings, type Listing } from "../../../lib/listingStore";
import { clientKey, phone, postalCode, rateLimit, requireSameOrigin, text, webUrl } from "../../../lib/security";

async function identity() { return readSession((await cookies()).get("lp_organizer")?.value); }
const availability = (value: unknown) => {
  const result = text(value, 40, true);
  if (!["Open", "Limited", "Waitlist", "Closed", "Check organizer"].includes(result)) throw new Error("Choose a valid availability.");
  return result;
};

export async function GET() { const email = await identity(); if (!email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); return NextResponse.json((await readListings()).filter((item) => item.ownerEmail?.toLowerCase() === email)); }

export async function POST(request: Request) {
  const email = await identity(); if (!email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const invalidOrigin = requireSameOrigin(request); if (invalidOrigin) return invalidOrigin;
  const blocked = rateLimit(`portal:${email}:${clientKey(request)}`, 30, 60 * 60 * 1000); if (blocked) return blocked;
  const body = await request.json(); let listing: Listing;
  try {
    listing = { id: randomUUID(), sourceSubmissionId: "", ownerEmail: email, icon: "📍", name: text(body.name, 150, true), programTitle: text(body.programTitle, 200, true), activity: text(body.activity, 100, true), address: text(body.address, 500, true), province: text(body.province, 100, true), municipality: text(body.municipality, 150, true), postalCode: postalCode(body.postalCode, true), phone: phone(body.phone, true), website: webUrl(body.website), schedule: text(body.schedule, 250, true), age: text(body.age, 150, true), price: text(body.price, 100, true), availability: availability(body.availability), updatedAt: new Date().toISOString() };
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid program details" }, { status: 400 }); }
  await updateListings((items) => { items.unshift(listing); return items; }); return NextResponse.json(listing, { status: 201 });
}

export async function PATCH(request: Request) {
  const email = await identity(); if (!email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const invalidOrigin = requireSameOrigin(request); if (invalidOrigin) return invalidOrigin;
  const body = await request.json(); let updated: Listing | undefined;
  try {
    await updateListings((items) => {
      const index = items.findIndex((item) => item.id === body.id && item.ownerEmail?.toLowerCase() === email); if (index < 0) return items;
      const item = items[index];
      if (body.name !== undefined) item.name = text(body.name, 150, true); if (body.programTitle !== undefined) item.programTitle = text(body.programTitle, 200, true);
      if (body.activity !== undefined) item.activity = text(body.activity, 100, true); if (body.address !== undefined) item.address = text(body.address, 500, true);
      if (body.province !== undefined) item.province = text(body.province, 100, true); if (body.municipality !== undefined) item.municipality = text(body.municipality, 150, true);
      if (body.postalCode !== undefined) item.postalCode = postalCode(body.postalCode, true); if (body.phone !== undefined) item.phone = phone(body.phone, true);
      if (body.website !== undefined) item.website = webUrl(body.website); if (body.schedule !== undefined) item.schedule = text(body.schedule, 250, true);
      if (body.age !== undefined) item.age = text(body.age, 150, true); if (body.price !== undefined) item.price = text(body.price, 100, true);
      if (body.availability !== undefined) item.availability = availability(body.availability); item.updatedAt = new Date().toISOString(); updated = item; return items;
    });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid listing" }, { status: 400 }); }
  return updated ? NextResponse.json(updated) : NextResponse.json({ error: "Listing not found" }, { status: 404 });
}

export async function DELETE(request: Request) {
  const email = await identity(); if (!email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const invalidOrigin = requireSameOrigin(request); if (invalidOrigin) return invalidOrigin;
  let id: string;
  try { id = text((await request.json()).id, 100, true); } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid listing identifier" }, { status: 400 }); }
  let removed = false;
  await updateListings((items) => { const index = items.findIndex((item) => item.id === id && item.ownerEmail?.toLowerCase() === email); if (index < 0) return items; items.splice(index, 1); removed = true; return items; });
  return removed ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Listing not found" }, { status: 404 });
}
