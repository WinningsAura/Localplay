import type { Program } from "../components/ProgramComparison";
import { availability, cost, type ActiveNetActivity } from "./activeNet";
import { robotsAllow } from "./programDetails";

/** What a booking site said about one saved program. */
export type Reading = { at: string; status?: string; price?: string; priceAt?: string };
export type Readings = Record<string, Reading>;

const agent = "LocalPlayBot/1.0 (+https://www.localplay.ca/contact)";
const origin = "https://anc.ca.apm.activecommunities.com";
const pauseMs = 700;
const priceEveryMs = 12 * 60 * 60_000;
const torontoDay = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(date);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Only links to one exact session can be checked. Others stay on the twice-daily listing check. */
export function bookingSession(url: string) {
  const match = url.match(/^https:\/\/anc\.ca\.apm\.activecommunities\.com\/([a-z0-9]+)\/activity\/search\/detail\/(\d+)$/i);
  return match ? { site: match[1], id: match[2] } : null;
}

/** "$54.00" or "$54.00 for residents". Listings word other fees in their own way, so those are never compared. */
const singleFee = (price: string) => price.match(/^\$([\d,.]+)( for residents)?$/);
function newFee(listed: string, read = "") {
  const before = singleFee(listed), after = singleFee(read);
  return before && after && before[2] === after[2] && Number(before[1].replace(/,/g, "")) !== Number(after[1].replace(/,/g, "")) ? read : undefined;
}

/** Shows the newest facts: a reading wins unless the listing was checked on a later day. */
export function withReadings(programs: readonly Program[], readings: Readings): Program[] {
  return programs.map((program) => {
    const reading = readings[program.url];
    if (!reading) return program;
    const listed = new Date(`${program.checked || ""} UTC`);
    const at = new Date(reading.at);
    // "Jan 1, 2027" is a Toronto date without a time.
    if (!Number.isNaN(listed.getTime()) && torontoDay(at) < listed.toISOString().slice(0, 10)) return program;
    const price = newFee(program.price, reading.price);
    return {
      ...program, ...(price ? { price } : {}),
      ...(reading.status ? { tag: `${program.tag.split(" · ")[0]} · ${reading.status.toUpperCase()}` } : {}),
      checked: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(at),
      checkedAt: reading.at,
    };
  });
}

/**
 * Asks the booking site about saved programs, one at a time, longest-waiting first. It names itself, follows
 * robots.txt and stops for this run when the site stops answering.
 */
export async function readSavedSessions(programs: Pick<Program, "url" | "title">[], known: Readings, budgetMs: number, request: typeof fetch = fetch, pause = pauseMs) {
  const started = Date.now();
  const due = programs.map((program) => ({ ...program, session: bookingSession(program.url) })).filter((program) => program.session)
    .sort((a, b) => (known[a.url]?.at || "").localeCompare(known[b.url]?.at || ""));
  const readings: Readings = {};
  if (!due.length) return { due: 0, readings };
  const open = (path: string, accept: string) => request(`${origin}${path}`, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(8_000), headers: { "User-Agent": agent, Accept: accept } });
  let rules: string;
  try {
    const response = await open("/robots.txt", "text/plain");
    // No published rules means reading is allowed, and this site sends the address on to its company's home page instead.
    // Rules kept at another address, a refusal or a server error mean it is not.
    const next = response.status >= 300 && response.status < 400 ? response.headers.get("location") : null;
    const unpublished = response.status === 404 || Boolean(next && new URL(next, origin).pathname === "/");
    if (!response.ok && !unpublished) return { due: due.length, readings };
    rules = response.ok ? await response.text() : "";
  } catch { return { due: due.length, readings }; }
  const json = async (path: string) => {
    const rule = robotsAllow(rules, agent, path);
    if (!rule.allowed) return null;
    await wait(Math.max(pause, rule.delay * 1000));
    const response = await open(path, "application/json");
    return response.ok ? await response.json() as { body?: { detail?: ActiveNetActivity["detail"]; estimateprice?: ActiveNetActivity["price"] } } : null;
  };
  let refused = 0;
  for (const { url, title, session } of due) {
    if (Date.now() - started > budgetMs || refused >= 3) break;
    try {
      const detail = (await json(`/${session!.site}/rest/activity/detail/${session!.id}?locale=en-US`))?.body?.detail;
      if (!detail?.space_status) { refused += 1; continue; }
      refused = 0;
      const now = new Date().toISOString();
      const status = availability(detail.space_status);
      const reading: Reading = { at: now, ...(status === "Check availability" ? {} : { status }), price: known[url]?.price, priceAt: known[url]?.priceAt };
      if (!reading.priceAt || Date.now() - Date.parse(reading.priceAt) > priceEveryMs) {
        const price = (await json(`/${session!.site}/rest/activity/detail/estimateprice/${session!.id}?locale=en-US`).catch(() => null))?.body?.estimateprice;
        const fee = price ? cost(price, /\bfree\b/i.test(title) ? "" : detail.catalog_description || "") : "";
        reading.priceAt = now;
        if (singleFee(fee)) reading.price = fee;
      }
      readings[url] = reading;
    } catch { refused += 1; }
  }
  return { due: due.length, readings };
}
