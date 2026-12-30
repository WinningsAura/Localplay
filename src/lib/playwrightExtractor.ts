import type { Browser, Page, Response } from "playwright";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export type ExtractionEvidence = {
  field: "age" | "schedule" | "price" | "availability" | "contact" | "program";
  value: string;
  sourceUrl: string;
  quote: string;
};

export type RenderedCandidate = {
  title: string;
  url: string;
  content: string;
  rawContent: string;
  score: number;
  providerPhone?: string;
  providerEmail?: string;
  evidence: ExtractionEvidence[];
  extractionMethod: "playwright-rendered";
};

export type RenderedExtraction = {
  results: RenderedCandidate[];
  contacts: { providerPhone?: string; providerEmail?: string };
  pagesVisited: number;
  jsonResponsesCaptured: number;
  loadMoreClicks: number;
};

const navigationTerms = /(?:programs?|classes|activities|events?|camps?|clinics?|lessons?|courses?|register|registration|enrol|schedule|calendar|pricing|fees?|shop|products?)/i;
const excludedNavigation = /(?:privacy|terms|policy|login|account|cart|checkout|news|blog|sponsor|donat)/i;
const programTerms = /(?:program|class|activity|camp|clinic|lesson|course|league|workshop|register|registration)/i;

function configuredInteger(name: string, fallback: number, maximum: number) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= 1 ? Math.min(maximum, Math.floor(value)) : fallback;
}

function clean(value: string) {
  return value.replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").replace(/\n[ \t]+/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function sameOriginUrl(value: string, base: string, origin: string) {
  try {
    const url = new URL(value, base);
    if (url.origin !== origin || !/^https?:$/.test(url.protocol)) return "";
    url.hash = "";
    return url.toString();
  } catch { return ""; }
}

function privateAddress(value: string) {
  const address = value.toLowerCase().replace(/^::ffff:/, "");
  if (address === "::" || address === "::1" || address.startsWith("fc") || address.startsWith("fd") || address.startsWith("fe80:")) return true;
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) return false;
  return parts[0] === 10 || parts[0] === 127 || (parts[0] === 169 && parts[1] === 254) || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168) || parts[0] === 0 || (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) || (parts[0] === 198 && (parts[1] === 18 || parts[1] === 19)) || parts[0] >= 224;
}

export async function assertPublicHttpUrl(value: string) {
  if (process.env.LOCALPLAY_PLAYWRIGHT_ALLOW_PRIVATE === "1") return;
  const url = new URL(value);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw new Error("Playwright requires an unauthenticated HTTP(S) official website URL.");
  const addresses = isIP(url.hostname) ? [{ address: url.hostname }] : await lookup(url.hostname, { all: true });
  if (!addresses.length || addresses.some((item) => privateAddress(item.address))) throw new Error("Playwright refused a private or local network destination.");
}

function flattenJson(value: unknown, depth = 0): string[] {
  if (depth > 6 || value == null) return [];
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return [String(value)];
  if (Array.isArray(value)) return value.slice(0, 100).flatMap((item) => flattenJson(item, depth + 1));
  if (typeof value === "object") return Object.entries(value as Record<string, unknown>).slice(0, 200).flatMap(([key, item]) => [key, ...flattenJson(item, depth + 1)]);
  return [];
}

function firstMatch(value: string, pattern: RegExp) {
  return value.match(pattern)?.[0]?.replace(/\s+/g, " ").trim() || "";
}

