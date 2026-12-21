import { createHash } from "node:crypto";
import pg from "pg";

const UPLIFTER_URL = "https://allistongymnastics.uplifter.app/registration/recreational";
const IOLITE_URL = "https://iolitestudio.ca/youthprograms/";
const municipality = "New Tecumseth";
const province = "Ontario";
const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());

function textFromHtml(html) {
  return html.replace(/<script\b[\s\S]*?<\/script>/gi, " ").replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(Number.parseInt(decimal, 10))).replace(/\s+/g, " ").trim();
}

async function officialText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${url} returned ${response.status}.`);
  return textFromHtml(await response.text());
}

function id(org, title) {
  return `official-${createHash("sha256").update(`${municipality}|${org}|${title}`).digest("hex").slice(0, 32)}`;
}

function ageFromTitle(title) {
  return title.match(/(?:Ages?\s*)?\d+\s*(?:mos?|months?|yrs?|years?)?\s*(?:[-–—]|to)\s*\d+\s*(?:mos?|months?|yrs?|years?)?|(?:Ages?\s*)?\d+\+?\s*(?:mos?|months?|yrs?|years?)/i)?.[0] || "";
}

function allistonPrograms(text) {
  const chunks = [...text.matchAll(/Program Alliston Gymnastics Club ([\s\S]*?)(?= Program Alliston Gymnastics Club | Footer Links|$)/g)].map((match) => match[1]);
  return chunks.flatMap((chunk) => {
    const date = chunk.match(/(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2},\s+20\d{2}\s+-\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2},\s+20\d{2}/)?.[0] || "";
    const title = date ? chunk.slice(0, chunk.indexOf(date)).trim() : "";
    const schedule = chunk.match(/\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+\d{1,2}:\d{2}\s+(?:AM|PM)\s+-\s+\d{1,2}:\d{2}\s+(?:AM|PM)/)?.[0] || "";
    const age = ageFromTitle(title);
    const total = [...chunk.matchAll(/Billed once,\s*(\$[\d,]+\.\d{2})\s+for\s+(\d+)\s+sessions/gi)].at(-1);
    if (!title || !date || !schedule || !age || !total) return [];
    const waitlist = /Full\s*-\s*waitlist open/i.test(chunk);
    const full = /\b(?:Sold Out|Full)\b/i.test(chunk);
    const spots = Number(chunk.match(/(\d+)\s+spots? left/i)?.[1]);
    const availability = waitlist ? "Waitlist" : full ? "Full" : Number.isFinite(spots) && spots <= 3 ? "Limited spots" : "Open";
    return [{
      discoveryId: id("Alliston Gymnastics Club", title), tag: `GYMNASTICS · ${availability.toUpperCase()}`, title,
      org: "Alliston Gymnastics Club", place: "4941 Dean Drive Unit A, Alliston, Ontario", time: `${date} · ${schedule}`,
      age, price: total[1], accent: "#eee9ff", emoji: "🤸", url: `${UPLIFTER_URL}#${encodeURIComponent(title)}`, checked,
      activity: "Gymnastics", province, municipality, region: "Simcoe County", source: "Official Uplifter registration catalogue",
      sessionCount: Number(total[2]), availability, phone: "705-435-5294", email: "admin@agcgym.ca",
    }];
  });
}

function iolitePrograms(text) {
  const specifications = [
    { name: "ioStrongLikeaGirl", next: "ioFoundations", age: "Ages 8–11", schedule: "Wednesdays 5:00 PM–5:45 PM", price: "$192.00 + tax" },
    { name: "ioFoundations", next: "ioAthletics", age: "Ages 9–13", schedule: "Thursdays 5:00 PM–5:45 PM", price: "$192.00 + tax" },
    { name: "ioAthletics", next: "Our Functional Strength", age: "Ages 14–17", schedule: "Mondays 7:00 PM–7:45 PM and/or Tuesdays 5:00 PM–5:45 PM", price: "$192.00 + tax weekly / $360.00 + tax twice weekly" },
  ];
  return specifications.map((specification) => {
    const start = text.indexOf(specification.name);
    const end = text.indexOf(specification.next, start + specification.name.length);
    const evidence = start >= 0 ? text.slice(start, end > start ? end : start + 2_000) : "";
    const normalizedEvidence = evidence.replace(/\s*[-–—]\s*/g, "-");
    const normalizedAge = specification.age.replace(/\s*[-–—]\s*/g, "-");
    if (!evidence || !/January 11th\s*[-–—]\s*April 4th \(12 weeks\)/i.test(evidence) || !normalizedEvidence.includes(normalizedAge)) throw new Error(`Official Iolite evidence is incomplete for ${specification.name}.`);
    return {
      discoveryId: id("Iolite Fitness Studio", specification.name), tag: "FITNESS · OPEN", title: specification.name,
      org: "Iolite Fitness Studio", place: "New Tecumseth, Ontario", time: `January 11–April 4, 2027 (12 weeks) · ${specification.schedule}`,
      age: specification.age, price: specification.price, accent: "#fff2c9", emoji: "💪", url: `${IOLITE_URL}#${specification.name}`, checked,
      activity: "Youth fitness", province, municipality, region: "Simcoe County", source: "Official organization youth-program page",
      sessionCount: 12, availability: "Open", phone: "705-890-1435", email: "info@iolitestudio.ca",
    };
  });
}

const [uplifterText, ioliteText] = await Promise.all([officialText(UPLIFTER_URL), officialText(IOLITE_URL)]);
const programs = [...allistonPrograms(uplifterText), ...iolitePrograms(ioliteText)];
if (programs.length < 50) throw new Error(`Only ${programs.length} fully supported programs were extracted; refusing replacement.`);
const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!connectionString) throw new Error("Durable storage is not configured.");
const pool = new pg.Pool({ connectionString, max: 1 });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["discovered-programs"]);
  const result = await client.query("SELECT value FROM localplay_documents WHERE key = $1", ["discovered-programs"]);
  const current = result.rows[0]?.value;
  if (!Array.isArray(current)) throw new Error("Durable discovered programs are unavailable.");
  const retained = current.filter((program) => String(program.municipality || "").toLowerCase() !== municipality.toLowerCase());
  await client.query("UPDATE localplay_documents SET value = $1::jsonb, updated_at = NOW() WHERE key = $2", [JSON.stringify([...retained, ...programs]), "discovered-programs"]);
  await client.query("COMMIT");
  console.log(JSON.stringify({ removed: current.length - retained.length, published: programs.length, alliston: programs.filter((program) => program.org === "Alliston Gymnastics Club").length, iolite: programs.filter((program) => program.org === "Iolite Fitness Studio").length }));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
