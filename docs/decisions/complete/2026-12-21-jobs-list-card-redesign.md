# ADR-0064: Upgrade Jobs List Screen — 3-Tier Job Cards, Full-Width Titles, Active/Next Hierarchy, and Quick Actions

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Replace cramped 3-column job rows with 3-tier flat Job Cards** — Move scheduled time, duration, countdown (`Next, in ...`), and `StatusText` into a dedicated top meta row so job titles and `Suburb · Customer` metadata get **100% of the card width** without truncating `"Kitchen Sink Leaking Re..."` or `"Sarah Jenki..."` or wrapping `"Next, in 1 hr 19 min"` into two tight lines.
- [x] **Allow up to 2 lines for job titles (`numberOfLines={2}`)** — Supersedes the `numberOfLines={1}` row clamp in ADR-0057 (`designResyncJobs.test.tsx:167`) so realistic trade job titles remain readable at a glance without bloating card height.
- [x] **Distinct Active (`On the way` / `Arrived` / `In progress`) vs Next vs Standard card hierarchy** — Give active jobs a `ctaTint` surface with an `accent` hairline border and quick `Call` / `Directions` action chips (when phone/address is present), give the next upcoming job a clean `accent` left bar and single-line `Next, in …` tag, and frame standard jobs in flat `surface` cards (`1px` `hairline`, `radius.md`) grouped cleanly under day headers.
- [x] **Upgrade loading skeleton, search feedback, and unsynced badge** — Replace row-shaped loading skeleton with card-shaped skeletons, show live search match count (`"N jobs found"`), and replace the unlabeled 14px offline warning icon with a clear `"Waiting to sync"` warning cue.

## Serious impacts
- [x] **Existing test assertion on `numberOfLines={1}` (`designResyncJobs.test.tsx:167`)** — Changing job titles from `numberOfLines={1}` to `numberOfLines={2}` requires updating that single assertion in `__tests__/screens/designResyncJobs.test.tsx`. Mitigation: keep `jobSuburb`, `jobSubtitle`, `jobDayLabel`, chronological sorting, `Upcoming / Done / All` `SegmentedControl`, and `Next, in …` copy intact so all other contracts remain unbroken.
- [x] **Nested interactive elements on active job cards (Call / Directions inside a pressable card)** — Placing quick-action buttons inside a `Pressable` card can break VoiceOver/TalkBack focus if the whole card is `accessible={true}` as one button. Mitigation: split the card into a pressable main body (`accessibilityRole="button"` opening `JobDetail`) and a sibling quick-action row below a hairline divider so screen readers focus the card body, `Call`, and `Directions` as distinct ≥44pt targets.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `tradie-mate-app` (`JobListScreen.tsx`, `jobListRead.ts` if needed, tests) — no API or schema changes required (`GET /api/v1/jobs` already returns `title`, `status`, `scheduledAt`, `estimatedDurationMin`, `suburb`, `address`, `urgency`, `customerName`, `customerPhone`).
- **Related spec:** [Product guide](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Native UI](../../specs/2026-12-02-ui-native-package.md), [Design rules](../../design/design-rules.json)
- **Prior decisions:** [ADR-0015 Scope freeze](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0057 App design resync](./2026-12-14-app-design-resync.md), [ADR-0059 Mobile header optimization](../2026-12-21-mobile-header-and-ux-optimization.md), [ADR-0060 Mobile UX overhaul](../2026-12-21-mobile-ux-skeleton-copy-and-account-ia.md), [ADR-0061 Today dashboard upgrade](./2026-12-21-today-dashboard-visual-and-data-upgrade.md)

---

## 1. Context & Problem to Solve

Reviewing the current `Jobs` screen (`tradie-mate-app/src/screens/jobs/JobListScreen.tsx`) in a live mobile screenshot surfaced four readability and hierarchy problems:

1. **Severe horizontal squeezing & text truncation:** The 3-column layout (`72px` time column + middle text + right `StatusText`) leaves less than ~45% of the viewport width for the job title and customer/suburb, truncating normal strings into `"Kitchen Sink Leaking Re..."`, `"Fortitude Valley · Sarah Jenki..."`, and `"Install Bathroom Shower..."`.
2. **Cramped countdown wrap:** `"Next, in 1 hr 19 min"` wraps into 2 tight lines inside the `72px` column directly beside the green vertical bar, clashing visually with the single-line duration (`45 min`) on the next row.
3. **Weak visual separation & inverted active priority:** Jobs render as flat divider-separated rows with little breathing room; an active job (`On the way`) looks less prominent than an earlier `Confirmed` job because only `nextJob` (`time >= now`) receives visual emphasis.
4. **Silent offline indicator & missing field shortcuts:** Unsynced jobs show only an unlabeled `14px` icon under the time, and active/next jobs require drilling into `JobDetail` just to tap **Call** or **Directions**.

### Constraints
- Zero new packages, dependencies, API endpoints, or schema changes (ADR-0015).
- Strict compliance with `design-rules.json` v2.2: flat surfaces (`surface`, `fill`, `ctaTint`), hairline borders (`hairline`, `hairlineOnFill`, `accent`), no drop shadows or gradients, full Light & Dark WCAG AA contrast.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): 3-Tier Flat Job Cards with Active/Next Hierarchy & Active Quick Actions

#### Card Anatomy (per job item)
1. **Top Meta Row (Time + Duration / Countdown | Status):**
   - Left: Tabular scheduled time (`3:17 am`) + duration (`· 45 min`, muted) + single-line countdown pill/text (`Next, in 1 hr 19 min` in `ctaTint`/`ctaTintText` or `accentText`) when `isNext`, and/or `Emergency` (`dangerText`) if `urgency === 'EMERGENCY'`.
   - Right: `StatusText` (`• Confirmed`, `• On the way`, `• Arrived`, `• In progress`, `• Done`, `• Cancelled`) cleanly aligned with `flexShrink: 0`.
