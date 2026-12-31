"use client";

import { useEffect, useState } from "react";
import AdminNavigation from "../../../components/AdminNavigation";
import { countEntries, entryOf, searchEntryLabels, type SearchEntryKind, type SearchEntryLabel } from "../../../lib/searchEntry";
import { describeVisitorLocation, type VisitorLocationSource } from "../../../lib/visitorLocation";

type Stats = {
  verifiedUsers: number;
  pendingVerifications: number;
  totalWatches: number;
  uniquePrograms: number;
  averageWatches: number;
  anonymousWatchlists: number;
  pendingWatches: number;
  totalSearchMatches: number;
  uniqueSearchedPrograms: number;
  mostWatched: { id: string; title: string; org: string; count: number }[];
  mostSearched: { id: string; title: string; org: string; count: number }[];
  listingDemand: {
    id: string;
    title: string;
    org: string;
    searchAppearances: number;
    detailClicks: number;
    watchlistAdds: number;
    registrationClicks: number;
  }[];
  recentSubscribers: { id: string; verifiedAt: string; watchCount: number }[];
  pendingSubscribers: {
    id: string;
    email: string;
    requestedAt: string;
    expiresAt?: string;
    watchCount: number;
  }[];
  inputSearches: {
    id: string;
    searchedAt: string;
    activity: string;
    locationInput: string;
    age: string;
    programType: string;
    province: string;
    userLocation: string;
    locationSource: VisitorLocationSource;
    entry?: SearchEntryKind;
  }[];
  enrichmentQueue: {
    id: string;
    location: string;
    community?: string;
    province: string;
    firstSearchedAt: string;
    lastSearchedAt: string;
    status: "pending" | "running" | "complete" | "retry" | "review";
    attempts: number;
    lastRunAt?: string;
    completedAt?: string;
    lastError?: string;
    programCount: number;
    organizationCount: number;
    awaitingProgramEnrichmentCount?: number;
    awaitingProgramEnrichmentOrganizations?: string[];
    activitySearchCompleted?: number;
    activitySearchTotal?: number;
    providersFoundActivities?: number;
    noProviderActivities?: number;
    exhaustiveSearchComplete?: boolean;
  }[];
  pendingEnrichments: number;
  providerEnrichmentQueue: {
    id: string;
    organization: string;
    website: string;
    municipality: string;
    province: string;
    status: "pending" | "running" | "complete" | "retry" | "review";
    attempts: number;
    lastRunAt?: string;
    lastError?: string;
    programCount: number;
    candidatesFound?: number;
  }[];
  pendingProviderEnrichments: number;
  totalInputSearches: number;
  generatedAt: string;
};

const pageSize = 20;
type PageKey =
  | "watched"
  | "verified"
  | "searched"
  | "demand"
  | "searchInputs"
  | "enrichment"
  | "providers"
  | "pending";

function pageItems<T>(items: T[], page: number) {
  return items.slice((page - 1) * pageSize, page * pageSize);
}

