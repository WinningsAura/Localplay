import assert from "node:assert/strict";
import test from "node:test";
import type { Program } from "../components/ProgramComparison";
import { watchedProgram } from "./watchlist";
import { alertCatalog, availability, checkWatchlist, mergeAlerts } from "./watchlistAlerts";

const program = (over: Partial<Program> = {}): Program => ({ tag: "SWIMMING · 5 SPACES", title: "Swim 1", org: "Town", place: "Pool", time: "Mondays 5 pm", age: "5–7", price: "$50", url: "https://example.com/1", checked: "Dec 1, 2026", accent: "", emoji: "", activity: "Swimming", province: "Ontario", municipality: "Barrie", ...over });
const day = (n: number) => new Date(Date.UTC(2026, 11, n, 13));
const check = (saved: Program[], base: object, now: Program[], n = 1) => checkWatchlist(saved.map(watchedProgram), base as never, alertCatalog(now), day(n));

test("an unchanged program, a new check date and a new space count send nothing", () => {
  assert.deepEqual(check([program()], {}, [program({ checked: "Dec 9, 2026", tag: "SWIMMING · 2 SPACES" })]).alerts, []);
});

test("a changed time and price are reported once, even if the browser sends the old copy again", () => {
  const now = [program({ time: "Tuesdays 6 pm", price: "$60" })];
  const first = check([program()], {}, now);
  assert.deepEqual(first.alerts[0].changes.map((c) => `${c.label}: ${c.before} > ${c.after}`), ["Schedule: Mondays 5 pm > Tuesdays 6 pm", "Price: $50 > $60"]);
  assert.deepEqual(checkWatchlist(first.watchlist, first.baselines, alertCatalog(now), day(2)).alerts, []);
  const second = checkWatchlist(first.watchlist, first.baselines, alertCatalog(now), day(2));
  assert.deepEqual(check([program()], second.baselines, now, 3).alerts, []);
});

test("availability reports the status, not the count", () => {
  assert.equal(availability("SWIMMING · WAITLIST / FULL"), "Full or waitlist only");
  assert.equal(availability("SWIMMING · 0 SPACES"), "Full or waitlist only");
  assert.equal(availability("SWIMMING · CHECK AVAILABILITY"), null);
  assert.deepEqual(check([program()], {}, [program({ tag: "SWIMMING · FULL" })]).alerts[0].changes, [{ label: "Availability", before: "Spaces available", after: "Full or waitlist only" }]);
});

test("a detail that disappears and returns is not reported", () => {
  const gone = check([program()], {}, [program({ price: "See current fee", tag: "SWIMMING · CHECK AVAILABILITY" })]);
  assert.deepEqual(gone.alerts, []);
  assert.deepEqual(checkWatchlist(gone.watchlist, gone.baselines, alertCatalog([program()]), day(2)).alerts, []);
});

test("a missing program is reported once, and only after a second check", () => {
  const seen = check([program()], {}, [program()]);
  const missing = checkWatchlist(seen.watchlist, seen.baselines, alertCatalog([]), day(2));
  assert.deepEqual(missing.alerts, []);
  const later = checkWatchlist(missing.watchlist, missing.baselines, alertCatalog([]), day(3));
  assert.equal(later.alerts[0].kind, "removed");
  assert.deepEqual(checkWatchlist(later.watchlist, later.baselines, alertCatalog([]), day(4)).alerts, []);
});

test("a program never seen in the lists is not reported as removed", () => {
  const first = check([program()], {}, []);
  assert.deepEqual(checkWatchlist(first.watchlist, first.baselines, alertCatalog([]), day(5)).alerts, []);
});

test("another session with the same name is not mistaken for the saved one", () => {
  const others = [program({ time: "Wed 4 pm", place: "Arena", url: "https://example.com/2" }), program({ time: "Fri 4 pm", place: "Hall", url: "https://example.com/3" })];
  const seen = check([program()], {}, [program(), ...others]);
  const missing = checkWatchlist(seen.watchlist, seen.baselines, alertCatalog(others), day(2));
  const later = checkWatchlist(missing.watchlist, missing.baselines, alertCatalog(others), day(3));
  assert.equal(later.alerts[0].kind, "session-gone");
  assert.deepEqual(later.alerts[0].changes, []);
});

test("an old copy in a less reliable list does not hide a removal", () => {
  const seen = checkWatchlist([watchedProgram(program())], {}, alertCatalog([program()], [program()]), day(1));
  const missing = checkWatchlist(seen.watchlist, seen.baselines, alertCatalog([], [program()]), day(2));
  assert.equal(checkWatchlist(missing.watchlist, missing.baselines, alertCatalog([], [program()]), day(3)).alerts[0].kind, "removed");
});

test("waiting news is joined, and dropped when the change was reversed", () => {
  const up = check([program()], {}, [program({ price: "$60" })]);
  const more = checkWatchlist(up.watchlist, up.baselines, alertCatalog([program({ price: "$70" })]), day(2));
  assert.deepEqual(mergeAlerts(up.alerts, more.alerts)[0].changes, [{ label: "Price", before: "$50", after: "$70" }]);
  const back = checkWatchlist(up.watchlist, up.baselines, alertCatalog([program()]), day(2));
  assert.deepEqual(mergeAlerts(up.alerts, back.alerts), []);
});
