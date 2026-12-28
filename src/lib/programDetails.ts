/**
 * Reads age, price and schedule for one known program from its official page.
 * Every value is copied from the page or title. When a page gives several possible
 * answers, or the program can't be found on it, the field stays empty.
 */
export type DetailField = "age" | "price" | "time";
export type Detail = { field: DetailField; value: string; quote: string; method: "title" | "structured" | "labelled" | "single" };
export type PageSnapshot = { title: string; /** One line per block. Headings start with "\u0001" and their level. */ lines: string[]; structured: string[] };

const placeholder = /^\s*$|\bsee (?:the )?(?:official |our )?(?:source|website|provider|program|current)|check with|contact|not (?:listed|provided)/i;
export const isMissing = (value: unknown) => placeholder.test(String(value ?? ""));

const plain = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
const squash = (value: string) => value.replace(/\s+/g, " ").trim();
/** Results are printed in public job logs, so contact details never leave the page. */
const withoutContacts = (value: string) => value.replace(/[\w.%+-]+@[\w.-]+\.[a-z]{2,}/gi, "[email]").replace(/(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}/g, "[phone]");
const quoteOf = (value: string) => withoutContacts(squash(value)).slice(0, 240);

// The word boundary stops "4-12 Mon" from reading as months.
const unit = "(?:years? old|years? of age|years?|yrs?|y\\/?o|months?|mths?|mos?)\\b\\.?";
const ageRange = new RegExp(`(?<![\\d.$])(\\d{1,2}(?:\\.5)?)\\s*(${unit})?\\s*(?:-|–|—|to)\\s*(\\d{1,2}(?:\\.5)?)\\s*(${unit})`, "gi");
const agesRange = /\bages?\s*:?\s*(\d{1,2}(?:\.5)?)\s*(?:-|–|—|to|through)\s*(\d{1,2}(?:\.5)?)\b(?!\s*(?:months?|mos?\b|%|:))/gi;
const agePlus = new RegExp(`(?<![\\d.$])\\b(?:ages?\\s*:?\\s*)?(\\d{1,2}(?:\\.5)?)\\s*(${unit})?\\s*(?:\\+|and (?:up|over|older)|& (?:up|over|older))(?!\\s*\\d)\\s*(${unit})?`, "gi");
const grades = /\bgrades?\s*:?\s*(JK|SK|K|\d{1,2})\s*(?:-|–|—|to)\s*(\d{1,2})\b/gi;
const months = (value?: string) => /^m/i.test(value || "");

function agesIn(text: string, titleOnly = false) {
  const found = new Map<string, number>();
  const taken: [number, number][] = [];
  const add = (match: RegExpMatchArray, value: string) => {
    const start = match.index!; const end = start + match[0].length;
    if (taken.some(([from, to]) => start < to && end > from)) return;
    taken.push([start, end]);
    if (!found.has(value)) found.set(value, start);
  };
  const ordered = (low: string, high: string) => Number(low) < Number(high) && Number(high) <= 99;
  for (const match of text.matchAll(ageRange)) {
    const [, low, lowUnit, high, highUnit] = match;
    // "5 to 10 years of experience" and "10-20 years ago" are not ages.
    if (/^\s*(?:of (?:experience|teaching|service)|ago|experience|in business)/i.test(text.slice(match.index! + match[0].length))) continue;
    if (months(lowUnit) !== months(highUnit) && lowUnit) add(match, `${low} ${months(lowUnit) ? "months" : "years"} to ${high} ${months(highUnit) ? "months" : "years"}`);
    else if (ordered(low, high)) add(match, months(highUnit) ? `${low}–${high} months` : `Ages ${low}–${high}`);
  }
  for (const match of text.matchAll(agesRange)) if (ordered(match[1], match[2])) add(match, `Ages ${match[1]}–${match[2]}`);
  for (const match of text.matchAll(grades)) add(match, `Grades ${match[1].toUpperCase()}–${match[2]}`);
  for (const match of text.matchAll(agePlus)) {
    const says = /^ages?/i.test(match[0]) || Boolean(match[2] || match[3]);
    if (months(match[2] || match[3]) || Number(match[1]) < 2 || Number(match[1]) > 75) continue;
    if (says || (titleOnly && new RegExp(`\\(\\s*${match[1]}\\s*\\+\\s*\\)`).test(text))) add(match, `Ages ${match[1]}+`);
  }
  return found;
}

