import { text, webUrl } from "./security";
import type { WatchedProgram } from "./watchlist";

export function cleanPrograms(value: unknown): WatchedProgram[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 100) throw new Error("Choose between 1 and 100 programs.");
  return value.map((item) => {
    const row = item as Record<string, unknown>;
    return { id: text(row.id, 100, true), title: text(row.title, 200, true), org: text(row.org, 200, true), place: text(row.place, 300), time: text(row.time, 1000), age: text(row.age, 200), price: text(row.price, 100), url: webUrl(row.url), tag: text(row.tag, 100), checked: text(row.checked, 100) };
  });
}
