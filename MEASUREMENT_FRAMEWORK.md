# LocalPlay Measurement Framework

**Status:** Proposed implementation plan, grounded in the repository as of 2026-12-16.  
**Scope:** Product discovery, watchlists, organizer conversion, reliability, and data quality. This document does not authorize deployment, third-party analytics, or new collection.

## 1. Measurement principles

1. **Measure successful discovery, not attention.** Optimize for people finding a credible next step, not page views or time on site.
2. **Collect the minimum needed.** Prefer counters and coarse dimensions over raw event logs, exact coordinates, free text, or cross-site identifiers.
3. **First-party and purpose-limited.** Do not add advertising IDs, fingerprinting, third-party pixels, or monitoring after a visitor leaves LocalPlay.
4. **Consent and user choice remain product requirements.** Browser geolocation stays opt-in; email alerts require explicit consent and verification.
5. **Fail closed for writes.** Analytics must not silently fall back to ephemeral files in production. If durable storage is unavailable, the product remains usable and measurement writes stop.
6. **Document denominators and quality.** Every dashboard must show its time range, eligibility rules, write availability, and known gaps.

## 2. North Star: Weekly Successful Discovery Sessions (WSDS)

### Definition

A **Successful Discovery Session** is an eligible first-party visitor session in which a person:

1. starts a discovery action (submits a search, browses a category/program catalogue, or follows a deep link to a program), **and**
2. reaches at least one meaningful outcome during the same session:
   - opens a program detail/source link;
   - selects a registration/source call to action;
   - adds a program to the watchlist; or
   - opens a comparison containing at least two programs.

**WSDS** is the count of distinct Successful Discovery Sessions whose first qualifying discovery action occurs during the ISO week, reported in the product's operating time zone and also stored in UTC.

### Privacy-conscious session rule

Use a short-lived, first-party, random session token with no embedded data. Rotate after 30 minutes of inactivity and cap at 24 hours. Hash the token with a rotating server secret before storage; never store the raw token, IP address, user agent, exact coordinates, email, or organizer-account identity in discovery events. Do not join this token to advertising or external datasets.

The existing one-year HTTP-only `localplay_analytics` cookie in `src/app/api/program-interest/route.ts` supports program-demand aggregation but is **not** an acceptable WSDS session boundary. Keep historical demand reporting separate while migrating to the short-lived session design.

### Formula

- **Numerator:** distinct eligible session hashes with at least one discovery-start event and at least one qualifying outcome.
- **Denominator for success rate:** distinct eligible session hashes with at least one discovery-start event.
- **Discovery success rate:** Successful Discovery Sessions / Discovery Sessions.
- Deduplicate retries with a client-generated event ID; count a session only once per week.
- Exclude admin/organizer routes, automated health checks, known test traffic, malformed events, and events recorded while storage/write health is unknown.

### Why this is the North Star

It aligns with LocalPlay's visitor promise: find, compare, save, and continue to an organizer. It does not require LocalPlay to observe registration completion on another site, and it avoids rewarding empty searches, repeated refreshes, or passive page views.

### Guardrails

Report WSDS alongside:

- search zero-result rate and catalogue request failure rate;
- source/registration click-through rate per result impression;
- watchlist-add rate and comparison-open rate;
- result freshness and verified-source coverage;
- client-error sessions per 1,000 discovery sessions;
- p50/p75/p95 time from discovery start to first rendered result and to first success;
- email verification and unsubscribe rates;
- organizer submission success/failure rate;
- durable-write health and dropped-event estimate.

Never optimize WSDS by weakening source-quality checks, auto-enabling geolocation, obscuring outbound destinations, or making watchlist consent ambiguous.

## 3. Event taxonomy

Event names use `area.object.action`. Event payloads must be schema-versioned, allow-listed, size-limited, same-origin, and idempotent.

### Common envelope (proposed)

