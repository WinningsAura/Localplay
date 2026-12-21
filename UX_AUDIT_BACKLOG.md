# LocalPlay UX Audit Backlog

**Audit date:** 2026-12-16  
**Basis:** Current source, existing tests, and UX_TRANSFORMATION.md. No production deployment or live-user research was performed.  
**Scope:** Visitor discovery/watchlists, organizer submission/portal, and admin operations.

## 1. How to use this backlog

**Severity**

- **S0 — Blocker:** security, privacy, data loss, inaccessible critical path, or widespread task failure.
- **S1 — Critical:** major audience cannot complete a core task or receives materially misleading feedback.
- **S2 — Major:** meaningful friction, weak recovery, or incomplete state coverage in a common task.
- **S3 — Moderate:** refinement, clarity, efficiency, or polish opportunity.
- **S4 — Minor:** low-risk enhancement.

**Effort:** XS (hours), S (1-2 days), M (3-5 days), L (1-2 weeks), XL (multi-sprint).  
**Status:** Done in source, Ready, Needs design, Needs research, Blocked, or Release gate.  
**Owner/category:** suggested accountable discipline and workstream, not a staffing assignment.

## 2. Executive audit summary

The current source shows a substantial accessibility and responsive pass: shared navigation, skip link/focus target, manual hero tabs, explicit location opt-in, server-filtered paginated catalogue, a four-item comparison limit, browser watchlists, a three-step organizer form with validation/draft persistence, and reorganized admin navigation. Existing verification reports lint, TypeScript, build, responsive smoke, submission-validation tests, and authenticated admin shell checks as passing.

The highest remaining risks are not cosmetic:

1. durable-write workflows are not proven end to end in a writable environment;
2. watchlist initial loading can visually present an empty state before hydration/API reconciliation and one catalogue response assumption appears inconsistent with the paginated catalogue contract;
3. catalogue/listing/geocode failures have uneven retry and error treatment;
4. organizer portal writes need defensive error handling and clearer live/pending-publication semantics;
5. measurement cannot yet connect discovery starts to outcomes without privacy-reviewed session instrumentation;
6. automated coverage remains narrow relative to the number of visitor, organizer, admin, empty, failure, and recovery states.

## 3. Consolidated prioritized backlog

