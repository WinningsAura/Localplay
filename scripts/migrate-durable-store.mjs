import { readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

const connectionString = process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!connectionString) throw new Error("DATABASE_URL is required.");
const pool = new pg.Pool({ connectionString, max: 2 });
await pool.query(`CREATE TABLE IF NOT EXISTS localplay_documents (key TEXT PRIMARY KEY, value JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
const sources = {
  advertisements: "advertisements.json",
  listings: "listings.json",
  "discovered-programs": "discovered-programs.json",
  "watchlist-subscribers": "watchlist-subscribers.json",
  "program-interest": "program-interest.json",
  "outbound-clicks": "outbound-clicks.json",
  "search-analytics": "search-analytics.json",
};
// Runtime files are gitignored, so a clean checkout does not have them. Bundled catalogs must exist.
const runtimeSources = new Set(["watchlist-subscribers", "outbound-clicks", "search-analytics"]);
async function readSource(key, name) {
  try { return { value: JSON.parse(await readFile(path.join(process.cwd(), "data", name), "utf8")), missing: false }; }
  catch (error) {
    if (error.code === "ENOENT" && runtimeSources.has(key)) return { value: [], missing: true };
    throw error;
  }
}
for (const [key, name] of Object.entries(sources)) {
  const { value, missing } = await readSource(key, name);
  await pool.query(`INSERT INTO localplay_documents (key, value, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (key) DO NOTHING`, [key, JSON.stringify(value)]);
  console.log(`Seeded ${key}${missing ? ` (empty; data/${name} not found)` : ""}`);
}
function parseCsvRow(row) {
  const fields = [];
  let value = "", quoted = false;
  for (let index = 0; index < row.length; index++) {
    const char = row[index];
    if (char === '"' && quoted && row[index + 1] === '"') { value += '"'; index++; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { fields.push(value); value = ""; }
    else value += char;
  }
  fields.push(value);
  return fields;
}
const submissionsFile = path.join(process.cwd(), "data", "organizer-submissions.csv");
const submissionRows = (await readFile(submissionsFile, "utf8").catch(() => ""))
  .split(/\r?\n/).filter(Boolean).map(parseCsvRow);
const submissions = submissionRows.map((values) => ({
  id: values[0] || `legacy-${values[1] || crypto.randomUUID()}`,
  submittedAt: values[1] || new Date(0).toISOString(),
  organization: values[2] || "", contactName: values[3] || "", email: values[4] || "",
  website: values[5] || "", activities: values[6] || "", location: values[7] || "",
  province: values[8] || "", municipality: values[9] || "", postalCode: values[10] || "",
  status: ["pending", "approved", "rejected"].includes(values[11]) ? values[11] : "pending",
  notes: values[12] || "", phone: values[13] || "", programTitle: values[14] || "",
  schedule: values[15] || "", age: values[16] || "", price: values[17] || "",
  availability: values[18] || "Check organizer",
}));
await pool.query(
  `INSERT INTO localplay_documents (key, value, updated_at) VALUES ('organizer-submissions', $1::jsonb, NOW()) ON CONFLICT (key) DO NOTHING`,
  [JSON.stringify(submissions)],
);
console.log(`Seeded organizer-submissions (${submissions.length})`);
for (const [key, value] of [["organizer-login-codes", {}], ["client-errors", []]]) {
  await pool.query(`INSERT INTO localplay_documents (key, value, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (key) DO NOTHING`, [key, JSON.stringify(value)]);
}
await pool.end();
