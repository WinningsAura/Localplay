import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { email, phone, postalCode, text, webUrl } from "./security";

export type DataRecord = Record<string, unknown>;
export type ChangeRequest = { action: "add" | "update" | "delete"; records: DataRecord[] };
export type RecordChange = { id: string; before: DataRecord | null; after: DataRecord | null };
export type ChangePlan = { items: DataRecord[]; changes: RecordChange[] };

export const maximumRecordsPerChange = 100;

type Field = (value: unknown) => unknown;
const string = (maximum: number, required = false): Field => (value) => {
  // text() turns other types into "", which would silently erase a field.
  if (typeof value !== "string") throw new Error("must be text.");
  return text(value, maximum, required);
};
const checked = (validate: (value: string) => unknown): Field => (value) => {
  if (typeof value !== "string") throw new Error("must be text.");
  return validate(value);
};
const number = (minimum: number, maximum: number): Field => (value) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < minimum || value > maximum) throw new Error(`must be a number from ${minimum} to ${maximum}.`);
  return value;
};
const requiredUrl = checked((value) => {
  const url = webUrl(value);
  if (!url) throw new Error("is required.");
  return url;
});
const date = checked((value) => {
  if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("must be a date such as 2026-12-31.");
  return value;
});
const boolean: Field = (value) => {
  if (typeof value !== "boolean") throw new Error("must be true or false.");
  return value;
};

type Action = ChangeRequest["action"];
export type Collection = {
  key: string;
  idField: string;
  actions: Action[];
  fields: Record<string, Field>;
  required?: string[];
  create?: (record: DataRecord) => DataRecord;
  /** Fields that are never returned, searched, or settable. */
  secret?: string[];
  /** Keeps no undo copy, so that deleting personal data really removes it. */
  permanent?: boolean;
  /** For documents that are not a plain array of records. */
  toItems?: (document: unknown) => DataRecord[];
  fromItems?: (items: DataRecord[], document: unknown) => unknown;
  afterUpdate?: (record: DataRecord, changed: string[]) => DataRecord;
  identity?: (record: DataRecord) => string;
  blockDelete?: (record: DataRecord) => string | undefined;
};

const programTag = (record: DataRecord) => `${record.activity} · ${record.availability || "Check availability"}`.toUpperCase();
const today = () => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
const normalized = (value: unknown) => String(value ?? "").trim().replace(/\/$/, "").toLowerCase();
const coordinates = { latitude: number(-90, 90), longitude: number(-180, 180) };

const object = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, DataRecord>;
/** Maps a document of the form { [id]: record } to records and back. */
const keyed = (idField: string): Pick<Collection, "toItems" | "fromItems"> => ({
  toItems: (document) => Object.entries(object(document)).map(([id, record]) => ({ ...record, [idField]: id })),
  fromItems: (items) => Object.fromEntries(items.map(({ [idField]: id, ...record }) => [id, record])),
});
const demand = keyed("id");
const leadStatuses = ["new", "contacted", "interested", "not_interested", "website_found"];

