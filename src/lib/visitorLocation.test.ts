import assert from "node:assert/strict";
import test from "node:test";
import { describeVisitorLocation, mayBeInQuebec, visitorLocation } from "./visitorLocation";

const from = (city: string, region: string, country = "CA") => new Headers({ "x-vercel-ip-city": city, "x-vercel-ip-country-region": region, "x-vercel-ip-country": country });
const montreal = from("Montr%C3%A9al", "QC");

test("a shared town wins, then the connection's city, then nothing", () => {
  assert.deepEqual(visitorLocation(from("Toronto", "ON"), "Barrie, Ontario"), { userLocation: "Barrie, Ontario", locationSource: "browser" });
  assert.deepEqual(visitorLocation(from("Orl%C3%A9ans", "ON"), ""), { userLocation: "Orléans, ON, Canada", locationSource: "network" });
  assert.equal(visitorLocation(new Headers({ "x-vercel-ip-city": "%E0%A4%A" }), "").locationSource, "unavailable");
});

test("a Quebec visitor's location is never estimated, only shared", () => {
  assert.deepEqual(visitorLocation(montreal, ""), { userLocation: "Location unavailable", locationSource: "unavailable" });
  assert.equal(visitorLocation(from("Gatineau", "qc", "ca"), "").locationSource, "unavailable");
  assert.equal(visitorLocation(from("Montreal", ""), "").locationSource, "unavailable");
  assert.equal(visitorLocation(montreal, "Laval, Quebec").userLocation, "Laval, Quebec");
});

test("only connections that may be in Quebec are treated as Quebec", () => {
  assert.equal(mayBeInQuebec(montreal), true);
  assert.equal(mayBeInQuebec(from("Ottawa", "ON")), false);
  assert.equal(mayBeInQuebec(from("Buffalo", "NY", "US")), false);
  assert.equal(mayBeInQuebec(new Headers()), false);
});

test("older records do not show the searched place as the visitor's location", () => {
  assert.equal(describeVisitorLocation({ userLocation: "Stittsville, Ottawa", locationSource: "manual" }).place, "Not recorded");
});
