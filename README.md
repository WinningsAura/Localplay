# LocalPlay

A Canada-wide discovery platform for local sports, fitness, martial arts, gymnastics, classes and recreation.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Security configuration

Copy `.env.example` to `.env.local` and replace every example credential before deployment. Production startup intentionally rejects organizer sessions unless `LOCALPLAY_AUTH_SECRET` is at least 32 characters. The admin page and private admin APIs use HTTP Basic authentication configured by `LOCALPLAY_ADMIN_USERNAME` and `LOCALPLAY_ADMIN_PASSWORD`.

Organizer login codes are displayed only in development. A production email provider must be connected before organizer login is enabled publicly.

## Watchlists and notifications

Visitors can save up to 100 programs in their browser without an account. Email alerts use passwordless email verification. Configure `RESEND_API_KEY`, `LOCALPLAY_EMAIL_FROM`, `LOCALPLAY_PUBLIC_URL`, and `LOCALPLAY_CRON_SECRET` to enable delivery.

Subscriber records default to `data/watchlist-subscribers.json`. Set `LOCALPLAY_WATCHLIST_FILE` to persistent, backed-up storage in production; an ephemeral serverless filesystem will lose subscriptions. After refreshing the catalogue, POST the complete current `WatchedProgram[]` as `{ "programs": [...], "catalogComplete": true }` to `/api/watchlist/notify` using `Authorization: Bearer <LOCALPLAY_CRON_SECRET>`. The endpoint sends a digest only when stored listing details materially changed. Omit `catalogComplete` for a partial update so absent records are not treated as removed.

## Verified discovery providers

Set `GOOGLE_PLACES_API_KEY` to enable verified organization discovery; `TAVILY_API_KEY` is an optional fallback. Google Places runs an activity-specific local organization search. LocalPlay first fetches the verified official website directly, follows same-origin program, event, registration, schedule, and pricing links, parses HTML cards and tables plus JSON-LD, and reads supported official JSON catalogs such as WooCommerce. Direct results are cached for 24 hours. Tavily runs only when the bounded direct pass does not find sufficient program evidence, and its results are cached per provider and activity for 14 days. Only programs with a matching Google organization, supported locality, a distinct title, and at least two sourced details are published. Weak or ambiguous candidates are stored in the `discovery-review-queue` document for review.

Direct extraction is bounded to 10 same-origin pages by default and has no third-party per-request fee, although normal hosting bandwidth and compute still apply. Override it with `LOCALPLAY_DIRECT_PAGE_LIMIT`. Each uncached Tavily fallback is bounded to 5 pages and conservatively reserves 3 Tavily credits before the call; at most 2 provider sites are processed per discovery request. Override those bounds downward with `LOCALPLAY_TAVILY_CRAWL_PROVIDER_LIMIT` and `LOCALPLAY_TAVILY_CRAWL_PAGE_LIMIT`. Free-tier hard stops default to 800 Google requests and 800 Tavily credits per UTC month, plus 25 requests/credits per provider per UTC day. Google website fields use the Text Search Enterprise allowance, so the lower 800-request cap deliberately stays below its 1,000 free monthly events. Override the quota limits with `LOCALPLAY_GOOGLE_MONTHLY_LIMIT`, `LOCALPLAY_TAVILY_MONTHLY_LIMIT`, `LOCALPLAY_GOOGLE_DAILY_LIMIT`, and `LOCALPLAY_TAVILY_DAILY_LIMIT`; never set them above provider allowances without an approved paid budget. Provider-backed discovery requires durable PostgreSQL storage and fails closed to the legacy path when it is unavailable.

The reusable municipality enrichment rules—including metric definitions, source priority, ActiveNet and WooCommerce fallbacks, deduplication, quarantine, and verification—are documented in [`docs/municipality-quality-enrichment.md`](docs/municipality-quality-enrichment.md).

## Automatic listing refresh

Run `npm run refresh:listings` to fully load and refresh the BWG ActiveNet catalogue, validate every distinct official source URL, and notify verified watchlist subscribers about detected changes. The command writes its latest health report to `data/listing-refresh-status.json`, including counts and details for added, materially changed, unchanged, and removed listings. Verification-date-only changes are excluded from the changed count. The refresh refuses to replace the catalogue if fewer than 100 grouped ActiveNet activities are found.

On the local Windows host, the `LocalPlay Listings 3AM ET` and `LocalPlay Listings 3PM ET` scheduled tasks run `scripts/run-listing-refresh.cmd`. Windows Task Scheduler uses the host time zone, which must remain set to Eastern Time. Production hosting requires an equivalent durable scheduler and persistent writable storage.

The same scheduled command also scans manually entered search locations and stores them in `data/location-enrichment-queue.json`. Deep enrichment is complete only after all 505 unique activity terms across the 22-category taxonomy have been searched for that location. Searches run in resumable batches; terms with no matching providers are recorded as `no-providers` and do not block completion. Transient failures are retried, ambiguous locations are flagged for admin review, and completed locations are revisited weekly. Queue status, exhaustive-search progress, program-backed organization coverage, and directory organizations still awaiting a program appear in **Admin → Watchlist analytics → Location enrichment queue**.
