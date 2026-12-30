import { NextResponse } from "next/server";
import { markDataChangeUndone, readDataChanges, recordDataChange } from "../../../../lib/dataChangeLog";
import { collections, documentOf, planChange, planUndo, recordsOf, withoutSecrets, type ChangePlan, type Collection, type ChangeRequest, type DataRecord } from "../../../../lib/dataChanges";
import { durableStoreWritable, forgetCachedDocument, readDocument, updateDocument } from "../../../../lib/durableStore";
import { requireDataApiKey } from "../../../../lib/security";
import { previewWatchlistAlerts } from "../../../../lib/watchlistAlertRun";

export const maxDuration = 60;

const noStore = { headers: { "Cache-Control": "private, no-store" } };
const failure = (error: string, status: number) => NextResponse.json({ error }, { status, ...noStore });
const collectionNamed = (name: unknown) => typeof name === "string" && Object.hasOwn(collections, name) ? collections[name] : undefined;
const unknownCollection = () => failure(`Collection must be one of: ${Object.keys(collections).join(", ")}.`, 400);
const missing = async (): Promise<unknown> => null;

async function currentItems(collection: Collection) {
  // Other server instances may have written since this one cached the document.
  forgetCachedDocument(collection.key);
  return recordsOf(collection, await readDocument(collection.key, missing));
}

function guard(request: Request) {
  const denied = requireDataApiKey(request);
  if (denied) return denied;
  // Reads otherwise fall back to bundled files, which must not be mistaken for live data.
  return durableStoreWritable() ? null : failure("The database is not available.", 503);
}

export async function GET(request: Request) {
  const denied = guard(request); if (denied) return denied;
  const query = new URL(request.url).searchParams;
  try {
    if (query.get("view") === "status") {
      const counts = await Promise.all(Object.entries(collections).map(async ([name, collection]) => [name, (await currentItems(collection)).length]));
      const providerUsage = await readDocument<unknown>("discovery-provider-usage", async () => null);
      return NextResponse.json({ counts: Object.fromEntries(counts), providerUsage }, noStore);
    }
    if (query.get("view") === "alerts") return NextResponse.json(await previewWatchlistAlerts(), noStore);
    if (query.get("view") === "changes") {
      const entries = await readDataChanges();
      return NextResponse.json({ changes: entries.map(({ changes, ...entry }) => ({ ...entry, records: changes.length })) }, noStore);
    }
    const collection = collectionNamed(query.get("collection")); if (!collection) return unknownCollection();
    const id = query.get("id");
    const municipality = query.get("municipality")?.trim().toLowerCase();
    const search = query.get("search")?.trim().toLowerCase();
    const matches = (await currentItems(collection)).map((item) => withoutSecrets(collection, item)).filter((item) =>
      (!id || item[collection.idField] === id)
      && (!municipality || String(item.municipality ?? "").toLowerCase() === municipality)
      && (!search || Object.values(item).some((value) => typeof value === "string" && value.toLowerCase().includes(search))));
    const pageSize = Math.min(500, Math.max(1, Math.floor(Number(query.get("pageSize")) || 50)));
    const page = Math.max(1, Math.floor(Number(query.get("page")) || 1));
    return NextResponse.json({ total: matches.length, page, pageSize, records: matches.slice((page - 1) * pageSize, page * pageSize) }, noStore);
  } catch (error) {
    console.error("Data read failed.", error);
    return failure("The database could not be read.", 503);
  }
}

export async function POST(request: Request) {
  const denied = guard(request); if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return failure("Send a JSON request.", 400);
  const apply = body.apply === true;
  try {
    const undo = body.action === "undo" ? (await freshChanges()).find((entry) => entry.id === body.changeId) : undefined;
    if (body.action === "undo" && !undo) return failure("That change was not found.", 404);
    if (undo?.undoneAt) return failure("That change was already undone.", 409);
    const name = undo ? undo.collection : body.collection;
    const collection = collectionNamed(name); if (!collection) return unknownCollection();

    let invalid = "";
    let plan: ChangePlan | undefined;
    const compute = (items: DataRecord[]) => {
      try { plan = undo ? planUndo(collection, items, undo.changes) : planChange(collection, items, body as ChangeRequest); return plan; }
      catch (error) { invalid = error instanceof Error ? error.message : "The change is invalid."; throw error; }
    };
    try {
      if (apply) await updateDocument(collection.key, missing, (document) => documentOf(collection, compute(recordsOf(collection, document)).items, document));
      else compute(await currentItems(collection));
    } catch (error) {
      if (invalid) return failure(invalid, undo ? 409 : 400);
      throw error;
    }
    const planned = plan!.changes;
    const changes = planned.map(({ id, before, after }) => ({ id, before: withoutSecrets(collection, before), after: withoutSecrets(collection, after) }));
    if (!apply) return NextResponse.json({ applied: false, undoable: !collection.permanent, collection: name, action: body.action, changes }, noStore);

    // The data is already saved here, so a logging failure is reported rather than thrown.
    // The response always carries the previous records.
    let changeId: string | null = null;
    try {
      if (planned.length && !collection.permanent) changeId = await recordDataChange({ collection: name, action: body.action, changes: planned });
      if (undo) await markDataChangeUndone(undo.id);
    } catch (error) { console.error("The data change was saved but could not be logged.", error); }
    return NextResponse.json({ applied: true, collection: name, action: body.action, changeId, changes }, noStore);
  } catch (error) {
    console.error("Data change failed.", error);
    return failure("The database could not be updated.", 503);
  }
}

async function freshChanges() {
  forgetCachedDocument("data-change-log");
  return readDataChanges();
}
