import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";

const root = path.resolve(import.meta.dirname, "..");
const dataDir = path.join(root, "data");
const backupDir = path.join(dataDir, "recovery-backups");
const connectionString = process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!connectionString) throw new Error("DATABASE_URL or POSTGRES_URL is required.");

const files = new Map([
  ["listings", "listings.json"],
  ["discovered-programs", "discovered-programs.json"],
  ["advertisements", "advertisements.json"],
]);

function validDocument(key, value) {
  if (!Array.isArray(value)) throw new Error(`${key} is not an array.`);
  if (key === "listings" && value.some((item) => !item || typeof item.name !== "string" || typeof item.website !== "string")) {
    throw new Error("The listings document contains invalid records.");
  }
  if (key === "discovered-programs" && value.some((item) => !item || typeof item.title !== "string" || typeof item.url !== "string")) {
    throw new Error("The discovered-programs document contains invalid records.");
  }
}

async function atomicWrite(file, value) {
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  await rename(temporary, file);
}

const pool = new Pool({ connectionString, max: 1 });
try {
  const result = await pool.query(
    "SELECT key, value, octet_length(value::text) AS json_bytes FROM localplay_documents WHERE key = ANY($1::text[])",
    [[...files.keys()]],
  );
  if (result.rows.length !== files.size) throw new Error(`Expected ${files.size} catalog documents, received ${result.rows.length}.`);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await mkdir(backupDir, { recursive: true });
  const report = [];
  for (const row of result.rows) {
    validDocument(row.key, row.value);
    const fileName = files.get(row.key);
    const target = path.join(dataDir, fileName);
    const previous = await readFile(target, "utf8");
    await writeFile(path.join(backupDir, `${fileName}.${stamp}.bak`), previous, { encoding: "utf8", mode: 0o600 });
    await atomicWrite(target, row.value);
    report.push({ key: row.key, records: row.value.length, jsonBytes: Number(row.json_bytes) });
  }
  console.log(JSON.stringify({ syncedAt: new Date().toISOString(), documents: report }, null, 2));
} finally {
  await pool.end();
}