function evidenceFor(rawContent: string, sourceUrl: string): ExtractionEvidence[] {
  const fields: Array<[ExtractionEvidence["field"], RegExp]> = [
    ["price", /(?:\$\s?\d{1,5}(?:\.\d{2})?(?:\s*(?:\+\s*(?:HST|tax)|per\s+(?:session|class|week|month)))?|\bfree\b)/i],
    ["age", /(?:ages?\s*(?:of\s*)?\d{1,2}\s*(?:[-–—]|to)\s*\d{1,2}|\b\d{1,2}\+?\s*(?:months?|mos?|years?|yrs?)\b|grades?\s*[K\d]{1,2}\s*(?:[-–—]|to)\s*\d{1,2}|\b(?:preschool|toddler|children|kids|youth|teen|adult|senior)s?\b)/i],
    ["schedule", /\b(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)(?:s)?\b[^\n.!?]{0,100}?(?:\d{1,2}:\d{2}\s*(?:a\.?m\.?|p\.?m\.?)?|\d{1,2}\s*(?:a\.?m\.?|p\.?m\.?))/i],
    ["availability", /\b(?:open for registration|registration open|spaces? available|spots? available|sold out|out of stock|registration closed|wait\s*list|waitlist|full)\b/i],
    ["contact", /(?:[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4})/i],
    ["program", /\b(?:program|class|activity|camp|clinic|lesson|course|league|workshop|registration)\b/i],
  ];
  return fields.flatMap(([field, pattern]) => {
    const value = firstMatch(rawContent, pattern);
    if (!value) return [];
    const index = rawContent.toLowerCase().indexOf(value.toLowerCase());
    const quote = index >= 0 ? clean(rawContent.slice(Math.max(0, index - 80), Math.min(rawContent.length, index + value.length + 120))) : value;
    return [{ field, value, sourceUrl, quote: quote.slice(0, 360) }];
  });
}

function contactDetails(value: string) {
  const providerEmail = firstMatch(value, /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i).toLowerCase();
  const providerPhone = firstMatch(value, /(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}/);
  return { ...(providerPhone ? { providerPhone } : {}), ...(providerEmail ? { providerEmail } : {}) };
}

async function renderedText(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector("main") || document.body;
    const clone = root.cloneNode(true) as HTMLElement;
    clone.querySelectorAll("script,style,noscript,svg,nav,footer").forEach((item) => item.remove());
    clone.querySelectorAll("h1,h2,h3,h4,p,li,tr,article,section,div").forEach((item) => {
      const element = item as HTMLElement;
      const tag = element.tagName.toLowerCase();
      if (/^h[1-4]$/.test(tag)) element.prepend(`${"#".repeat(Number(tag[1]))} `);
      element.append("\n");
    });
    return (clone.innerText || clone.textContent || "").replace(/\n{3,}/g, "\n\n");
  });
}

async function clickLoadMore(page: Page, maximum: number, deadline: number) {
  let clicks = 0;
  for (let attempt = 0; attempt < maximum && Date.now() < deadline; attempt += 1) {
    const locator = page.getByRole("button", { name: /(?:load|show|view)\s+more|more\s+(?:programs?|classes|results)|next/i }).filter({ visible: true }).first();
    if (!await locator.count().catch(() => 0)) break;
    try {
      const remaining = deadline - Date.now();
      if (remaining < 250) break;
      await locator.click({ timeout: Math.min(2_500, remaining) });
      clicks += 1;
      await page.waitForTimeout(Math.min(500, Math.max(1, deadline - Date.now())));
      const networkIdleTime = deadline - Date.now();
      if (networkIdleTime > 100) await page.waitForLoadState("networkidle", { timeout: Math.min(3_000, networkIdleTime) }).catch(() => undefined);
    } catch { break; }
  }
  return clicks;
}

async function captureJson(response: Response, origin: string) {
  try {
    const url = new URL(response.url());
    const type = response.headers()["content-type"] || "";
    const length = Number(response.headers()["content-length"] || 0);
    if (url.origin !== origin || !/json/i.test(type) || length < 1 || length > 2_000_000 || !response.ok()) return "";
    const payload = await response.json();
    return clean(flattenJson(payload).join(" | ")).slice(0, 20_000);
  } catch { return ""; }
}

export function playwrightExtractionEnabled() {
  if (process.env.LOCALPLAY_PLAYWRIGHT_ENABLED === "0") return false;
  if (process.env.LOCALPLAY_PLAYWRIGHT_ENABLED === "1") return true;
  return !process.env.VERCEL;
}