| Field | Requirement | Notes |
|---|---|---|
| `event_id` | Required | Random UUID generated once per user action; unique index server-side. |
| `event_name` | Required | Allow-listed taxonomy value. |
| `schema_version` | Required | Integer; reject unsupported versions. |
| `occurred_at` | Required | Server timestamp is authoritative; optional client timestamp only for latency diagnostics. |
| `session_hash` | Discovery events only | Short-lived pseudonymous session; never raw cookie. |
| `page_family` | Required | Coarse allow-list: home, results, watchlist, organizer_submission, organizer_portal, admin. |
| `program_id` | When applicable | Internal stable ID; no program title needed in event stream. |
| `result_count_bucket` | Search completion | 0, 1, 2-5, 6-20, 21-50, 51+. |
| `location_scope` | Optional | Province/municipality ID or coarse source; never exact coordinates or full address. |
| `status/reason_code` | Failures | Enumerated value; do not send raw exception text to product analytics. |

### Visitor discovery

| Event | Trigger | WSDS role | Minimal properties |
|---|---|---|---|
| `discovery.search_submitted` | Search form submit | Start | activity taxonomy ID, coarse location source (manual/browser/unavailable), province/municipality ID if resolved, age/program-type buckets if present. |
| `discovery.browse_started` | Category, aggregate, or browse link opens results | Start | browse type and category ID. |
| `discovery.deep_link_opened` | Direct program link resolves in LocalPlay | Start | program ID. |
| `discovery.results_loaded` | First result set succeeds | Diagnostic | result-count bucket, latency bucket, nearby fallback, page number. |
| `discovery.results_failed` | Catalogue/geocode/listing request blocks results | Guardrail | endpoint family and enumerated reason. |
| `discovery.zero_results_shown` | Completed eligible search has no results | Guardrail | coarse query dimensions; no free text. |
| `discovery.filter_changed` | Result filter applied/cleared | Funnel | filter type only and resulting count bucket. |
| `discovery.more_results_loaded` | Server page or client batch added | Funnel | page number and count bucket. |
| `discovery.comparison_opened` | Comparison opens with 2-4 programs | Success | program count; optional hashed sorted program IDs for dedupe, not raw names. |
| `discovery.program_opened` | Program title/source detail clicked | Success | program ID, placement. |
| `discovery.registration_clicked` | Registration/source CTA clicked | Success | program ID, placement. |
| `discovery.watchlist_added` | Program saved successfully in browser | Success | program ID; storage result. |
| `discovery.watchlist_removed` | Program removed | Diagnostic | program ID and surface. |

### Watchlist and notifications

| Event | Trigger | Minimal properties |
|---|---|---|
| `watchlist.viewed` | Watchlist resolves | item-count bucket, verified-sync state. |
| `watchlist.sync_succeeded/failed` | Verified server sync | reason code only. |
| `watchlist.verification_requested` | Consent-valid request accepted | item-count bucket; do not place email in analytics. |
| `watchlist.verified` | Token verified | item-count bucket. |
| `watchlist.unsubscribed` | Server subscription removed | none beyond event envelope. |

### Organizer and admin workflows

| Event | Trigger | Minimal properties |
|---|---|---|
| `organizer.submission_started` | First form interaction | submission method. |
| `organizer.submission_step_completed` | Valid step advances | step number and method. |
| `organizer.submission_failed/succeeded` | API result | method, step, enumerated reason. |
| `organizer.login_code_requested/verified/failed` | Auth flow result | reason code; never email/code. |
| `organizer.listing_created/updated/deleted` | Successful write | listing ID and operation. |
| `admin.queue_opened` | Admin opens an operational queue | queue category; no visitor identifiers. |

### Reliability and data quality

| Event/metric | Trigger | Minimal properties |
|---|---|---|
| `client.request_failed` | User-visible first-party request failure | component, endpoint family, page family, reason code. |
| `storage.analytics_write_rejected` | Gate closed or durable store unavailable | gate reason, event family, count. |
| `catalog.refresh_completed` | Scheduled refresh ends | added/changed/removed/unchanged counts, duration, status. |
| `coverage.enrichment_completed` | Enrichment batch ends | municipality ID, completed/total terms, program/provider counts, status. |

