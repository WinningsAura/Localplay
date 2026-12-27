import { NextResponse } from "next/server";
import { changeAdminPassword, validNewPassword } from "../../../../lib/adminAuth";
import { clientKey, distributedRateLimit, requireAdmin, requireSameOrigin } from "../../../../lib/security";
export async function POST(request: Request) {
  const denied = (await requireAdmin(request)) || requireSameOrigin(request); if (denied) return denied;
  const limited = await distributedRateLimit(`admin-password:${clientKey(request)}`, 5, 30 * 60_000); if (limited) return limited;
  try { const body = await request.json(); const next = validNewPassword(body.newPassword); if (next !== body.confirmPassword) throw new Error("The new passwords do not match."); if (!(await changeAdminPassword(body.currentPassword, next))) return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 }); const response = NextResponse.json({ ok: true }); response.cookies.delete("localplay_admin"); return response; }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to change password." }, { status: 400 }); }
}