| ID | Severity | Finding / evidence | User impact | Recommendation / acceptance criteria | Effort | Status | Owner / category |
|---|---|---|---|---|---|---|---|
| UX-001 | S0 | Durable quota is unavailable in the documented local environment; UX_TRANSFORMATION.md says normal admin login, organizer email-code login, submission persistence, and writes are not proven end to end. | Release could expose read-only failures, lost work, or misleading success states in core organizer/admin tasks. | In a persistent writable staging environment, verify login code delivery/verification, create/update/delete, submission review persistence, watchlist verification/sync/unsubscribe, analytics gates, and read-only recovery. Capture evidence and rollback result. | M | Release gate | Platform + QA / durability |
| UX-002 | S1 | WatchlistManager starts with items = [] and has no loading state; the initial render can show “Your watchlist is empty” before local/server reconciliation. | Returning users may think saved programs disappeared; screen-reader users can receive the wrong state first. | Add explicit loading/skeleton state until local data is read and reconciliation settles; never render empty until known. Announce final count once. | S | Ready | Visitor UX / state management |
| UX-003 | S1 | WatchlistManager treats /api/program-catalog as a flat WatchedProgram array, while DiscoveryExperience models the endpoint as a paginated object with items/total/facets. | Reconciliation may fail or discard current catalogue updates, falling back silently to local data. | Align with the API contract, request all needed saved IDs or add a dedicated reconciliation endpoint; test current, removed, and changed programs. | M | Ready | Web platform / API contract |
| UX-004 | S1 | Organizer dashboard save/create/delete functions do not wrap fetch/network/JSON failures in try/finally; busy state can remain stuck and feedback may never update. | Existing organizers can be stranded mid-edit, unsure whether a write succeeded. | Handle non-response, timeout, malformed response and 401/403/503 consistently; always clear busy; preserve draft; focus an alert with retry. Add mutation tests. | M | Ready | Organizer UX / resilience |
| UX-005 | S1 | Organizer create success says “Your new listing is now live,” while the public submission flow promises review before publication. These are different routes but the distinction is easy to misunderstand. | Organizers may believe content bypasses review or may not know which workflow to use. | Define publication policy by role; label approved-organizer direct publication versus public review explicitly. If all changes require moderation, correct API/UI behavior and status model. | M | Needs product decision | Product + Trust / content lifecycle |
| UX-006 | S1 | Program catalogue failure sets catalogError, but recovery depends on surrounding render logic and load-more shares the same flag; listings failures use a separate path. | Visitors may see no results without knowing whether there are truly none, and retry can be unclear. | Separate initial-load, pagination, geocode, listings and enrichment failures. Keep existing results on pagination failure. Provide contextual retry and preserve filters/search point. | M | Ready | Visitor UX / error recovery |
| UX-007 | S1 | Current instrumentation records raw/resolved location labels and uses a one-year anonymous analytics cookie; privacy page is brief and does not define retention. | Users lack a clear retention/purpose picture; future session analytics could expand collection without a deliberate boundary. | Complete privacy/data review before new measurement. Coarsen location analytics, define retention/deletion, use short-lived WSDS session design, and update notice before enabling. | M | Release gate | Privacy + Data / governance |
| UX-008 | S2 | VisitorSearchForm suggestion requests swallow errors and show no loading/unavailable state. | First-time users may interpret network failure as “no suggestions”; keyboard users receive no status. | Add delayed loading status, “suggestions unavailable—keep typing and submit” fallback, result count announcement, and retry only on new input. | S | Ready | Visitor UX / autocomplete |
| UX-009 | S2 | Search input accepts free text with no visible age/program-type controls despite homepage copy claiming search by age, schedule, or price; these are only result filters or URL inputs. | First-time visitors can form an inaccurate mental model and may not discover refinements. | Match promise to actual entry flow or add progressive optional fields/chips. Test whether filters are discoverable after first results. | M | Needs design/research | Product design / information architecture |
| UX-010 | S2 | Geolocation denial is treated as denied for unsupported, denied, timeout, and other errors. | Recovery guidance is generic and may be wrong; users cannot distinguish browser support, timeout, or blocked permission. | Map coarse error causes to actionable copy without storing precise error data; always keep manual location prominent. | S | Ready | Visitor UX / permissions |
| UX-011 | S2 | Search analytics waits for locationStatus = ready when location is entered; an invalid/failed location may never be counted as a failed search requirement. | Product teams undercount failed location searches and optimize from a success-biased dataset. | Measure privacy-safe submitted and resolved/failed outcomes separately; do not store raw address/coordinates. | M | Blocked by measurement design | Data + Visitor UX / measurement |
| UX-012 | S2 | ProgramComparison has two pagination layers: server “show more” and a client “Show 20 more programs.” | Power users may face nested progress, shifting totals, and unclear end state. | Choose one progressive-loading model; preserve position, announce added count, and show “all N shown.” Test deep browsing and back navigation. | M | Needs design | Visitor UX / result navigation |
| UX-013 | S2 | Comparison selection is index-based and resets/remaps when program arrays change. | Filtering, loading more, or refreshed results can alter selection identity; users may compare unintended programs. | Track by stable program ID, remove unavailable selections explicitly, preserve selection across page loads where safe, and announce changes. | S | Ready | Visitor UX / comparison |
| UX-014 | S2 | Compare bar appears only after selection and can become a persistent overlay; source confirms focus management for opening/closing but not overlap at all viewport/zoom combinations. | Mobile/zoom users may have content or controls obscured. | Add 200%/400% zoom and small-height viewport checks; reserve layout space or use non-obscuring sticky behavior. | S | Needs QA | Accessibility / responsive |
| UX-015 | S2 | Watchlist local save can succeed while unverified PUT returns 401 silently from ProgramComparison; users only see “Saved to this device,” which is correct but server work is wasted. | Repeated avoidable requests and difficult-to-debug noise; users may misunderstand synchronization across devices. | Only attempt server sync when a verified session is known, or treat 401 as an expected no-op. Explain device-only versus verified sync consistently. | S | Ready | Visitor UX / watchlist |
| UX-016 | S2 | Watchlist initial Promise.all makes server session and full catalogue mutually blocking; one failure falls back to local without a visible degraded-sync state. | Returning/verified users may unknowingly see stale details or miss server items. | Load local immediately, fetch session and saved-program updates independently, merge deterministically, and show non-blocking sync status/retry. | M | Ready | Visitor UX / offline resilience |
| UX-017 | S2 | Unsubscribe uses native confirm and then deletes server data; no in-product review of what remains until after completion. | Destructive action is visually inconsistent and can be misread, especially on mobile/assistive technology. | Use an accessible confirmation dialog stating email/server watchlist removal and browser-watchlist retention; focus return; keep double-submit protection. | S | Needs design | Visitor UX / destructive action |
| UX-018 | S2 | PublicListings reports client errors, but most catalogue/geocode/watchlist/organizer failures do not use the same normalized reporting. | Operational team cannot distinguish empty results from broken flows; users experience inconsistent recovery. | Establish shared request-state/error component and sanitized reason codes. Instrument only user-visible failures; never send form values or raw query strings. | L | Ready | Platform / observability |
| UX-019 | S2 | Organizer submission localStorage reads are guarded, but autosave writes/removal are not consistently guarded. | Private browsing/storage restrictions can throw and break draft persistence without clear guidance. | Wrap writes/removal, add “draft could not be saved on this device,” continue form operation, and test quota/security errors. | S | Ready | Organizer UX / draft persistence |
| UX-020 | S2 | Submission “website import” says LocalPlay will prepare details, but success copy is identical to manual submission and gives no next-step/time expectation. | New organizers may not know what will be imported, when review happens, or whether they must return. | Add method-specific review summary and success expectations; avoid promising timing unless operationally guaranteed. | S | Needs content design | Organizer UX / expectations |
| UX-021 | S2 | Organizer login code step has no resend action, expiry countdown/copy, or preserved status confirming where the code was sent. | Users can get stuck after delayed/lost email and cannot recover without going back. | Show masked destination, expiry, resend with cooldown/rate-limit feedback, and “change email.” Preserve accessible alerts. | M | Ready | Organizer UX / authentication |
| UX-022 | S2 | Organizer portal fires four independent initial requests; secondary analytics failures become empty data without differentiating “no data” from “unavailable.” | Power users may make decisions from an apparent zero that is actually a request failure. | Give each panel loading, empty, unavailable and retry states; label data timestamp and definition. Keep listing management independent. | M | Ready | Organizer UX / dashboard states |
| UX-023 | S2 | Admin analytics exposes pending subscriber emails in a broad demand page, while other subscriber rows are de-identified. | Personal data may be visible beyond the minimum operational need. | Restrict pending-email access to a specific support role/workflow, mask by default, log access, and separate product analytics from subscriber operations. | M | Release gate | Privacy + Admin / least privilege |
| UX-024 | S2 | Admin and organizer tables are dense; source provides wrappers/pagination, but keyboard/mobile table usability and sticky context are not demonstrated by current smoke tests. | Power users may lose row/column context or struggle at 200% zoom. | Audit table semantics, horizontal-scroll affordance, sticky headers where safe, focus visibility, captions, and mobile alternatives. | M | Needs QA/design | Admin UX / data tables |
| UX-025 | S2 | Responsive smoke covers home, admin login, organizer login, one search, overflow, images, and console errors; it does not cover watchlist, submission, results failures, organizer dashboard mutations, or admin queues. | Regressions in the highest-risk states can pass CI. | Build a state-oriented Playwright suite covering matrix items below at phone/tablet/desktop and keyboard-only; run with analytics on/off and storage writable/read-only. | L | Release gate | QA / automation |
| UX-026 | S2 | Homepage popular-program links are direct outbound anchors and do not visibly call recordOutboundClick, unlike ProgramComparison and WatchlistManager. | Demand reporting undercounts some high-visibility exits and link coverage is inconsistent. | Audit every outbound surface, centralize a tracked-link helper, and verify graceful navigation when tracking fails. | S | Ready | Data + Visitor UX / instrumentation |
| UX-027 | S2 | Search-result counts can combine server total, client-visible filters and online-enriched programs; the heading favors catalogTotal even when filteredPrograms differs. | Users may see a count that does not match displayed cards. | Define one displayed-total contract; label loaded versus total, nearby and enriched additions; add invariant tests for each filter. | M | Ready | Visitor UX / result accuracy |
| UX-028 | S2 | Nearby behavior falls back within 50 km and is explained, but power users cannot change radius or see why records without coordinates are excluded. | Rural users may receive too few results without a path to broaden. | Add broaden-to-province/all-results actions and explain coordinate limitations; validate before adding a radius control. | M | Needs research | Visitor UX / rural discovery |
| UX-029 | S3 | Homepage contains a large “Frequently surfaced programs” table before the core discovery section when historical data exists. | First-time visitors may mistake frequency for recommendation despite the note, and the page becomes long. | Test moving this after discovery or presenting a compact optional module; retain explicit “not endorsement/ranking” language. | M | Needs research | Growth + Visitor UX / hierarchy |
| UX-030 | S3 | Search suggestions use buttons with role=option inside a listbox. The keyboard behavior is custom and blur uses a timing delay. | Assistive technology behavior can vary and pointer/keyboard races are possible. | Validate against ARIA combobox pattern with NVDA/JAWS/VoiceOver; prefer options whose semantics and active-descendant behavior are consistent. | M | Needs accessibility QA | Accessibility / autocomplete |
| UX-031 | S3 | Results filters are selects with immediate network reloads and no explicit “updating” announcement beyond heading changes. | Power users applying several filters can trigger repeated loading and lose confidence in state. | Debounce where appropriate, announce updating/completed, preserve existing cards during transition, and consider apply/clear-all on mobile. | M | Needs design | Visitor UX / filtering |
| UX-032 | S3 | Watchlist email verification request gives a status message, but no resend/change-email flow is evident on the watchlist page. | Returning users with delayed email may restart or duplicate requests. | Add masked address, resend cooldown and change-email path; explain 30-minute expiry and rate limits. | M | Ready | Visitor UX / notifications |
| UX-033 | S3 | Program cards expose a small arrow-only source CTA beside a linked title; names differ (“View source” vs comparison “View and register”). | Users may not know whether they are viewing details or starting registration. | Use consistent action labels based on source truth: “View official details” unless the destination is verified registration. Keep destination domain available. | S | Needs content design | Content + Visitor UX / trust |
| UX-034 | S3 | Freshness displays “Last checked date unavailable,” but unavailable/outdated data does not offer a correction/report path. | Trust is reduced when details may have changed. | Add a lightweight “Report outdated information” path with spam controls and no account requirement; route to review queue. | M | Opportunity | Trust + Data quality |
| UX-035 | S3 | Submission review lets users jump to contact/program steps, but returning to review requires advancing again; no edit-location shortcut because fields are already on step 3. | Editing earlier data adds friction and may lose review context. | Return users to review after valid edit, preserve focus/context, and label edit actions clearly. | S | Opportunity | Organizer UX / form flow |
| UX-036 | S3 | Admin error records render raw source/message strings (sanitized by length, not a documented redaction layer). | Sensitive query fragments or high-cardinality implementation details could appear to admins. | Normalize reason codes at ingestion, redact URL query/token/email patterns, preserve a protected diagnostic trace only if approved. | M | Release gate | Security + Admin / error privacy |
| UX-037 | S3 | Existing local performance sample is DOMContentLoaded only; no field Core Web Vitals or interaction latency. | Performance regressions may not be visible until users complain. | Add privacy-conscious aggregate Web Vitals and key request timing only after durable measurement gates; set budgets and CI synthetic checks now. | M | Blocked by measurement gates | Performance / telemetry |
| UX-038 | S4 | Comparison supports four programs and a table, but no print/share/export state is provided. | Power users planning for families or teams must recreate comparisons. | Research demand for print-friendly view or copyable summary; avoid public share URLs containing personal choices by default. | M | Opportunity | Visitor UX / power-user tools |
| UX-039 | S4 | Saved watchlists are capped at 100 by API but the UI does not show progress toward the cap. | Heavy users may hit an unexpected server validation limit. | Surface count/cap near watchlist and block the 101st add with actionable copy while preserving current items. | S | Opportunity | Visitor UX / limits |
| UX-040 | S4 | Admin queue pages expose many operational counts but no cross-queue saved views or bulk actions are evident. | Admin power users repeat sorting/navigation work. | Research top repeated workflows before adding bulk actions; any destructive bulk action needs preview, confirmation, audit log and undo where feasible. | L | Needs research | Admin UX / efficiency |

