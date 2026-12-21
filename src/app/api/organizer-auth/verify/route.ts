import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createSession, hashLoginCode } from "../../../../lib/organizerAuth";
import { updateOrganizerCodes } from "../../../../lib/organizerCodeStore";
import { clientKey, distributedRateLimit, email as validEmail, requireSameOrigin } from "../../../../lib/security";

export async function POST(request: Request) {
  const invalidOrigin = requireSameOrigin(request); if (invalidOrigin) return invalidOrigin;
  const blocked = await distributedRateLimit(`login-verify:${clientKey(request)}`, 10, 15 * 60 * 1000); if (blocked) return blocked;
  const body = await request.json(); let email: string;
  try { email = validEmail(body.email); } catch { return NextResponse.json({ error: "Invalid or expired code." }, { status: 401 }); }
  const code = String(body.code ?? ""); if (!/^\d{6}$/.test(code)) return NextResponse.json({ error: "Invalid or expired code." }, { status: 401 });
  let valid = false;
  try {
    await updateOrganizerCodes((codes) => {
      const record = codes[email]; const expired = !record || record.expires < Date.now() || record.attempts >= 5;
      if (!expired && record.hash === hashLoginCode(email, code)) { valid = true; delete codes[email]; return codes; }
      if (record) { record.attempts += 1; if (record.attempts >= 5 || record.expires < Date.now()) delete codes[email]; }
      return codes;
    });
  } catch {
    return NextResponse.json({ error: "Organizer sign-in is temporarily read-only while storage is unavailable." }, { status: 503 });
  }
  if (!valid) return NextResponse.json({ error: "Invalid or expired code." }, { status: 401 });
  (await cookies()).set("lp_organizer", createSession(email), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7 * 86400, path: "/" });
  return NextResponse.json({ ok: true });
}
