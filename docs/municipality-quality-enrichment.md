# Municipality program-quality enrichment criteria

Use this workflow for every municipality. Bradford West Gwillimbury is the reference implementation, but no rule below is municipality-specific.

## Success measures

Measure only supported, published program records after deduplication and quarantine.

- **Exact age:** an explicit age, age range, grade range, birth year, or named audience such as adult, youth, teen, toddler, or preschool.
- **Specific schedule:** a published day/time, dated session, date range, season, or explicit recurring schedule.
- **Published price:** an official dollar amount, price range, “from” price, or an explicit `Free` value.
- **Availability:** an explicit open, closed, waitlist, full, sold-out, cancelled, registration-open, spaces, or spots status.
- **Fully detailed programs:** programs for which exact age **and** specific schedule **and** published price are all present on the same record. This is an intersection, not the average of the three percentages.
- **Official:** evidence comes from the organization, municipality, or its official registration/catalog platform.

Do not count placeholders such as `See current fee`, `See official source`, `Check availability`, or `Contact organizer` as completed details.

## Source order

1. Verified official organization or municipal website.
2. Official structured catalog/API.
3. Official registration platform reached from the verified site.
4. Bounded same-origin HTML pages and embedded structured data.
5. Tavily only when direct extraction is insufficient or the structure remains unclear.

Never publish weak search snippets, editorial pages, events presented as recurring programs, wrong-domain records, or records whose municipality and province are not supported.

## Direct extraction

- Follow menu and page links containing program, class, activity, event, camp, clinic, lesson, course, register, registration, enrol, schedule, calendar, pricing, fee, shop, or product terms.
- Parse headings, cards, tables, links, JSON-LD, and embedded registration data locally.
- Keep each direct pass same-origin and bounded to 10 pages across at most two levels.
- Cache direct results for 24 hours.
- Prefer canonical structured records over noisy category or summary pages.
- Preserve official phone and email contacts when present.

## ActiveNet

For an official ActiveNet activity ID, call the read-only endpoints exposed by that catalog:

- `/rest/activity/detail/{id}` — title, age, location, session count, descriptions, and space status.
- `/rest/activity/detail/meetingandregistrationdates/{id}` — specific schedules.
- `/rest/activity/detail/estimateprice/{id}` — published registration fee.
- `/rest/activity/detail/buttonstatus/{id}` — registration action/status.

Price fallback order:

1. Explicit `estimate_price` or all-inclusive total.
2. Explicit `free: true`.
3. Dollar amounts published in `catalog_description` or `online_notes`; retain a single amount or a truthful `From $x ($x–$y…)` summary when several audience/drop-in prices are listed.
4. Otherwise leave price missing.

Age fallback order:

1. Specific API `age_description`.
2. When the API says only `All ages`, use an explicit official title range such as `Grades 9–12`, `Ages 10–12`, `9 & Under`, or `(18+)`.
3. Do not convert a generic audience into an invented numeric range.

Availability mapping:

- Positive remaining openings → `Open` or `Limited spots`.
- Zero openings or sold-out wording → `Full`.
- Waitlist wording → `Waitlist`.
- Preserve an explicit registration status when capacity is not published.

## WooCommerce and product catalogs

- Probe `/wp-json/wc/store/v1/products?per_page=100` before crawling product pages.
- Convert minor-unit prices using `currency_minor_unit`.
- Map `is_in_stock`/stock availability to availability.
- Prefer official description prices when an API incorrectly reports zero.
- Use canonical product permalinks for identity and deduplication.
- For details that exist only on product pages, process a bounded batch of at most 10 missing records per pass. Parse official schedule options without discarding already verified values.

## Record selection and quarantine

- Deduplicate by canonical URL plus normalized title.
- Keep the duplicate with the highest supported quality score; never let a stale summary overwrite a richer official record.
- Quarantine records with no official-source evidence instead of including them in published Quality metrics.
- Retain missing fields when the official source does not publish them. Never infer fees, availability, dates, or ages merely to increase a metric.

## Validation

After enriching a municipality:

1. Recalculate exact age, specific schedule, published price, fully detailed programs, availability, official-source percentage, and overall quality.
2. Inspect representative enriched records and every new parser fallback.
3. Confirm that unsupported records were quarantined rather than silently promoted.
4. Run ESLint, TypeScript, and the production build.
5. Deploy and verify the authenticated admin Quality row against the live API.
6. For visual changes, verify phone, tablet, and desktop widths with no horizontal page overflow or browser errors.