function Pagination({
  page,
  total,
  onChange,
}: {
  page: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const current = Math.min(page, pages);
  return (
    <nav className="analyticsPagination" aria-label="Results pages">
      <button
        type="button"
        disabled={current === 1}
        onClick={() => onChange(current - 1)}
      >
        Previous
      </button>
      <span>
        Page <strong>{current}</strong> of {pages} · {total} records
      </span>
      <button
        type="button"
        disabled={current === pages}
        onClick={() => onChange(current + 1)}
      >
        Next
      </button>
    </nav>
  );
}

export default function AdminWatchlists() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [pages, setPages] = useState<Record<PageKey, number>>({
    watched: 1,
    verified: 1,
    searched: 1,
    demand: 1,
    searchInputs: 1,
    enrichment: 1,
    providers: 1,
    pending: 1,
  });
  const [entryFilter, setEntryFilter] = useState<SearchEntryLabel | "all">("all");
  const entryCounts = countEntries(stats?.inputSearches ?? []);
  const shownSearches = (stats?.inputSearches ?? []).filter((search) => entryFilter === "all" || entryOf(search) === entryFilter);
  const setPage = (key: PageKey) => (page: number) =>
    setPages((current) => ({ ...current, [key]: page }));

  useEffect(() => {
    const load = () =>
      fetch("/api/admin/watchlist-stats", { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok)
            throw new Error("Unable to load watchlist analytics.");
          return response.json();
        })
        .then((value) => {
          setStats(value);
          setError("");
        })
        .catch((reason) =>
          setError(
            reason instanceof Error
              ? reason.message
              : "Unable to load watchlist analytics.",
          ),
        );
    load();
  }, []);

  return (
    <main className="adminPage">
      <AdminNavigation active="/admin/watchlists" />
      <section className="adminContent">
        <div className="adminTitle">
          <div>
            <span className="kicker">AUDIENCE INSIGHTS</span>
            <h1>Program demand analytics</h1>
            <p>
              Includes verified, pending and anonymous watchlists, plus programs
              displayed in search results.
            </p>
          </div>
          {stats && (
            <a className="reviewTotal" href="#program-interest">
              <strong>{stats.totalWatches}</strong>
              <span>Total watches</span>
            </a>
          )}
        </div>
        {error ? (
          <div className="adminEmpty">{error}</div>
        ) : !stats ? (
          <div className="adminEmpty">Loading watchlist analytics…</div>
        ) : (
          <>
            <div className="watchMetricGrid">
              <a href="#verified-subscriptions">
                <strong>{stats.verifiedUsers}</strong>
                <span>Verified users</span>
              </a>
              <a href="#program-interest">
                <strong>{stats.totalWatches}</strong>
                <span>Total watches</span>
              </a>
              <a href="#program-interest">
                <strong>{stats.uniquePrograms}</strong>
                <span>Unique watched programs</span>
              </a>
              <a href="#verified-subscriptions">
                <strong>{stats.averageWatches}</strong>
                <span>Average per user</span>
              </a>
              <a href="#pending-verifications">
                <strong>{stats.pendingVerifications}</strong>
                <span>Pending verifications</span>
              </a>
              <a href="#search-interest">
                <strong>{stats.totalSearchMatches}</strong>
                <span>Search-result impressions</span>
              </a>
              <a href="#search-interest">
                <strong>{stats.uniqueSearchedPrograms}</strong>
                <span>Programs found in searches</span>
              </a>
              <a href="#search-inputs">
                <strong>{stats.totalInputSearches}</strong>
                <span>Searches recorded</span>
              </a>
              <a href="#location-enrichment">
                <strong>{stats.pendingEnrichments}</strong>
                <span>Locations to enrich</span>
              </a>
              <a href="#provider-enrichment">
                <strong>{stats.pendingProviderEnrichments}</strong>
                <span>Providers to enrich</span>
              </a>
            </div>
            <div className="watchAnalyticsGrid">
              <section className="analyticsPanel" id="program-interest">
                <div className="analyticsPanelHead">
                  <div>
                    <span className="kicker">PROGRAM INTEREST</span>
                    <h2>Most watched</h2>
                  </div>
                  <small>{stats.mostWatched.length} records</small>
                </div>
                {stats.mostWatched.length ? (
                  <div className="watchRankList">
                    {pageItems(stats.mostWatched, pages.watched).map(
                      (program, index) => (
                        <div key={program.id}>
                          <b>{(pages.watched - 1) * pageSize + index + 1}</b>
                          <span>
                            <strong>{program.title}</strong>
                            <small>{program.org}</small>
                          </span>
                          <em>
                            {program.count}{" "}
                            {program.count === 1 ? "watch" : "watches"}
                          </em>
                        </div>
                      ),
                    )}
                  </div>
                ) : (
                  <div className="analyticsEmpty">No verified watches yet.</div>
                )}
                <Pagination
                  page={pages.watched}
                  total={stats.mostWatched.length}
                  onChange={setPage("watched")}
                />
              </section>
              <section className="analyticsPanel" id="verified-subscriptions">
                <div className="analyticsPanelHead">
                  <div>
                    <span className="kicker">RECENT ACTIVITY</span>
                    <h2>Verified subscriptions</h2>
                  </div>
                  <small>{stats.recentSubscribers.length} records</small>
                </div>
                {stats.recentSubscribers.length ? (
                  <div className="recentWatchList">
                    {pageItems(stats.recentSubscribers, pages.verified).map(
                      (subscriber) => (
                        <div key={subscriber.id}>
                          <span>
                            <strong>Verified subscriber</strong>
                            <small>
                              {new Date(subscriber.verifiedAt).toLocaleString(
                                "en-CA",
                              )}
                            </small>
                          </span>
                          <b>
                            {subscriber.watchCount}{" "}
                            {subscriber.watchCount === 1
                              ? "listing"
                              : "listings"}
                          </b>
                        </div>
                      ),
                    )}
                  </div>
                ) : (
                  <div className="analyticsEmpty">
                    No verified subscribers yet.
                  </div>
                )}
                <Pagination
                  page={pages.verified}
                  total={stats.recentSubscribers.length}
                  onChange={setPage("verified")}
                />
              </section>
            </div>
            <section
              className="analyticsPanel pendingVerificationPanel"
              id="search-interest"
            >
              <div className="analyticsPanelHead">
                <div>
                  <span className="kicker">SEARCH INTEREST</span>
                  <h2>Most frequently found programs</h2>
                </div>
                <small>{stats.mostSearched.length} records</small>
              </div>
              {stats.mostSearched.length ? (
                <div className="watchRankList">
                  {pageItems(stats.mostSearched, pages.searched).map(
                    (program, index) => (
                      <div key={program.id}>
                        <b>{(pages.searched - 1) * pageSize + index + 1}</b>
                        <span>
                          <strong>{program.title}</strong>
                          <small>{program.org}</small>
                        </span>
                        <em>
                          {program.count}{" "}
                          {program.count === 1 ? "impression" : "impressions"}
                        </em>
                      </div>
                    ),
                  )}
                </div>
              ) : (
                <div className="analyticsEmpty">
                  No program searches recorded yet.
                </div>
              )}
              <Pagination
                page={pages.searched}
                total={stats.mostSearched.length}
                onChange={setPage("searched")}
              />
            </section>
            <section
              className="analyticsPanel pendingVerificationPanel"
              id="listing-demand"
            >
              <div className="analyticsPanelHead">
                <div>
                  <span className="kicker">LISTING DEMAND</span>
                  <h2>Demand by program</h2>
                </div>
                <small>{stats.listingDemand.length} programs</small>
              </div>
              {stats.listingDemand.length ? (
                <div className="demandTableWrap">
                  <table className="demandTable">
                    <thead>
                      <tr>
                        <th>Program</th>
                        <th>Search appearances</th>
                        <th>Detail clicks</th>
                        <th>Watchlist additions</th>
                        <th>Registration clicks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageItems(stats.listingDemand, pages.demand).map(
                        (program) => (
                          <tr key={program.id}>
                            <td>
                              <strong>{program.title}</strong>
                              <small>{program.org}</small>
                            </td>
                            <td>{program.searchAppearances}</td>
                            <td>{program.detailClicks}</td>
                            <td>{program.watchlistAdds}</td>
                            <td>{program.registrationClicks}</td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="analyticsEmpty">
                  No listing demand recorded yet.
                </div>
              )}
              <Pagination
                page={pages.demand}
                total={stats.listingDemand.length}
                onChange={setPage("demand")}
              />
            </section>
            <section
              className="analyticsPanel pendingVerificationPanel"
              id="search-inputs"
            >
              <div className="analyticsPanelHead">
                <div>
                  <span className="kicker">SEARCH REQUIREMENTS</span>
                  <h2>Recorded searches</h2>
                </div>
                <small>{stats.inputSearches.length} records</small>
              </div>
              <div className="entryFilter" role="group" aria-label="Show searches by how they began">
                {(["all", "typed", "link", "robot", "unknown"] as const).map((kind) => (
                  <button
                    type="button"
                    key={kind}
                    aria-pressed={entryFilter === kind}
                    onClick={() => {
                      setEntryFilter(kind);
                      setPage("searchInputs")(1);
                    }}
                  >
                    {kind === "all" ? "All" : searchEntryLabels[kind]}{" "}
                    <strong>{kind === "all" ? stats.inputSearches.length : entryCounts[kind]}</strong>
                  </button>
                ))}
              </div>
              <p className="entryNote">
                Only a typed search came from the search box. Some robots look like ordinary browsers and appear under Opened a link. Unknown searches were saved before labels were added.
              </p>
              {shownSearches.length ? (
                <div className="demandTableWrap">
                  <table className="demandTable">
                    <thead>
                      <tr>
                        <th>Entered</th>
                        <th>Type</th>
                        <th>Activity</th>
                        <th>Location input</th>
                        <th>User location</th>
                        <th>Age</th>
                        <th>Program type</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageItems(shownSearches, pages.searchInputs).map(
                        (search) => (
                          <tr key={search.id}>
                            <td>
                              <strong>
                                {new Date(search.searchedAt).toLocaleString(
                                  "en-CA",
                                )}
                              </strong>
                            </td>
                            <td>{searchEntryLabels[entryOf(search)]}</td>
                            <td>{search.activity || "Any"}</td>
                            <td>{search.locationInput || "Not entered"}</td>
                            <td>
                              {describeVisitorLocation(search).place}
                              <small>{describeVisitorLocation(search).note}</small>
                            </td>
                            <td>{search.age || "Any"}</td>
                            <td>{search.programType || "Any"}</td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="analyticsEmpty">
                  {stats.inputSearches.length ? "No searches of this type yet." : "No search inputs recorded yet."}
                </div>
              )}
              <Pagination
                page={pages.searchInputs}
                total={shownSearches.length}
                onChange={setPage("searchInputs")}
              />
            </section>
            <section
              className="analyticsPanel pendingVerificationPanel"
              id="location-enrichment"
            >
              <div className="analyticsPanelHead">
                <div>
                  <span className="kicker">SCHEDULED DISCOVERY</span>
                  <h2>Location enrichment queue</h2>
                </div>
                <small>{stats.enrichmentQueue.length} locations</small>
              </div>
              {stats.enrichmentQueue.length ? (
                <div className="demandTableWrap">
                  <table className="demandTable">
                    <thead>
                      <tr>
                        <th>Location</th>
                        <th>Status</th>
                        <th>Activity search</th>
                        <th>Coverage</th>
                        <th>Awaiting programs</th>
                        <th>Last run</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageItems(stats.enrichmentQueue, pages.enrichment).map(
                        (item) => (
                          <tr key={item.id}>
                            <td>
                              <strong>{item.community || item.location}</strong>
                              <small>
                                {item.community ? `${item.location}, ` : ""}
                                {item.province || "Province not resolved"}
                              </small>
                            </td>
                            <td>
                              {item.status}
                              <small>
                                {item.exhaustiveSearchComplete
                                  ? "All activity searches completed"
                                  : item.lastError ||
                                    `${item.attempts} enrichment ${item.attempts === 1 ? "run" : "runs"}`}
                              </small>
                            </td>
                            <td>
                              {item.activitySearchCompleted || 0} /{" "}
                              {item.activitySearchTotal || 0}
                              <small>
                                {item.providersFoundActivities || 0} with
                                providers · {item.noProviderActivities || 0}{" "}
                                with no providers
                              </small>
                            </td>
                            <td>
                              {item.programCount} programs
                              <small>
                                {item.organizationCount} program-backed
                                organizations
                              </small>
                            </td>
                            <td>
                              {item.awaitingProgramEnrichmentCount || 0}
                              <small
                                title={item.awaitingProgramEnrichmentOrganizations?.join(
                                  ", ",
                                )}
                              >
                                {item.awaitingProgramEnrichmentCount
                                  ? "Directory listings without a program"
                                  : "All counted organizations have programs"}
                              </small>
                            </td>
                            <td>
                              {item.lastRunAt
                                ? new Date(item.lastRunAt).toLocaleString(
                                    "en-CA",
                                  )
                                : "Awaiting scheduler"}
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="analyticsEmpty">
                  No manually searched locations are waiting for enrichment.
                </div>
              )}
              <Pagination
                page={pages.enrichment}
                total={stats.enrichmentQueue.length}
                onChange={setPage("enrichment")}
              />
            </section>
            <section
              className="analyticsPanel pendingVerificationPanel"
              id="provider-enrichment"
            >
              <div className="analyticsPanelHead">
                <div>
                  <span className="kicker">DEEP PROVIDER REVIEW</span>
                  <h2>Organization enrichment queue</h2>
                </div>
                <small>
                  {stats.providerEnrichmentQueue.length} organizations
                </small>
              </div>
              {stats.providerEnrichmentQueue.length ? (
                <div className="demandTableWrap">
                  <table className="demandTable">
                    <thead>
                      <tr>
                        <th>Organization</th>
                        <th>Status</th>
                        <th>Programs</th>
                        <th>Last run</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageItems(
                        stats.providerEnrichmentQueue,
                        pages.providers,
                      ).map((item) => (
                        <tr key={item.id}>
                          <td>
                            <strong>{item.organization}</strong>
                            <small>
                              {[item.municipality, item.province]
                                .filter(Boolean)
                                .join(", ")}
                            </small>
                          </td>
                          <td>
                            {item.status}
                            <small>
                              {item.lastError ||
                                `${item.attempts} deep-review ${item.attempts === 1 ? "run" : "runs"}`}
                            </small>
                          </td>
                          <td>
                            {item.programCount} stored
                            <small>
                              {item.candidatesFound ?? 0} detailed candidates on
                              last run
                            </small>
                          </td>
                          <td>
                            {item.lastRunAt
                              ? new Date(item.lastRunAt).toLocaleString("en-CA")
                              : "Awaiting scheduler"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="analyticsEmpty">
                  The provider queue will populate during the next scheduled
                  run.
                </div>
              )}
              <Pagination
                page={pages.providers}
                total={stats.providerEnrichmentQueue.length}
                onChange={setPage("providers")}
              />
            </section>
            <section
              className="analyticsPanel pendingVerificationPanel"
              id="pending-verifications"
            >
              <div className="analyticsPanelHead">
                <div>
                  <span className="kicker">AWAITING EMAIL CONFIRMATION</span>
                  <h2>Pending verifications</h2>
                </div>
                <small>{stats.pendingVerifications} total</small>
              </div>
              {stats.pendingSubscribers.length ? (
                <div className="recentWatchList">
                  {pageItems(stats.pendingSubscribers, pages.pending).map(
                    (subscriber) => (
                      <div key={subscriber.id}>
                        <span>
                          <strong>{subscriber.email}</strong>
                          <small>
                            Requested{" "}
                            {new Date(subscriber.requestedAt).toLocaleString(
                              "en-CA",
                            )}
                            {subscriber.expiresAt
                              ? ` · Link ${Date.parse(subscriber.expiresAt) <= Date.parse(stats.generatedAt) ? "expired" : "expires"} ${new Date(subscriber.expiresAt).toLocaleString("en-CA")}`
                              : ""}
                          </small>
                        </span>
                        <b>
                          {subscriber.watchCount}{" "}
                          {subscriber.watchCount === 1 ? "listing" : "listings"}
                        </b>
                      </div>
                    ),
                  )}
                </div>
              ) : (
                <div className="analyticsEmpty">No pending verifications.</div>
              )}
              <Pagination
                page={pages.pending}
                total={stats.pendingSubscribers.length}
                onChange={setPage("pending")}
              />
            </section>
            <p className="analyticsUpdated">
              Watch coverage: {stats.anonymousWatchlists} anonymous watchlists
              and {stats.pendingWatches} pending watches are included.
            </p>
            <p className="analyticsUpdated">
              Data loaded {new Date(stats.generatedAt).toLocaleString("en-CA")}.
              Refresh the page to request current totals.
            </p>
          </>
        )}
      </section>
    </main>
  );
}
