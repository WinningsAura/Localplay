import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { readOutboundClicks, recordOutboundClickAggregate } from "../../../lib/outboundClickStore";
import { clientKey, rateLimit, requireAdmin, requireSameOrigin, text, webUrl } from "../../../lib/security";

const kinds = new Set(["program", "organizer", "advertisement", "official-source"]);

export async function POST(request: NextRequest) {
  const originError = requireSameOrigin(request); if (originError) return originError;
  const limited = rateLimit(`outbound:${clientKey(request)}`, 240, 60_000); if (limited) return limited;
  try {
    const body = await request.json();
    const targetUrl = webUrl(body.targetUrl);
    const parsed = new URL(targetUrl);
    const kind = text(body.kind, 30, true) as "program" | "organizer" | "advertisement" | "official-source";
    if (!kinds.has(kind)) throw new Error("Invalid outbound click type.");
    const sourceId = text(body.sourceId, 150);
    const label = text(body.label, 250);
    const key = createHash("sha256").update(`${kind}|${sourceId}|${targetUrl}`).digest("hex").slice(0, 32);
    await recordOutboundClickAggregate({ key, targetUrl, hostname: parsed.hostname.replace(/^www\./, "").toLowerCase(), kind, sourceId, label });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to record click." }, { status: 400 });
  }
}

export async function GET(request: NextRequest) {
  const authError = await requireAdmin(request); if (authError) return authError;
  const items = await readOutboundClicks();
  return NextResponse.json(items.sort((a, b) => b.clicks - a.clicks));
}
