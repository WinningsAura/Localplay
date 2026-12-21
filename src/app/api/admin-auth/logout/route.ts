import { NextResponse } from "next/server";
import { requireSameOrigin } from "../../../../lib/security";
export async function POST(request: Request) { const denied = requireSameOrigin(request); if (denied) return denied; const response = NextResponse.json({ ok: true }); response.cookies.delete("localplay_admin"); return response; }

