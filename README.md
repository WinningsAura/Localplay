# LocalPlay

A Canada-wide discovery platform for local sports, fitness, martial arts, gymnastics, classes and recreation.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3010. Public search uses the bundled catalogs and needs no configuration. Admin sign-in, organizer login, submissions, and synchronized watchlists need the PostgreSQL connection described below.

## Database

Set `DATABASE_URL_POOLED`, `DATABASE_URL`, or `POSTGRES_URL` in `.env.local`; the first one set, in that order, is used. Then create and seed the document table:

```bash
npm run migrate:durable-store
```

Existing records are never overwritten. Runtime files that a clean checkout does not have, such as `data/watchlist-subscribers.json`, are seeded as empty.

## Data API

`/api/admin/data` lets an authorized tool view and change records in PostgreSQL, including personal data such as subscriber emails and organizer contact details. It is off until `LOCALPLAY_DATA_API_KEY` is set to a random value of at least 32 characters; send that value as `Authorization: Bearer <key>`. To revoke access, remove or replace the key and redeploy.

| Collection | Can change | Undo |
|---|---|---|
| `programs`, `listings`, `advertisements` | Add, update, delete | Yes |
| `leads` | Update status, notes, phone, email and official website, delete | Yes |
| `clicks`, `errors`, `demand` | Delete | Yes |
| `submissions` | Update details, delete unless approved | No |
| `subscribers`, `login-codes`, `searches` | Delete | No |
| `admin-account` | Update `username` | No |

Password hashes, login-code hashes, and session tokens are never returned. Collections without undo keep no copy, so deleting personal data removes it. To approve or reject a submission, send `PATCH /api/organizer-submissions` with the same key.

- `GET ?view=status` returns record counts and discovery provider usage.
- `GET ?collection=programs` lists records. Narrow it with `id`, `municipality`, or `search`, and page with `page` and `pageSize`.
- `POST { "collection": "programs", "action": "add" | "update" | "delete", "records": [...] }` previews a change to at most 100 records. Add `"apply": true` to save it. One invalid record rejects the whole request.
- `GET ?view=changes` lists the last 50 saved changes, and `POST { "action": "undo", "changeId": "...", "apply": true }` reverses one, unless its records were edited since.

Public search uses the bundled catalogs, so changes appear there only after a catalog synchronization and deployment. The admin and organizer pages show them directly.

## Tests

| Command | Needs |
|---|---|
| `npm run lint` | Nothing |
| `npm test` | Chromium, from `npx playwright install chromium` |
| `npm run test:responsive` | Chromium and a running app |
| `npm run test:product-states` | Chromium and a running app |
| `npm run test:data-api` | A running app and a disposable PostgreSQL database |
| `npm run test:durability` | A running app and a disposable PostgreSQL database |

The last four use the app at `http://127.0.0.1:3020`; set `LOCALPLAY_TEST_URL` to change that. Start it with `npm run build` and then `npm start -- -p 3020`.

**Never run `test:data-api` or `test:durability` against production or a database shared with it.** The durability test writes test records, then puts back whole documents as they were when it started, so changes made by anyone else during the run are lost. Both need a migrated database. For the durability test, the test and the app must share the same database URL, `LOCALPLAY_ADMIN_USERNAME`, and `LOCALPLAY_ADMIN_PASSWORD`. The app also needs `LOCALPLAY_AUTH_SECRET` and `LOCALPLAY_ANALYTICS_WRITES_ENABLED=1`. For the data API test, the test and the app must share `LOCALPLAY_DATA_API_KEY`.

GitHub Actions runs all of these against a temporary database for every pull request and push to `main`.

## Security configuration

Copy `.env.example` to `.env.local` and replace every example credential before deployment. Production startup intentionally rejects organizer sessions unless `LOCALPLAY_AUTH_SECRET` is at least 32 characters. Administrators sign in at `/admin/login`, which sets a signed session cookie lasting 12 hours; the admin pages and private admin APIs require it. `LOCALPLAY_ADMIN_USERNAME` and `LOCALPLAY_ADMIN_PASSWORD` create the stored admin account at the first sign-in. After that the stored account is authoritative: change the password in **Admin → Settings**, because editing these variables does not change the account. Keep both variables set.

Organizer login codes are displayed only in development. A production email provider must be connected before organizer login is enabled publicly.

## Watchlists and notifications

Visitors can save up to 100 programs in their browser without an account. Email alerts use passwordless email verification. Configure `RESEND_API_KEY`, `LOCALPLAY_EMAIL_FROM`, `LOCALPLAY_PUBLIC_URL`, and `LOCALPLAY_CRON_SECRET` to enable delivery.

Subscriber records are stored in PostgreSQL, so email alerts require a database connection. `vercel.json` schedules a daily request to `/api/watchlist/notify`, which compares every verified watchlist with the published catalogue, live organizer listings and stored discoveries, and emails one digest per subscriber when something changed. Vercel authenticates that request with an environment variable named exactly `CRON_SECRET` (at least 16 characters); until it is set the check refuses to run. The endpoint also accepts `LOCALPLAY_CRON_SECRET`. Any posted program list is ignored.

