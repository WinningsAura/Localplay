import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readSession } from "../../../../lib/organizerAuth";
import {
  requireAdmin,
  requireSameOrigin,
  text,
  webUrl,
} from "../../../../lib/security";
import {
  readAdvertisements,
  updateAdvertisements,
  type Advertisement,
} from "../../../../lib/advertisementStore";
import { programId } from "../../../../lib/watchlist";
import { readListings } from "../../../../lib/listingStore";

type Listing = {
  id: string;
  ownerEmail?: string;
  name: string;
  programTitle?: string;
  municipality: string;
  province: string;
  website: string;
  address: string;
  schedule?: string;
};
const listingTarget = (listing: Listing) => {
  const id = programId({
    org: listing.name,
    title: listing.programTitle || "",
    place: listing.address,
    time: listing.schedule || "Contact organizer",
    url: listing.website,
  });
  return `/?program=${encodeURIComponent(id)}#listing-${id}`;
};
async function actor(request: Request) {
  if (!(await requireAdmin(request))) return { type: "admin" as const, email: "" };
  const email = readSession((await cookies()).get("lp_organizer")?.value);
  return email ? { type: "organizer" as const, email } : null;
}
async function listings() { return await readListings() as Listing[]; }
export async function GET(request: Request) {
  const who = await actor(request);
  if (!who)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const all = await readAdvertisements();
  const programs = (await listings())
    .filter(
      (x) => who.type === "admin" || x.ownerEmail?.toLowerCase() === who.email,
    )
    .filter((x) => x.programTitle)
    .map((x) => ({
      id: x.id,
      title: x.programTitle,
      org: x.name,
      community: x.municipality,
      province: x.province,
      targetUrl: listingTarget(x),
    }));
  return NextResponse.json({
    actorType: who.type,
    advertisements:
      who.type === "admin"
        ? all
        : all.filter((x) => x.ownerEmail === who.email),
    programs,
  });
}
export async function POST(request: Request) {
  const who = await actor(request);
  if (!who)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const invalid = requireSameOrigin(request);
  if (invalid) return invalid;
  try {
    const body = await request.json();
    const owned = await listings();
    if (!["program", "generic"].includes(body.kind)) throw new Error("Choose an advertisement type.");
    const listing =
      body.kind === "program"
        ? owned.find(
            (x) =>
              x.id === body.listingId &&
              (who.type === "admin" ||
                x.ownerEmail?.toLowerCase() === who.email),
          )
        : undefined;
    if (body.kind === "program" && !listing)
      throw new Error("Select an available program.");
    const startsAt = text(body.startsAt, 40);
    const endsAt = text(body.endsAt, 40);
    if ((startsAt && !/^\d{4}-\d{2}-\d{2}$/.test(startsAt)) || (endsAt && !/^\d{4}-\d{2}-\d{2}$/.test(endsAt))) throw new Error("Enter valid campaign dates.");
    if (startsAt && endsAt && startsAt > endsAt) throw new Error("The end date must be on or after the start date.");
    const imageUrl = text(body.imageUrl, 1000) ? webUrl(body.imageUrl) : "";
    const item: Advertisement = {
      id: randomUUID(),
      ownerType: who.type,
      ownerEmail: who.email || undefined,
      kind: body.kind === "program" ? "program" : "generic",
      listingId: listing?.id,
      slot: "search-results",
      community: text(listing?.municipality || body.community, 150, true),
      province: text(listing?.province || body.province, 100, true),
      headline: text(listing?.programTitle || body.headline, 120, true),
      body: text(
        body.body || `${listing?.name || "Local advertiser"} · Promoted`,
        240,
        true,
      ),
      imageUrl,
      targetUrl: listing ? listingTarget(listing) : webUrl(body.targetUrl),
      alt: text(body.alt || body.headline || listing?.programTitle, 180, true),
      active: who.type === "admin" && body.active === true,
      startsAt,
      endsAt,
      createdAt: new Date().toISOString(),
    };
    await updateAdvertisements((all) => { all.unshift(item); return all; });
    return NextResponse.json(item, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Invalid advertisement",
      },
      { status: 400 },
    );
  }
}
export async function PATCH(request: Request) {
  const who = await actor(request);
  if (!who) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (who.type !== "admin") return NextResponse.json({ error: "Administrator review is required to activate advertisements." }, { status: 403 });
  const invalid = requireSameOrigin(request); if (invalid) return invalid;
  try {
    const body = await request.json();
    const id = text(body.id, 100, true);
    let updated: Advertisement | undefined;
    await updateAdvertisements((all) => {
      const item = all.find((entry) => entry.id === id);
      if (!item) return all;
      item.active = body.active === true;
      updated = item;
      return all;
    });
    return updated ? NextResponse.json(updated) : NextResponse.json({ error: "Advertisement not found" }, { status: 404 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update advertisement" }, { status: 400 }); }
}

export async function DELETE(request: Request) {
  const who = await actor(request);
  if (!who)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const invalid = requireSameOrigin(request);
  if (invalid) return invalid;
  const { id } = await request.json();
  let removed = false;
  await updateAdvertisements((all) => {
    const item = all.find((x) => x.id === id);
    if (!item || (who.type !== "admin" && item.ownerEmail !== who.email)) return all;
    removed = true; return all.filter((x) => x.id !== id);
  });
  if (!removed)
    return NextResponse.json(
      { error: "Advertisement not found" },
      { status: 404 },
    );
  return NextResponse.json({ ok: true });
}
