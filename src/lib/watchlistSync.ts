import { normalizeWatchlist, WATCHLIST_STORAGE_KEY, type WatchedProgram } from "./watchlist";

export type WatchlistState = { verified: boolean; email?: string; weekly?: boolean; watchlist: WatchedProgram[] };
const unsentKey = "localplay-watchlist-unsent-v1";
let loading: Promise<WatchlistState> | undefined;
/** Moves on before and after each change, so an answer that was already on its way cannot undo it. */
let revision = 0;

const stored = <T,>(key: string, fallback: T): T => { try { return JSON.parse(localStorage.getItem(key) || "") as T; } catch { return fallback; } };
export const readLocalWatchlist = () => { const items = stored<WatchedProgram[]>(WATCHLIST_STORAGE_KEY, []); return Array.isArray(items) ? normalizeWatchlist(items) : []; };
/** Throws when the browser does not allow storage. */
export function writeLocalWatchlist(items: WatchedProgram[]) {
  localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent("localplay:watchlist-updated", { detail: { count: items.length } }));
}
/** Programs saved here that LocalPlay does not know about yet. */
const unsent = () => { const ids = stored<string[]>(unsentKey, []); return Array.isArray(ids) ? ids : []; };
const setUnsent = (ids: string[]) => { try { localStorage.setItem(unsentKey, JSON.stringify([...new Set(ids)])); } catch { /* The list itself still works. */ } };
export const markAllSent = () => setUnsent([]);
export const forgetWatchlistState = () => { loading = undefined; };

async function send(change: { add?: WatchedProgram[]; remove?: string; weekly?: boolean }) {
  revision += 1;
  try { return await post(change); } finally { revision += 1; }
}

async function post(change: { add?: WatchedProgram[]; remove?: string; weekly?: boolean }) {
  const response = await fetch("/api/watchlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change) });
  const data = await response.json().catch(() => ({})) as Partial<WatchlistState> & { error?: string };
  return { status: response.status, data };
}

/** The list LocalPlay keeps wins over this browser's copy, which may be old, cleared or missing a removal made by email. */
export function loadWatchlist(): Promise<WatchlistState> {
  return loading ??= (async () => {
    const started = revision;
    try {
      const response = await fetch("/api/watchlist", { cache: "no-store" });
      const state = await response.json() as WatchlistState;
      if (started !== revision) { loading = undefined; return loadWatchlist(); }
      if (!response.ok || !state.verified) return { verified: false, watchlist: readLocalWatchlist() };
      const waiting = new Set(unsent());
      const add = readLocalWatchlist().filter((item) => waiting.has(item.id));
      if (add.length) {
        const { status, data } = await send({ add });
        if (status === 200 || status === 409) { state.watchlist = data.watchlist || state.watchlist; setUnsent([]); }
        else state.watchlist = [...state.watchlist, ...add];
      }
      try { writeLocalWatchlist(state.watchlist); } catch { /* Shown from LocalPlay's copy. */ }
      return state;
    } catch { loading = undefined; return { verified: false, watchlist: readLocalWatchlist() }; }
  })();
}

/** Details from the server for a list kept only here, with changes this browser already knew about. */
async function latestLocal(items: WatchedProgram[]) {
  if (!items.length) return items;
  const response = await fetch("/api/watchlist/latest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ watchlist: items }) });
  if (!response.ok) return items;
  const { watchlist } = await response.json() as { watchlist: WatchedProgram[] };
  const weekAgo = Date.now() - 7 * 24 * 60 * 60_000;
  return watchlist.map((item) => {
    const old = items.find((saved) => saved.id === item.id) || items.find((saved) => saved.title === item.title && saved.org === item.org && saved.url === item.url);
    const changed = { ...Object.fromEntries(Object.entries(old?.changed || {}).filter(([, change]) => Date.parse(change.at) > weekAgo)), ...item.changed };
    return { ...item, ...(Object.keys(changed).length ? { changed } : {}) };
  });
}

/** The saved list with the newest details. Null means the visitor changed the list meanwhile, so the answer is out of date. */
export async function latestWatchlist(): Promise<WatchlistState | null> {
  const started = revision;
  loading = undefined;
  const state = await loadWatchlist();
  if (state.verified) return state;
  const watchlist = await latestLocal(state.watchlist).catch(() => state.watchlist);
  if (started !== revision) return null;
  try { writeLocalWatchlist(watchlist); } catch { /* The list is still shown. */ }
  return { ...state, watchlist };
}

export type Saved = { items: WatchedProgram[]; message: string; verified: boolean };

export async function saveProgram(program: WatchedProgram): Promise<Saved> {
  const items = [...readLocalWatchlist().filter((item) => item.id !== program.id), program];
  writeLocalWatchlist(items);
  setUnsent([...unsent(), program.id]);
  try {
    const { status, data } = await send({ add: [program] });
    if (status === 200 && data.watchlist) {
      setUnsent(unsent().filter((id) => id !== program.id)); loading = undefined;
      writeLocalWatchlist(data.watchlist);
      return { items: data.watchlist, verified: true, message: "Saved. We’ll email you if this changes." };
    }
    if (status === 409 && data.watchlist) {
      setUnsent(unsent().filter((id) => id !== program.id)); writeLocalWatchlist(data.watchlist);
      return { items: data.watchlist, verified: true, message: data.error || "Your watchlist is full." };
    }
    if (status === 401) { loading = undefined; return { items, verified: false, message: "Saved on this device. Add your email to get updates." }; }
  } catch { /* Kept as unsent and tried again on the next visit. */ }
  return { items, verified: true, message: "Saved on this device. We couldn’t reach LocalPlay, so we’ll try again on your next visit." };
}

export async function removeSavedProgram(id: string): Promise<Saved> {
  const items = readLocalWatchlist().filter((item) => item.id !== id);
  let status = 0;
  try { status = (await send({ remove: id })).status; } catch { /* Reported below. */ }
  // Someone with alerts must not think a program is gone while its emails continue.
  if (status !== 200 && status !== 401) throw new Error("We couldn’t remove this right now. Please try again.");
  writeLocalWatchlist(items); setUnsent(unsent().filter((item) => item !== id)); loading = undefined;
  return { items, verified: status === 200, message: status === 200 ? "Removed. You won’t get updates for this program." : "Removed from this device." };
}

export async function setWeeklySummary(weekly: boolean) {
  if ((await send({ weekly })).status !== 200) throw new Error("We couldn’t save this right now. Please try again.");
  loading = undefined;
}
