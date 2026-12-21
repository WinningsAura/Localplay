import pg from "pg";

const CATALOG = "https://genesisgymnastics.ca/wp-json/wc/store/v1/products?per_page=100";
const PAGE_LIMIT = Math.min(10, Math.max(1, Number(process.env.LOCALPLAY_DIRECT_PAGE_LIMIT) || 10));

function decode(value = "") {
  return value.replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(Number.parseInt(decimal, 10)))
    .replace(/&quot;/gi, '"').replace(/&amp;/gi, "&").replace(/&#0?39;|&apos;/gi, "'").replace(/&nbsp;/gi, " ");
}

function schedules(html = "") {
  const decoded = decode(html);
  return [...new Set([...decoded.matchAll(/(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)(?:\s+[A-Z]{1,3})?\s+\d{1,2}:\d{2}\s*(?:a\.?m\.?|p\.?m\.?)?\s*(?:[-–—]|to)\s*\d{1,2}:\d{2}\s*(?:a\.?m\.?|p\.?m\.?)?/gi)].map((match) => match[0].replace(/\s+/g, " ").trim()))];
}

function hasSchedule(program) {
  const value = String(program.time || "");
  return !/see (?:official )?source|current schedule/i.test(value) && (/(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?:day)?/i.test(value) || /\d{1,2}:\d{2}/.test(value));
}

function price(product) {
  const raw = Number(product.prices?.price);
  const minor = Number(product.prices?.currency_minor_unit ?? 2);
  return Number.isFinite(raw) ? `${product.prices?.currency_symbol || "$"}${(raw / (10 ** minor)).toFixed(2)}` : "";
}

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!connectionString) throw new Error("Durable storage is not configured.");
const response = await fetch(CATALOG, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
if (!response.ok) throw new Error(`Genesis catalog returned ${response.status}.`);
const products = await response.json();
if (!Array.isArray(products)) throw new Error("Genesis catalog did not return a product array.");
const byUrl = new Map(products.map((product) => [String(product.permalink || "").replace(/\/$/, ""), product]));
const pool = new pg.Pool({ connectionString, max: 1 });
const seedResult = await pool.query("SELECT value FROM localplay_documents WHERE key = $1", ["discovered-programs"]);
const seedPrograms = seedResult.rows[0]?.value;
if (!Array.isArray(seedPrograms)) throw new Error("Durable discovered programs are unavailable.");
const missingScheduleUrls = new Set(seedPrograms.filter((program) => /genesis gymnastics/i.test(program.org || "") && !hasSchedule(program)).map((program) => String(program.url || "").replace(/\/$/, "")));
const productsToFetch = products.filter((product) => missingScheduleUrls.has(String(product.permalink || "").replace(/\/$/, ""))).slice(0, PAGE_LIMIT);
const scheduleByUrl = new Map();
for (const product of productsToFetch) {
  const url = String(product.permalink || "");
  if (!url) continue;
  try {
    const page = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (page.ok) scheduleByUrl.set(url.replace(/\/$/, ""), schedules(await page.text()));
  } catch {}
}

const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["discovered-programs"]);
  const result = await client.query("SELECT value FROM localplay_documents WHERE key = $1", ["discovered-programs"]);
  const programs = result.rows[0]?.value;
  if (!Array.isArray(programs)) throw new Error("Durable discovered programs are unavailable.");
  let updated = 0, scheduled = 0, available = 0;
  const next = programs.map((program) => {
    if (!/genesis gymnastics/i.test(program.org || "")) return program;
    const key = String(program.url || "").replace(/\/$/, "");
    const product = byUrl.get(key);
    if (!product) return program;
    const options = scheduleByUrl.get(key) || [];
    const status = product.is_in_stock === true ? "Open" : product.is_in_stock === false ? "Full" : program.availability;
    const category = String(program.tag || "GYMNASTICS").split(" · ")[0] || "GYMNASTICS";
    updated += 1; if (options.length) scheduled += 1; if (status) available += 1;
    return {
      ...program,
      ...(price(product) ? { price: price(product) } : {}),
      ...(options.length ? { time: `${options.slice(0, 3).join(" | ")}${options.length > 3 ? ` | +${options.length - 3} more options` : ""}`, sessionCount: options.length } : {}),
      ...(status ? { availability: status, tag: `${category} · ${status.toUpperCase()}` } : {}),
    };
  });
  await client.query("UPDATE localplay_documents SET value = $1::jsonb, updated_at = NOW() WHERE key = $2", [JSON.stringify(next), "discovered-programs"]);
  await client.query("COMMIT");
  console.log(JSON.stringify({ updated, scheduled, available, pagesFetched: productsToFetch.length, remainingScheduleGaps: Math.max(0, missingScheduleUrls.size - scheduled), pageLimit: PAGE_LIMIT }));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
