import "server-only";

import { randomUUID } from "node:crypto";
import type { Program } from "../components/ProgramComparison";
import { readDiscoveredPrograms } from "./discoveredProgramStore";
import { forgetCachedDocument, readDocument, updateDocument } from "./durableStore";
import { escapeHtml, sendEmail } from "./email";
import { readListings } from "./listingStore";
import { organizerProgramsFrom, publishedPrograms } from "./programCatalog";
import { withOfficialTown } from "./townNames";
import { alertCatalog, checkWatchlist, mergeAlerts, type ProgramAlert } from "./watchlistAlerts";
import { readSubscribers, unsubscribeToken, updateSubscribers, type Subscriber } from "./watchlistStore";

/** Resend's free plan allows 100 emails a day. The rest is left for sign-in codes and confirmations. */
const emailsPerRun = 70;
const timeBudgetMs = 45_000;
const statusKey = "watchlist-alert-status";
type AlertRun = { ranAt: string; subscribers: number; changedPrograms: number; sent: number; waiting: number; failed: number };

/** Drops waiting news about programs the subscriber has since removed. */
const stillWatched = (item: Subscriber) => (item.waitingAlerts || []).filter(({ program }) => item.watchlist.some((saved) => saved.id === program.id || item.alertBaselines?.[saved.id]?.program.id === program.id));

async function currentCatalog() {
  forgetCachedDocument("listings"); forgetCachedDocument("discovered-programs");
  const [listings, discovered] = await Promise.all([readListings(), readDiscoveredPrograms()]);
  // Organizers edit their listings live, so those come first. Search discoveries fill in what is not published.
  return alertCatalog(organizerProgramsFrom(listings), publishedPrograms(), (discovered as unknown as Program[]).map(withOfficialTown));
}

const headline: Record<ProgramAlert["kind"], string> = {
  changed: "",
  "session-gone": "The session you saved is no longer listed. Other sessions of this program are.",
  removed: "This program is no longer listed on LocalPlay.",
};

export function alertEmail(alerts: ProgramAlert[], baseUrl: string, unsubscribeUrl: string) {
  const rows = alerts.map(({ program, kind, changes }) => {
    const lines = changes.map((change) => change.label === "Registration page"
      ? "<li>Registration page: the link has changed</li>"
      : `<li>${escapeHtml(change.label)}: <s>${escapeHtml(change.before)}</s> → <strong>${escapeHtml(change.after)}</strong></li>`).join("");
    return `<div style="margin:0 0 24px"><p style="margin:0"><strong>${escapeHtml(program.title)}</strong><br>${escapeHtml(program.org)}</p>${headline[kind] ? `<p style="margin:8px 0">${headline[kind]}</p>` : `<ul style="margin:8px 0">${lines}</ul>`}<p style="margin:0"><a href="${escapeHtml(program.url)}">Official page</a></p></div>`;
  }).join("");
  const count = `${alerts.length} saved program${alerts.length === 1 ? "" : "s"}`;
  return {
    subject: `Update to ${count} on LocalPlay`,
    html: `<p>Something changed for ${count} on your LocalPlay watchlist:</p>${rows}<p>Listings can be out of date. Please confirm on the official page before you register or travel.</p><p style="font-size:13px;color:#555">You are receiving this from LocalPlay because you turned on watchlist emails.<br><a href="${escapeHtml(`${baseUrl}/watchlist`)}">Manage watchlist</a> · <a href="${escapeHtml(`${baseUrl}/contact`)}">Contact us</a> · <a href="${escapeHtml(unsubscribeUrl)}">Unsubscribe</a></p>`,
  };
}

/** What the next run would send, without sending or saving anything and without email addresses. */
export async function previewWatchlistAlerts() {
  const [catalog, subscribers, lastRun] = await Promise.all([currentCatalog(), readSubscribers(), readDocument<AlertRun | null>(statusKey, async () => null)]);
  const verified = subscribers.filter((item) => item.verifiedAt);
  return {
    lastRun,
    subscribers: verified.length,
    alerts: verified.map((item) => mergeAlerts(stillWatched(item), checkWatchlist(item.watchlist, item.alertBaselines || {}, catalog).alerts)).filter((alerts) => alerts.length),
  };
}

export async function runWatchlistAlerts(baseUrl: string): Promise<AlertRun> {
  const started = Date.now();
  const catalog = await currentCatalog();
  const run: AlertRun = { ranAt: new Date().toISOString(), subscribers: 0, changedPrograms: 0, sent: 0, waiting: 0, failed: 0 };
  // Save every change before sending anything, so an interrupted run loses nothing.
  let due: { id: string; email: string; alertId: string; alerts: ProgramAlert[] }[] = [];
  await updateSubscribers((items) => {
    due = []; run.subscribers = 0; run.changedPrograms = 0;
    for (const item of items) {
      if (!item.verifiedAt) continue;
      const result = checkWatchlist(item.watchlist, item.alertBaselines || {}, catalog);
      const waiting = stillWatched(item);
      const alerts = mergeAlerts(waiting, result.alerts);
      if (alerts.length) {
        if (!item.waitingAlertId || result.alerts.length || waiting.length !== item.waitingAlerts?.length) item.waitingAlertId = randomUUID();
        item.waitingAlerts = alerts;
        due.push({ id: item.id, email: item.email, alertId: item.waitingAlertId, alerts });
      } else { delete item.waitingAlerts; delete item.waitingAlertId; }
      item.watchlist = result.watchlist;
      item.alertBaselines = result.baselines;
      delete item.notifiedSnapshots;
      run.subscribers += 1; run.changedPrograms += result.alerts.length;
    }
    return items;
  });
  const sent = new Map<string, string>();
  for (const [index, item] of due.entries()) {
    if (index >= emailsPerRun || Date.now() - started > timeBudgetMs) { run.waiting = due.length - index; break; }
    const unsubscribeUrl = `${baseUrl}/api/watchlist/unsubscribe?id=${encodeURIComponent(item.id)}&token=${encodeURIComponent(unsubscribeToken(item.id))}`;
    try {
      // The same alert sent twice, such as by two runs at once, is delivered only once.
      await sendEmail({ to: item.email, ...alertEmail(item.alerts, baseUrl, unsubscribeUrl) }, `watchlist-${item.alertId}`);
      sent.set(item.id, item.alertId); run.sent += 1;
    } catch { run.failed += 1; }
    if (index < due.length - 1) await new Promise((resolve) => setTimeout(resolve, 550));
  }
  if (sent.size) await updateSubscribers((items) => {
    for (const item of items) if (item.waitingAlertId && sent.get(item.id) === item.waitingAlertId) { delete item.waitingAlerts; delete item.waitingAlertId; }
    return items;
  });
  await updateDocument<AlertRun | null>(statusKey, async () => null, () => run);
  return run;
}
