import "server-only";

import { randomUUID } from "node:crypto";
import type { Program } from "../components/ProgramComparison";
import { readDiscoveredPrograms } from "./discoveredProgramStore";
import { forgetCachedDocument, readDocument, updateDocument } from "./durableStore";
import { sendEmail } from "./email";
import { watchlistAlertEmail, weeklySummaryEmail, type EmailContent } from "./emailTemplates";
import { readListings } from "./listingStore";
import { bookingSession, readSavedSessions, withReadings, type Readings } from "./liveReadings";
import { organizerProgramsFrom, publishedPrograms } from "./programCatalog";
import { weeklyKey } from "./torontoTime";
import { withOfficialTown } from "./townNames";
import type { WatchedProgram } from "./watchlist";
import { alertCatalog, checkWatchlist, mergeAlerts } from "./watchlistAlerts";
import { readSubscribers, unsubscribeToken, updateSubscribers, type Subscriber } from "./watchlistStore";

/** Resend's free plan allows 100 emails a day. The rest is left for sign-in codes and confirmations. */
const emailsPerDay = 70;
/** Weekly summaries can wait, so they leave room for the day's urgent alerts. */
const keptForAlerts = 25;
const readingBudgetMs = 24_000;
const timeBudgetMs = 48_000;
const statusKey = "watchlist-alert-status";
const readingsKey = "watched-program-readings";
type AlertRun = { ranAt: string; subscribers: number; changedPrograms: number; sent: number; weekly: number; waiting: number; failed: number; sessionsDue: number; sessionsRead: number; emailDay: string; emailsToday: number };
const noReadings = async (): Promise<Readings> => ({});

/** Drops waiting news about programs the subscriber has since removed. */
const stillWatched = (item: Subscriber) => (item.waitingAlerts || []).filter(({ program }) => item.watchlist.some((saved) => saved.id === program.id || item.alertBaselines?.[saved.id]?.program.id === program.id));

async function currentCatalog(readings: Readings) {
  forgetCachedDocument("listings"); forgetCachedDocument("discovered-programs");
  const [listings, discovered] = await Promise.all([readListings(), readDiscoveredPrograms()]);
  // Organizers edit their listings live, so those come first. Search discoveries fill in what is not published.
  return alertCatalog(organizerProgramsFrom(listings), withReadings(publishedPrograms(), readings), (discovered as unknown as Program[]).map(withOfficialTown));
}

/** The newest details we have for programs saved only in a browser. Nothing about the visitor is kept. */
export async function latestDetails(programs: WatchedProgram[]) {
  return checkWatchlist(programs, {}, await currentCatalog(await readDocument(readingsKey, noReadings))).watchlist;
}

/** Asks the towns' booking sites about the programs people saved, and remembers the answers. */
async function refreshReadings() {
  const known = await readDocument(readingsKey, noReadings);
  const saved = new Set((await readSubscribers()).filter((item) => item.verifiedAt).flatMap((item) => item.watchlist.map((program) => program.url)).filter((url) => bookingSession(url)));
  // Only sessions in our own listings, because a browser can send any link.
  const programs = [...new Map(publishedPrograms().filter((program) => saved.has(program.url)).map((program) => [program.url, program])).values()];
  const result = await readSavedSessions(programs, known, readingBudgetMs);
  const wanted = new Set(programs.map((program) => program.url));
  const readings = await updateDocument(readingsKey, noReadings, (current) => Object.fromEntries(Object.entries({ ...current, ...result.readings }).filter(([url]) => wanted.has(url))));
  return { readings, due: result.due, read: Object.keys(result.readings).length };
}

/** What the next run would send, without sending or saving anything and without email addresses. */
export async function previewWatchlistAlerts() {
  const [catalog, subscribers, lastRun] = await Promise.all([readDocument(readingsKey, noReadings).then(currentCatalog), readSubscribers(), readDocument<AlertRun | null>(statusKey, async () => null)]);
  const verified = subscribers.filter((item) => item.verifiedAt);
  return {
    lastRun,
    subscribers: verified.length,
    alerts: verified.map((item) => mergeAlerts(stillWatched(item), checkWatchlist(item.watchlist, item.alertBaselines || {}, catalog).alerts)).filter((alerts) => alerts.length),
  };
}