## 4. Audience refinement findings

### First-time visitors

**What works now**

- Search has two plainly labeled fields and preserves URL values.
- Location sharing is explicit opt-in; manual search remains available.
- Category cards, catalogue aggregates and “how it works” content provide several entry points.
- Results explain nearby fallback, ambiguous locations and source freshness.

**Refinements**

1. Resolve promise/controls mismatch for age, schedule and price (UX-009).
2. Make autocomplete loading/failure understandable without blocking manual submission (UX-008).
3. Ensure initial result errors are not rendered like true empty states (UX-006).
4. Clarify official-details versus registration actions (UX-033).
5. Test whether the popular-program table distracts from the primary discovery task (UX-029).
6. Provide broaden-search recovery for rural/low-coverage locations (UX-028).

### Returning visitors

**What works now**

- Search parameters survive navigation.
- Browser-local watchlists reconcile against current programs.
- Verified email alerts can synchronize a watchlist and support unsubscribe.
- Organizer submission drafts persist locally.

**Refinements**

1. Eliminate false empty watchlist flash and make local/server sync state explicit (UX-002, UX-016).
2. Correct the catalogue reconciliation contract (UX-003).
3. Add resend/change-email paths for watchlist and organizer verification (UX-021, UX-032).
4. Guard local draft storage failures and preserve user work (UX-019).
5. Explain device-only versus verified cross-device behavior consistently (UX-015).
6. Keep returning comparison/filter context stable where technically and privacy-safe (UX-012, UX-013).

