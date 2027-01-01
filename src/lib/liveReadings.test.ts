import assert from "node:assert/strict";
import test from "node:test";
import type { Program } from "../components/ProgramComparison";
import { bookingSession, readSavedSessions, withReadings } from "./liveReadings";
import { isDaytime, weeklyKey } from "./torontoTime";

const url = "https://anc.ca.apm.activecommunities.com/barrie/activity/search/detail/12";
const program: Program = { tag: "SWIMMING · 10 SPACES", title: "Swim", org: "Barrie", place: "Pool", time: "Mon", age: "5", price: "$50", url, checked: "Jan 4, 2027", accent: "", emoji: "", activity: "Swimming", province: "Ontario", municipality: "Barrie" };
const site = (robots: string, asked: string[] = []) => (async (input: string) => {
  asked.push(input);
  if (input.endsWith("/robots.txt")) return new Response(robots);
  return Response.json(input.includes("estimateprice") ? { body: { estimateprice: { estimate_price: "$60.00" } } } : { body: { detail: { space_status: "2 openings remaining" } } });
}) as typeof fetch;

test("only a link to one session on the booking site can be checked", () => {
  assert.deepEqual(bookingSession(url), { site: "barrie", id: "12" });
  for (const other of ["https://example.com/barrie/activity/search/detail/12", `${url}?x=1`, url.replace("/detail/12", ""), url.replace("barrie", "../x")]) assert.equal(bookingSession(other), null);
});

test("a saved session is read and shown over an older listing, not a newer one", async () => {
  const { readings } = await readSavedSessions([program], {}, 5_000, site(""), 0);
  assert.equal(readings[url].status, "2 spaces");
  assert.equal(readings[url].price, "$60.00");
  readings[url].at = "2027-01-04T15:00:00Z";
  assert.equal(withReadings([program], readings)[0].tag, "SWIMMING · 2 SPACES");
  assert.equal(withReadings([{ ...program, checked: "Jan 5, 2027" }], readings)[0].tag, program.tag);
});

test("a fee worded differently is not a price change", () => {
  const shown = (listed: string, read: string) => withReadings([{ ...program, price: listed }], { [url]: { at: "2027-01-04T15:00:00Z", price: read } })[0].price;
  assert.equal(shown("$54.00", "$60.00"), "$60.00");
  for (const [listed, read] of [["$54.00", "$54.00 for residents"], ["$54.00 for residents", "$60.00"], ["$1,054.00", "$1054.00"], ["From $5.00 ($5.00–$9.00)", "$5.00"], ["See current fee", "$5.00"], ["Free", "$5.00"]]) assert.equal(shown(listed, read), listed);
});

test("a site whose rules refuse is not read, and a failing one is left alone", async () => {
  const asked: string[] = [];
  assert.deepEqual((await readSavedSessions([program], {}, 5_000, site("User-agent: *\nDisallow: /", asked), 0)).readings, {});
  assert.equal(asked.length, 1);
  const rules = (status: number, location?: string) => (async (input: string, init: RequestInit) => input.endsWith("robots.txt") ? new Response(null, { status, headers: location ? { location } : {} }) : site("")(input, init)) as typeof fetch;
  const count = async (request: typeof fetch) => Object.keys((await readSavedSessions([program], {}, 5_000, request, 0)).readings).length;
  assert.deepEqual([await count(rules(301, "http://www.activecommunities.com/")), await count(rules(404)), await count(rules(301, "https://example.com/robots.txt")), await count(rules(403))], [1, 1, 0, 0]);
  let calls = 0;
  const failing = (async (input: string) => { calls += 1; return input.endsWith("robots.txt") ? new Response("") : new Response("", { status: 403 }); }) as typeof fetch;
  await readSavedSessions(Array.from({ length: 9 }, (_, index) => ({ ...program, url: `${url}${index}` })), {}, 5_000, failing, 0);
  assert.equal(calls, 4);
});

test("weeks turn on Sunday at 9 a.m. in Toronto, and nights are quiet", () => {
  assert.equal(weeklyKey(new Date("2027-01-03T13:59:00Z")), "2026-12-27");
  assert.equal(weeklyKey(new Date("2027-01-03T14:00:00Z")), "2027-01-03");
  assert.equal(weeklyKey(new Date("2027-07-07T12:00:00Z")), "2027-07-04");
  assert.equal(isDaytime(new Date("2027-01-03T08:00:00Z")), false);
  assert.equal(isDaytime(new Date("2027-01-03T12:30:00Z")), true);
});
