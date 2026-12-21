import { readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!connectionString) throw new Error("DATABASE_URL is required.");
const pool = new pg.Pool({ connectionString, max: 2 });
await pool.query(`CREATE TABLE IF NOT EXISTS localplay_documents (key TEXT PRIMARY KEY, value JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
const sources = {
  "admin-auth": "admin-auth.json",
  advertisements: "advertisements.json",
  listings: "listings.json",
  "discovered-programs": "discovered-programs.json",
  "watchlist-subscribers": "watchlist-subscribers.json",
  "program-interest": "program-interest.json",
  "outbound-clicks": "outbound-clicks.json",
  "search-analytics": "search-analytics.json",
};
for (const [key, name] of Object.entries(sources)) {
  const value = JSON.parse(await readFile(path.join(process.cwd(), "data", name), "utf8"));
  await pool.query(`INSERT INTO localplay_documents (key, value, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (key) DO NOTHING`, [key, JSON.stringify(value)]);
  console.log(`Seeded ${key}`);
}
for (const [key, value] of [["organizer-login-codes", {}], ["client-errors", []]]) {
  await pool.query(`INSERT INTO localplay_documents (key, value, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (key) DO NOTHING`, [key, JSON.stringify(value)]);
}
await pool.end();