### Power users: families, organizers, and admins

**What works now**

- Filters cover activity, organizer, location, cost, weekday and session count.
- Comparison presents schedule, price, age, location, status and freshness for up to four programs.
- Organizer portal includes listing management and demand/community analytics.
- Admin navigation groups Review, Growth, Data quality and System; queue pages paginate large datasets.

**Refinements**

1. Remove nested progressive-loading ambiguity and stabilize compare identity (UX-012, UX-013).
2. Distinguish missing analytics from zero activity in organizer panels (UX-022).
3. Prove dense table usability at zoom/mobile and with keyboard/screen readers (UX-024).
4. Add robust mutation recovery and explicit publication status for organizer changes (UX-004, UX-005).
5. Protect personal data in admin analytics and sanitize error diagnostics (UX-023, UX-036).
6. Research print/share comparisons and admin saved views only after core reliability gates (UX-038, UX-040).

## 5. State coverage matrix

Legend: **Covered** = explicit UI state exists in source; **Partial** = state exists but recovery, announcement, or automated evidence is incomplete; **Gap** = no dedicated state found; **Blocked** = requires durable/writable environment or product decision.

| Surface / task | Loading | Empty | Success | Validation / failure | Recovery | Current coverage and linked work |
|---|---|---|---|---|---|---|
| Search suggestions | Gap | Covered (no panel) | Covered | Gap | Partial (submit free text) | UX-008, UX-030 |
| Location permission | Covered | N/A | Covered | Partial (all failures = denied) | Covered (manual location) | UX-010 |
| Location geocoding | Covered | Partial | Covered | Covered alert | Partial (edit search only) | Add contextual retry under UX-006. |
| Program catalogue initial load | Covered heading | Covered no-results UI in component flow | Covered | Partial catalogError | Partial | UX-006, UX-027 |
| Program catalogue load more | Covered | N/A | Covered | Partial shared error flag | Partial | UX-006, UX-012 |
| Organizer listings browse | Covered | Covered | Covered | Covered unavailable state in PublicListings | Partial | UX-018 |
| Online discovery/enrichment | Covered progress | Partial | Covered “new programs found” | Covered error alert | Partial broader-search copy | Public writes disabled by default; UX-028. |
| Result filters | Covered indirectly | Covered via result count/no results | Covered | Partial request error | Covered clear | UX-027, UX-031 |
| Program comparison | N/A | N/A | Covered; focus moves | Partial selection limit | Covered clear/close | UX-013, UX-014, UX-038 |
| Add/remove browser watchlist | N/A | N/A | Covered status | Covered localStorage failure | Partial | UX-015, UX-039 |
| Watchlist initial view | Gap | Covered too early | Covered | Partial silent fallback | Partial | UX-002, UX-003, UX-016 |
| Verified watchlist sync | Partial busy on explicit actions | N/A | Covered | Covered sync-failed message | Partial no retry | UX-016 |
| Watchlist email subscription | Covered “Sending…” | N/A | Covered check-email status | Covered API message | Gap resend/change email | UX-032 |
| Watchlist unsubscribe | Covered | N/A | Covered | Covered | Partial native confirm/retry | UX-017 |
| Public organizer submission | Partial initial hydration has no skeleton | N/A | Covered dedicated success | Covered field summary/API alert | Covered retry with draft | UX-019, UX-020 |
| Organizer login request code | Covered | N/A | Covered advances step | Covered alert | Partial change email only | UX-021 |
| Organizer login verify | Covered | N/A | Redirect | Covered alert | Partial no resend | UX-021 |
| Organizer dashboard initial listings | Covered | Source contains empty handling later; verify | Covered | Covered loadError | Partial | UX-001, UX-025 |
| Organizer create/update/delete | Covered busy labels/state | N/A | Covered messages | Partial network exceptions | Partial | UX-004, UX-005 |
| Organizer analytics panels | Gap/implicit | Appears as zero/absent | Covered when present | Gap (failures collapse to empty/null) | Gap | UX-022 |
| Admin dashboard/queues | Covered in audited pages | Covered | Covered | Covered on several pages | Mixed; errors page has retry | UX-024, UX-025 |
| Admin visitor errors | Covered | Covered | Covered table | Covered alert | Covered retry | Raw-message privacy remains UX-036. |
| Analytics write disabled/unavailable | Invisible by design | N/A | Product action continues | Operational state not consistently visible | Gap dashboard/alert | MEASUREMENT_FRAMEWORK.md; UX-001, UX-037. |
| Durable store read-only mode | Partial API errors | N/A | Read fallback | Covered at store level | Blocked end-to-end | UX-001 |

