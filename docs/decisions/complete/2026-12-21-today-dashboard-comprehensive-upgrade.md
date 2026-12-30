# ADR-0067: Comprehensive Today (Dashboard) Screen Upgrade — Situational Clarity, Context-Aware Hero Card, Unified Schedule Cards & API Accuracy

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Elevate the Today screen into a high-craft "Command Center" with unmistakable visual focal hierarchy** — Frame the 3 daily KPIs (`Jobs`, `To invoice`, `Expected`) inside a crisp `surface` Summary Card paired with a **Today’s progress** bar (`completed_today` of `jobs_today`), giving immediate daily momentum instead of a flat monochrome list.
- [x] **Make the Hero Spotlight Card bold, state-aware, and unmistakable** — Render **Active jobs** (`COMMUTING`, `ARRIVED`, `IN_PROGRESS`) as a high-contrast **Deep Forest Green (`accent` `#2E6B45`) Command Card** with crisp white typography (`onAccent`, 6.35:1 WCAG AA in Light & Dark), an explicit live status pill (`• On the way`, `• Arrived`, `• In progress`), bold tabular time + finish window (`Ends 6:02 AM · 45 min`), icon-led address/customer lines, a crisp white primary CTA (`Open job` when on-site/in-progress, `Navigate` when en route), and a sleek icon-led secondary action dock (`Call`, `Message`, `Open job` / `Navigate`). Render **Next upcoming jobs** as a crisp `surface` card with an `accent` left bar, honest countdown/timing pill (`In 40 min` or `Past start`), primary green `Navigate` CTA, and the same clear secondary action dock.
- [x] **Replace cramped `Later today` rows (and orphan top divider + colour-only dot) with unified stacked Job Cards & honest section copy** — Remove the stray `ListGroup` top hairline inside the card, replace the unlabeled `<StatusDot />` (WCAG colour-only violation) with clear `StatusText` labels (`Confirmed`, `On the way`, `In progress`), use full-width 2-line titles matching `JobListScreen` (ADR-0064), add a `"See all"` shortcut to `Jobs`, and label the section `"Later today"` only when remaining jobs are after `now` (otherwise `"More jobs today"` so an earlier `3:17 AM` job is never mislabeled `"Later today"` at `10:50 AM`).
- [x] **Add an "All done for today" wrap-up card & fix `/tradies/dashboard` API gaps** — Include `ARRIVED` and `INVOICED` in `jobs_today`, return additive `completed_today` count for the daily progress strip, include `ARRIVED` in `next_job` priority, include `OVERDUE` in `pending_invoices`, and show a helpful end-of-day wrap-up card (with quick `"Review invoices"` CTA when `pending_invoices > 0`) when all today's jobs are finished.

## Serious impacts
- [x] **Supersedes ADR-0057's "no status label on Today" test assertion (`designResyncJobs.test.tsx:232`)** — Displaying explicit `StatusText` (`Confirmed`, `On the way`, etc.) instead of a colour-only dot fixes both user confusion and WCAG 1.4.1 (Use of Color), requiring an update to the `expect(hasText(r, 'Confirmed')).toBe(false)` line in `__tests__/screens/designResyncJobs.test.tsx`. Mitigation: keep `StatStrip` labels (`Jobs`, `To invoice`, `Expected`), `Next job` / `Later today` copy (when applicable), `Navigate` / `Call <FirstName>` actions, and dev-only travel sample gating intact so all other dashboard contracts stay green.
- [x] **Backwards compatibility of `GET /api/v1/tradies/dashboard`** — All API adjustments (`ARRIVED`/`INVOICED` in `jobs_today`, `ARRIVED` in `next_job`, `OVERDUE` in `pending_invoices`) preserve the exact response shape (`jobs_today`, `pending_invoices`, `estimated_revenue_today_cents`, `next_job`) with zero schema changes.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `tradie-mate-api` (`src/routes/tradies/handler.ts`), `tradie-mate-app` (`src/screens/dashboard/DashboardScreen.tsx`, tests)
- **Related spec:** [Product guide](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Native UI](../../specs/2026-12-02-ui-native-package.md), [Design rules](../../design/design-rules.json)
- **Prior decisions:** [ADR-0015 Scope freeze](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0057 App design resync](./2026-12-14-app-design-resync.md), [ADR-0058 Mobile data states](../2026-12-19-mobile-data-states-and-sign-in-accessibility.md), [ADR-0061 Today dashboard upgrade](./2026-12-21-today-dashboard-visual-and-data-upgrade.md), [ADR-0064 Jobs list card redesign](./2026-12-21-jobs-list-card-redesign.md)

---

## 1. Context & Problem Analysis (What does Today need to communicate?)