2. **Middle Content Row (Full-Width Title):**
   - `AppText variant="bodyStrong"` spanning 100% of the card interior (`numberOfLines={2}`) so titles like `"Kitchen Sink Leaking Repair"` and `"Install Bathroom Shower Head"` display in full without awkward ellipsis.
3. **Bottom Details Row (Location · Customer + Unsynced / Chevron):**
   - Subtle location pin icon (`Icon name="pin"`) + `jobSubtitle(job)` (`"Fortitude Valley · Sarah Jenkins"`) with full width (`numberOfLines={1}` — now >2× wider than before) and a subtle right chevron (`Icon name="chevronRight"`).
   - If the job has pending offline updates, display a concise `"Waiting to sync"` (`warnText` + alert icon) line instead of an unlabeled dot.
4. **Quick Action Footer (Active or Next jobs only, when `customerPhone` or `address` is available):**
   - Separated by a hairline (`hairlineOnFill`), rendered as sibling buttons outside the main pressable body:
     - **Directions** (`Linking.openURL` to Apple/Google Maps when `address` exists)
     - **Call** (`Linking.openURL('tel:...')` when `customerPhone` exists)

#### Visual Hierarchy & Grouping
- **Day Sections:** Retain `SectionLabel` (`Today · Mon 21 Dec` | `2 jobs`) with `space.s` (`10px`) gap between cards inside each day group.
- **Active Job (`COMMUTING`, `ARRIVED`, `IN_PROGRESS`):** `ctaTint` card background + `1.5px` `accent` border so live in-flight work is unmistakably highlighted even when an earlier scheduled job exists.
- **Next Upcoming Job (soonest non-active `UPCOMING` job):** `surface` card with `hairline` border + inset `3px` `accent` left accent bar + clean single-line `Next, in …` tag.
- **Standard / Done Job:** Flat `surface` card with `1px` `hairline` border and subtle `fill` pressed state.
- **Search & Skeletons:** Show `"N jobs found"` live feedback while filtering; replace `SkeletonList` with stacked card skeletons (`SkeletonCard`) matching the new card layout.

- **Pros:** Solves truncation completely; makes Active vs Next vs Upcoming scannable in <1 second; adds zero-friction Call/Directions for the active job; 100% faithful to Design System v2.2 flat card language (consistent with upgraded Today, Profile, Invoices, and Customer screens).
- **Cons:** Each job card is ~20–28px taller than the old single-line row (~105px vs ~76px), showing ~4–5 cards per screen instead of ~6–7. For tradies (typically 2–6 jobs/day), legibility vastly outweighs raw row density.

### Option B (Alternative considered): Keep divider rows, just move `StatusText` above or below time
- **Reason for not choosing it:** Still lacks visual framing between jobs, leaves Active (`On the way`) visually indistinguishable from `Confirmed`, and still squeezes the title next to the time column.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Each card's main pressable area has `accessibilityRole="button"` and a single coherent `accessibilityLabel` speaking title, scheduled time, countdown/duration, suburb & customer, status, and `"waiting to sync"` if queued.
- Quick-action buttons (`Call <Customer>`, `Directions to <Suburb/Title>`) are sibling elements outside the main pressable container (never nested inside an `accessible` button) so VoiceOver and TalkBack traverse card → Directions → Call cleanly.
- Search result count (`"N jobs found"`) uses `accessibilityLiveRegion="polite"`.
- Loading skeleton uses `SkeletonCard` inside a single `accessibilityState={{ busy: true }}` region (`"Loading jobs"`).

### 3.2. Keyboard & Navigation
- Preserves existing `LargeTitle` scroll-to-top, `SearchField` auto-focus + Escape/close reset, `Upcoming / Done / All` `SegmentedControl`, and floating `Fab` (`New job`).
- Cards never trap focus or rely on swipe-only gestures.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** `ctaTint` + `ctaTintText` / `text` (`>7:1` Light, `>7:1` Dark), `surface` + `text`/`muted` (`>4.5:1`), `warnText` (`>4.5:1`), `dangerText` (`>4.5:1`) all verified by `@tradiemate/ui-native` contrast tokens.
- **Touch targets:** Entire card body (`minHeight ≥ 88pt`), quick-action buttons (`minHeight: 44pt`), search button (`44×44`), and `Fab` (`56×56`) exceed WCAG / Apple HIG / Material minimums.
- **Dynamic Type / Large text:** Top meta row uses `flexWrap: 'wrap'` at high `fontScale` (`> 1.25`) so time and status never collide when users enlarge system text.
- **Reduced motion:** Press feedback is immediate opacity/background change; skeletons respect `useReducedMotion()`.

---

## 4. Verification Plan
- [x] `tradie-mate-app`: `npm run type-check`
- [x] `tradie-mate-app`: `npm run lint` (`0 errors`)
- [x] `tradie-mate-app`: `npm test -- --runInBand` (updating `designResyncJobs.test.tsx:167` to `numberOfLines === 2` and adding unit tests for Active vs Next card hierarchy, full-width title, quick Call/Directions actions, search match count, and `"Waiting to sync"` cue in Light & Dark modes).

### Verification results · 2026-12-21
- `tradie-mate-app`:
  - `npm run type-check` — PASS
  - `npm run lint` — PASS (`0 errors`, 21 pre-existing warnings)
  - `npm test -- --runInBand` — PASS (`40/40` suites, `370/370` tests, including 3 new tests in `__tests__/screens/jobsCardRedesign.test.tsx`).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("approve") for 3-tier flat Job Cards redesign on `JobListScreen`.