## 6. Remaining opportunity themes

### A. Trust and decision quality

- Use consistent “official details”/“registration” labels tied to destination truth.
- Keep freshness, source and coverage caveats near decisions, not only in global copy.
- Add an outdated-information report loop to the existing review operations.
- Avoid presenting frequency as quality or endorsement.

### B. Resilient, progressive discovery

- Preserve useful results during pagination/filter failures.
- Treat empty, unavailable and partial as distinct states.
- Offer broaden-location/category actions before asking users to restart.
- Make loaded count, total count and enrichment additions internally consistent.

### C. Returning-user continuity

- Render local watchlist data quickly without a false empty state, then reconcile visibly.
- Preserve drafts and clearly signal when browser storage is unavailable.
- Add verification resend/change-address recovery without creating duplicate subscriptions.
- Keep comparison/filter state stable using IDs rather than array positions.

### D. Operational efficiency with privacy

- Separate product aggregates from support access to subscriber emails.
- Normalize and redact diagnostics before display.
- Mark unavailable analytics rather than rendering zeros.
- Add bulk/saved admin workflows only after research and safety design.

### E. Accessibility evidence

Source includes strong foundations, but release evidence should add:

- keyboard-only completion of search, filters, compare, watchlist, submission, login, admin drawer and tables;
- NVDA/JAWS on Windows plus VoiceOver on Safari for combobox, live regions, validation summary, dialogs and comparison table;
- 200% and 400% zoom, small-height landscape, reduced motion, forced colours/high contrast, and text spacing;
- focus order/return after errors, retries, dialogs, step changes and dynamic result insertion;
- touch targets and horizontal scroll discoverability on data tables.

