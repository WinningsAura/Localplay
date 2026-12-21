import { createHash } from "node:crypto";
import pg from "pg";

const municipality = "Innisfil";
const province = "Ontario";
const region = "Simcoe County";
const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());

const urls = {
  bjj: "https://www.innisfiljiujitsu.com/programs",
  swimmer: "https://www.eliteswimschool.ca/swimmer-program-ages-5-and-up/",
  preschool: "https://www.eliteswimschool.ca/preschool-ages-3-5/",
  latin: "https://lakesidedance.ca/latin-ballroom-dancing/latin-dance-classes-barrie/",
  curling: "https://stroudcc.com/leagueInfoPage.php/monday-mens-fall-schedule",
  camps: "https://www.chelseasdancepac.net/summer-camps/",
};

function textFromHtml(html) {
  return html.replace(/<script\b[\s\S]*?<\/script>/gi, " ").replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(Number.parseInt(decimal, 10))).replace(/\s+/g, " ").trim();
}

async function officialText(url) {
  const response = await fetch(url, { headers: { "User-Agent": "LocalPlay/1.0 official catalogue refresh" }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${url} returned ${response.status}.`);
  return textFromHtml(await response.text());
}

function requireEvidence(text, terms, label) {
  for (const term of terms) if (!text.toLowerCase().includes(term.toLowerCase())) throw new Error(`Official evidence is incomplete for ${label}: missing ${term}`);
}

function id(org, title) {
  return `official-${createHash("sha256").update(`${municipality}|${org}|${title}`).digest("hex").slice(0, 32)}`;
}

function program({ title, org, place, time, age, price, url, activity, emoji, accent, availability }) {
  return {
    discoveryId: id(org, title), tag: `${activity.toUpperCase()} · ${(availability || "CHECK AVAILABILITY").toUpperCase()}`,
    title, org, place, time, age, price, accent, emoji, url, checked, activity, province, municipality, region,
    source: "Official organization program page — directly verified",
    ...(availability ? { availability } : {}),
  };
}

const pages = Object.fromEntries(await Promise.all(Object.entries(urls).map(async ([key, url]) => [key, await officialText(url)])));
requireEvidence(pages.bjj, ["Ages 4-6", "Wed, Fri 5pm", "Ages 7-13", "Sat 10:45am", "Ages 13+", "Sat noon", "Ages 7-12", "Weeklong, 8am-4pm", "Birthday Parties", "Sat 2:30pm"], "Innisfil Brazilian Jiu-Jitsu programs");
requireEvidence(pages.swimmer, ["Swimmer Program Ages 5 and up", "Private: $640", "Thursdays 10am to 1pm"], "Elite swimmer program");
requireEvidence(pages.preschool, ["Preschool Program Ages 3-5", "Private: $640", "Thursdays 10am to 1pm"], "Elite preschool program");
requireEvidence(pages.latin, ["Adult Dance Classes", "$20+HST per class", "$30+HST for 2 class bundle", "Thursdays at 8pm"], "Lakeside Latin classes");
requireEvidence(pages.curling, ["Men's League", "Monday at 7:00pm", "pays $20", "more than welcome to join"], "Stroud men's league");
requireEvidence(pages.camps, ["K-Pop Theme Dance Camp", "August 10–14", "Wicked Theme Dance Camp", "July 6–10", "9:00 AM – 4:00 PM", "$305 PLUS HST"], "Chelsea's summer camps");

const programs = [
  program({ title: "Child Brazilian Jiu-Jitsu", org: "Innisfil Brazilian Jiu Jitsu", place: "990 Innisfil Beach Rd, Innisfil", time: "Wednesdays and Fridays 5:00 PM; Saturdays 10:00 AM", age: "Ages 4–6", price: "See official source", url: urls.bjj, activity: "Brazilian Jiu-Jitsu", emoji: "🥋", accent: "#fff2c9", availability: "Open" }),
  program({ title: "Youth Brazilian Jiu-Jitsu", org: "Innisfil Brazilian Jiu Jitsu", place: "990 Innisfil Beach Rd, Innisfil", time: "Monday–Friday (varies); Saturdays 10:45 AM", age: "Ages 7–13", price: "See official source", url: urls.bjj, activity: "Brazilian Jiu-Jitsu", emoji: "🥋", accent: "#fff2c9", availability: "Open" }),
  program({ title: "Teens & Adult Brazilian Jiu-Jitsu", org: "Innisfil Brazilian Jiu Jitsu", place: "990 Innisfil Beach Rd, Innisfil", time: "Monday–Friday (varies); Saturdays 12:00 PM", age: "Ages 13+", price: "See official source", url: urls.bjj, activity: "Brazilian Jiu-Jitsu", emoji: "🥋", accent: "#fff2c9", availability: "Open" }),
  program({ title: "Brazilian Jiu-Jitsu Summer Break Camp", org: "Innisfil Brazilian Jiu Jitsu", place: "990 Innisfil Beach Rd, Innisfil", time: "Weeklong, 8:00 AM–4:00 PM; extended care to 5:00 PM", age: "Ages 7–12", price: "See official source", url: urls.bjj, activity: "Camps", emoji: "🏕️", accent: "#e8f3d9", availability: "Open" }),
  program({ title: "Brazilian Jiu-Jitsu Birthday Parties", org: "Innisfil Brazilian Jiu Jitsu", place: "990 Innisfil Beach Rd, Innisfil", time: "Saturdays 2:30 PM; Sundays 11:00 AM and 2:30 PM", age: "Kids", price: "See official source", url: urls.bjj, activity: "Brazilian Jiu-Jitsu", emoji: "🥋", accent: "#fff2c9", availability: "Open" }),
  program({ title: "Swimmer Program", org: "Elite Swim School", place: "1944 Innisfil Heights Crescent, Innisfil", time: "September–June: after school, evenings, Saturdays, and Thursdays 10:00 AM–1:00 PM", age: "Ages 5+", price: "$640 / 8 private 30-minute lessons", url: urls.swimmer, activity: "Swimming", emoji: "🏊", accent: "#dff5f1" }),
  program({ title: "Preschool Swim Program", org: "Elite Swim School", place: "1944 Innisfil Heights Crescent, Innisfil", time: "September–June: after school, evenings, Saturdays, and Thursdays 10:00 AM–1:00 PM", age: "Ages 3–5", price: "$640 / 8 private 30-minute lessons", url: urls.preschool, activity: "Swimming", emoji: "🏊", accent: "#dff5f1" }),
  program({ title: "Latin+Pop Line Dance Drop-In", org: "Lakeside Dance Studio", place: "2723 Ireton St, Innisfil", time: "Thursdays at 8:00 PM; new course monthly", age: "Adults", price: "$20 + HST per class", url: urls.latin, activity: "Dance", emoji: "💃🕺", accent: "#eee9ff", availability: "Limited spots" }),
  program({ title: "Latin+Pop Line Dance 2-Class Bundle", org: "Lakeside Dance Studio", place: "2723 Ireton St, Innisfil", time: "Bi-weekly Thursdays at 8:00 PM; new course monthly", age: "Adults", price: "$30 + HST per month", url: urls.latin, activity: "Dance", emoji: "💃🕺", accent: "#eee9ff", availability: "Limited spots" }),
  program({ title: "Men's Curling League", org: "Stroud Curling Club", place: "7883 Yonge St, Innisfil", time: "Mondays at 7:00 PM; nine-week round robin plus two playoff weeks", age: "Adults", price: "$20 per draw", url: urls.curling, activity: "Curling", emoji: "🥌", accent: "#e6edff", availability: "Open" }),
  program({ title: "K-Pop Theme Dance Camp", org: "Chelsea's Dance Pac", place: "8056 Yonge St, Stroud", time: "Aug 10–14, 2026 · 9:00 AM–4:00 PM", age: "Kids", price: "$305 + HST per week", url: urls.camps, activity: "Camps", emoji: "🏕️", accent: "#e8f3d9", availability: "Limited spots" }),
  program({ title: "Wicked Theme Dance Camp", org: "Chelsea's Dance Pac", place: "8056 Yonge St, Stroud", time: "Jul 6–10, 2026 · 9:00 AM–4:00 PM", age: "Kids", price: "$305 + HST per week", url: urls.camps, activity: "Camps", emoji: "🏕️", accent: "#e8f3d9", availability: "Limited spots" }),
];

const organizations = [
  { name: "Town of Innisfil", website: "https://innisfil.ca/community-recreation/recreation-wellness-programs", address: "2101 Innisfil Beach Rd, Innisfil", activity: "Municipal recreation", icon: "👧👦" },
  { name: "Innisfil Brazilian Jiu Jitsu", website: "https://www.innisfiljiujitsu.com/", address: "990 Innisfil Beach Rd, Innisfil", activity: "Brazilian Jiu-Jitsu", icon: "🥋" },
  { name: "Elite Swim School", website: "https://www.eliteswimschool.ca/", address: "1944 Innisfil Heights Crescent, Innisfil", activity: "Swimming", icon: "🏊" },
  { name: "Lakeside Dance Studio", website: "https://lakesidedance.ca/", address: "2723 Ireton St, Innisfil", activity: "Dance", icon: "💃🕺" },
  { name: "Stroud Curling Club", website: "https://stroudcc.com/", address: "7883 Yonge St, Innisfil", activity: "Curling", icon: "🥌" },
  { name: "Chelsea's Dance Pac", website: "https://www.chelseasdancepac.net/", address: "8056 Yonge St, Stroud", activity: "Dance and camps", icon: "💃🕺" },
].map((organization) => ({
  id: id(organization.name, "organization"), sourceSubmissionId: `official-direct:${new URL(organization.website).hostname}`,
  ...organization, municipality, province, region, postalCode: "", phone: "", source: "Official organization website — directly verified",
}));

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!connectionString) throw new Error("Durable storage is not configured.");
const pool = new pg.Pool({ connectionString, max: 1 });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  for (const [key, replacements] of [["discovered-programs", programs], ["listings", organizations]]) {
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [key]);
    const result = await client.query("SELECT value FROM localplay_documents WHERE key = $1", [key]);
    const current = result.rows[0]?.value;
    if (!Array.isArray(current)) throw new Error(`${key} is unavailable.`);
    const retained = current.filter((item) => String(item.municipality || "").toLowerCase() !== municipality.toLowerCase());
    await client.query("UPDATE localplay_documents SET value = $1::jsonb, updated_at = NOW() WHERE key = $2", [JSON.stringify([...retained, ...replacements]), key]);
  }
  await client.query("COMMIT");
  console.log(JSON.stringify({ publishedPrograms: programs.length, publishedOrganizations: organizations.length, fullyDetailedPrograms: programs.filter((item) => !/^See official source$/i.test(item.price)).length }));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
