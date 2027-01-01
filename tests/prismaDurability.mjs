import crypto from "node:crypto";
import pg from "pg";

const base = process.env.LOCALPLAY_TEST_URL || "http://127.0.0.1:3020";
const connectionString = process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!connectionString) throw new Error("A PostgreSQL connection is required.");
if (!process.env.LOCALPLAY_ADMIN_USERNAME || !process.env.LOCALPLAY_ADMIN_PASSWORD) throw new Error("Admin test credentials are required.");

const db = new pg.Client({ connectionString });
await db.connect();
const keys = ["organizer-submissions", "listings", "program-interest", "watchlist-subscribers"];
const originals = new Map();
for (const key of keys) {
  const result = await db.query("SELECT value FROM localplay_documents WHERE key = $1", [key]);
  originals.set(key, result.rows[0]?.value);
}

const marker = Date.now().toString(36);
const email = `localplay-e2e-${marker}@example.com`;
const analyticsId = `analytics-${marker}`;
const eventId = `event-${marker}`;
const rawSession = crypto.randomBytes(32).toString("base64url");
const sessionHash = crypto.createHash("sha256").update(rawSession).digest("hex");
const program = {
  id: `program-${marker}`,
  title: "Migration verification program",
  org: "LocalPlay test",
  place: "Toronto, Ontario",
  time: "Saturday",
  age: "All ages",
  price: "Free",
  url: "https://example.com/program",
  tag: "Test",
  checked: "Dec 21, 2026",
};
const checks = [];
function assert(ok, message, detail = "") {
  if (!ok) throw new Error(`${message}${detail ? `: ${detail}` : ""}`);
  checks.push(message);
}
async function request(path, options = {}) {
  const response = await fetch(base + path, options);
  const data = await response.json().catch(() => ({}));
  return { response, data };
}

try {
  const login = await request("/api/admin-auth/login", {
    method: "POST",
    headers: { "content-type": "application/json", origin: base, "x-forwarded-for": "127.0.0.42" },
    body: JSON.stringify({ username: process.env.LOCALPLAY_ADMIN_USERNAME, password: process.env.LOCALPLAY_ADMIN_PASSWORD }),
  });
  assert(login.response.ok, "admin authentication", `${login.response.status} ${login.data.error || ""}`);
  const adminCookie = (login.response.headers.get("set-cookie") || "").split(";")[0];
  assert(adminCookie.startsWith("localplay_admin="), "admin session persistence");

  const created = await request("/api/organizer-submissions", {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({
      organization: "LocalPlay migration test", contactName: "Test Operator", email, phone: "4165550101",
      website: "https://example.com", activity: "Recreation", location: "123 Test Street", province: "Ontario",
      municipality: "Toronto", postalCode: "M5V 3A8", listingMethod: "manual", programTitle: program.title,
      schedule: "Saturday", age: "All ages", price: "Free", availability: "Open",
    }),
  });
  assert(created.response.ok, "submission persistence", `${created.response.status} ${created.data.error || ""}`);
  const listed = await request("/api/organizer-submissions", { headers: { cookie: adminCookie } });
  const submission = listed.data.find?.((item) => item.email === email);
  assert(Boolean(submission), "admin submission retrieval");

  const approved = await request("/api/organizer-submissions", {
    method: "PATCH", headers: { "content-type": "application/json", origin: base, cookie: adminCookie },
    body: JSON.stringify({ id: submission.id, action: "approve-and-publish" }),
  });
  assert(approved.response.ok && approved.data.status === "approved", "moderation and publishing", `${approved.response.status} ${approved.data.error || ""}`);
  const live = await request("/api/listings", { headers: { cookie: adminCookie } });
  assert(live.data.some?.((item) => item.sourceSubmissionId === submission.id), "published listing persistence");

  const rejected = await request("/api/organizer-submissions", {
    method: "PATCH", headers: { "content-type": "application/json", origin: base, cookie: adminCookie },
    body: JSON.stringify({ id: submission.id, status: "rejected" }),
  });
  assert(rejected.response.ok && rejected.data.status === "rejected", "publication rollback", `${rejected.response.status} ${rejected.data.error || ""}`);
  const rolledBack = await request("/api/listings", { headers: { cookie: adminCookie } });
  assert(!rolledBack.data.some?.((item) => item.sourceSubmissionId === submission.id), "rolled-back listing removal");

  const subscribers = structuredClone(originals.get("watchlist-subscribers") || []);
  subscribers.push({
    id: `subscriber-${marker}`, email, verifiedAt: new Date().toISOString(), consentedAt: new Date().toISOString(),
    sessionHash, watchlist: [], notifiedSnapshots: {}, analyticsId,
  });
  await db.query("UPDATE localplay_documents SET value = $2::jsonb, updated_at = NOW() WHERE key = $1", ["watchlist-subscribers", JSON.stringify(subscribers)]);
  const watchCookie = `localplay_watchlist=${rawSession}`;
  const watchSave = await request("/api/watchlist", {
    method: "POST", headers: { "content-type": "application/json", origin: base, cookie: watchCookie }, body: JSON.stringify({ add: [program] }),
  });
  assert(watchSave.response.ok, "synchronized watchlist write", `${watchSave.response.status} ${watchSave.data.error || ""}`);
  const watchGet = await request("/api/watchlist", { headers: { cookie: watchCookie } });
  assert(watchGet.data.verified && watchGet.data.watchlist?.[0]?.title === program.title, "synchronized watchlist read");
  const watchDelete = await request("/api/watchlist", { method: "DELETE", headers: { origin: base, cookie: watchCookie } });
  assert(watchDelete.response.ok, "synchronized watchlist delete");

  const interest = await request("/api/program-interest", {
    method: "POST", headers: { "content-type": "application/json", origin: base, cookie: `localplay_analytics=${analyticsId}` },
    body: JSON.stringify({ action: "event", event: "detail", eventId, program }),
  });
  assert(interest.response.ok && interest.data.recorded !== false, "analytics persistence request", JSON.stringify(interest.data));
  const persisted = await db.query("SELECT value FROM localplay_documents WHERE key = 'program-interest'");
  assert(Boolean(persisted.rows[0].value.processedEventIds?.[eventId]), "analytics event persisted");

  console.log(JSON.stringify({ base, passed: checks.length, checks }, null, 2));
} finally {
  for (const [key, value] of originals) {
    if (value !== undefined) await db.query("UPDATE localplay_documents SET value = $2::jsonb, updated_at = NOW() WHERE key = $1", [key, JSON.stringify(value)]);
  }
  await db.query("DELETE FROM localplay_rate_limits WHERE key = $1", ["admin-login:127.0.0.42"]).catch(() => {});
  await db.end();
}