A tradie opens **Today** between jobs or before starting the day and needs instant answers to **4 questions in under 3 seconds**:
1. **How is my day looking?** (Jobs count, invoices needing action, money earned/expected today, online/sync health)
2. **What am I doing right now — or next — and where am I at with it?** (Active vs upcoming state, exact time & finish window, address, customer)
3. **What is the 1-tap action I need right now?** (Navigate to site, open active job to update/complete, call or message customer)
4. **What else is on my plate today?** (Clear chronological list of remaining jobs with readable titles & statuses — or a clear "All done for today" wrap-up)

Auditing the live `Today` screenshot (`10:50 AM`, Monday 21 Dec) alongside `DashboardScreen.tsx` and `tradies/handler.ts` uncovered five clarity and correctness failures:

1. **Contradictory time & hidden job state on the Hero Card:** At `10:50 AM`, an active (`COMMUTING`) job scheduled for `5:17 AM` is labeled `"Next job"` with **no status label**, making the tradie wonder if they are 5 hours late or already en route.
2. **Contradictory `"Later today"` section & stray top divider:** A `3:17 AM` job appears under `"Later today"` at `10:50 AM`; `<Card><ListGroup>` injects an unintended orphan hairline across the top of the card; and the 3-column layout squeezes both title and `"Fortitude Valley · Sarah Jenkins"` into wrapped lines next to an unlabeled green dot (`<StatusDot />`, WCAG 1.4.1 violation).
3. **Unclear Hero Card affordances:** `"Call Sarah"` looks like unstyled text rather than a button; there is no quick **Message (SMS)** action; there is no visible **Open job** affordance; and `Navigate` remains the primary CTA even when the tradie is already on site (`ARRIVED` / `IN_PROGRESS`).
4. **Missing end-of-day wrap-up state:** When all today's jobs are completed (`jobs_today > 0`, `next_job === null`, `laterJobs === []`), the hero card disappears completely and only `"No other jobs scheduled for today"` renders.
5. **Backend query omissions (`tradies/handler.ts`):** `ARRIVED` and `INVOICED` are omitted from `jobs_today`, `ARRIVED` is omitted from `next_job`, and `OVERDUE` is omitted from `pending_invoices`.

### Constraints
- Zero new workspaces, packages, routes, or DB tables (ADR-0015).
- Strict compliance with `design-rules.json` v2.2 (flat surfaces, hairlines, no shadows/gradients, WCAG AA Light & Dark contrast, `useReducedMotion()`).

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): State-Aware Hero Card + Unified Schedule Cards + Honest Copy + API Completeness

#### 2.1. Backend (`tradie-mate-api/src/routes/tradies/handler.ts`)
- Include `'ARRIVED'` and `'INVOICED'` in `jobs_today`, and return additive `completed_today` (`COMPLETED` + `INVOICED` scheduled today) to power the Daily Progress strip.
- Include `'ARRIVED'` in `next_job` filter and priority order (`IN_PROGRESS` → `ARRIVED` → `COMMUTING` → `UPCOMING`).
- Include `'OVERDUE'` in `pending_invoices` (`status in ('DRAFT', 'SENT', 'OVERDUE')`).

#### 2.2. Mobile (`tradie-mate-app/src/screens/dashboard/DashboardScreen.tsx`)
1. **Top Summary Bento Card (Momentum at a Glance):**
   - Preserve `LargeTitle` (`Good morning, Dave`, `Monday 21 December`), sync pill (`● Online`), Calendar & Notifications icon buttons, and `CompactHeaderBar`.
   - Wrap the equal-width centered `StatStrip` (`Jobs`, `To invoice`, `Expected`) inside a crisp `surface` card (`borderRadius: 16`, `1px` `hairline`) and append a slim **Today’s progress** footer row (using `ProgressSegments` when `jobsTodayCount > 0`: e.g. `"1 of 3 jobs done"`) so the user immediately feels daily progress.
2. **Bold, State-Aware Hero Command Card (Active Job vs Next Job vs All Done vs Empty):**
   - **Active Job (`COMMUTING` / `ARRIVED` / `IN_PROGRESS`):**
     - **Deep Forest Green (`accent` `#2E6B45`) Command Card** with crisp white typography (`onAccent`, 6.35:1 WCAG AA contrast in both Light & Dark themes — instant visual centerpiece!).
     - Top bar: `"ACTIVE JOB"` eyebrow + translucent white status pill (`● On the way`, `● Arrived`, `● In progress`).
     - Hero time (`5:17 AM`) + finish window (`Ends 6:02 AM · 45 min`), bold title, icon-led address (`mapPin`) & customer (`user`).
     - High-contrast white primary button (`Open job` when `ARRIVED`/`IN_PROGRESS`, `Navigate` when `COMMUTING`) + sleek translucent white-bordered secondary dock (`Call <FirstName>`, `Message`, `Open job` / `Navigate`).
   - **Next Upcoming Job (`UPCOMING`):**
     - Crisp `surface` card with `hairlineStrong` border + inset `3.5px` `accent` left bar.
     - Top bar: `"Next job"` (or `"Next job · Tomorrow"`) + honest timing badge (`ctaTint` `"In 40 min"` if ahead, or `warnTint` `"Past start"` if past scheduled time).
     - Hero time + finish window, bold title, icon-led address & customer, forest-green primary `Navigate` CTA, and flat bordered secondary dock (`Call <FirstName>`, `Message`, `Open job`).
   - **End-of-day wrap-up card (`jobsTodayCount > 0 && !nextJob && laterJobs.length === 0`):**
     - Calm `ctaTint` card with `checkCircle` icon, `"All done for today"` + `"N jobs completed"` + quick button (`"Review invoices"` when `pending_invoices > 0`, otherwise `"Add a job"`).
