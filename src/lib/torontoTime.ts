/** Toronto's clock, written as if it were UTC so that days and hours can be read from it. */
function torontoClock(now: Date) {
  const part = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(now).map(({ type, value }) => [type, Number(value)]));
  return new Date(Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute));
}

/** Nobody wants an alert at 3 a.m. */
export const isDaytime = (now: Date) => { const hour = torontoClock(now).getUTCHours(); return hour >= 7 && hour < 22; };

/** The Sunday whose weekly summary is due. It changes on Sundays at 9 a.m. */
export function weeklyKey(now: Date) {
  const clock = new Date(torontoClock(now).getTime() - 9 * 60 * 60_000);
  clock.setUTCDate(clock.getUTCDate() - clock.getUTCDay());
  return clock.toISOString().slice(0, 10);
}
