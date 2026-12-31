import assert from "node:assert/strict";
import test from "node:test";
import { adminResetEmail, confirmWatchlistEmail, organizerCodeEmail, watchlistAlertEmail } from "./emailTemplates";

const base = "https://example.com";
const program = { id: "1", title: "Swim <b>& Play</b>", org: "Town", place: "Pool", time: "Monday", age: "5", price: "$10", url: "https://example.org/a?b=1&c=2", tag: "", checked: "" };

test("every email carries its link or code in both the designed and the plain version", () => {
  const url = `${base}/go?token=a%2Bb&x=1`;
  for (const email of [confirmWatchlistEmail(1, url, base), adminResetEmail(url, base)]) {
    assert.ok(email.html.includes('href="https://example.com/go?token=a%2Bb&amp;x=1"'));
    assert.ok(email.text.includes(url));
    assert.match(email.text, /30 minutes/);
  }
  const code = organizerCodeEmail("123456", base);
  assert.ok(code.html.includes("123456") && code.text.includes("123456"));
  assert.doesNotMatch(code.subject, /123456/);
  assert.match(confirmWatchlistEmail(1, url, base).text, /1 saved program\./);
  assert.match(confirmWatchlistEmail(2, url, base).text, /2 saved programs\./);
});

test("a watchlist alert escapes listing text, shows each change and always lets people unsubscribe", () => {
  const unsubscribe = `${base}/api/watchlist/unsubscribe?id=1&token=t`;
  const email = watchlistAlertEmail([
    { program, kind: "changed", changes: [{ label: "Price", before: "$10", after: "<$12>" }, { label: "Registration page", before: "https://a.example", after: "https://b.example" }] },
    { program, kind: "session-gone", changes: [] },
    { program, kind: "removed", changes: [] },
  ], base, unsubscribe);
  assert.equal(email.subject, "Update to 3 saved programs on LocalPlay");
  assert.doesNotMatch(email.html, /<b>|<\$12>|a\.example/);
  assert.match(email.html, /Swim &lt;b&gt;&amp; Play/);
  assert.match(email.html, /Before: <s>\$10<\/s>/);
  assert.match(email.html, /Other sessions of this program are\./);
  assert.match(email.html, /no longer listed on LocalPlay\./);
  assert.ok(email.html.includes("unsubscribe?id=1&amp;token=t") && email.text.includes(unsubscribe));
});
