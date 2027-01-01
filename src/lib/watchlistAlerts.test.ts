import assert from "node:assert/strict";
import test from "node:test";
import type { Program } from "../components/ProgramComparison";
import { watchedProgram } from "./watchlist";
import { alertCatalog, availability, checkWatchlist, mergeAlerts } from "./watchlistAlerts";

const program = (over: Partial<Program> = {}): Program => ({ tag: "SWIMMING · 5 SPACES", title: "Swim 1", org: "Town", place: "Pool", time: "Mondays 5 pm", age: "5–7", price: "$50", url: "https://example.com/1", checked: "Dec 1, 2026", accent: "", emoji: "", activity: "Swimming", province: "Ontario", municipality: "Barrie", ...over });
const day = (n: number) => new Date(Date.UTC(2026, 11, n, 13));
const check = (saved: Program[], base: object, now: Program[], n = 1) => checkWatchlist(saved.map(watchedProgram), base as never, alertCatalog(now), day(n));

test("an unchanged program, a new check date and a small change in spaces send nothing", () => {
  assert.deepEqual(check([program({ tag: "SWIMMING · 12 SPACES" })], {}, [program({ checked: "Dec 9, 2026", tag: "SWIMMING · 10 SPACES" })]).alerts, []);
  assert.deepEqual(check([program()], {}, [program({ tag: "SWIMMING · 9 SPACES" })]).alerts, []);
});

test("few places, the last places, full and open again are each reported once", () => {
  let list = [watchedProgram(program({ tag: "SWIMMING · 10 SPACES" }))], baselines = {};
  const news = ["10 SPACES", "7 SPACES", "5 SPACES", "4 SPACES", "6 SPACES", "5 SPACES", "2 SPACES", "3 SPACES", "1 SPACE", "WAITLIST / FULL", "3 SPACES", "12 SPACES", "2 SPACES"].map((spaces, index) => {
    const result = checkWatchlist(list, baselines, alertCatalog([program({ tag: `SWIMMING · ${spaces}` })]), day(index + 1));
    list = result.watchlist; baselines = result.baselines;
    return result.alerts[0]?.changes[0].after;
  });
  assert.deepEqual(news, [undefined, undefined, "5 places left", undefined, undefined, undefined, "Only 2 places left", undefined, undefined, "Full or waitlist only", "3 places left", undefined, "Only 2 places left"]);
  assert.deepEqual(check([program({ tag: "SWIMMING · 10 SPACES" })], {}, [program({ tag: "SWIMMING · 2 SPACES" })]).alerts[0].changes, [{ label: "Availability", before: "10 places left", after: "Only 2 places left" }]);
});

test("a changed time and price are reported once, even if the browser sends the old copy again", () => {
  const now = [program({ time: "Tuesdays 6 pm", price: "$60" })];
  const first = check([program()], {}, now);
  assert.deepEqual(first.alerts[0].changes.map((c) => `${c.label}: ${c.before} > ${c.after}`), ["Schedule: Mondays 5 pm > Tuesdays 6 pm", "Price: $50 > $60"]);
  assert.deepEqual(checkWatchlist(first.watchlist, first.baselines, alertCatalog(now), day(2)).alerts, []);
  const second = checkWatchlist(first.watchlist, first.baselines, alertCatalog(now), day(2));
  assert.deepEqual(check([program()], second.baselines, now, 3).alerts, []);
});

test("availability is described in plain words", () => {
  assert.equal(availability("SWIMMING · WAITLIST / FULL"), "Full or waitlist only");
  assert.equal(availability("SWIMMING · 0 SPACES"), "Full or waitlist only");
  assert.equal(availability("SWIMMING · CHECK AVAILABILITY"), null);
  assert.deepEqual(check([program()], {}, [program({ tag: "SWIMMING · FULL" })]).alerts[0].changes, [{ label: "Availability", before: "5 places left", after: "Full or waitlist only" }]);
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

test("the saved list shows every move in places and what it was before", () => {
  const first = check([program({ tag: "SWIMMING · 9 SPACES" })], {}, [program({ tag: "SWIMMING · 8 SPACES", price: "$80.00" })]);
  assert.match(first.watchlist[0].tag, /8 SPACES/);
  assert.equal(first.watchlist[0].changed?.places?.before, "9 places left");
  assert.equal(first.watchlist[0].changed?.price?.before, program().price);
  // Nothing new keeps the note, a week later it goes, and a detail that disappears is not a change.
  const again = (list: typeof first.watchlist, now: Date, change = {}) => checkWatchlist(list, {}, alertCatalog([program({ tag: "SWIMMING · 8 SPACES", price: "$80.00", ...change })]), now).watchlist[0];
  const at = Date.parse(first.watchlist[0].changed!.places!.at);
  assert.equal(again(first.watchlist, new Date(at + 3_600_000)).changed?.places?.before, "9 places left");
  assert.equal(again(first.watchlist, new Date(at + 8 * 86_400_000)).changed, undefined);
  assert.equal(again([{ ...first.watchlist[0], changed: undefined }], new Date(at), { tag: "SWIMMING · CHECK AVAILABILITY", price: "See current fee" }).changed, undefined);
});