3. **Unified Remaining Schedule Cards (`Later today` / `More jobs today`):**
   - Honest section title:
     - `"Later today"` when all remaining jobs are scheduled at/after `now` (or when `stats` is present and none are past-start),
     - `"More jobs today"` when any remaining job's scheduled time is already before `now`,
     - `"Today’s jobs"` when summary failed.
   - Add `"See all"` action on `SectionLabel` (`→ Jobs` tab).
   - Replace the `<Card><ListGroup>` + bare `<StatusDot />` with the same clean **stacked flat Job Card** pattern from `JobListScreen` (no orphan top line, full-width 2-line title, `mapPin` + `Suburb · Customer`, clear `StatusText` label + chevron).

- **Pros:** Solves every visual and cognitive contradiction in the screenshot; makes Today & Jobs visually 100% consistent; gives tradies 1-tap Call/Message/Navigate/Open actions without guessing; fixes 3 backend counting edge cases.
- **Cons:** Updates 1 legacy test assertion (`expect(hasText(r, 'Confirmed')).toBe(false)`) in `designResyncJobs.test.tsx:232` because replacing a colour-only dot with text is an intentional UX & WCAG upgrade.

### Option B (Alternative considered): Only remove the orphan hairline & keep the old Hero/Later layout
- **Reason for not choosing it:** Leaves the time paradox (`Next job 5:17 AM` + `Later today 3:17 AM` at `10:50 AM`), hides active job status, keeps the colour-only green dot, and leaves `Call Sarah` & `Open job` unclear.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Replaces the WCAG 1.4.1 colour-only `<StatusDot />` on remaining schedule rows with paired `<StatusText />` (dot + text label).
- Hero card body (`accessibilityRole="button"`, opening `JobDetail`) and primary/secondary action buttons (`Navigate`, `Call`, `Message`, `Open job`) are distinct sibling controls — never nested interactive elements.
- Every timing/status badge (`Past start`, `In 40 min`, `On the way`, `Active job`) is included in the spoken summary so blind/low-vision users get the same situational awareness.

### 3.2. Keyboard & Navigation
- Preserves `CompactHeaderBar` tap-to-scroll-top, `Fab` + `ActionSheet` (`Quick job` / `Full job details`) with focus return to `createButton`, and clean cross-tab navigation (`Jobs`, `Invoices`, `Earnings`, `Calendar`, `Notifications`, `SyncHealth`).

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** `ctaTint` + `ctaTintText`/`text`, `warnTint` + `warnText`, `surface` + `text`/`textMuted` all exceed 4.5:1 in Light & Dark themes.
- **Touch targets:** All Hero action buttons, secondary pills, schedule cards, `StatStrip` items, and header icons meet `≥44pt` (`t.size.touch`).
- **Dynamic Type:** Hero header and secondary action row wrap cleanly at `fontScale > 1.25`.
- **Reduced motion:** Skeletons, `CompactHeaderBar`, and `ActionSheet` honour `useReducedMotion()`.

---

## 4. Verification Plan
- [x] `tradie-mate-api`: `npm run type-check`, `npm test` (including new unit test for `getDashboardStats` covering `ARRIVED`/`INVOICED` in `jobs_today`, `ARRIVED` priority in `next_job`, and `OVERDUE` in `pending_invoices`).
- [x] `tradie-mate-app`: `npm run type-check`, `npm run lint` (`0 errors`), `npm test -- --runInBand` (updating `designResyncJobs.test.tsx:232` for explicit status labels and adding new tests for Active vs Next hero card, `Past start` / `"More jobs today"` time honesty, contextual `Open job` vs `Navigate` primary CTA, `Call`/`Message`/`Open job` action row, `"All done for today"` state, and Light/Dark rendering).

### Verification results · 2026-12-21
- `tradie-mate-api`:
  - `npm run type-check` — PASS
  - `npm test` — PASS (`47 passed | 13 skipped (60)`, `259 passed | 61 skipped (320)`, including `tests/unit/dashboard.stats.test.ts`).
- `tradie-mate-app`:
  - `npm run type-check` — PASS
  - `npm run lint` — PASS (`0 errors`, 21 pre-existing warnings)
  - `npm test -- --runInBand` — PASS (`43/43` suites, `377/377` tests, including `__tests__/screens/todayDashboardUpgrade.test.tsx`).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat after interactive Light/Dark visual preview)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("approve") for Today Command Center redesign and `/tradies/dashboard` API completeness.
