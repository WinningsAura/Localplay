import assert from "node:assert/strict";
import test from "node:test";
import { programId, type WatchedProgram } from "./watchlist";
import { addPrograms, confirmSubscriber, removeProgram, subscriberBySession, type Subscriber } from "./watchlistStore";

const program = (title: string, time = "Mon"): WatchedProgram => { const item = { title, org: "Town", place: "Pool", time, age: "5", price: "$5", url: "https://example.com/1", tag: "SWIM · OPEN", checked: "" }; return { ...item, id: programId(item) }; };
const person = (watchlist: WatchedProgram[]): Subscriber => ({ id: "1", email: "a@example.com", consentedAt: "", watchlist });
const titles = (item: Subscriber) => item.watchlist.map(({ title }) => title);

test("adding from a browser that lost its list keeps the earlier programs", () => {
  const item = person([program("A"), program("B")]);
  addPrograms(item, [program("C"), program("A")]);
  assert.deepEqual(titles(item), ["A", "B", "C"]);
});

test("confirming on a second device joins the lists and keeps the first device", () => {
  const item = person([]);
  item.pendingWatchlist = [program("A")]; confirmSubscriber(item, "first");
  item.pendingWatchlist = [program("B")]; confirmSubscriber(item, "second");
  assert.deepEqual(titles(item), ["A", "B"]);
  assert.ok(subscriberBySession([item], "first") && subscriberBySession([item], "second") && !subscriberBySession([item], "third"));
});

test("removing one program leaves the others, even by the id it had before it changed", () => {
  const old = program("A", "Mon"), now = program("A", "Tue");
  const item = { ...person([now, program("B")]), alertBaselines: { [old.id]: { program: now, source: 0 }, [now.id]: { program: now, source: 0 } } };
  addPrograms(item, [old]);
  assert.deepEqual(titles(item), ["A", "B"]);
  removeProgram(item, old.id);
  assert.deepEqual(titles(item), ["B"]);
  assert.deepEqual(item.alertBaselines, {});
});

test("a list has a limit and says how many did not fit", () => {
  const item = person([]);
  assert.equal(addPrograms(item, Array.from({ length: 103 }, (_, index) => program(`P${index}`))), 3);
});