## 7. Release gates

### Must pass before any production release

- [ ] UX-001 durable writable-environment E2E suite passes with evidence.
- [ ] No core surface confuses loading/failure with empty success; UX-002, UX-003, UX-004 and UX-006 resolved.
- [ ] Organizer publication policy and corresponding copy/state are approved (UX-005).
- [ ] Privacy review covers current location/search data, cookie lifetime, pending-email access, client errors and any new events (UX-007, UX-023, UX-036).
- [ ] Core actions remain usable when analytics is disabled and when durable analytics writes fail.
- [ ] Responsive/keyboard/state automation expands per UX-025; no critical console errors, broken images, overflow or obscured controls.
- [ ] Screen-reader and zoom checks cover search suggestions, results updates, comparison, watchlist, submission validation, authentication and admin tables.
- [ ] API/UI contracts are verified for paginated catalogue, watchlist reconciliation, error payloads and 401/403/429/503 responses.
- [ ] Production-candidate performance and payload checks meet agreed budgets; local DOMContentLoaded samples are not treated as field evidence.
- [ ] Security/auth, same-origin, rate limits, email delivery, token expiry and logout are verified.
- [ ] Explicit deployment approval is obtained; this audit does not authorize deployment.

### Measurement-specific gate

Do not enable new session measurement until MEASUREMENT_FRAMEWORK.md Phase 0-1 gates pass: approved schema, short-lived session boundary, coarse location, automated retention, durable write health, privacy notice update, test/bot exclusion and graceful no-write behavior.

