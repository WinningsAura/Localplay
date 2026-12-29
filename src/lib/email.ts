/** Safe to show to visitors. The real reason is in the server log. */
export class EmailDeliveryError extends Error {
  constructor() { super("We couldn’t send the email right now. Please try again later."); }
}

type EmailMessage = { to: string; subject: string; html: string };

export async function sendEmail(message: EmailMessage, idempotencyKey?: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.LOCALPLAY_EMAIL_FROM;
  if (!apiKey || !from) {
    if (process.env.NODE_ENV === "production") throw new Error("Email delivery is not configured.");
    console.info("[LocalPlay development email]", message);
    return;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
    body: JSON.stringify({ from, ...message }),
  });
  if (!response.ok) {
    // Resend says why, such as an unverified sender domain. Its message can name an email address.
    const reason = await response.json().catch(() => null) as { name?: string; message?: string } | null;
    console.error("Resend refused an email.", response.status, reason?.name || "", String(reason?.message || "").replace(/[^\s@()<>]+@[^\s@()<>]+/g, "[email]").slice(0, 300));
    throw new EmailDeliveryError();
  }
}

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

