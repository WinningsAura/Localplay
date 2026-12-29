import assert from "node:assert/strict";
import test from "node:test";
import { collections, documentOf, planChange, planUndo, recordsOf, withoutSecrets, type DataRecord } from "./dataChanges";
import { requireDataApiKey } from "./security";

const program = { title: "Junior Judo", org: "Town Judo", place: "1 Main St", url: "https://example.ca/judo", activity: "Judo", province: "Ontario", municipality: "Barrie" };
const added = () => planChange(collections.programs, [], { action: "add", records: [program] });
const listing = (sourceSubmissionId: string): DataRecord => ({ id: "one", sourceSubmissionId, name: "Club" });

test("add fills defaults, and rejects missing fields and duplicates", () => {
  const { items } = added();
  assert.equal(items[0].tag, "JUDO · CHECK AVAILABILITY");
  assert.equal(typeof items[0].discoveryId, "string");
  assert.throws(() => planChange(collections.programs, [], { action: "add", records: [{ title: "Only a title" }] }), /missing: org/);
  assert.throws(() => planChange(collections.programs, items, { action: "add", records: [program] }), /already exists/);
});

test("update changes only the named fields and keeps the original intact", () => {
  const { items } = added();
  const id = items[0].discoveryId;
  const plan = planChange(collections.programs, items, { action: "update", records: [{ discoveryId: id, price: "$50", availability: "Open" }] });
  assert.deepEqual([plan.items[0].price, plan.items[0].tag, plan.items[0].title], ["$50", "JUDO · OPEN", "Junior Judo"]);
  assert.equal(items[0].price, "See current fee");
  assert.equal(planChange(collections.programs, plan.items, { action: "update", records: [{ discoveryId: id, price: "$50" }] }).changes.length, 0);
});

test("unknown fields, wrong types, and unknown records reject the whole request", () => {
  const { items } = added();
  const discoveryId = items[0].discoveryId;
  const update = (record: DataRecord) => () => planChange(collections.programs, items, { action: "update", records: [record] });
  assert.throws(update({ discoveryId, tag: "X" }), /"tag" cannot be set/);
  assert.throws(update({ discoveryId, price: 50 }), /must be text/);
  assert.throws(update({ discoveryId, url: "javascript:alert(1)" }), /"url"/);
  assert.throws(update({ discoveryId: "missing", price: "$1" }), /not found/);
  assert.throws(() => planChange(collections.programs, items, { action: "delete", records: Array.from({ length: 101 }, () => ({ discoveryId })) }), /at most 100/);
});

test("listings from organizer submissions cannot be deleted, but imported ones can", () => {
  const remove = (source: string) => planChange(collections.listings, [listing(source)], { action: "delete", records: [{ id: "one" }] });
  assert.throws(() => remove("bc546892-1605-4654-99a9-477d671b31a9"), /organizer submission/);
  assert.equal(remove("online-discovery").items.length, 0);
});

test("undo restores deletes, updates, and adds, and refuses if a record changed since", () => {
  const { items, changes } = added();
  assert.equal(planUndo(collections.programs, items, changes).items.length, 0);
  const removed = planChange(collections.programs, items, { action: "delete", records: [{ discoveryId: items[0].discoveryId }] });
  assert.deepEqual(planUndo(collections.programs, removed.items, removed.changes).items, items);
  const updated = planChange(collections.programs, items, { action: "update", records: [{ discoveryId: items[0].discoveryId, price: "$50" }] });
  assert.deepEqual(planUndo(collections.programs, updated.items, updated.changes).items, items);
  assert.throws(() => planUndo(collections.programs, [{ ...updated.items[0], price: "$60" }], updated.changes), /changed since/);
});

test("accounts, codes, and subscribers hide secrets and allow only their listed actions", () => {
  const { "admin-account": admin, "login-codes": codes, subscribers } = collections;
  const account = { username: "old", salt: "s", passwordHash: "p", resetHash: "r", updatedAt: "" };
  const plan = planChange(admin, recordsOf(admin, account), { action: "update", records: [{ id: "admin", username: "new" }] });
  assert.deepEqual({ ...documentOf(admin, plan.items, account) as object, updatedAt: "" }, { ...account, username: "new" });
  assert.deepEqual(Object.keys(withoutSecrets(admin, plan.items[0])).sort(), ["id", "updatedAt", "username"]);
  assert.throws(() => planChange(admin, recordsOf(admin, account), { action: "update", records: [{ id: "admin", passwordHash: "x" }] }), /cannot be set/);
  assert.throws(() => planChange(admin, recordsOf(admin, account), { action: "delete", records: [{ id: "admin" }] }), /Action must be/);

  const stored = { "a@example.ca": { hash: "h", expires: 1, attempts: 0 }, "b@example.ca": { hash: "h", expires: 2, attempts: 0 } };
  assert.deepEqual(withoutSecrets(codes, recordsOf(codes, stored)[0]), { email: "a@example.ca", expires: 1, attempts: 0 });
  const removed = planChange(codes, recordsOf(codes, stored), { action: "delete", records: [{ email: "a@example.ca" }] });
  assert.deepEqual(documentOf(codes, removed.items, stored), { "b@example.ca": stored["b@example.ca"] });

  assert.throws(() => planChange(subscribers, [], { action: "add", records: [{ email: "a@example.ca" }] }), /Action must be/);
  assert.deepEqual(withoutSecrets(subscribers, { id: "1", sessionHash: "x", verificationHash: "y" }), { id: "1" });
});

test("deleting demand keeps the rest of the document", () => {
  const { demand } = collections;
  const stored = { searches: { x: 1 }, demand: { one: { detailClicks: 1 }, two: { detailClicks: 2 } } };
  const plan = planChange(demand, recordsOf(demand, stored), { action: "delete", records: [{ id: "one" }] });
  assert.deepEqual(documentOf(demand, plan.items, stored), { searches: { x: 1 }, demand: { two: { detailClicks: 2 } } });
});

test("approved submissions must be rejected before deletion", () => {
  const remove = (status: string) => planChange(collections.submissions, [{ id: "one", status }], { action: "delete", records: [{ id: "one" }] });
  assert.throws(() => remove("approved"), /Reject it first/);
  assert.equal(remove("rejected").items.length, 0);
});

test("the data API is off without a key and rejects wrong keys", () => {
  const status = (key?: string) => requireDataApiKey(new Request("http://localhost/", { headers: key ? { authorization: `Bearer ${key}` } : {} }))?.status;
  const key = "k".repeat(32);
  delete process.env.LOCALPLAY_DATA_API_KEY;
  assert.equal(status(key), 503);
  process.env.LOCALPLAY_DATA_API_KEY = "short";
  assert.equal(status("short"), 503);
  process.env.LOCALPLAY_DATA_API_KEY = key;
  assert.deepEqual([status(), status("x".repeat(32)), status(key)], [401, 401, undefined]);
  delete process.env.LOCALPLAY_DATA_API_KEY;
});

test("lead contact details are checked and can be cleared", () => {
  const update = (fields: DataRecord) => planChange(collections.leads, [{ id: "one", name: "Club", phone: "705-555-0100" }], { action: "update", records: [{ id: "one", ...fields }] }).items[0];
  assert.equal(update({ email: "Info@Club.ca" }).email, "info@club.ca");
  assert.equal(update({ email: "" }).email, "");
  assert.throws(() => update({ email: "not an email" }), /valid email/);
  assert.throws(() => update({ phone: "12" }), /valid phone/);
});
