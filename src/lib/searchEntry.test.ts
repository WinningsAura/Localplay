import assert from "node:assert/strict";
import test from "node:test";
import { countEntries, entryKind, noteTypedSearch, takeTypedSearch } from "./searchEntry";

const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

test("people are split into typed searches and opened links", () => {
  assert.equal(entryKind(chrome, { typed: true }), "typed");
  assert.equal(entryKind(chrome, {}), "link");
  assert.equal(entryKind(chrome, { typed: "yes" }), "link");
  assert.equal(entryKind("Mozilla/5.0 (Linux; Android 13; CUBOT P80) Chrome/143.0 Mobile Safari/537.36", {}), "link");
});

test("robots that identify themselves are labelled even if they submit the form", () => {
  for (const agent of [
    "Mozilla/5.0 (Linux; Android 6.0.1) Chrome/143.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 AppleWebKit/537.36 (compatible; GPTBot/1.2; +https://openai.com/gptbot)",
    "Mozilla/5.0 (compatible; bingbot/2.0)", "Mozilla/5.0 (compatible; Baiduspider/2.0)",
    "Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/143.0.0.0", "Google-InspectionTool/1.0", "",
  ]) assert.equal(entryKind(agent, { typed: true }), "robot", agent);
  assert.equal(entryKind(null, {}), "robot");
  assert.equal(entryKind(chrome, { typed: true, automated: true }), "robot");
});

test("older records count as unknown", () => {
  assert.deepEqual(countEntries([{}, { entry: "typed" }, { entry: "robot" }, {}]), { typed: 1, link: 0, robot: 1, unknown: 2 });
});

test("the typed-search note works once, for the same search, for a short time", (context) => {
  const saved = new Map<string, string>();
  const storage = { getItem: (name: string) => saved.get(name) ?? null, setItem: (name: string, value: string) => void saved.set(name, value), removeItem: (name: string) => void saved.delete(name) };
  Object.defineProperty(globalThis, "sessionStorage", { value: storage, configurable: true });
  context.after(() => Reflect.deleteProperty(globalThis, "sessionStorage"));
  context.mock.timers.enable({ apis: ["Date"] });
  noteTypedSearch("Yoga ", "Barrie");
  assert.equal(takeTypedSearch("Yoga", "Barrie"), true);
  assert.equal(takeTypedSearch("Yoga", "Barrie"), false);
  noteTypedSearch("Yoga", "Barrie");
  assert.equal(takeTypedSearch("Fitness", ""), false);
  noteTypedSearch("Yoga", "Barrie");
  context.mock.timers.tick(3 * 60 * 1000);
  assert.equal(takeTypedSearch("Yoga", "Barrie"), false);
});