export async function extractRenderedProvider(input: { website: string; providerName: string }): Promise<RenderedExtraction> {
  await assertPublicHttpUrl(input.website);
  const origin = new URL(input.website).origin;
  const pageLimit = configuredInteger("LOCALPLAY_PLAYWRIGHT_PAGE_LIMIT", 8, 15);
  const loadMoreLimit = configuredInteger("LOCALPLAY_PLAYWRIGHT_LOAD_MORE_LIMIT", 3, 8);
  const timeout = configuredInteger("LOCALPLAY_PLAYWRIGHT_TIMEOUT_MS", 20_000, 45_000);
  const totalTimeout = configuredInteger("LOCALPLAY_PLAYWRIGHT_TOTAL_TIMEOUT_MS", 45_000, 90_000);
  const deadline = Date.now() + totalTimeout;
  const { chromium } = await import("playwright");
  let browser: Browser | undefined;
  const results: RenderedCandidate[] = [];
  const queued = [input.website];
  const visited = new Set<string>();
  let jsonResponsesCaptured = 0;
  let loadMoreClicks = 0;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ userAgent: "LocalPlay official-program verifier (+https://localplay-neon.vercel.app)" });
    const publicRequestCache = new Map<string, Promise<boolean>>();
    await context.route("**/*", async (route) => {
      const request = route.request();
      if (["image", "font", "media"].includes(request.resourceType())) return route.abort();
      let url: URL;
      try { url = new URL(request.url()); } catch { return route.abort(); }
      if (!/^https?:$/.test(url.protocol)) return request.resourceType() === "document" ? route.abort() : route.continue();
      const cacheKey = `${url.protocol}//${url.host}`;
      let allowed = publicRequestCache.get(cacheKey);
      if (!allowed) {
        allowed = assertPublicHttpUrl(cacheKey).then(() => true).catch(() => false);
        publicRequestCache.set(cacheKey, allowed);
      }
      return await allowed ? route.continue() : route.abort();
    });
    while (queued.length && visited.size < pageLimit && Date.now() < deadline) {
      const requestedUrl = queued.shift()!;
      const canonical = sameOriginUrl(requestedUrl, input.website, origin);
      if (!canonical || visited.has(canonical)) continue;
      visited.add(canonical);
      const page = await context.newPage();
      const jsonText: string[] = [];
      const pendingResponses = new Set<Promise<void>>();
      page.on("response", (response) => {
        const capture = captureJson(response, origin).then((captured) => {
          if (captured && jsonText.length < 30) { jsonText.push(captured); jsonResponsesCaptured += 1; }
        }).finally(() => pendingResponses.delete(capture));
        pendingResponses.add(capture);
      });
      try {
        const remaining = Math.max(1_000, deadline - Date.now());
        const response = await page.goto(canonical, { waitUntil: "domcontentloaded", timeout: Math.min(timeout, remaining) });
        if (!response?.ok()) continue;
        const redirectedUrl = sameOriginUrl(page.url(), canonical, origin);
        if (!redirectedUrl) continue;
        const idleTime = deadline - Date.now();
        if (idleTime > 100) await page.waitForLoadState("networkidle", { timeout: Math.min(timeout, 8_000, idleTime) }).catch(() => undefined);
        loadMoreClicks += await clickLoadMore(page, loadMoreLimit, deadline);
        await Promise.allSettled([...pendingResponses]);
        const [title, text, links] = await Promise.all([
          page.title(),
          renderedText(page),
          page.locator("a[href]").evaluateAll((anchors) => anchors.slice(0, 500).map((anchor) => ({ href: (anchor as HTMLAnchorElement).href, label: (anchor.textContent || "").trim() }))),
        ]);
        const finalUrl = sameOriginUrl(page.url(), canonical, origin);
        if (!finalUrl) continue;
        const rawContent = clean(`# ${title || input.providerName}\n\n${text}\n\n${jsonText.join("\n\nStructured response:\n")}`).slice(0, 30_000);
        if (programTerms.test(rawContent)) {
          const contacts = contactDetails(rawContent);
          results.push({
            title: clean(title || input.providerName).slice(0, 180), url: finalUrl,
            content: rawContent.slice(0, 2_000), rawContent, score: 1,
            ...contacts, evidence: evidenceFor(rawContent, finalUrl), extractionMethod: "playwright-rendered",
          });
        }
        for (const link of links) {
          const url = sameOriginUrl(link.href, finalUrl, origin);
          const evidence = `${link.label} ${url}`;
          if (url && !visited.has(url) && navigationTerms.test(evidence) && !excludedNavigation.test(evidence) && queued.length < pageLimit * 3) queued.push(url);
        }
      } finally { await page.close(); }
    }
    const contacts = contactDetails(results.map((item) => item.rawContent).join("\n"));
    return { results: [...new Map(results.map((item) => [item.url.replace(/\/$/, ""), item])).values()], contacts, pagesVisited: visited.size, jsonResponsesCaptured, loadMoreClicks };
  } finally { await browser?.close(); }
}