## 4. Metric dictionary

| Metric | Definition | Cadence / cuts |
|---|---|---|
| WSDS | Distinct weekly sessions satisfying the North Star definition. | Weekly; device class, province, entry type, new/returning only when privacy threshold is met. |
| Discovery sessions | Distinct sessions with a discovery-start event. | Daily/weekly. |
| Discovery success rate | WSDS-equivalent successful sessions / discovery sessions in the same period. | Weekly, with 7-day trailing comparison. |
| Time to first result | Server/client elapsed time from start to first successful results render. | p50/p75/p95 by endpoint family. |
| Time to success | Elapsed time from first start to first qualifying success. | p50/p75/p95; cap at session end. |
| Zero-result rate | Completed discovery sessions showing zero programs and zero applicable listings / completed discovery sessions. | Query category, coarse geography. |
| Result failure rate | Sessions with a blocking catalogue/listing/geocode failure / discovery sessions. | Endpoint and reason code. |
| Program open rate | Sessions with program_opened / sessions with at least one result loaded. | Placement and result-count bucket. |
| Registration intent rate | Sessions with registration_clicked / sessions with at least one result loaded. | Program/category/geography only above threshold. |
| Watchlist-add rate | Sessions with watchlist_added / sessions with at least one result loaded. | Browser-storage success/failure. |
| Comparison rate | Sessions with comparison_opened / sessions with at least two results. | Result-count bucket. |
| Watchlist verification rate | Verified requests / accepted verification requests within 24 hours. | Weekly cohort. |
| Submission completion rate | Successful organizer submissions / submission starts. | Method and step drop-off. |
| Client-error session rate | Discovery sessions with a user-visible client request failure / discovery sessions × 1,000. | Component and endpoint family. |
| Freshness coverage | Published programs with a valid last-checked date within policy / published programs. | Category/geography. |
| Verified-source coverage | Published programs satisfying source-quality gate / published programs. | Category/geography. |
| Analytics write health | Accepted, deduplicated, rejected, and failed event counts; last successful write. | Near-real-time operational view. |

### Segment privacy thresholds

Do not display a segment with fewer than 20 discovery sessions in a week. Combine it into “Other” or widen the period. Do not expose session-level timelines in admin. Exact email, exact location, free-text search, and raw URL query strings are not analytics dimensions.

## 5. Current instrumentation inventory

### Implemented today