## 8. Evidence index

- UX_TRANSFORMATION.md — implemented transformation, verification record, known durable-storage constraint and release gate.
- src/components/DiscoveryExperience.tsx — visitor search, geolocation, catalogue/listing/enrichment state, filters and results.
- src/components/VisitorSearchForm.tsx — combobox suggestions and URL-preserved inputs.
- src/components/ProgramComparison.tsx — demand events, browser watchlist, card actions, comparison and client paging.
- src/components/PublicListings.tsx — listing request/error reporting and outbound links.
- src/components/WatchlistManager.tsx — local/server reconciliation, subscriptions and unsubscribe.
- src/app/list-your-program/submission-form.tsx — three-step validation, autosave and submit outcomes.
- src/app/organizer/login/page.tsx and src/app/organizer/dashboard/page.tsx — passwordless auth, listing mutations and analytics panels.
- src/app/admin/watchlists/page.tsx and src/app/admin/errors/page.tsx — operational analytics, subscriber data and error states.
- src/lib/durableStore.ts, src/lib/operatingLimits.ts and analytics API routes — write availability, flags and storage behavior.
- src/app/privacy/page.tsx — current disclosure.
- tests/responsiveSmoke.mjs and src/app/list-your-program/submission-validation.test.ts — current automated evidence boundaries.
