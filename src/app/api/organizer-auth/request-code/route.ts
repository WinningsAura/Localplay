import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { escapeHtml, sendEmail } from "../../../../lib/email";
import { readListings } from "../../../../lib/listingStore";
import { hashLoginCode } from "../../../../lib/organizerAuth";
import { updateOrganizerCodes } from "../../../../lib/organizerCodeStore";
import { clientKey, distributedRateLimit, email as validEmail, requireSameOrigin } from "../../../../lib/security";

export async function POST(request: Request) {
  const invalidOrigin = requireSameOrigin(request); if (invalidOrigin) return invalidOrigin;
  const blocked = await distributedRateLimit(`login-request:${clientKey(request)}`, 5, 15 * 60 * 1000); if (blocked) return blocked;
  if (process.env.NODE_ENV === "production" && (!process.env.RESEND_API_KEY || !process.env.LOCALPLAY_EMAIL_FROM)) {
    return NextResponse.json({ error: "Organizer email sign-in is temporarily unavailable. Contact LocalPlay support." }, { status: 503 });
  }
  const { email: rawEmail } = await request.json(); let email: string;
  try { email = validEmail(rawEmail); } catch { return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 }); }
  const exists = (await readListings()).some((item) => item.ownerEmail?.toLowerCase() === email);
  const isDevelopment = process.env.NODE_ENV === "development";
  if (!exists && !isDevelopment) return NextResponse.json({ ok: true });
  const code = String(randomInt(100000, 1000000));
  try {
    await updateOrganizerCodes((codes) => ({ ...codes, [email]: { hash: hashLoginCode(email, code), expires: Date.now() + 10 * 60_000, attempts: 0 } }));
  } catch {
    return NextResponse.json({ error: "Organizer sign-in is temporarily read-only while storage is unavailable." }, { status: 503 });
  }
  try {
    await sendEmail({ to: email, subject: "Your LocalPlay organizer sign-in code", html: `<p>Your LocalPlay sign-in code is:</p><p style="font-size:24px;font-weight:700;letter-spacing:4px">${escapeHtml(code)}</p><p>This code expires in 10 minutes.</p>` });
  } catch {
    await updateOrganizerCodes((codes) => { delete codes[email]; return codes; });
    return NextResponse.json({ error: "Unable to send the sign-in email. Try again later." }, { status: 503 });
  }
  return NextResponse.json({ ok: true, developmentCode: isDevelopment ? code : undefined });
}
