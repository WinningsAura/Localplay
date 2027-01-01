import type { WatchedProgram } from "./watchlist";

const day = (date: Date) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

/** "Places checked today at 2:37 p.m.", in the visitor's own time. */
export function checkedText(item: Pick<WatchedProgram, "checked" | "checkedAt">, now = new Date()) {
  const at = new Date(item.checkedAt || "");
  if (Number.isNaN(at.getTime())) return /\d/.test(item.checked || "") ? `Listing checked ${item.checked}` : "";
  const time = new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "2-digit" }).format(at);
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  const when = day(at) === day(now) ? "today" : day(at) === day(yesterday) ? "yesterday" : new Intl.DateTimeFormat("en-CA", { month: "long", day: "numeric" }).format(at);
  return `Places checked ${when} at ${time}`;
}

/** "was 9" beside the places, and one line for each other detail that changed this week. */
export function changeNotes({ changed = {}, price }: Pick<WatchedProgram, "changed" | "price">) {
  const before = changed.places?.before;
  return {
    places: before ? `was ${before.match(/^(?:Only )?(\d+) places? left$/)?.[1] || before.charAt(0).toLowerCase() + before.slice(1)}` : "",
    other: [
      changed.price && `New price: ${price}, was ${changed.price.before}`,
      changed.time && `New schedule. It was: ${changed.time.before}`,
      changed.place && `New location. It was: ${changed.place.before}`,
    ].filter((note): note is string => Boolean(note)),
  };
}