/** "(18 yrs+)" puts the plus after the unit, which reads the same as "18+ yrs". */
export function ageFromTitle(title: string): Detail | null {
  const found = agesIn(title, true);
  if (found.size !== 1) return null;
  return { field: "age", value: [...found.keys()][0], quote: quoteOf(title), method: "title" };
}

const otherCharge = /deposit|late fee|late pick|nsf|refund|cancel|withdraw|discount|save|saving|\boff\b|donat|scholarship|gift|sponsor|insurance|uniform|equipment|jersey|rental|admin(?:istration)? fee|processing|tax credit|subsid|bursar|per km|parking|raised|prize|surcharge|non-?resident|sibling|voucher|coupon|earn|grant|membership|drop-?in|trial|budget|value\b|worth|valued|shipping|non-?members?|per hour|\/ ?h(?:ou)?r|each additional|early bird|spend|bonus|minimum|fundrais/i;
function pricesIn(text: string) {
  const found = new Map<string, number>();
  for (const match of text.matchAll(/(?:from\s+)?(?:CA?D?)?\$\s?(\d{1,3}(?:,\d{3})+|\d{1,5})(\.\d{2})?(?!\d)(\s*(?:\+|plus)\s*(?:HST|GST|tax)|\s*(?:\/|per |a )\s*(?:session|class|lesson|week|month|day|person|child|player|participant|season|term|year)\b)?/gi)) {
    const line = text.slice(text.lastIndexOf("\n", match.index!) + 1, (text.indexOf("\n", match.index!) + 1 || text.length + 1) - 1);
    const near = line.length <= 160 ? line : text.slice(Math.max(0, match.index! - 60), match.index! + match[0].length + 40);
    const amount = Number(match[1].replace(/,/g, "") + (match[2] || ""));
    if (otherCharge.test(near) || amount < 1 || amount > 15_000 || /^\s*(?:million|k\b|m\b)/i.test(text.slice(match.index! + match[0].length))) continue;
    const suffix = squash((match[3] || "").replace(/^\s*(?:\/|per |a )\s*/i, " per ").replace(/^\s*(?:\+|plus)\s*/i, " + "));
    found.set(`$${match[1]}${match[2] || ""}${suffix ? ` ${suffix}` : ""}`, match.index!);
  }
  return found;
}

const day = "(?:Mon(?:day)?|Tue(?:s(?:day)?)?|Wed(?:nesday)?|Thu(?:rs?(?:day)?)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)s?\\b\\.?";
const clock = "\\d{1,2}(?::\\d{2})?\\s*(?:a\\.?m\\b\\.?|p\\.?m\\b\\.?)";
const slot = new RegExp(`\\b${day}(?:\\s*(?:,|&|and|/|-|–|to|through)\\s*${day})*[\\s,:@|·(–-]*(?:from |at )?\\d{1,2}(?::\\d{2})?\\s*(?:a\\.?m\\b\\.?|p\\.?m\\b\\.?)?\\s*(?:-|–|—|to)\\s*${clock}`, "gi");
const openingHours = /\b(?:drop[ -]?off|pick[ -]?up|extended care|office|hours|open(?:ing)?|closed|front desk|reception|pro ?shop|public skat|call us|contact|support|store|lobby|building)\b/i;
function schedulesIn(text: string) {
  const found = new Map<string, number>();
  let rejected = -Infinity;
  for (const match of text.matchAll(slot)) {
    const before = text.slice(Math.max(0, match.index! - 120), match.index!);
    // A list of opening hours continues for several lines after the word that gives it away.
    if (match.index! - rejected < 300 || openingHours.test(before) || openingHours.test(match[0]) || /12(?::00)?\s*a\.?m/i.test(match[0]) || /^[\s,|]*\d{1,2}:\d{2}/.test(text.slice(match.index! + match[0].length))) { rejected = match.index!; continue; }
    found.set(squash(match[0]), match.index!);
  }
  return found;
}

const generic = new Set(["home", "welcome", "programs", "program", "classes", "activities", "camps", "register", "registration", "schedule", "events", "calendar", "lessons", "courses", "recreation", "about", "services", "our programs"]);
/** The parts of a stored title that could name the program, without the site name after a separator. */
function names(title: string) {
  return title.split(/\s+[|–—•·]\s+|\s+::\s+|\s+-\s+|\s*\.{3}\s*$/).map(plain).filter((part) => part.length >= 6 && !generic.has(part));
}

