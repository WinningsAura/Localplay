# LocalPlay UX transformation

## Scope

This transformation covers the visitor, organizer, and admin modules while preserving public URLs, API payload contracts, authentication/security behavior, bundled public catalogs, and free-tier safeguards. Visitor-triggered paid enrichment remains disabled unless explicitly authorized.

## Implemented

### Shared foundations

- Added a keyboard skip link and focusable `#main-content` target.
- Added semantic design tokens, stronger contrast, global focus treatment, reduced-motion behavior, and serif-display/sans-UI typography.
- Added a shared responsive `SiteHeader` to the homepage, watchlist, organizer landing, submission, organizer login, and privacy routes.
- Added saved-program count synchronization through `localplay:watchlist-updated` events.

### Visitor module

- Replaced automatic hero rotation with manual audience tabs and arrow-key navigation.
- Removed the decorative two-huts/two-people scene and preserved the requested laptop headline treatment.
- Added explicit location opt-in and retained URL search values.
- Kept public discovery on bundled data and existing no-paid-enrichment defaults.
- Replaced full-catalog homepage serialization with compact catalog aggregates.
- Added `/api/program-catalog` server filtering, compact DTOs, one-hour edge caching, 50-item pages, facets, and progressive “show more” loading.
- Reduced comparison from ten programs to four to lower decision load.
- Improved watchlist empty-state prerequisites and live saved-count updates.
- Corrected activity-card icons and retained umbrella activity matching.
- Contained decorative hero art to prevent desktop horizontal overflow while keeping autocomplete visible.

### Organizer module

- Replaced the monolithic submission page with a three-step flow: contact and organization, program details, and location/review.
- Supports manual program entry and reviewed website import without automatic publication.
- Added per-step validation, Canadian postal-code handling, draft persistence, accessible progress, and a review step.
- Added focused organizer entry paths for new submissions and existing-listing management.
- Existing authentication, moderation, API payload, and review behavior remain intact.

### Admin module

- Added an action-oriented `/admin` workspace with priority review queues and direct paths into growth and data-quality work.
- Reorganized global admin navigation into Review, Growth, Data quality, and System.
- Added descriptive destinations, current-page state, mobile drawer behavior, Escape-to-close, focus return, body-scroll locking, and overflow containment.
- Strengthened the advertising page heading hierarchy while preserving the shared campaign manager.
- Existing protected routes and operational workflows remain unchanged.

## Performance architecture

Before the transformation, the sampled mobile homepage loaded in roughly 2.7 seconds and the server component serialized the complete public program catalog into the page.

After the catalog split:

- The homepage renders catalog aggregates only.
- No `/api/program-catalog` request occurs until a user starts a program search or browse action.
- A local production-build sample reached DOMContentLoaded in about 693 ms at 390 px.
- Search results are filtered server-side and returned in compact, cacheable 50-item pages.
- Secondary activity, organizer, location, cost, day, and session filters preserve full-result semantics through the API rather than filtering only the first client page.

These local timings are directional, not production field data.

## Verification completed

- `npm run lint` — passed.
- `npx tsc --noEmit` — passed.
- `npx tsx --test src/app/list-your-program/submission-validation.test.ts` — 4/4 passed.
- `npm run build` — passed; 52 static/dynamic routes generated.
- `npm run test:responsive` — passed at 390, 768, and 1440 px for visitor home, admin login, organizer login, search persistence, location consent, broken images, console errors, and horizontal overflow.
- After-state screenshots captured under `docs/ux-transformation/after` for public, organizer, login, and the authenticated admin dashboard at 390, 768, 1024, and 1440 px.
- The authenticated admin dashboard and drawer passed overflow, open, Escape-close, and focus-return checks at all four widths using a short-lived locally signed test session.

## Known verification constraint

Durable storage quota is currently unavailable, so the application correctly enters read-only mode for workflows that require durable writes. Admin login through the normal credential flow and write operations cannot be proven end-to-end locally until durable storage is available. This does not affect the completed static, responsive, type, build, or authenticated-shell verification.

## Release gate

No production deployment is included in this local transformation. Before release:

1. Re-run authenticated admin visual and workflow checks with durable storage available.
2. Verify organizer email-code login and submission persistence in a writable environment.
3. Re-run responsive smoke tests and capture production-candidate screenshots.
4. Compare production payload and Core Web Vitals.
5. Obtain explicit deployment approval, then deploy and verify the canonical Vercel URL.
