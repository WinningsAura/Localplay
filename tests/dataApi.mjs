import assert from "node:assert/strict";

const base = process.env.LOCALPLAY_TEST_URL || "http://127.0.0.1:3020";
const key = process.env.LOCALPLAY_DATA_API_KEY;
if (!key) throw new Error("LOCALPLAY_DATA_API_KEY is required.");
if (!["127.0.0.1", "localhost"].includes(new URL(base).hostname)) throw new Error("This test changes records, so it only runs against a local app.");

async function call(query, body, authorization = `Bearer ${key}`) {
  const response = await fetch(`${base}/api/admin/data${query}`, {
    method: body ? "POST" : "GET",
    headers: { authorization, "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}
const count = async () => (await call("?view=status")).data.counts.programs;
const find = async (id) => (await call(`?collection=programs&id=${id}`)).data.records[0];

assert.equal((await call("?view=status", undefined, "Bearer wrong")).status, 401);
assert.equal((await call("?collection=admin-auth")).status, 400);
const initial = await count();
assert.ok(initial > 0, "The database must be migrated first.");

const record = { title: `Data API test ${Date.now()}`, org: "LocalPlay test", place: "Barrie", url: "https://example.com/", activity: "Judo", province: "Ontario", municipality: "Barrie" };
const add = { collection: "programs", action: "add", records: [record] };
assert.equal((await call("", add)).data.applied, false);
assert.equal(await count(), initial, "A preview must not save anything.");

const added = await call("", { ...add, apply: true });
assert.equal(added.status, 200);
const id = added.data.changes[0].id;
assert.equal((await find(id)).title, record.title);

const updated = await call("", { collection: "programs", action: "update", records: [{ discoveryId: id, price: "$50" }], apply: true });
assert.equal((await find(id)).price, "$50");
assert.equal((await call("", { action: "undo", changeId: added.data.changeId, apply: true })).status, 409, "Undo must refuse after a later edit.");
assert.equal((await call("", { collection: "programs", action: "update", records: [{ discoveryId: id, price: "$1" }, { discoveryId: "missing", price: "$1" }], apply: true })).status, 400);
assert.equal((await find(id)).price, "$50", "A rejected request must save nothing.");

assert.equal((await call("", { action: "undo", changeId: updated.data.changeId, apply: true })).status, 200);
assert.equal((await find(id)).price, "See current fee");
assert.equal((await call("", { action: "undo", changeId: updated.data.changeId, apply: true })).status, 409, "A change can be undone once.");

const removed = await call("", { collection: "programs", action: "delete", records: [{ discoveryId: id }], apply: true });
assert.equal(await count(), initial);
await call("", { action: "undo", changeId: removed.data.changeId, apply: true });
assert.equal((await find(id)).title, record.title);
await call("", { collection: "programs", action: "delete", records: [{ discoveryId: id }], apply: true });
assert.equal(await count(), initial);
console.log("Data API checks passed.");