export const collections: Record<string, Collection> = {
  programs: {
    key: "discovered-programs",
    idField: "discoveryId",
    actions: ["add", "update", "delete"],
    fields: {
      title: string(200, true), org: string(200, true), place: string(500, true), url: requiredUrl,
      activity: string(100, true), province: string(100, true), municipality: string(150, true),
      time: string(1000, true), age: string(200, true), price: string(100, true), availability: string(40),
      community: string(150), region: string(150), phone: checked((value) => phone(value)), email: checked((value) => value && email(value)),
      accent: string(20, true), emoji: string(16, true), checked: string(40, true), source: string(300, true), sessionCount: number(0, 1000), ...coordinates,
    },
    required: ["title", "org", "place", "url", "activity", "province", "municipality"],
    create: (record) => ({
      time: "See source for current schedule", age: "See source for age details", price: "See current fee",
      accent: "#e6edff", emoji: "🎯", checked: today(), source: "Added by administrator",
      ...record, discoveryId: randomUUID(), tag: programTag(record),
    }),
    afterUpdate: (record, changed) => changed.some((field) => field === "activity" || field === "availability") ? { ...record, tag: programTag(record) } : record,
    identity: (record) => `${normalized(record.url)}|${normalized(record.title)}`,
  },
  listings: {
    key: "listings",
    idField: "id",
    actions: ["add", "update", "delete"],
    fields: {
      name: string(150, true), activity: string(100, true), address: string(500, true), province: string(100, true), municipality: string(150, true),
      website: checked((value) => webUrl(value)), postalCode: checked((value) => postalCode(value)), phone: checked((value) => phone(value)),
      programTitle: string(200), schedule: string(250), age: string(150), price: string(100), availability: string(40),
      region: string(150), icon: string(16), ownerEmail: checked((value) => value && email(value)), ...coordinates,
    },
    required: ["name", "activity", "address", "province", "municipality"],
    create: (record) => ({ icon: "📍", postalCode: "", phone: "", website: "", ...record, id: randomUUID(), sourceSubmissionId: "", updatedAt: new Date().toISOString() }),
    afterUpdate: (record) => ({ ...record, updatedAt: new Date().toISOString() }),
    identity: (record) => [record.name, record.programTitle, record.municipality, record.address].map(normalized).join("|"),
    // Imported listings use this field for a source label. Only real submissions have a UUID or legacy- ID.
    blockDelete: (record) => /^(?:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|legacy-.*)$/i.test(String(record.sourceSubmissionId || ""))
      ? "came from an organizer submission. Reject the submission in Admin instead." : undefined,
  },
  advertisements: {
    key: "advertisements",
    idField: "id",
    actions: ["add", "update", "delete"],
    fields: {
      headline: string(120, true), body: string(240, true), targetUrl: requiredUrl, alt: string(180, true), community: string(150, true), province: string(100, true),
      imageUrl: checked((value) => webUrl(value)), active: boolean, startsAt: date, endsAt: date,
    },
    required: ["headline", "body", "targetUrl", "community", "province"],
    create: (record) => ({ alt: record.headline, imageUrl: "", active: false, startsAt: "", endsAt: "", ...record, id: randomUUID(), ownerType: "admin", kind: "generic", slot: "search-results", createdAt: new Date().toISOString() }),
  },
  submissions: {
    key: "organizer-submissions",
    idField: "id",
    actions: ["update", "delete"],
    permanent: true,
    // Status is not settable here because approving and rejecting also publishes and unpublishes the
    // listing. Use PATCH /api/organizer-submissions for that.
    fields: {
      organization: string(150, true), contactName: string(150, true), email: checked((value) => email(value)), phone: checked((value) => phone(value, true)),
      website: checked((value) => webUrl(value)), activities: string(100, true), location: string(500, true), province: string(100, true),
      municipality: string(150, true), postalCode: checked((value) => postalCode(value, true)), notes: string(2000),
      programTitle: string(200), schedule: string(250), age: string(150), price: string(100), availability: string(40),
    },
    blockDelete: (record) => record.status === "approved" ? "is approved. Reject it first so its listing is unpublished." : undefined,
  },
  leads: {
    key: "website-opportunity-leads",
    idField: "id",
    actions: ["update", "delete"],
    fields: {
      status: (value) => { if (!leadStatuses.includes(String(value))) throw new Error(`must be one of: ${leadStatuses.join(", ")}.`); return value; },
      notes: string(2000),
      phone: checked((value) => phone(value)), email: checked((value) => value.trim() ? email(value) : ""), officialWebsite: checked((value) => webUrl(value)),
    },
  },
  messages: {
    key: "contact-messages", idField: "id", actions: ["update", "delete"], permanent: true,
    fields: { status: (value) => { if (value !== "new" && value !== "done") throw new Error("must be new or done."); return value; } },
  },
  // Subscribers must consent and verify their own address, so they can only be viewed or removed.
  subscribers: { key: "watchlist-subscribers", idField: "id", actions: ["delete"], fields: {}, permanent: true, secret: ["sessionHash", "verificationHash"] },
  "login-codes": { key: "organizer-login-codes", idField: "email", actions: ["delete"], fields: {}, permanent: true, secret: ["hash"], ...keyed("email") },
  "admin-account": {
    key: "admin-auth",
    idField: "id",
    actions: ["update"],
    fields: { username: string(150, true) },
    permanent: true,
    secret: ["salt", "passwordHash", "resetHash"],
    toItems: (document) => document ? [{ ...object(document), id: "admin" }] : [],
    fromItems: ([account]) => Object.fromEntries(Object.entries(account).filter(([field]) => field !== "id")),
    afterUpdate: (record) => ({ ...record, updatedAt: new Date().toISOString() }),
  },
  searches: { key: "search-analytics", idField: "id", actions: ["delete"], fields: {}, permanent: true },
  clicks: { key: "outbound-clicks", idField: "key", actions: ["delete"], fields: {} },
  errors: { key: "client-errors", idField: "key", actions: ["delete"], fields: {} },
  demand: {
    key: "program-interest", idField: "id", actions: ["delete"], fields: {},
    toItems: (document) => demand.toItems!(object(document).demand),
    fromItems: (items, document) => ({ ...object(document), demand: demand.fromItems!(items, null) }),
  },
};

export function recordsOf(collection: Collection, document: unknown): DataRecord[] {
  if (collection.toItems) return collection.toItems(document);
  return Array.isArray(document) ? document : [];
}

