import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { readLivePrograms } from "./livePrograms";
import { nearbyPlaces, placeById, type NearbyPlace } from "./nearbyPlaces";
import { assertPublicHttpUrl } from "./playwrightExtractor";

const pages: Record<string, string> = {
  "/": `<h1>Lakeside Curling Club</h1><a href="/programs">Programs</a><a href="/private/classes">Classes</a><a href="https://other.example/programs">Other programs</a>`,
  "/programs": `<h2>Learn to Curl</h2><p>Program for ages 10 to 14. Tuesdays 6:00 pm - 7:30 pm. $120. Register online.</p><h2>Our history</h2><p>Founded in 1950.</p>`,
  "/private/classes": `<h2>Hidden Class</h2><p>Class for ages 5 to 9. Mondays 5:00 pm. $80.</p>`,
};
async function withSite(robots: [number, string], run: (place: NearbyPlace, seen: { url: string; agent: string }[]) => Promise<void>) {
  const seen: { url: string; agent: string }[] = [];
  const server = createServer((request, response) => {
    seen.push({ url: request.url!, agent: String(request.headers["user-agent"]) });
    if (request.url === "/robots.txt") { response.writeHead(robots[0]); response.end(robots[1]); return; }
    response.writeHead(pages[request.url!] ? 200 : 404, { "content-type": "text/html" }); response.end(pages[request.url!] || "");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.LOCALPLAY_PLAYWRIGHT_ALLOW_PRIVATE = "1";
  try { await run({ id: "n1", name: "Lakeside Curling Club", activities: ["Curling"], latitude: 49.7, longitude: -94.4, address: "1 Main Street", town: "Kenora", province: "Ontario", phone: "", website: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` }, seen); }
  finally { delete process.env.LOCALPLAY_PLAYWRIGHT_ALLOW_PRIVATE; server.closeAllConnections(); server.close(); }
}

test("reads programs from a place's own pages, openly and within robots.txt", () => withSite([200, "User-agent: *\nDisallow: /private"], async (place, seen) => {
  const programs = await readLivePrograms(place);
  assert.deepEqual(programs.map((item) => item.title), ["Learn to Curl"]);
  assert.match(programs[0].time, /Tuesdays 6:00 pm - 7:30 pm/); assert.match(programs[0].age, /10 to 14/); assert.equal(programs[0].price, "$120");
  assert.equal(programs[0].municipality, "Kenora"); assert.equal(programs[0].place, "1 Main Street, Kenora");
  assert.ok(!seen.some(({ url }) => url.startsWith("/private"))); assert.ok(seen.every(({ agent }) => agent.startsWith("LocalPlayBot/")));
}));

test("reads nothing when a site disallows it or its rules cannot be read", async () => {
  for (const robots of [[200, "User-agent: *\nDisallow: /"], [503, ""], [403, ""]] as [number, string][]) await withSite(robots, async (place, seen) => {
    assert.deepEqual(await readLivePrograms(place), []); assert.deepEqual(seen.map(({ url }) => url), ["/robots.txt"]);
  });
});

test("reads one page when a site asks for a pause between requests", () => withSite([200, "User-agent: *\nCrawl-delay: 10"], async (place, seen) => {
  await readLivePrograms(place); assert.deepEqual(seen.map(({ url }) => url), ["/robots.txt", "/"]);
}));

test("private network addresses are refused", async () => {
  for (const host of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "100.64.0.1", "192.168.0.1"]) await assert.rejects(assertPublicHttpUrl(`http://${host}/`));
});

test("nearby places are close, sorted and match the activity when one does", () => {
  const kenora = { latitude: 49.767, longitude: -94.489 };
  const all = nearbyPlaces(kenora); assert.ok(all.places.length > 0 && all.places.every((place, index) => place.distanceKm <= 50 && (!index || place.distanceKm >= all.places[index - 1].distanceKm)));
  assert.equal(nearbyPlaces(kenora, "underwater hockey chess").matchedActivity, false);
  assert.ok(nearbyPlaces({ latitude: 43.88, longitude: -78.94 }, "Swimming").places.every((place) => /swim|aqua|pool/i.test(place.activities.join(" ") + place.name)));
  assert.equal(placeById(all.places[0].id)?.name, all.places[0].name);
});
