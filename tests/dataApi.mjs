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
assert.equal((await call("?collection=unknown")).status, 400);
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

const submissionsUrl = `${base}/api/organizer-submissions`;
const json = { "content-type": "application/json" };
const contact = `data-api-${Date.now()}@example.com`;
const submitted = await fetch(submissionsUrl, { method: "POST", headers: json, body: JSON.stringify({ organization: "Data API test", contactName: "Tester", email: contact, phone: "4165550101", activity: "Judo", location: "1 Main St", province: "Ontario", municipality: "Barrie", postalCode: "M5V 3A8", programTitle: "Judo", schedule: "Monday", age: "Youth", price: "Free" }) });
assert.equal(submitted.status, 200);
const submission = (await call(`?collection=submissions&search=${encodeURIComponent(contact)}`)).data.records[0];
const change = (extra) => ({ collection: "submissions", action: "update", records: [{ id: submission.id, ...extra }], apply: true });
assert.equal((await call("", change({ status: "approved" }))).status, 400);
const edited = await call("", change({ notes: "Checked" }));
assert.equal(edited.data.changes[0].after.notes, "Checked");
assert.equal(edited.data.changeId, null, "Personal data must not be copied to the change log.");
const review = (authorization, body) => fetch(submissionsUrl, { method: "PATCH", headers: { ...json, authorization }, body: JSON.stringify({ id: submission.id, ...body }) });
assert.equal((await review("Bearer wrong", { action: "approve-and-publish" })).status, 401);
assert.equal((await review(`Bearer ${key}`, { action: "approve-and-publish" })).status, 200);
const removeSubmission = { collection: "submissions", action: "delete", records: [{ id: submission.id }], apply: true };
assert.equal((await call("", removeSubmission)).status, 400);
assert.equal((await review(`Bearer ${key}`, { status: "rejected" })).status, 200);
assert.equal((await call("", removeSubmission)).status, 200);

const contactUrl = `${base}/api/contact`;
const write = (body) => fetch(contactUrl, { method: "POST", headers: json, body: JSON.stringify({ topic: "Privacy request", name: "Tester", email: contact, message: "Please delete my data.", ...body }) });
assert.equal((await write({ email: "nope" })).status, 400);
assert.equal((await write({ website: "spam" })).status, 201, "A bot is not told it was ignored.");
assert.equal((await write({})).status, 201);
assert.equal((await fetch(contactUrl)).status, 401, "Only an administrator can read messages.");
const received = (await call(`?collection=messages&search=${encodeURIComponent(contact)}`)).data.records;
assert.equal(received.length, 1);
assert.equal((await call("", { collection: "messages", action: "delete", records: [{ id: received[0].id }], apply: true })).status, 200);

for (const name of ["admin-account", "login-codes", "subscribers"]) {
  const response = await call(`?collection=${name}`);
  assert.equal(response.status, 200);
  assert.doesNotMatch(JSON.stringify(response.data), /hash|"salt"/i, `${name} must not reveal secrets.`);
}
const search = (authorization) => fetch(`${base}/api/admin/google-search`, { method: "POST", headers: { ...json, authorization }, body: JSON.stringify({ action: "search", location: "Barrie", province: "Ontario", activity: "Dance" }) });
assert.equal((await search("Bearer wrong")).status, 401);
assert.equal((await search(`Bearer ${key}`)).status, 503, "Google searches stay off until a limit is set.");
const pages = (authorization) => fetch(`${base}/api/admin/tavily-search`, { method: "POST", headers: { ...json, authorization }, body: JSON.stringify({ query: "dance classes Barrie" }) });
assert.equal((await pages("Bearer wrong")).status, 401);
assert.equal((await pages(`Bearer ${key}`)).status, 503, "Tavily searches stay off until a limit is set.");
console.log("Data API checks passed.");
