import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { readBundledListings, readListings, updateListings, type Listing } from "../../../lib/listingStore";
import { withOfficialTown } from "../../../lib/townNames";
import { phone, postalCode, requireAdmin, requireSameOrigin, text, webUrl } from "../../../lib/security";

export async function GET(request: Request) {
  const admin = (await requireAdmin(request)) === null;
  const items = admin ? await readListings() : await readBundledListings();
  if (admin) return NextResponse.json(items, { headers: { "Cache-Control": "private, no-store" } });
  return NextResponse.json(
    items.map((item) => {
      const { id, icon, name, activity, address, province, municipality, postalCode = "", phone = "", website } = withOfficialTown(item);
      const coordinates = item as Listing & { latitude?: unknown; longitude?: unknown };
      const latitude = typeof coordinates.latitude === "number" && Number.isFinite(coordinates.latitude) && coordinates.latitude >= -90 && coordinates.latitude <= 90
        ? Math.round(coordinates.latitude * 10_000) / 10_000
        : undefined;
      const longitude = typeof coordinates.longitude === "number" && Number.isFinite(coordinates.longitude) && coordinates.longitude >= -180 && coordinates.longitude <= 180
        ? Math.round(coordinates.longitude * 10_000) / 10_000
        : undefined;
      return {
        id, icon, name, activity, address, province, municipality, postalCode, phone, website,
        ...(latitude !== undefined && longitude !== undefined ? { latitude, longitude } : {}),
      };
    }),
    { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } },
  );
}

export async function POST(request: Request) {
  const denied = await requireAdmin(request); if (denied) return denied;
  const invalidOrigin = requireSameOrigin(request); if (invalidOrigin) return invalidOrigin;
  const body = await request.json();
  let listing!: Listing;
  try {
    await updateListings((items) => {
      const existing = body.sourceSubmissionId ? items.findIndex((item) => item.sourceSubmissionId === body.sourceSubmissionId) : -1;
      listing = {
        id: existing >= 0 ? items[existing].id : randomUUID(), sourceSubmissionId: text(body.sourceSubmissionId, 100),
        ownerEmail: text(body.ownerEmail ?? (existing >= 0 ? items[existing].ownerEmail : ""), 254), icon: text(body.icon, 8) || "📍",
        name: text(body.name, 150, true), programTitle: text(body.programTitle, 200), activity: text(body.activity, 100, true), address: text(body.address, 500, true),
        province: text(body.province, 100, true), municipality: text(body.municipality, 150, true), postalCode: postalCode(body.postalCode, true),
        phone: phone(body.phone), website: webUrl(body.website), schedule: text(body.schedule, 250), age: text(body.age, 150), price: text(body.price, 100), availability: text(body.availability, 40), updatedAt: new Date().toISOString(),
      };
      if (existing >= 0) items[existing] = listing; else items.unshift(listing);
      return items;
    });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid listing" }, { status: 400 }); }
  return NextResponse.json(listing);
}

export async function PATCH(request: Request) {
  const denied = await requireAdmin(request); if (denied) return denied;
  const invalidOrigin = requireSameOrigin(request); if (invalidOrigin) return invalidOrigin;
  const body = await request.json(); let listing: Listing | undefined;
  try {
    await updateListings((items) => {
      const index = items.findIndex((item) => item.id === body.id); if (index < 0) return items;
      items[index] = { ...items[index], icon: body.icon === undefined ? items[index].icon : text(body.icon, 8), name: body.name === undefined ? items[index].name : text(body.name, 150, true), activity: body.activity === undefined ? items[index].activity : text(body.activity, 100, true), address: body.address === undefined ? items[index].address : text(body.address, 500, true), province: body.province === undefined ? items[index].province : text(body.province, 100, true), municipality: body.municipality === undefined ? items[index].municipality : text(body.municipality, 150, true), postalCode: body.postalCode === undefined ? items[index].postalCode : postalCode(body.postalCode, true), phone: body.phone === undefined ? items[index].phone : phone(body.phone), website: body.website === undefined ? items[index].website : webUrl(body.website) };
      listing = items[index]; return items;
    });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid listing" }, { status: 400 }); }
  return listing ? NextResponse.json(listing) : NextResponse.json({ error: "Listing not found" }, { status: 404 });
}

export async function DELETE(request: Request) {
  const denied = await requireAdmin(request); if (denied) return denied;
  const invalidOrigin = requireSameOrigin(request); if (invalidOrigin) return invalidOrigin;
  const { id } = await request.json(); let removed = false; let linkedSubmission = false;
  try {
    await updateListings((items) => {
      const item = items.find((entry) => entry.id === id);
      linkedSubmission = Boolean(item?.sourceSubmissionId);
      if (!item || linkedSubmission) return items;
      removed = true;
      return items.filter((entry) => entry.id !== id);
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to remove listing" }, { status: 503 });
  }
  if (linkedSubmission) return NextResponse.json({ error: "Change the linked submission to pending or rejected to unpublish this listing." }, { status: 409 });
  return removed ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Listing not found" }, { status: 404 });
}
