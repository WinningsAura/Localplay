import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { addContactMessage, deleteContactMessage, readContactMessages, setContactMessageStatus } from "../../../lib/contactMessageStore";
import { contactTopics } from "../../../lib/contactTopics";
import { clientKey, email, rateLimit, requireAdmin, requireSameOrigin, text } from "../../../lib/security";

const noStore = { headers: { "Cache-Control": "private, no-store" } };
const failure = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  const invalidOrigin = requireSameOrigin(request); if (invalidOrigin) return invalidOrigin;
  const blocked = rateLimit(`contact:${clientKey(request)}`, 5, 60 * 60 * 1000); if (blocked) return blocked;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return failure("Send a JSON request.", 400);
  // People never see this field, so only automated senders fill it in.
  if (body.website) return NextResponse.json({ ok: true }, { status: 201 });
  let message;
  try {
    const topic = text(body.topic, 60, true);
    if (!(contactTopics as readonly string[]).includes(topic)) throw new Error("Choose a topic.");
    message = { topic, name: text(body.name, 150, true), email: email(body.email), message: text(body.message, 4000, true) };
  } catch (error) { return failure(error instanceof Error ? error.message : "Check the form and try again.", 400); }
  try {
    await addContactMessage({ id: randomUUID(), receivedAt: new Date().toISOString(), ...message, status: "new" });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error("Contact message was not saved.", error);
    return failure("Your message could not be sent. Please try again later.", 503);
  }
}

export async function GET(request: Request) {
  const denied = await requireAdmin(request); if (denied) return denied;
  return NextResponse.json({ messages: await readContactMessages() }, noStore);
}

export async function PATCH(request: Request) {
  const denied = (await requireAdmin(request)) || requireSameOrigin(request); if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (typeof body?.id !== "string" || !["new", "done"].includes(body.status)) return failure("Send an id and a status.", 400);
  return await setContactMessageStatus(body.id, body.status) ? NextResponse.json({ ok: true }) : failure("Message not found.", 404);
}

export async function DELETE(request: Request) {
  const denied = (await requireAdmin(request)) || requireSameOrigin(request); if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (typeof body?.id !== "string") return failure("Send an id.", 400);
  return await deleteContactMessage(body.id) ? NextResponse.json({ ok: true }) : failure("Message not found.", 404);
}
