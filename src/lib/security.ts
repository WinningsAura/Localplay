import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { readAdminAuth } from "./adminAuth";
import { consumeDurableRateLimit } from "./durableStore";

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function clientKey(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }
  current.count += 1;
  if (current.count <= limit) return null;
  return NextResponse.json(
    { error: "Too many requests. Please try again later." },
    { status: 429, headers: { "Retry-After": String(Math.ceil((current.resetAt - now) / 1000)) } },
  );
}

export async function distributedRateLimit(key: string, limit: number, windowMs: number) {
  try {
    const result = await consumeDurableRateLimit(key, windowMs);
    if (result.count <= limit) return null;
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(result.retry_after) } },
    );
  } catch {
    // Durable storage may be intentionally suspended; retain process-local protection in read-only mode.
    return rateLimit(key, limit, windowMs);
  }
}

export function requireSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  try {
    const supplied = new URL(origin);
    const requestUrl = new URL(request.url);
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const host = forwardedHost || request.headers.get("host") || requestUrl.host;
    const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const protocol = forwardedProtocol || requestUrl.protocol.replace(":", "");
    if (supplied.host === host && supplied.protocol === `${protocol}:`) return null;
  } catch {}
  return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
}

export async function requireAdmin(request: Request) {
  const cookie = request.headers.get("cookie")?.split(";").map((item) => item.trim()).find((item) => item.startsWith("localplay_admin="))?.slice("localplay_admin=".length);
  // Check the signature first so requests without a valid cookie never reach the database.
  const sessionUsername = cookie ? verifyAdminSession(cookie) : null;
  if (sessionUsername) {
    try {
      if (sessionUsername === await currentAdminUsername()) return null;
    } catch (error) {
      console.error("Admin session check failed.", error);
      return NextResponse.json({ error: "Admin access is temporarily unavailable." }, { status: 503 });
    }
  }
  if (!process.env.LOCALPLAY_ADMIN_USERNAME || !process.env.LOCALPLAY_ADMIN_PASSWORD) {
    return NextResponse.json({ error: "Admin access is not configured." }, { status: 503 });
  }
  return unauthorized();
}

// The stored account is authoritative. The environment variable only seeds it, and
// stands in when no stored account is readable, such as in read-only mode.
async function currentAdminUsername() {
  return (await readAdminAuth())?.username ?? process.env.LOCALPLAY_ADMIN_USERNAME;
}

/** Authorizes the data API. It stays disabled until a key of at least 32 characters is configured. */
export function requireDataApiKey(request: Request) {
  const expected = process.env.LOCALPLAY_DATA_API_KEY || "";
  if (expected.length < 32) return NextResponse.json({ error: "The data API is not enabled." }, { status: 503 });
  const supplied = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1] || "";
  if (safeEqual(expected, supplied)) return null;
  return rateLimit(`data-api:${clientKey(request)}`, 20, 15 * 60_000) || unauthorized();
}

/** Accepts an administrator session or, when one is sent, the data API key. */
export async function requireAdminOrDataApiKey(request: Request) {
  return request.headers.has("authorization") ? requireDataApiKey(request) : requireAdmin(request);
}

export function createAdminSession(username: string) {
  const secret = process.env.LOCALPLAY_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("Admin sessions are not configured.");
  const payload = Buffer.from(JSON.stringify({ username, expiresAt: Date.now() + 12 * 60 * 60_000 })).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}
function verifyAdminSession(value: string): string | null {
  const secret = process.env.LOCALPLAY_AUTH_SECRET; if (!secret) return null;
  const [payload, supplied] = value.split("."); if (!payload || !supplied) return null;
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  if (!safeEqual(expected, supplied)) return null;
  try { const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); return data.expiresAt > Date.now() && typeof data.username === "string" ? data.username : null; } catch { return null; }
}

function unauthorized() {
  return NextResponse.json(
    { error: "Admin authorization required." },
    { status: 401 },
  );
}

export function text(value: unknown, maximum: number, required = false) {
  const result = typeof value === "string" ? value.trim() : "";
  if (required && !result) throw new Error("A required field is missing.");
  if (result.length > maximum) throw new Error(`A field exceeds the ${maximum}-character limit.`);
  return result;
}

export function email(value: unknown) {
  const result = text(value, 254, true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) throw new Error("Enter a valid email address.");
  return result;
}

export function postalCode(value: unknown, required = false) {
  const result = text(value, 7, required).toUpperCase().replace(/\s+/g, "");
  if (!result) return "";
  if (!/^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z]\d[ABCEGHJ-NPRSTV-Z]\d$/.test(result)) {
    throw new Error("Enter a valid Canadian postal code.");
  }
  return `${result.slice(0, 3)} ${result.slice(3)}`;
}

export function phone(value: unknown, required = false) {
  const result = text(value, 40, required);
  if (!result) return "";
  if (result.replace(/\D/g, "").length < 7) throw new Error("Enter a valid phone number with at least seven digits.");
  return result;
}

export function webUrl(value: unknown) {
  let result = text(value, 2048);
  if (!result) return "";
  if (/^https?:\/\/(?:www\.)?\/?$/i.test(result)) {
    throw new Error("Enter a website domain name.");
  }
  if (!/^https?:\/\//i.test(result)) {
    result = `https://${/^www\./i.test(result) ? "" : "www."}${result}`;
  }
  let parsed: URL;
  try { parsed = new URL(result); } catch { throw new Error("Enter a valid website URL."); }
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error("Website URLs must use http or https.");
  return parsed.toString();
}

export function opaqueHash(value: string) {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}
