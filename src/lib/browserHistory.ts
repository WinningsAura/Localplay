export const BROWSER_HISTORY_UPDATED_EVENT = "localplay:browser-history-updated";

const STORAGE_KEY = "localplay-browser-history-v1";
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_PROGRAMS = 8;
const MAX_SEARCHES = 5;

export type RecentSearch = {
  activity: string;
  location: string;
  recordedAt: number;
};

export type RecentProgram = {
  id: string;
  title: string;
  org: string;
  place: string;
  url: string;
  recordedAt: number;
};

export type BrowserHistory = {
  searches: RecentSearch[];
  programs: RecentProgram[];
};

type ProgramInput = Omit<RecentProgram, "recordedAt">;

const emptyHistory = (): BrowserHistory => ({ searches: [], programs: [] });
const text = (value: unknown, limit = 180) => typeof value === "string" ? value.trim().slice(0, limit) : "";
const current = (recordedAt: unknown, now: number) => typeof recordedAt === "number" && Number.isFinite(recordedAt) && recordedAt > now - RETENTION_MS && recordedAt <= now + 60_000;

function normalize(value: unknown, now = Date.now()): BrowserHistory {
  if (!value || typeof value !== "object") return emptyHistory();
  const source = value as { searches?: unknown; programs?: unknown };
  const searches = Array.isArray(source.searches) ? source.searches.flatMap((entry): RecentSearch[] => {
    if (!entry || typeof entry !== "object") return [];
    const row = entry as Partial<RecentSearch>;
    const activity = text(row.activity, 100);
    const location = text(row.location, 100);
    return current(row.recordedAt, now) && (activity || location)
      ? [{ activity, location, recordedAt: row.recordedAt as number }]
      : [];
  }).sort((a, b) => b.recordedAt - a.recordedAt).slice(0, MAX_SEARCHES) : [];
  const programs = Array.isArray(source.programs) ? source.programs.flatMap((entry): RecentProgram[] => {
    if (!entry || typeof entry !== "object") return [];
    const row = entry as Partial<RecentProgram>;
    const id = text(row.id, 120);
    const title = text(row.title, 160);
    const org = text(row.org, 160);
    const place = text(row.place, 160);
    const url = text(row.url, 500);
    if (!current(row.recordedAt, now) || !id || !title || !url || !/^https?:\/\//i.test(url)) return [];
    return [{ id, title, org, place, url, recordedAt: row.recordedAt as number }];
  }).sort((a, b) => b.recordedAt - a.recordedAt).slice(0, MAX_PROGRAMS) : [];
  return { searches, programs };
}

function read(): BrowserHistory {
  if (typeof window === "undefined") return emptyHistory();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyHistory();
    const history = normalize(JSON.parse(raw));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    return history;
  } catch {
    return emptyHistory();
  }
}

function write(history: BrowserHistory) {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalize(history)));
    window.dispatchEvent(new CustomEvent(BROWSER_HISTORY_UPDATED_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function getBrowserHistory() {
  return read();
}

export function recordRecentSearch(activity: string, location: string) {
  const safeActivity = text(activity, 100);
  const safeLocation = text(location, 100);
  if (!safeActivity && !safeLocation) return false;
  const history = read();
  const key = `${safeActivity.toLocaleLowerCase("en-CA")}|${safeLocation.toLocaleLowerCase("en-CA")}`;
  const searches = history.searches.filter((item) => `${item.activity.toLocaleLowerCase("en-CA")}|${item.location.toLocaleLowerCase("en-CA")}` !== key);
  return write({ ...history, searches: [{ activity: safeActivity, location: safeLocation, recordedAt: Date.now() }, ...searches].slice(0, MAX_SEARCHES) });
}

export function recordRecentProgram(program: ProgramInput) {
  const row = normalize({ programs: [{ ...program, recordedAt: Date.now() }] }).programs[0];
  if (!row) return false;
  const history = read();
  return write({ ...history, programs: [row, ...history.programs.filter((item) => item.id !== row.id)].slice(0, MAX_PROGRAMS) });
}

export function clearBrowserHistory() {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(BROWSER_HISTORY_UPDATED_EVENT));
    return true;
  } catch {
    return false;
  }
}
