# LocalPlay free-tier operating limits

LocalPlay uses Prisma Postgres for durable writes. Prisma Postgres includes unlimited database data transfer, so the previous Neon 5 GB public-transfer failure no longer applies. The Free plan instead allows 200,000 SQL operations per calendar month and 2 GB of storage. These safeguards keep normal traffic comfortably inside that operations budget.

## Safe defaults

All costly features are disabled unless explicitly enabled in both server and client configuration:

- Public visitor searches use bundled catalogs and never start enrichment.
- Public location/activity suggestions use bundled files, not PostgreSQL.
- Public program catalogs are generated at deployment and do not query PostgreSQL per page view.
- Public listing reads use the bundled snapshot. Admin-authenticated listing reads remain live.
- Program-demand and search-input analytics writes are disabled by default. Watchlists and essential user workflows remain enabled.
- Paid Google Places and Tavily discovery is disabled.
- Durable provider-result caching is disabled; bounded enrichment uses process memory instead of repeatedly loading one large database document.
- The discovery review queue is not persisted unless explicitly enabled.
- Admin demand analytics loads once per page visit and does not poll.
- Large durable documents have a five-minute warm-process read cache for authenticated/admin workflows.
- Serverless instances prefer `DATABASE_URL_POOLED` and open at most two PostgreSQL pool connections each.

## Prisma Postgres Free limits

- Database data transfer: unlimited, with no egress fee.
- Database operations: 200,000 SQL statements per calendar month.
- Storage: 2 GB per workspace.
- Pooled connections: 500 per database.
- Direct connections available to applications: 45 per database.
- Point-in-time recovery: 12 hours; daily backups are not included.

One SQL statement is one operation. `BEGIN`, `COMMIT`, and `ROLLBACK` also count, so visitor-triggered database transactions must remain disabled or bounded unless their operation budget has been measured.

## Hard provider ceilings

Code enforces these maximums even when environment variables request more:

- Google Places: 25 requests/day and 750 requests/month.
- Tavily: 25 credits/day and 750 credits/month.

- Google searches run by an administrator (`/api/admin/google-search`): off until `LOCALPLAY_GOOGLE_SEARCH_LIMIT` is set, then at most that many a month, never above 100. They may bring the day's total to 50, never use Tavily, and need none of the opt-ins below.
- Tavily searches run by an administrator (`/api/admin/tavily-search`): off until `LOCALPLAY_TAVILY_SEARCH_LIMIT` is set to a monthly total of up to 100 credits. They may bring the day's total to 50. Each search costs one credit, is counted before it is sent and is never retried.

These count only requests sent by this site. A daily quota in Google Cloud is the only limit that covers every use of the key.

The existing paused-month safeguard still applies. Raising an environment variable cannot bypass the code ceiling.

## Explicit opt-ins

Do not enable these in Vercel production during normal operation:

- `LOCALPLAY_ENRICHMENT_ENABLED=1`
- `LOCALPLAY_DURABLE_ENRICHMENT_WRITES_ENABLED=1`
- `LOCALPLAY_PAID_DISCOVERY_ENABLED=1`
- `LOCALPLAY_PUBLIC_DISCOVERY_ENABLED=1`
- `NEXT_PUBLIC_LOCALPLAY_PUBLIC_DISCOVERY_ENABLED=1`
- `LOCALPLAY_ANALYTICS_WRITES_ENABLED=1`
- `NEXT_PUBLIC_LOCALPLAY_ANALYTICS_WRITES_ENABLED=1`
- `LOCALPLAY_DURABLE_PROVIDER_CACHE_ENABLED=1`
- `LOCALPLAY_STORE_DISCOVERY_REVIEW_QUEUE=1`

Any bounded enrichment must run outside visitor traffic, record an operations baseline, enforce a one-location scope, and publish in one batch. Analytics must be normalized to bounded row-level writes before production activation.

## Catalog publication limitation

Visitor catalogs are static deployment artifacts. Organizer/admin listing changes remain durable, but they appear publicly after the next catalog synchronization and production deployment. This is intentional: it keeps anonymous traffic at zero database operations.

## Database initialization and recovery

1. Confirm the Vercel storage connection is `localplay-prisma` for production, preview, and development.
2. Pull development credentials only to a temporary ignored `.env.*` file.
3. Run `npm run migrate:durable-store`. It creates the document table and seeds available bundled snapshots without overwriting existing durable values.
4. Verify document counts, serialized sizes, and `pg_database_size` without printing credentials.
5. Run lint, TypeScript validation, tests, and the production build. Run the durability workflow suite only against a disposable database, never this one: it overwrites whole documents and then restores them.
6. Push to GitHub `main`; Vercel deploys from GitHub.
7. Verify visitor, admin, and organizer routes at phone, tablet, and desktop sizes. Verify essential writes separately.
8. Leave costly opt-ins unset until their operation budgets are measured.

## Budget targets

- Database operations from anonymous homepage and catalog traffic: zero.
- Catalog synchronization: one bounded read per catalog per publication.
- Essential mutable records only: authentication state, watchlists, subscribers, submissions, organizer codes, advertisements, and authenticated listing changes.
- Keep at least 50% of the 200,000 monthly operation allowance in reserve.
- Alert before 100,000 operations in a calendar month and investigate unexpected growth before enabling additional writes.
