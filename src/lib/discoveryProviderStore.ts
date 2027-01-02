import { createHash } from "node:crypto";
import { readDocument, updateDocument } from "./durableStore";

export type DiscoveryProvider = "google" | "tavily";
export type DiscoveryUsage = {
  month: string;
  day: string;
  googleRequests: number;
  tavilyCredits: number;
  googleRequestsToday: number;
  tavilyCreditsToday: number;
  updatedAt: string;
};

type CacheEntry = {
  provider: DiscoveryProvider;
  expiresAt: string;
  value: unknown;
};

type DiscoveryCache = Record<string, CacheEntry>;

const usageKey = "discovery-provider-usage";
const cacheKey = "discovery-provider-cache";
const durableProviderCacheEnabled = process.env.LOCALPLAY_DURABLE_PROVIDER_CACHE_ENABLED === "1";
const processCache: DiscoveryCache = {};
const emptyUsage = async (): Promise<DiscoveryUsage> => ({
  month: monthKey(),
  day: dayKey(),
  googleRequests: 0,
  tavilyCredits: 0,
  googleRequestsToday: 0,
  tavilyCreditsToday: 0,
  updatedAt: new Date(0).toISOString(),
});
const emptyCache = async (): Promise<DiscoveryCache> => ({});

function monthKey(date = new Date()) {
  return date.toISOString().slice(0, 7);
}

function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function positiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : fallback;
}

function cappedPositiveInteger(value: string | undefined, fallback: number, maximum: number) {
  return Math.min(positiveInteger(value, fallback), maximum);
}

export function providerLimits() {
  return {
    google: cappedPositiveInteger(process.env.LOCALPLAY_GOOGLE_MONTHLY_LIMIT, 750, 750),
    tavily: cappedPositiveInteger(process.env.LOCALPLAY_TAVILY_MONTHLY_LIMIT, 750, 750),
    googleDaily: cappedPositiveInteger(process.env.LOCALPLAY_GOOGLE_DAILY_LIMIT, 25, 25),
    tavilyDaily: cappedPositiveInteger(process.env.LOCALPLAY_TAVILY_DAILY_LIMIT, 25, 25),
  };
}

/** The monthly total the owner allows for searches run from the admin API. Zero, the default, keeps them off. */
export function googleSearchLimit() {
  return cappedPositiveInteger(process.env.LOCALPLAY_GOOGLE_SEARCH_LIMIT, 0, 100);
}

/** The same for Tavily. One basic search costs one credit. */
export function tavilySearchLimit() {
  return cappedPositiveInteger(process.env.LOCALPLAY_TAVILY_SEARCH_LIMIT, 0, 100);
}

export const readProviderUsage = () => readDocument<DiscoveryUsage>(usageKey, emptyUsage);

/** The most searches a day for each provider once the administrator runs them. Automatic searches keep the lower limit. */
const adminDailyLimit = 50;

/** Counts a request before it is sent, so failed requests count too. Only administrator searches pass a ceiling, which can only lower the monthly limit. */
export async function reserveProviderUsage(provider: DiscoveryProvider, amount = 1, ceiling = Infinity) {
  let allowed = false;
  const limits = providerLimits();
  const usage = await updateDocument<DiscoveryUsage>(usageKey, emptyUsage, (current) => {
    const month = monthKey();
    const day = dayKey();
    const monthly = current.month === month ? current : {
      month,
      day,
      googleRequests: 0,
      tavilyCredits: 0,
      googleRequestsToday: 0,
      tavilyCreditsToday: 0,
      updatedAt: new Date().toISOString(),
    };
    const normalized = monthly.day === day ? monthly : {
      ...monthly,
      day,
      googleRequestsToday: 0,
      tavilyCreditsToday: 0,
    };
    const field = provider === "google" ? "googleRequests" : "tavilyCredits";
    const dailyField = provider === "google" ? "googleRequestsToday" : "tavilyCreditsToday";
    if (provider === "tavily" && process.env.LOCALPLAY_TAVILY_PAUSED_MONTH === month) return normalized;
    const limit = Math.min(limits[provider], ceiling);
    const dailyLimit = Number.isFinite(ceiling) ? adminDailyLimit : provider === "google" ? limits.googleDaily : limits.tavilyDaily;
    if (normalized[field] + amount > limit || normalized[dailyField] + amount > dailyLimit) return normalized;
    allowed = true;
    return { ...normalized, [field]: normalized[field] + amount, [dailyField]: normalized[dailyField] + amount, updatedAt: new Date().toISOString() };
  });
  return { allowed, usage, limits };
}

function cacheId(provider: DiscoveryProvider, key: string) {
  return `${provider}:${createHash("sha256").update(key).digest("hex").slice(0, 32)}`;
}

export async function readProviderCache<T>(provider: DiscoveryProvider, key: string): Promise<T | null> {
  const cache = durableProviderCacheEnabled ? await readDocument<DiscoveryCache>(cacheKey, emptyCache) : processCache;
  const item = cache[cacheId(provider, key)];
  if (!item || Date.parse(item.expiresAt) <= Date.now()) return null;
  return item.value as T;
}

export async function writeProviderCache<T>(provider: DiscoveryProvider, key: string, value: T, ttlMs: number) {
  const id = cacheId(provider, key);
  if (!durableProviderCacheEnabled) {
    const now = Date.now();
    const live = Object.entries(processCache)
      .filter(([key, item]) => key !== id && Date.parse(item.expiresAt) > now)
      .sort((a, b) => Date.parse(b[1].expiresAt) - Date.parse(a[1].expiresAt))
      .slice(0, 49);
    for (const key of Object.keys(processCache)) delete processCache[key];
    Object.assign(processCache, Object.fromEntries([[id, { provider, expiresAt: new Date(now + ttlMs).toISOString(), value }], ...live]));
    return;
  }
  await updateDocument<DiscoveryCache>(cacheKey, emptyCache, (current) => {
    const now = Date.now();
    const live = Object.entries(current)
      .filter(([key, item]) => key !== id && Date.parse(item.expiresAt) > now)
      .sort((a, b) => Date.parse(b[1].expiresAt) - Date.parse(a[1].expiresAt))
      .slice(0, 49);
    return Object.fromEntries([[id, { provider, expiresAt: new Date(now + ttlMs).toISOString(), value }], ...live]);
  });
}
