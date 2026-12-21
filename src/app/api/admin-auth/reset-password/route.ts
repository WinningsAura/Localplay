import { NextResponse } from "next/server";
import { resetAdminPassword, validNewPassword } from "../../../../lib/adminAuth";
import { clientKey, distributedRateLimit, requireSameOrigin } from "../../../../lib/security";
export async function POST(request: Request) {
  const denied = requireSameOrigin(request); if (denied) return denied;
  const limited = await distributedRateLimit(`admin-reset:${clientKey(request)}`, 5, 30 * 60_000); if (limited) return limited;
  try { const body = await request.json(); const password = validNewPassword(body.password); if (password !== body.confirmPassword) throw new Error("The passwords do not match."); if (!(await resetAdminPassword(String(body.token || ""), password))) return NextResponse.json({ error: "This reset link is invalid or expired." }, { status: 400 }); return NextResponse.json({ ok: true }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to reset password." }, { status: 400 }); }
}
