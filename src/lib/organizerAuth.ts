import { createHmac, timingSafeEqual } from "node:crypto";

function authSecret() {
  const secret = process.env.LOCALPLAY_AUTH_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (process.env.NODE_ENV === "production") throw new Error("LOCALPLAY_AUTH_SECRET must contain at least 32 characters.");
  return "localplay-development-only-secret-change-me";
}

export function createSession(email: string) {
  const payload = Buffer.from(JSON.stringify({ email: email.toLowerCase(), expires: Date.now() + 7 * 86400000 })).toString("base64url");
  const signature = createHmac("sha256", authSecret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function readSession(token?: string) {
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = createHmac("sha256", authSecret()).update(payload).digest("base64url");
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try { const data = JSON.parse(Buffer.from(payload, "base64url").toString()); return data.expires > Date.now() ? data.email as string : null; } catch { return null; }
}

export function hashLoginCode(email: string, code: string) {
  return createHmac("sha256", authSecret()).update(`${email}:${code}`).digest("hex");
}