const overviewWords = new Set("program programs class classes lesson lessons camp camps sport sports recreation activity activities league leagues schedule schedules date dates fee fees rate rates pricing registration register home youth adult adults kids children child teen teens senior seniors location locations about faq calendar events event drop in and of the city town our for all a at to summer fall winter spring march break holiday indoor outdoor 2025 2026 2027".split(" "));
/** "Sports | City of Oshawa" covers many programs, so one price or age on it proves little. */
function isOverview(title: string, municipality: string) {
  const town = new Set(plain(municipality).split(" "));
  return (names(title)[0] || plain(title)).split(" ").every((word) => overviewWords.has(word) || town.has(word));
}

/** Returns the part of the page about this program, or null when the page isn't clearly about it. */
export function programSection(page: PageSnapshot, programTitle: string): { text: string; whole: boolean } | null {
  const full = plain(programTitle.replace(/\.{3}\s*$/, ""));
  const parts = names(programTitle);
  const headings = page.lines.flatMap((line, index) => line.startsWith("\u0001") ? [{ index, level: Number(line[1]), name: plain(line.slice(2)) }] : []);
  const matches = headings.filter(({ name }) => name && (name === full || name === parts[0]));
  const text = (from: number, to: number) => page.lines.slice(from, to).map((line) => line.replace(/^\u0001\d/, "")).join("\n");
  if (matches.length === 1 && matches[0].level > 1) {
    const end = headings.find(({ index, level }) => index > matches[0].index && level <= matches[0].level)?.index ?? page.lines.length;
    return { text: text(matches[0].index, end), whole: false };
  }
  const pageTitle = plain(page.title);
  const main = headings.filter(({ level }) => level === 1);
  const about = (matches.length === 1 && main.length === 1) || (full.length >= 6 && !generic.has(full) && pageTitle.startsWith(full))
    || (parts[0] && (pageTitle.startsWith(parts[0]) || (main.length === 1 && main[0].name.includes(parts[0]))));
  return about ? { text: text(0, page.lines.length), whole: true } : null;
}

type Node = Record<string, unknown>;
function structuredNodes(sources: string[]) {
  const nodes: Node[] = [];
  const visit = (value: unknown, depth: number) => {
    if (depth > 6 || !value || typeof value !== "object") return;
    if (Array.isArray(value)) return value.forEach((item) => visit(item, depth + 1));
    const node = value as Node;
    if (/(?:Event|Course|CourseInstance|Product|Service)$/.test([node["@type"]].flat().join(" "))) nodes.push(node);
    for (const item of Object.values(node)) visit(item, depth + 1);
  };
  for (const source of sources) { try { visit(JSON.parse(source), 0); } catch { /* Many sites publish invalid JSON-LD. */ } }
  return nodes;
}

