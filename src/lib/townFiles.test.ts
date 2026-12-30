import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";

const files = ["data/bwg-active-programs.json", "data/simcoe-programs.json"];

for (const file of files) test(`${file} was not written by the paused refresh`, async () => {
  const programs = JSON.parse(await readFile(file, "utf8")) as { title: string; source?: string }[];
  assert.ok(programs.length > 0);
  // Only the older scripts use this label. See scripts/listing-overwrite-guard.mjs.
  assert.deepEqual(programs.filter((program) => /ActiveNet public catalogue/.test(program.source || "")).map((program) => program.title), []);
});

for (const script of ["refresh-listings", "refresh-simcoe-programs", "capture-bwg-active"]) test(`${script} stops before changing the town files`, async () => {
  const before = await Promise.all(files.map((file) => readFile(file, "utf8")));
  const env: NodeJS.ProcessEnv = { ...process.env, LOCALPLAY_CHROME_PATH: "/nonexistent" };
  delete env.GITHUB_ACTIONS;
  delete env.LOCALPLAY_ALLOW_LISTING_OVERWRITE;
  const result = spawnSync(process.execPath, [`scripts/${script}.mjs`], { env, encoding: "utf8", timeout: 20_000 });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^Paused:/);
  assert.deepEqual(await Promise.all(files.map((file) => readFile(file, "utf8"))), before);
});
