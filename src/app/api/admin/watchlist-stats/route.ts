import { NextResponse } from "next/server";
import { requireAdmin } from "../../../../lib/security";
import { readSubscribers } from "../../../../lib/watchlistStore";
import { readProgramInterest } from "../../../../lib/programInterestStore";
import { readSearchAnalytics } from "../../../../lib/searchAnalyticsStore";
import { searchedOutsideCanada } from "../../../../lib/visitorLocation";
import { readEnrichmentQueue } from "../../../../lib/enrichmentQueueStore";
import { readProviderEnrichmentQueue } from "../../../../lib/providerEnrichmentQueueStore";

export async function GET(request: Request) {
  const denied = await requireAdmin(request); if (denied) return denied;
  const [all, interest, savedSearches, enrichmentQueue, providerEnrichmentQueue] = await Promise.all([readSubscribers(), readProgramInterest(), readSearchAnalytics(), readEnrichmentQueue(), readProviderEnrichmentQueue()]);
  const inputSearches = savedSearches.filter((search) => !searchedOutsideCanada(search));
  const verified = all.filter((subscriber) => subscriber.verifiedAt);
  const pending = all.filter((subscriber) => !subscriber.verifiedAt);
  const linkedAnalyticsIds = new Set(all.map((subscriber) => subscriber.analyticsId).filter(Boolean));
  const legacySubscriberSignatures = new Set(all.filter((subscriber) => !subscriber.analyticsId).map((subscriber) => (subscriber.verifiedAt ? subscriber.watchlist : subscriber.pendingWatchlist || subscriber.watchlist).map((program) => program.id).sort().join("|")));
  const anonymousWatchlists = Object.entries(interest.anonymousWatchlists)
    .filter(([id, watchlist]) => !linkedAnalyticsIds.has(id) && !legacySubscriberSignatures.has(watchlist.map((program) => program.id).sort().join("|")))
    .map(([, watchlist]) => watchlist);
  const watches = [
    ...verified.flatMap((subscriber) => subscriber.watchlist),
    ...pending.flatMap((subscriber) => subscriber.pendingWatchlist || subscriber.watchlist),
    ...anonymousWatchlists.flat(),
  ];
  const watchlistOwners = verified.length + pending.length + anonymousWatchlists.filter((watchlist) => watchlist.length).length;
  const counts = new Map<string, { id: string; title: string; org: string; count: number }>();
  for (const program of watches) {
    const current = counts.get(program.id);
    if (current) current.count += 1;
    else counts.set(program.id, { id: program.id, title: program.title, org: program.org, count: 1 });
  }
  return NextResponse.json({
    verifiedUsers: verified.length,
    pendingVerifications: pending.length,
    totalWatches: watches.length,
    uniquePrograms: counts.size,
    averageWatches: watchlistOwners ? Number((watches.length / watchlistOwners).toFixed(1)) : 0,
    anonymousWatchlists: anonymousWatchlists.filter((watchlist) => watchlist.length).length,
    pendingWatches: pending.reduce((total, subscriber) => total + (subscriber.pendingWatchlist?.length ?? subscriber.watchlist.length), 0),
    mostWatched: [...counts.values()].sort((a, b) => b.count - a.count || a.title.localeCompare(b.title)),
    totalSearchMatches: Object.values(interest.searches).reduce((total, item) => total + item.count, 0),
    uniqueSearchedPrograms: Object.keys(interest.searches).length,
    mostSearched: Object.values(interest.searches).sort((a, b) => b.count - a.count || a.program.title.localeCompare(b.program.title)).map(({ program, count }) => ({ id: program.id, title: program.title, org: program.org, count })),
    listingDemand: Object.values(interest.demand).sort((a, b) => (b.searchAppearances + b.detailClicks + b.watchlistAdds + b.registrationClicks) - (a.searchAppearances + a.detailClicks + a.watchlistAdds + a.registrationClicks)).map(({ program, ...metrics }) => ({ id: program.id, title: program.title, org: program.org, ...metrics })),
    recentSubscribers: verified.sort((a, b) => String(b.verifiedAt).localeCompare(String(a.verifiedAt))).map((subscriber) => ({ id: subscriber.id, verifiedAt: subscriber.verifiedAt, watchCount: subscriber.watchlist.length })),
    pendingSubscribers: pending
      .sort((a, b) => b.consentedAt.localeCompare(a.consentedAt))
      .map((subscriber) => ({
        id: subscriber.id,
        email: subscriber.email,
        requestedAt: subscriber.consentedAt,
        expiresAt: subscriber.verificationExpiresAt,
        watchCount: subscriber.pendingWatchlist?.length ?? 0,
      })),
    inputSearches: inputSearches.slice().reverse(),
    totalInputSearches: inputSearches.length,
    enrichmentQueue: enrichmentQueue.slice().sort((a, b) => b.lastSearchedAt.localeCompare(a.lastSearchedAt)),
    pendingEnrichments: enrichmentQueue.filter((item) => item.status === "pending" || item.status === "retry" || item.status === "running").length,
    providerEnrichmentQueue: providerEnrichmentQueue.slice().sort((a, b) => String(b.lastRunAt || b.firstQueuedAt).localeCompare(String(a.lastRunAt || a.firstQueuedAt))),
    pendingProviderEnrichments: providerEnrichmentQueue.filter((item) => item.status === "pending" || item.status === "retry" || item.status === "running").length,
    generatedAt: new Date().toISOString(),
  });
}
