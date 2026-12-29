import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireSameOrigin, text, webUrl } from "../../../lib/security";
import { recordProgramInterestEvent } from "../../../lib/programInterestStore";
import type { WatchedProgram } from "../../../lib/watchlist";
import { mayBeInQuebec } from "../../../lib/visitorLocation";
import { operatingLimits } from "../../../lib/operatingLimits";

function programs(value: unknown, maximum: number): WatchedProgram[] {
  if (!Array.isArray(value) || value.length > maximum) throw new Error("Invalid program list.");
  return value.map((item) => {
    const row = item as Record<string, unknown>;
    return { id: text(row.id, 100, true), title: text(row.title, 200, true), org: text(row.org, 200, true), place: text(row.place, 300), time: text(row.time, 1000), age: text(row.age, 200), price: text(row.price, 100), url: webUrl(row.url), tag: text(row.tag, 100), checked: text(row.checked, 100) };
  });
}

export async function POST(request: NextRequest) {
  const originError = requireSameOrigin(request); if (originError) return originError;
  if (!operatingLimits.analyticsWrites) return NextResponse.json({ ok: true, recorded: false }, { status: 202 });
  try {
    const body = await request.json();
    // Visitors who may be in Quebec get no analytics ID, and no copy of their watchlist is kept.
    const analyticsId = mayBeInQuebec(request.headers) ? "" : request.cookies.get("localplay_analytics")?.value || randomUUID();
    const action = String(body.action || "");
    const displayed = action === "activity" || action === "search" ? programs(body.programs, 500) : [];
    const watchlist = action === "activity" ? programs(body.watchlist, 100) : action === "watchlist" ? programs(body.programs, 100) : [];
    const [eventProgram] = action === "event" ? programs([body.program], 1) : [];
    const fields = { detail: "detailClicks", watchlist: "watchlistAdds", registration: "registrationClicks" } as const;
    const eventField = action === "event" ? fields[body.event as keyof typeof fields] : undefined;
    if (!["watchlist", "activity", "search", "event"].includes(action) || (action === "event" && !eventField)) throw new Error("Invalid analytics action.");
    if (!analyticsId && action === "watchlist") return NextResponse.json({ ok: true, recorded: false }, { status: 202 });
    const eventId = action === "event" ? text(body.eventId, 100) || randomUUID() : randomUUID();
    const occurredAt = new Date().toISOString();
    await recordProgramInterestEvent({
      id: eventId, occurredAt, analyticsId, action,
      event: action === "event" ? body.event : undefined,
      programs: action === "event" ? [eventProgram] : displayed,
      watchlist: action === "watchlist" || action === "activity" ? watchlist : undefined,
    }, (data) => {
      if (data.processedEventIds[eventId]) return;
      data.processedEventIds[eventId] = occurredAt;
      const addDemand = (program: WatchedProgram, field: "searchAppearances" | "detailClicks" | "watchlistAdds" | "registrationClicks") => {
        const current = data.demand[program.id] || { program, searchAppearances: 0, detailClicks: 0, watchlistAdds: 0, registrationClicks: 0 };
        current.program = program;
        current[field] += 1;
        data.demand[program.id] = current;
      };
      if (analyticsId && (action === "watchlist" || action === "activity")) data.anonymousWatchlists[analyticsId] = watchlist;
      for (const program of displayed) {
        const current = data.searches[program.id];
        data.searches[program.id] = { program, count: (current?.count || 0) + 1 };
        addDemand(program, "searchAppearances");
      }
      if (eventProgram && eventField) addDemand(eventProgram, eventField);
    });
    const response = NextResponse.json({ ok: true });
    if (analyticsId) response.cookies.set("localplay_analytics", analyticsId, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
    return response;
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to record analytics." }, { status: 400 }); }
}
