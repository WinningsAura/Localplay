import { NextResponse } from "next/server";
import { searchCatalog } from "../../../lib/programCatalog";

function finiteNumber(value: string | null) {
  if (!value) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const result = searchCatalog({
    activity: params.get("activity") || undefined,
    location: params.get("location") || undefined,
    province: params.get("province") || undefined,
    age: params.get("age") || undefined,
    browse: params.get("browse") || undefined,
    program: params.get("program") || undefined,
    resultActivity: params.get("resultActivity") || undefined,
    resultLocation: params.get("resultLocation") || undefined,
    organizer: params.get("organizer") || undefined,
    cost: params.get("cost") || undefined,
    ageBand: params.get("ageBand") || undefined,
    weekDay: params.get("weekDay") || undefined,
    sessions: params.get("sessions") || undefined,
    free: params.get("free") || undefined,
    latitude: finiteNumber(params.get("latitude")),
    longitude: finiteNumber(params.get("longitude")),
    page: finiteNumber(params.get("page")),
    pageSize: finiteNumber(params.get("pageSize")),
  });
  return NextResponse.json(result, {
    headers: {
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
