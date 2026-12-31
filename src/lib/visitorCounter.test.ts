import assert from "node:assert/strict";
import test from "node:test";
import { countedAddress, mayCountVisit } from "./visitorCounter";

const from = (country: string, region: string) => new Headers({ "x-vercel-ip-country": country, "x-vercel-ip-country-region": region });

test("visits are counted from every country on the live site, except where the visitor may be in Quebec", () => {
  assert.equal(mayCountVisit(from("CA", "ON"), "production"), true);
  assert.equal(mayCountVisit(from("CN", "BJ"), "production"), true);
  assert.equal(mayCountVisit(from("CA", "QC"), "production"), false);
  assert.equal(mayCountVisit(from("CA", ""), "production"), false);
});

test("previews and tests are not counted", () => {
  assert.equal(mayCountVisit(from("CA", "ON"), "preview"), false);
  assert.equal(mayCountVisit(from("CA", "ON"), undefined), false);
});

test("searches, reset tokens and private pages are never sent", () => {
  assert.equal(countedAddress("https://www.localplay.ca/?location=Bradford#discovery"), "https://www.localplay.ca/");
  assert.equal(countedAddress("https://www.localplay.ca/admin/reset-password?token=abc"), null);
  assert.equal(countedAddress("https://www.localplay.ca/organizer/dashboard"), null);
  assert.equal(countedAddress("https://www.localplay.ca/for-organizers"), "https://www.localplay.ca/for-organizers");
});
