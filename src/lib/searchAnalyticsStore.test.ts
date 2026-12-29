import assert from "node:assert/strict";
import test from "node:test";
import { type SearchEntry, withinRetention } from "./searchAnalyticsStore";

test("searches older than 12 months are dropped and newer ones kept", () => {
  const entry = (id: string, searchedAt: string) => ({ id, searchedAt }) as SearchEntry;
  const items = [entry("old", "2026-09-27T11:59:59.000Z"), entry("edge", "2026-09-27T12:00:00.000Z"), entry("new", "2027-09-01T00:00:00.000Z")];
  assert.deepEqual(withinRetention(items, new Date("2027-09-27T12:00:00.000Z")).map((item) => item.id), ["edge", "new"]);
});