const longDate = (value: string) => new Intl.DateTimeFormat("en-CA", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${value.slice(0, 10)}T12:00:00Z`));
function fromStructured(sources: string[], programTitle: string, now: Date): Detail[] {
  const wanted = new Set([plain(programTitle), names(programTitle)[0]].filter(Boolean));
  const matches = structuredNodes(sources).filter((node) => wanted.has(plain(String(node.name || ""))));
  if (matches.length !== 1) return [];
  const [node] = matches; const details: Detail[] = [];
  const offers = [node.offers].flat().filter((item): item is Node => Boolean(item) && typeof item === "object");
  const prices = new Set(offers.filter((offer) => !offer.priceCurrency || offer.priceCurrency === "CAD").map((offer) => Number(offer.price ?? NaN)).filter((price) => price > 0));
  if (prices.size === 1) { const [price] = prices; details.push({ field: "price", value: `$${price.toFixed(2)}`, quote: `offer price ${price}`, method: "structured" }); }
  const range = String(node.typicalAgeRange || "");
  if (range) { const found = agesIn(`ages ${range}`); if (found.size === 1) details.push({ field: "age", value: [...found.keys()][0], quote: `typicalAgeRange ${range}`, method: "structured" }); }
  const start = String(node.startDate || ""); const end = String(node.endDate || "");
  if (/^\d{4}-\d{2}-\d{2}/.test(start) && !Number.isNaN(Date.parse(start))) {
    const last = /^\d{4}-\d{2}-\d{2}/.test(end) && !Number.isNaN(Date.parse(end)) ? end : start;
    if (Date.parse(last) >= now.getTime()) details.push({ field: "time", value: last.slice(0, 10) === start.slice(0, 10) ? longDate(start) : `${longDate(start)} to ${longDate(last)}`, quote: `startDate ${start} endDate ${end}`, method: "structured" });
  }
  return details;
}

/** True when the newest date in the text is before this year, which means the details are old. */
function outOfDate(text: string, now: Date) {
  const years = [...text.matchAll(/\b(20[12]\d)\b/g)].map((match) => Number(match[1]));
  return years.length > 0 && Math.max(...years) < now.getUTCFullYear();
}

export function detailsFromPage(page: PageSnapshot, programTitle: string, missing: DetailField[], now = new Date(), municipality = ""): { found: boolean; details: Detail[]; unclear: DetailField[] } {
  const details = fromStructured(page.structured, programTitle, now).filter((item) => missing.includes(item.field));
  const section = programSection(page, programTitle);
  const overview = Boolean(section?.whole) && isOverview(programTitle, municipality);
  const unclear: DetailField[] = [];
  if (section) for (const field of missing) {
    if (details.some((item) => item.field === field)) continue;
    if (field !== "age" && outOfDate(section.text, now)) { unclear.push(field); continue; }
    const read = field === "age" ? agesIn : field === "price" ? pricesIn : schedulesIn;
    const all = read(section.text);
    const add = (value: string, index: number, method: Detail["method"]) => details.push({ field, value, quote: quoteOf(section.text.slice(Math.max(0, index - 80), index + value.length + 80)), method });
    if (all.size === 1 && !overview && (!section.whole || [...all.values()][0] < 2_000)) { const [[value, index]] = all; add(value, index, "single"); continue; }
    if (all.size > 1 && field === "time" && all.size <= 3 && !section.whole) { add([...all.keys()].join("; "), [...all.values()][0], "single"); continue; }
    const label = field === "age" ? /^\s*(?:ages?|age (?:group|range))\s*:/i : field === "price" ? /^\s*(?:price|cost|fees?|tuition|registration fee|program fee)\s*:/i : /^\s*(?:when|schedule|days?(?: (?:and|&) times?)?|times?)\s*:/i;
    const labelled = new Map(section.text.split("\n").filter((line) => label.test(line)).flatMap((line) => [...read(line).keys()].map((value) => [value, line] as const)));
    if (labelled.size === 1 && !overview) { const [[value, line]] = labelled; add(value, section.text.indexOf(line), "labelled"); }
    else if (all.size) unclear.push(field);
  }
  return { found: Boolean(section) || details.length > 0, details, unclear };
}

/** Applies robots.txt rules: the most specific matching rule wins, and "allow" wins a tie. */
export function robotsAllow(robots: string, agent: string, path: string): { allowed: boolean; delay: number } {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[]; delay: number }[] = [];
  let open = false;
  for (const raw of robots.split(/\r?\n/)) {
    const [, key, value] = raw.replace(/#.*/, "").match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i) || [];
    if (!key) continue;
    const name = key.toLowerCase();
    if (name === "user-agent") {
      if (!open) groups.push({ agents: [], rules: [], delay: 0 });
      groups.at(-1)!.agents.push(value.toLowerCase()); open = true; continue;
    }
    if (!groups.length) continue;
    if (name === "allow" || name === "disallow") { open = false; if (value) groups.at(-1)!.rules.push({ allow: name === "allow", path: value }); }
    if (name === "crawl-delay") { open = false; groups.at(-1)!.delay = Number(value) || 0; }
  }
  const own = groups.filter(({ agents }) => agents.some((item) => item !== "*" && agent.toLowerCase().includes(item)));
  const applicable = own.length ? own : groups.filter(({ agents }) => agents.includes("*"));
  const matching = applicable.flatMap(({ rules }) => rules).filter((rule) => new RegExp(`^${rule.path.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*+/g, ".*").replace(/\$(?!$)/g, "\\$")}`).test(path));
  matching.sort((left, right) => right.path.length - left.path.length || Number(right.allow) - Number(left.allow));
  return { allowed: matching[0]?.allow ?? true, delay: Math.max(0, ...applicable.map(({ delay }) => delay)) };
}
