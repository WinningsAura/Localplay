import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireSameOrigin } from "../../../../lib/security";

export async function POST(request: Request) {
  const invalidOrigin = requireSameOrigin(request);
  if (invalidOrigin) return invalidOrigin;
  (await cookies()).set("lp_organizer", "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 0, path: "/" });
  return NextResponse.json({ ok: true });
}