- Counts of spaces and check dates do not trigger an email. A program must be missing for about a day before it is reported as no longer listed.
- A run sends at most 70 emails to stay inside Resend's free daily allowance. The rest wait for the next run.
- `GET /api/admin/data?view=alerts` shows the last run and what the next one would send, without sending it.

## Searches with no results

When a search finds no published program, the page lists the closest places from `data/nearby-places.json` (OpenStreetMap, see `data/README.md`) and asks `/api/live-programs/<place>` to read up to six of their websites. This needs no API key or paid provider. The reader identifies itself as `LocalPlayBot`, follows `robots.txt`, reads at most four pages within nine seconds, and only visits websites from that file. What it finds is labelled as not reviewed and is not saved to the catalogue. Answers are cached for a week, or a day when nothing was found.

To refresh the places, export the same tags from Overpass and run `python3 scripts/build-nearby-places.py export.json data/nearby-places.json`.

## Verified discovery providers

Discovery is off by default. Verified organization discovery needs a PostgreSQL connection, `GOOGLE_PLACES_API_KEY`, `LOCALPLAY_PAID_DISCOVERY_ENABLED=1`, `LOCALPLAY_ENRICHMENT_ENABLED=1`, and `LOCALPLAY_DURABLE_ENRICHMENT_WRITES_ENABLED=1`; `TAVILY_API_KEY` is an optional fallback. Read [`docs/free-tier-operating-limits.md`](docs/free-tier-operating-limits.md) before enabling any of these flags in production. Google Places runs an activity-specific local organization search. LocalPlay first fetches the verified official website directly, follows same-origin program, event, registration, schedule, and pricing links, parses HTML cards and tables plus JSON-LD, and reads supported official JSON catalogs such as WooCommerce. Direct results are cached for 24 hours. Tavily runs only when the bounded direct pass does not find sufficient program evidence, and its results are cached per provider and activity for 14 days. Only programs with a matching Google organization, supported locality, a distinct title, and at least two sourced details are published. Weak or ambiguous candidates are stored in the `discovery-review-queue` document for review.

Direct extraction is bounded to 10 same-origin pages by default and has no third-party per-request fee, although normal hosting bandwidth and compute still apply. Override it with `LOCALPLAY_DIRECT_PAGE_LIMIT`. Each uncached Tavily fallback is bounded to 5 pages and conservatively reserves 3 Tavily credits before the call; at most 2 provider sites are processed per discovery request. Override those bounds downward with `LOCALPLAY_TAVILY_CRAWL_PROVIDER_LIMIT` and `LOCALPLAY_TAVILY_CRAWL_PAGE_LIMIT`. Free-tier hard stops default to 800 Google requests and 800 Tavily credits per UTC month, plus 25 requests/credits per provider per UTC day. Google website fields use the Text Search Enterprise allowance, so the lower 800-request cap deliberately stays below its 1,000 free monthly events. Override the quota limits with `LOCALPLAY_GOOGLE_MONTHLY_LIMIT`, `LOCALPLAY_TAVILY_MONTHLY_LIMIT`, `LOCALPLAY_GOOGLE_DAILY_LIMIT`, and `LOCALPLAY_TAVILY_DAILY_LIMIT`; never set them above provider allowances without an approved paid budget. Provider-backed discovery requires durable PostgreSQL storage and fails closed to the legacy path when it is unavailable.

The reusable municipality enrichment rules—including metric definitions, source priority, ActiveNet and WooCommerce fallbacks, deduplication, quarantine, and verification—are documented in [`docs/municipality-quality-enrichment.md`](docs/municipality-quality-enrichment.md).

## Automatic listing refresh

`npm run refresh:listings` is paused. It writes older, less complete versions of `data/bwg-active-programs.json` and `data/simcoe-programs.json`, so it now stops before reading or changing anything, and a unit test fails if its output is ever committed. Those files are built by `scripts/build-simcoe-programs.ts` from the readings of the "Check Simcoe programs" workflow. That workflow runs twice a day, compares the towns' public booking sites with these files, and lists the differences in one GitHub issue. The proposed files wait on the `program-updates` branch; nothing changes on the site until they are merged. A town that cannot be read, or that suddenly loses many programs or prices, keeps its current programs. Set `LOCALPLAY_ALLOW_LISTING_OVERWRITE=1` only to run the old refresh on purpose.

On the local Windows host, the `LocalPlay Listings 3AM ET` and `LocalPlay Listings 3PM ET` scheduled tasks run `scripts/run-listing-refresh.cmd`. The paused refresh ends at once and the enrichment steps after it still run. The host needs this version of the project for the pause to apply.

The same scheduled command also scans manually entered search locations and stores them in `data/location-enrichment-queue.json`. Deep enrichment is complete only after all 505 unique activity terms across the 22-category taxonomy have been searched for that location. Searches run in resumable batches; terms with no matching providers are recorded as `no-providers` and do not block completion. Transient failures are retried, ambiguous locations are flagged for admin review, and completed locations are revisited weekly. Queue status, exhaustive-search progress, program-backed organization coverage, and directory organizations still awaiting a program appear in **Admin → Watchlist analytics → Location enrichment queue**.
