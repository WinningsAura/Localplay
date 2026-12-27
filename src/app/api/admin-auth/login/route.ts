import { NextResponse } from "next/server";
import { adminMustChangePassword, verifyAdminCredentials } from "../../../../lib/adminAuth";
import { clientKey, createAdminSession, distributedRateLimit, requireSameOrigin, text } from "../../../../lib/security";

export async function POST(request: Request) {
  const originError = requireSameOrigin(request); if (originError) return originError;
  const limited = await distributedRateLimit(`admin-login:${clientKey(request)}`, 8, 15 * 60_000); if (limited) return limited;
  const body = await request.json(); const username = text(body.username, 150); const password = typeof body.password === "string" ? body.password : "";
  let verified: boolean, mustChangePassword: boolean;
  try {
    verified = await verifyAdminCredentials(username, password);
    mustChangePassword = verified && await adminMustChangePassword();
  } catch (error) {
    console.error("Admin sign-in could not reach account storage.", error);
    return NextResponse.json({ error: "Admin sign-in is unavailable because account storage cannot be reached. Check the database configuration." }, { status: 503 });
  }
  if (!verified) return NextResponse.json({ error: "Incorrect username or password." }, { status: 401 });
  const response = NextResponse.json({ ok: true, mustChangePassword });
  response.cookies.set("localplay_admin", createAdminSession(username), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 12 * 60 * 60 });
  return response;
}
