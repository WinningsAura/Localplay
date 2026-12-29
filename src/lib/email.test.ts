import assert from "node:assert/strict";
import test from "node:test";
import { EmailDeliveryError, sendEmail } from "./email";

test("a refused email logs the reason without the address and shows a safe message", async (context) => {
  process.env.RESEND_API_KEY = "test";
  process.env.LOCALPLAY_EMAIL_FROM = "LocalPlay <test@example.com>";
  context.mock.method(globalThis, "fetch", async () => Response.json({ name: "validation_error", message: "You can only send testing emails to your own email address (owner@example.com)." }, { status: 403 }));
  const log = context.mock.method(console, "error", () => undefined);
  await assert.rejects(sendEmail({ to: "a@example.com", subject: "s", html: "h" }), EmailDeliveryError);
  const logged = log.mock.calls[0].arguments.join(" ");
  assert.match(logged, /403 validation_error You can only send testing emails/);
  assert.doesNotMatch(logged, /@/);
});
