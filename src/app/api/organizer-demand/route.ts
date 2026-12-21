import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readSession } from "../../../lib/organizerAuth";
import { readProgramInterest } from "../../../lib/programInterestStore";
import { readListings } from "../../../lib/listingStore";
import { programId } from "../../../lib/watchlist";

type Listing = {
  id: string;
  ownerEmail?: string;
  name: string;
  programTitle?: string;
  website?: string;
  address?: string;
  schedule?: string;
};

export async function GET() {
  const email = readSession((await cookies()).get("lp_organizer")?.value);
  if (!email)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const listings = await readListings() as Listing[];
  const owned = listings.filter(
    (listing) => listing.ownerEmail?.toLowerCase() === email,
  );
  const interest = await readProgramInterest();
  const listingProgramIds = new Map(owned.map((listing) => [programId({ org: listing.name, title: listing.programTitle || "", place: listing.address || "", time: listing.schedule || "Contact organizer", url: listing.website || "" }), listing]));
  const demand = Object.values(interest.demand)
    .filter(({ program }) => listingProgramIds.has(program.id))
    .sort(
      (a, b) =>
        b.searchAppearances +
        b.detailClicks +
        b.watchlistAdds +
        b.registrationClicks -
        (a.searchAppearances +
          a.detailClicks +
          a.watchlistAdds +
          a.registrationClicks),
    )
    .map(({ program, ...metrics }) => {
      const listing = listingProgramIds.get(program.id) || owned.find(
        (item) =>
          item.name.toLowerCase() === program.org.toLowerCase() &&
          item.programTitle?.toLowerCase() === program.title.toLowerCase(),
      );
      return {
        id: program.id,
        listingId: listing?.id || null,
        title: program.title,
        org: program.org,
        url: program.url,
        ...metrics,
      };
    });
  return NextResponse.json(demand);
}
