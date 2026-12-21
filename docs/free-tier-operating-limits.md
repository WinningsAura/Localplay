# LocalPlay free-tier operating limits

These limits keep LocalPlay within Neon's 5 GB monthly public-transfer allowance after the suspended project resets.

## Safe defaults

All costly features are disabled unless explicitly enabled in both server and client configuration:

- Public visitor searches use bundled catalogs and never start enrichment.
- Public location/activity suggestions use bundled files, not Neon.
- Public program catalogs are generated at deployment and do not query Neon per page view.
- Public listing reads use the bundled snapshot. Admin-authenticated listing reads remain live.
- Program-demand and search-input analytics writes are disabled. Watchlists and essential user workflows remain enabled.
- Paid Google Places and Tavily discovery is disabled.
- Durable provider-result caching is disabled; bounded enrichment uses process memory instead of repeatedly loading one large Neon JSON document.
- The discovery review queue is not persisted unless explicitly enabled.
- Admin demand analytics loads once per page visit and does not poll.
- Large durable documents have a five-minute warm-process read cache for authenticated/admin workflows.

## Hard provider ceilings

Code enforces these maximums even when environment variables request more:

- Google Places: 25 requests/day and 750 requests/month.
- Tavily: 25 credits/day and 750 credits/month.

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

Any bounded enrichment must run outside visitor traffic, save an egress baseline, project serialized document reads, enforce a one-location scope, and publish in one batch.

## Catalog publication limitation

Visitor catalogs are static deployment artifacts. Organizer/admin listing changes remain durable, but they appear publicly after the next catalog synchronization and production deployment. This is intentional: immediate database-backed public rendering previously transferred several megabytes per visit.

## December 18 reset procedure

1. Confirm Neon's project Overview shows a new billing cycle and available transfer.
2. Make one bounded connection test; do not open analytics or coverage dashboards yet.
3. Run `npm run sync:neon-catalogs`. It reads only `listings` and `discovered-programs` once, validates them, saves ignored local backups, and updates bundled catalogs atomically.
4. Review the reported record counts and byte totals against the pre-suspension baseline.
5. Run lint, TypeScript validation, tests, and the production build.
6. Deploy to the existing Vercel project. The deployment resets the in-memory quota circuit breaker.
7. Verify visitor, admin, and organizer entry routes at phone, tablet, and desktop sizes. Verify essential writes separately.
8. Leave every costly opt-in unset. Do not run exhaustive enrichment against Neon.

## Budget targets

- Neon transfer from anonymous homepage and search traffic: zero for catalog data.
- Database-backed public endpoints: none by default.
- Catalog synchronization: one bounded read per catalog per publication.
- Essential mutable records only: watchlists, subscribers, submissions, organizer codes, advertisements, and authenticated listing changes.
- Keep at least 50% of the monthly Neon transfer allowance in reserve.
