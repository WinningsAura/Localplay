import { Pool, type PoolClient } from "pg";

const connectionString = process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL;

declare global {
  var localplayPool: Pool | undefined;
  var localplayStoreReady: Promise<void> | undefined;
  var localplayStoreQuotaUnavailable: boolean | undefined;
  var localplayRateLimitReady: Promise<void> | undefined;
  var localplayDocumentCache: Map<string, { expiresAt: number; value: unknown }> | undefined;
}

export const durableStoreConfigured = Boolean(connectionString);

export function durableStoreWritable() {
  return durableStoreConfigured && !global.localplayStoreQuotaUnavailable;
}

function storageUnavailableError() {
  return new Error("LocalPlay is temporarily read-only while durable storage is unavailable.");
}
const cacheableDocuments = new Set([
  "listings",
  "discovered-programs",
  "program-interest",
  "search-analytics",
  "advertisements",
]);
const documentCacheMs = Math.max(60_000, Number(process.env.LOCALPLAY_DOCUMENT_CACHE_MS || 300_000));

function documentCache() {
  global.localplayDocumentCache ??= new Map();
  return global.localplayDocumentCache;
}

function cachedDocument<T>(key: string) {
  if (!cacheableDocuments.has(key)) return undefined;
  const cached = documentCache().get(key);
  if (!cached || cached.expiresAt <= Date.now()) {
    if (cached) documentCache().delete(key);
    return undefined;
  }
  return cached.value as T;
}

function cacheDocument<T>(key: string, value: T) {
  if (cacheableDocuments.has(key)) documentCache().set(key, { expiresAt: Date.now() + documentCacheMs, value });
}

/** Makes the next read of this document come from the database. */
export function forgetCachedDocument(key: string) {
  documentCache().delete(key);
}

function pool() {
  if (!connectionString) throw new Error("Durable storage is not configured.");
  // Keep each serverless isolate small. Prisma Postgres and other managed
  // providers expose a transaction pooler through DATABASE_URL_POOLED.
  global.localplayPool ??= new Pool({ connectionString, max: 2 });
  return global.localplayPool;
}

function quotaUnavailable(error: unknown) {
  const value = error as { code?: unknown; message?: unknown } | null;
  return value?.code === "53000"
    || /exceeded (?:the )?quota|public network transfer|out of .*network transfer/i.test(String(value?.message || error || ""));
}

async function ensureStore() {
  if (!durableStoreConfigured) return;
  global.localplayStoreReady ??= pool().query(`
    CREATE TABLE IF NOT EXISTS localplay_documents (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `).then(() => undefined);
  await global.localplayStoreReady;
}

export async function consumeDurableRateLimit(key: string, windowMs: number) {
  if (!durableStoreWritable()) throw storageUnavailableError();
  try {
    global.localplayRateLimitReady ??= pool().query(`
      CREATE TABLE IF NOT EXISTS localplay_rate_limits (
        key TEXT PRIMARY KEY,
        count INTEGER NOT NULL,
        reset_at TIMESTAMPTZ NOT NULL
      )
    `).then(() => undefined);
    await global.localplayRateLimitReady;
    const result = await pool().query<{ count: number; retry_after: number }>(`
      INSERT INTO localplay_rate_limits (key, count, reset_at)
      VALUES ($1, 1, NOW() + ($2 * INTERVAL '1 millisecond'))
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN localplay_rate_limits.reset_at <= NOW() THEN 1 ELSE localplay_rate_limits.count + 1 END,
        reset_at = CASE WHEN localplay_rate_limits.reset_at <= NOW() THEN NOW() + ($2 * INTERVAL '1 millisecond') ELSE localplay_rate_limits.reset_at END
      RETURNING count, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (reset_at - NOW()))))::int AS retry_after
    `, [key, windowMs]);
    return result.rows[0];
  } catch (error) {
    if (quotaUnavailable(error)) {
      global.localplayStoreQuotaUnavailable = true;
      throw storageUnavailableError();
    }
    throw error;
  }
}

async function selectValue<T>(client: PoolClient | Pool, key: string) {
  const result = await client.query<{ value: T }>(
    "SELECT value FROM localplay_documents WHERE key = $1",
    [key],
  );
  return result.rows[0]?.value;
}

export async function readDocument<T>(key: string, fallback: () => Promise<T>) {
  const cached = cachedDocument<T>(key);
  if (cached !== undefined) return cached;
  if (!durableStoreConfigured || global.localplayStoreQuotaUnavailable) {
    const value = await fallback();
    cacheDocument(key, value);
    return value;
  }
  try {
    await ensureStore();
    const value = await selectValue<T>(pool(), key);
    const resolved = value === undefined ? await fallback() : value;
    cacheDocument(key, resolved);
    return resolved;
  } catch (error) {
    if (!quotaUnavailable(error)) throw error;
    global.localplayStoreQuotaUnavailable = true;
    console.warn(`Durable storage quota unavailable; serving bundled fallback for ${key}.`);
    const value = await fallback();
    cacheDocument(key, value);
    return value;
  }
}

export async function writeDocument<T>(key: string, value: T) {
  if (!durableStoreWritable()) throw storageUnavailableError();
  try {
    await ensureStore();
    await pool().query(
      `INSERT INTO localplay_documents (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, JSON.stringify(value)],
    );
    cacheDocument(key, value);
  } catch (error) {
    if (quotaUnavailable(error)) {
      global.localplayStoreQuotaUnavailable = true;
      throw storageUnavailableError();
    }
    throw error;
  }
}

export async function updateDocument<T>(
  key: string,
  fallback: () => Promise<T>,
  update: (current: T) => T | Promise<T>,
) {
  if (!durableStoreWritable()) throw storageUnavailableError();
  try {
    await ensureStore();
  } catch (error) {
    if (quotaUnavailable(error)) {
      global.localplayStoreQuotaUnavailable = true;
      throw storageUnavailableError();
    }
    throw error;
  }
  let client: PoolClient;
  try {
    client = await pool().connect();
  } catch (error) {
    if (quotaUnavailable(error)) {
      global.localplayStoreQuotaUnavailable = true;
      throw storageUnavailableError();
    }
    throw error;
  }
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [key]);
    const stored = await selectValue<T>(client, key);
    const next = await update(stored === undefined ? await fallback() : stored);
    await client.query(
      `INSERT INTO localplay_documents (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, JSON.stringify(next)],
    );
    await client.query("COMMIT");
    cacheDocument(key, next);
    return next;
  } catch (error) {
    await client.query("ROLLBACK");
    if (quotaUnavailable(error)) {
      global.localplayStoreQuotaUnavailable = true;
      throw storageUnavailableError();
    }
    throw error;
  } finally {
    client.release();
  }
}
