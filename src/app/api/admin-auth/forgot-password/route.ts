import { NextResponse } from "next/server";
import { createAdminResetToken } from "../../../../lib/adminAuth";
import { escapeHtml, sendEmail } from "../../../../lib/email";
import { clientKey, distributedRateLimit, requireSameOrigin } from "../../../../lib/security";
export async function POST(request: Request) {
  const denied = requireSameOrigin(request); if (denied) return denied;
  const limited = await distributedRateLimit(`admin-forgot:${clientKey(request)}`, 3, 60 * 60_000); if (limited) return limited;
  const address = process.env.LOCALPLAY_ADMIN_EMAIL;
  if (address) {
    try {
      const raw = await createAdminResetToken();
      if (raw) {
        const base = process.env.LOCALPLAY_PUBLIC_URL || new URL(request.url).origin;
        const url = `${base}/admin/reset-password?token=${encodeURIComponent(raw)}`;
        await sendEmail({ to: address, subject: "Reset your LocalPlay admin password", html: `<p>A password reset was requested for LocalPlay administration.</p><p><a href="${escapeHtml(url)}">Reset admin password</a></p><p>This link expires in 30 minutes. If you did not request this, ignore this email.</p>` });
      }
    } catch (error) {
      console.error("Admin password reset delivery failed.", error);
    }
  }
  return NextResponse.json({ ok: true, message: "If administrator email is configured, a reset link has been sent." });
}

