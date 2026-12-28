import assert from "node:assert/strict";
import test from "node:test";
import { describeVisitorLocation, visitorLocation } from "./visitorLocation";

const montreal = new Headers({ "x-vercel-ip-city": "Montr%C3%A9al", "x-vercel-ip-country-region": "QC", "x-vercel-ip-country": "CA" });

test("a shared town wins, then the connection's city, then nothing", () => {
  assert.deepEqual(visitorLocation(montreal, "Barrie, Ontario"), { userLocation: "Barrie, Ontario", locationSource: "browser" });
  assert.deepEqual(visitorLocation(montreal, ""), { userLocation: "Montréal, QC, Canada", locationSource: "network" });
  assert.equal(visitorLocation(new Headers({ "x-vercel-ip-country": "CA" }), "").userLocation, "Canada");
  assert.equal(visitorLocation(new Headers({ "x-vercel-ip-city": "%E0%A4%A" }), "").locationSource, "unavailable");
});

test("older records do not show the searched place as the visitor's location", () => {
  assert.equal(describeVisitorLocation({ userLocation: "Stittsville, Ottawa", locationSource: "manual" }).place, "Not recorded");
});
