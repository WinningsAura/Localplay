import assert from "node:assert/strict";
import test from "node:test";
import { changeNotes, checkedText } from "./watchlistText";

test("the time of a direct check is shown, otherwise the date of the listing", () => {
  const now = new Date(2027, 0, 2, 15, 0);
  const at = (day: number) => ({ checked: "Jan 1, 2027", checkedAt: new Date(2027, 0, day, 14, 37).toISOString() });
  assert.match(checkedText(at(2), now), /^Places checked today at 2:37.p\.m\.$/);
  assert.match(checkedText(at(1), now), /^Places checked yesterday at /);
  assert.match(checkedText({ checked: "", checkedAt: new Date(2026, 11, 28, 9, 0).toISOString() }, now), /^Places checked December 28 at /);
  assert.equal(checkedText({ checked: "Dec 28, 2026" }, now), "Listing checked Dec 28, 2026");
  assert.equal(checkedText({ checked: "Check source" }, now), "");
});

test("changes read as short notes", () => {
  const at = "";
  assert.deepEqual(changeNotes({ price: "$80.00", changed: { places: { before: "Only 2 places left", at }, price: { before: "$77.00", at } } }), { places: "was 2", other: ["New price: $80.00, was $77.00"] });
  assert.equal(changeNotes({ price: "", changed: { places: { before: "Full or waitlist only", at } } }).places, "was full or waitlist only");
  assert.deepEqual(changeNotes({ price: "" }), { places: "", other: [] });
});