export function documentOf(collection: Collection, items: DataRecord[], document: unknown): unknown {
  return collection.fromItems ? collection.fromItems(items, document) : items;
}

export function withoutSecrets(collection: Collection, record: DataRecord): DataRecord;
export function withoutSecrets(collection: Collection, record: DataRecord | null): DataRecord | null;
export function withoutSecrets(collection: Collection, record: DataRecord | null) {
  return record && Object.fromEntries(Object.entries(record).filter(([field]) => !collection.secret?.includes(field)));
}

function validated(collection: Collection, record: DataRecord, label: string) {
  const result: DataRecord = {};
  for (const [field, value] of Object.entries(record)) {
    if (field === collection.idField) continue;
    if (!Object.hasOwn(collection.fields, field)) throw new Error(`${label}: "${field}" cannot be set. Allowed fields: ${Object.keys(collection.fields).join(", ")}.`);
    try { result[field] = collection.fields[field](value); }
    catch (error) { throw new Error(`${label}: "${field}" ${error instanceof Error ? error.message : "is invalid."}`); }
  }
  return result;
}

function validDates(record: DataRecord, label: string) {
  if (record.startsAt && record.endsAt && String(record.startsAt) > String(record.endsAt)) throw new Error(`${label}: the end date must be on or after the start date.`);
}

/** Works out a change without saving it. Any invalid record rejects the whole request. */
export function planChange(collection: Collection, items: DataRecord[], request: ChangeRequest): ChangePlan {
  const { idField } = collection;
  if (!collection.actions.includes(request.action)) throw new Error(`Action must be one of: ${collection.actions.join(", ")}.`);
  if (!Array.isArray(request.records) || !request.records.length) throw new Error("Provide at least one record.");
  if (request.records.length > maximumRecordsPerChange) throw new Error(`Change at most ${maximumRecordsPerChange} records at a time.`);
  const next = [...items];
  const changes: RecordChange[] = [];
  const seen = new Set<string>();
  const identities = new Set(request.action === "add" && collection.identity ? items.map(collection.identity) : []);
  request.records.forEach((record, position) => {
    const label = `Record ${position + 1}`;
    if (!record || typeof record !== "object" || Array.isArray(record)) throw new Error(`${label} is not a record.`);
    if (request.action === "add") {
      const values = validated(collection, record, label);
      const missing = (collection.required ?? []).filter((field) => !values[field]);
      if (missing.length) throw new Error(`${label} is missing: ${missing.join(", ")}.`);
      const created = collection.create!(values);
      validDates(created, label);
      const identity = collection.identity?.(created);
      if (identity !== undefined && identities.has(identity)) throw new Error(`${label} already exists.`);
      if (identity !== undefined) identities.add(identity);
      next.unshift(created);
      changes.push({ id: String(created[idField]), before: null, after: created });
      return;
    }
    const id = record[idField];
    if (typeof id !== "string" || !id) throw new Error(`${label} needs "${idField}".`);
    if (seen.has(id)) throw new Error(`${label} repeats ${id}.`);
    seen.add(id);
    const index = next.findIndex((item) => item[idField] === id);
    if (index < 0) throw new Error(`${label}: ${id} was not found.`);
    const before = next[index];
    if (request.action === "delete") {
      const blocked = collection.blockDelete?.(before);
      if (blocked) throw new Error(`${label}: ${id} ${blocked}`);
      next.splice(index, 1);
      changes.push({ id, before, after: null });
      return;
    }
    const values = validated(collection, record, label);
    const changed = Object.keys(values).filter((field) => !isDeepStrictEqual(before[field], values[field]));
    if (!changed.length) return;
    const merged = { ...before, ...values };
    const after = collection.afterUpdate?.(merged, changed) ?? merged;
    validDates(after, label);
    next[index] = after;
    changes.push({ id, before, after });
  });
  return { items: next, changes };
}

/** Reverses a saved change, refusing if any of its records were edited since. */
export function planUndo(collection: Collection, items: DataRecord[], changes: RecordChange[]): ChangePlan {
  const next = [...items];
  const reversed: RecordChange[] = [];
  for (const { id, before, after } of changes) {
    const index = next.findIndex((item) => item[collection.idField] === id);
    // JSONB storage drops undefined values and does not keep key order, so compare by value.
    if (!isDeepStrictEqual(index < 0 ? null : next[index], after)) throw new Error(`${id} has changed since, so this cannot be undone automatically.`);
    if (index < 0) next.unshift(before!);
    else if (before) next[index] = before;
    else next.splice(index, 1);
    reversed.push({ id, before: after, after: before });
  }
  return { items: next, changes: reversed };
}
