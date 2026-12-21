import { NextResponse } from "next/server";
import { adminMustChangePassword, verifyAdminCredentials } from "../../../../lib/adminAuth";
import { clientKey, createAdminSession, distributedRateLimit, requireSameOrigin, text } from "../../../../lib/security";

export async function POST(request: Request) {
  const originError = requireSameOrigin(request); if (originError) return originError;
  const limited = await distributedRateLimit(`admin-login:${clientKey(request)}`, 8, 15 * 60_000); if (limited) return limited;
  const body = await request.json(); const username = text(body.username, 150); const password = typeof body.password === "string" ? body.password : "";
  if (!(await verifyAdminCredentials(username, password))) return NextResponse.json({ error: "Incorrect username or password." }, { status: 401 });
  const response = NextResponse.json({ ok: true, mustChangePassword: await adminMustChangePassword() });
  response.cookies.set("localplay_admin", createAdminSession(username), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 12 * 60 * 60 });
  return response;
}