| Capability | Repository evidence | Current behavior / limitation |
|---|---|---|
| Search-input capture | `src/components/DiscoveryExperience.tsx`, `src/app/api/search-analytics/route.ts`, `src/lib/searchAnalyticsStore.ts` | Records activity, entered/resolved location, province, age, user-location label and source only when client and server analytics flags are enabled. Stores up to 100,000 rows. Current location fields can be more precise than needed for product analytics. |
| Program-demand aggregates | `src/components/ProgramComparison.tsx`, `src/app/api/program-interest/route.ts`, `src/lib/programInterestStore.ts` | Aggregates search appearances, detail clicks, watchlist adds and registration clicks by program. Uses event IDs for dedupe and a one-year anonymous cookie. The component posts displayed programs on mount and action events when enabled. |
| Aggregate outbound clicks | `src/lib/outboundClicks.ts`, `src/app/api/outbound-click/route.ts`, `src/lib/outboundClickStore.ts` | First-party aggregate keyed by kind/source/destination, with count and first/last click timestamps. No visitor identifier is sent. Program/listing/watchlist links call it; audit remaining direct links before treating coverage as complete. |
| Watchlist state and subscriptions | `src/components/WatchlistManager.tsx`, `src/app/api/watchlist/*`, `src/lib/watchlistStore.ts` | Browser-local watchlists, optional verified email sync, consent and unsubscribe. Subscriber records are operational personal data, not general product analytics. |
| Client error aggregation | `src/components/PublicListings.tsx`, `src/app/api/client-errors/route.ts`, `src/lib/clientErrorStore.ts`, `src/app/admin/errors/page.tsx` | Aggregates component/source/message/path and occurrence windows; current public coverage is narrow and raw messages may be high-cardinality. |
| Admin demand reporting | `src/app/admin/watchlists/page.tsx` and admin APIs | Shows watches, search appearances, input searches, per-program demand, verification and enrichment queues. It is operationally useful but not a session funnel or North Star dashboard. |
| Organizer demand reporting | `src/app/organizer/dashboard/page.tsx` | Presents appearances, detail clicks, watches and registration clicks to authenticated organizers. |
| Durable document store | `src/lib/durableStore.ts` | PostgreSQL document records, transactions/advisory locks, quota detection and bundled read fallback. Writes throw when not configured or quota is unavailable. |
| Write gates | `src/lib/operatingLimits.ts` and `NEXT_PUBLIC_LOCALPLAY_ANALYTICS_WRITES_ENABLED` checks | Server and client flags disable search/program-interest writes. Outbound-click and client-error endpoints do not use the same analytics gate, though durable writes still fail if storage is unavailable. |
| Privacy disclosure | `src/app/privacy/page.tsx` | Describes aggregate outbound clicks, browser watchlists and an anonymous first-party demand identifier; must be revised before session instrumentation changes. |
| Test/UX evidence | `tests/responsiveSmoke.mjs` and `UX_TRANSFORMATION.md` | Responsive smoke covers key routes, overflow, broken images, console errors, search persistence and explicit location opt-in. Local timings are directional, not field telemetry. |

### Not currently measurable with confidence

- WSDS and discovery success rate (no short-lived session envelope or complete start/success taxonomy).
- First-time versus returning visitor funnels without extending tracking; avoid long-lived identity solely for this cut.
- Search latency, filter usage, comparison opens, zero-result sessions, step-level organizer abandonment.
- Registration completion on organizer sites; LocalPlay can measure intent clicks only unless an explicit, privacy-reviewed partner callback is introduced.
- Complete error-session rate because only selected failures report to the client-error endpoint.

## 6. Retention, access, and privacy constraints

### Proposed retention schedule

| Data class | Retention | Constraint |
|---|---|---|
| Raw discovery events with session hash | 30 days | Automatically delete; used for dedupe, QA and aggregate recomputation only. |
| Daily/weekly aggregate product metrics | 25 months | No session hash, email, exact location or free text. |
| Aggregate outbound-click counters | 25 months rolling | Keep destination/source dimensions only while listings/campaigns are active; archive or delete older rows. |
| Aggregated client-error signatures | 90 days after last seen | Store enumerated/sanitized reason; redact tokens, query strings, emails and submitted values. |
| Search input analytics | 30 days raw, then coarse aggregates | Replace free-text and exact labels with taxonomy/coarse geography before aggregation. |
| Anonymous demand cookie/state | Migrate away from one-year ID for WSDS; review separately | Do not use to create cross-week behavioural profiles. |
| Verified watchlist subscriber records | While subscribed, then delete within 30 days | Operational consent record may be retained only as legally required; separate it from analytics. |
| Pending verification tokens/records | Delete or minimize after expiry plus 7 days | Tokens remain hashed; do not expose pending emails in broad analytics views. |
| Organizer/admin auth and submissions | Per approved operational/legal schedule | Access-controlled and excluded from visitor analytics joins. |

Access is least-privilege: product aggregates for product owners; operational personal data only for authorized support/admin users; database access logged. Provide deletion/export procedures for account/subscriber data. Backups must honour the same classification and have a documented expiry. Conduct a privacy/security review before collecting any new identifier or location field.

## 7. Durable-storage gating

Measurement writes may be enabled only when all gates pass:

1. `DATABASE_URL` or `POSTGRES_URL` points to approved persistent PostgreSQL.
2. Migration/schema version is current, including event-ID uniqueness, indexes and retention jobs.
3. A write/read/delete canary passes and quota/network health is green.
4. Both server flag `LOCALPLAY_ANALYTICS_WRITES_ENABLED=1` and client flag `NEXT_PUBLIC_LOCALPLAY_ANALYTICS_WRITES_ENABLED=1` are intentionally configured for the same release.
5. Privacy notice, data inventory, access controls and retention automation are approved.
6. Test/synthetic traffic is labeled or excluded.
7. Dashboard shows last successful write, accepted/rejected/deduplicated counts and storage mode.

If any gate fails: return an accepted-but-not-recorded response where appropriate, do not retry aggressively in the browser, do not write to ephemeral production files, preserve the core visitor action, and raise an operational alert. Outbound-click and client-error writes should be brought under an explicit documented gate rather than relying only on storage exceptions.

## 8. Phased implementation

### Phase 0 — Definitions and risk controls (release-blocking before new collection)

- Approve this dictionary, WSDS eligibility rules, bot/test exclusions and privacy thresholds.
- Inventory every current call site and reconcile the server/client flag mismatch.
- Decide whether existing raw search location labels can be removed or coarsened.
- Add data owner, retention owner and incident owner for each class.
- Update the privacy notice draft; no deployment in this phase.

### Phase 1 — Storage and health foundation

- Add an append-only, schema-versioned event table plus aggregate tables; do not store the full event stream in one JSON document.
- Enforce unique `event_id`, allow-listed properties, payload limits and transactional daily rollups.
- Implement automatic 30-day raw deletion and operational write-health metrics.
- Add contract tests for disabled gates, unavailable/quota-exhausted storage, idempotency, malformed payloads and redaction.

**Exit gate:** storage canary, retention deletion test, privacy review and rollback test pass in a non-production persistent environment.

### Phase 2 — Core discovery funnel

- Instrument search/browse starts, results loaded/failed/zero, program opens, registration clicks, watchlist adds and comparison opens.
- Introduce the short-lived session token and keep it isolated from subscriber/account identifiers.
- Build WSDS, success rate, time-to-result and guardrail dashboards with denominator and data-health annotations.
- Run an A/A validation: compare client successes with server accepted/deduplicated totals and manually inspect sampled aggregate paths without viewing personal data.

**Exit gate:** event loss and duplicate rates are within an agreed tolerance; all success paths and failure states are covered by automated tests.

### Phase 3 — Watchlist and organizer funnels

- Add verification, sync and unsubscribe outcomes without email in events.
- Add organizer submission step and outcome events; login events use reason codes only.
- Give organizers only aggregated, thresholded program demand.

**Exit gate:** consent wording, access control, small-cell suppression and end-to-end writable-environment tests pass.

### Phase 4 — Optimization and governance

- Establish weekly metric review with decision logs, anomaly alerts and quarterly taxonomy/retention audits.
- Evaluate new/returning cuts only if a privacy-preserving method is approved; WSDS does not depend on it.
- Add experimentation only after assignment, exposure, stopping rules and deletion are documented.
- Never infer registrations from time on page or outbound browsing.

## 9. Release checklist

- [ ] Durable PostgreSQL write/read/delete canary passes; quota is available.
- [ ] Event schemas, flags, retention jobs and dashboards are versioned and tested.
- [ ] Privacy notice matches actual collection and cookie lifetime.
- [ ] No exact coordinates, email, auth code, IP address, user agent or raw query string enters product analytics.
- [ ] Same-origin, rate limits, payload limits, dedupe and bot/test exclusions are verified.
- [ ] Core flow still succeeds when analytics is blocked or unavailable.
- [ ] WSDS can be recomputed from approved inputs and reconciles with aggregate outputs.
- [ ] Product, privacy/security and data owners sign off.
- [ ] Deployment requires separate explicit approval.