export async function runWatchlistAlerts(baseUrl: string): Promise<AlertRun> {
  const started = Date.now();
  const now = new Date();
  const week = weeklyKey(now);
  const last = await readDocument<AlertRun | null>(statusKey, async () => null);
  const live = await refreshReadings().catch((error) => {
    console.error("The booking sites could not be checked.", error instanceof Error ? error.message : "");
    return { readings: null, due: 0, read: 0 };
  });
  const catalog = await currentCatalog(live.readings || await readDocument(readingsKey, noReadings));
  const emailDay = now.toISOString().slice(0, 10);
  const run: AlertRun = { ranAt: now.toISOString(), subscribers: 0, changedPrograms: 0, sent: 0, weekly: 0, waiting: 0, failed: 0, sessionsDue: live.due, sessionsRead: live.read, emailDay, emailsToday: last?.emailDay === emailDay ? last.emailsToday : 0 };
  // Save every change before sending anything, so an interrupted run loses nothing.
  type Due = { id: string; email: string; key: string; alertId?: string; content: EmailContent };
  let urgent: Due[] = [], weekly: Due[] = [];
  await updateSubscribers((items) => {
    urgent = []; weekly = []; run.subscribers = 0; run.changedPrograms = 0;
    for (const item of items) {
      if (!item.verifiedAt) continue;
      const links = { baseUrl, id: item.id, token: unsubscribeToken(item.id) };
      const result = checkWatchlist(item.watchlist, item.alertBaselines || {}, catalog, now);
      const waiting = stillWatched(item);
      const alerts = mergeAlerts(waiting, result.alerts);
      if (alerts.length) {
        if (!item.waitingAlertId || result.alerts.length || waiting.length !== item.waitingAlerts?.length) item.waitingAlertId = randomUUID();
        item.waitingAlerts = alerts;
        urgent.push({ id: item.id, email: item.email, key: `watchlist-${item.waitingAlertId}`, alertId: item.waitingAlertId, content: watchlistAlertEmail(alerts, links) });
      } else { delete item.waitingAlerts; delete item.waitingAlertId; }
      item.watchlist = result.watchlist;
      item.alertBaselines = result.baselines;
      delete item.notifiedSnapshots;
      // Someone new gets a first summary on the next Sunday, not right after confirming.
      item.weeklyKey ??= week;
      if (item.weeklyKey !== week && !item.weeklyOff && item.watchlist.length) {
        const programs = item.watchlist.map((program) => ({ program, gone: Boolean(result.baselines[program.id]?.reported) }));
        weekly.push({ id: item.id, email: item.email, key: `weekly-${item.id}-${week}`, content: weeklySummaryEmail(programs, links) });
      }
      run.subscribers += 1; run.changedPrograms += result.alerts.length;
    }
    return items;
  });
  const sentAlerts = new Map<string, string>(), sentWeekly = new Set<string>();
  const queue = [...urgent, ...weekly];
  for (const [index, item] of queue.entries()) {
    const room = emailsPerDay - run.emailsToday - (item.alertId ? 0 : keptForAlerts);
    if (room <= 0 || Date.now() - started > timeBudgetMs) { run.waiting = queue.length - index; break; }
    try {
      // The same email sent twice, such as by two runs at once, is delivered only once.
      await sendEmail({ to: item.email, ...item.content }, item.key);
      run.emailsToday += 1;
      if (item.alertId) { sentAlerts.set(item.id, item.alertId); run.sent += 1; } else { sentWeekly.add(item.id); run.weekly += 1; }
    } catch { run.failed += 1; }
    if (index < queue.length - 1) await new Promise((resolve) => setTimeout(resolve, 550));
  }
  if (sentAlerts.size || sentWeekly.size) await updateSubscribers((items) => {
    for (const item of items) {
      if (item.waitingAlertId && sentAlerts.get(item.id) === item.waitingAlertId) { delete item.waitingAlerts; delete item.waitingAlertId; }
      if (sentWeekly.has(item.id)) item.weeklyKey = week;
    }
    return items;
  });
  await updateDocument<AlertRun | null>(statusKey, async () => null, () => run);
  return run;
}
