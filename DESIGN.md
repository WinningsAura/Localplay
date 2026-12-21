# LocalPlay design system

## Product principles

1. **Time to value first.** Search, browse, save, submit, and review are the dominant actions.
2. **Trust through accuracy.** Show source, verification, and coverage language without overstating freshness or popularity.
3. **Progressive disclosure.** Keep the first decision small; reveal advanced filters and operational detail only when relevant.
4. **One system, three workspaces.** Visitor, organizer, and admin experiences share foundations while preserving task-specific density.
5. **Accessible by default.** WCAG 2.2 AA contrast, keyboard operation, visible focus, semantic structure, and reduced motion are release requirements.

## Visual direction

LocalPlay combines a quiet editorial foundation with clear product-workspace behavior:

- Warm cream and pale mint surfaces make the service feel local and welcoming.
- Deep navy provides trustworthy, high-contrast structure.
- Blue is the primary action and focus colour; coral is used sparingly for warmth and emphasis.
- Display headings use the serif stack; navigation, controls, and operational data use the sans-serif stack.
- Cards use restrained borders and shadows. Large decorative elements cannot create horizontal overflow.

## Foundations

Canonical tokens live in `src/app/globals.css`.

- Colour: `--ink`, `--muted`, `--blue`, `--coral`, `--surface`, `--cream`, `--line` and semantic state tokens.
- Spacing: use the shared spacing scale rather than one-off offsets.
- Radius: compact controls, medium cards, and large feature surfaces use the shared radius tokens.
- Focus: every interactive element uses a visible, offset focus ring.
- Motion: transitions are brief and functional; `prefers-reduced-motion` removes non-essential movement.
- Targets: primary interactive controls maintain a practical 44 px minimum target.

## Shared patterns

- `SiteHeader` is the visitor/organizer public navigation shell. Desktop uses a compact top navigation; mobile uses a four-action bottom navigation with saved-item count.
- `AdminNavigation` groups work into Review, Growth, Data quality, and System. Mobile uses an accessible drawer with Escape handling and focus return.
- `HeroMessages` is a manual, keyboard-operable audience tab set. Content never advances automatically.
- Search results use server-filtered, paginated catalog DTOs. The public homepage receives aggregates rather than the full catalog.
- Forms use persistent labels, inline errors, clear required-state language, and explicit progress.
- Empty states explain the prerequisite and provide one next action.

## Responsive expectations

Visual changes must be checked at minimum at 390, 768, 1024, and 1440 CSS pixels.

- No document-level horizontal overflow.
- Mobile navigation must not hide the final actionable content; safe-area padding is required.
- Tables either reflow, scroll within a labelled region, or become cards.
- Headings wrap intentionally; no clipped single-line assumptions.
- Fixed UI must preserve touch targets and keyboard access in both orientations.

## Content rules

- Say “recorded search-result appearances,” not “popular,” unless actual popularity is measured.
- Never generate a current verification date when no source date exists.
- Use “Date not provided” and direct users to confirm current details with the organizer.
- Explain organizer listings and structured program results as different record types.
- Do not imply that a submitted or imported program is published before review.
