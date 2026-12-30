# ADR-0061: Upgrade Today screen header, interactive summary strip, currency formatting, schedule consistency, and active tab highlight

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Highlight the active bottom tab unmistakably** — Give the active `BottomTabBar` item a soft `ctaTint` pill container around the icon (`56×32`, `borderRadius: 16`) paired with brand green `accentText` icon & `600`-weight label (non-colour shape cue + WCAG AA contrast in both Light and Dark modes).
- [x] **Fix AUD currency formatting (`$339.9` → `$339.90`)** — Always format non-whole dollar amounts with 2 decimal places (`$339.90`) while keeping whole dollar totals compact (`$340`), never dropping a trailing zero on cents.
- [x] **Fix `0 Jobs` vs `Later today` contradiction (API + Mobile)** — Convert `Australia/Sydney` day boundaries back to UTC instants via `fromZonedTime` in `GET /tradies/dashboard`, include `IN_PROGRESS` jobs in `next_job` selection, and reconcile `DashboardScreen` so an active job today is promoted to the Next Job hero card and the displayed job count never contradicts visible today jobs.
- [x] **Upgrade Today header & interactive summary metrics** — Style the sync status as a subtle tinted status pill (`ctaTint` / `warnTint` / `fill`), render Calendar and Notifications as `appearance="soft"` circular icon buttons, and add optional `onPress` + `highlight` to `StatStrip` items so tapping **Jobs**, **To invoice**, and **Expected** navigates directly to Jobs, Invoices, and Earnings.
- [x] **Upgrade `Later today` schedule list** — Show job count metadata on `SectionLabel`, frame rows in a clean `ListGroup` with a crisp tabular time column, status indicator, and trailing `chevronRight` so rows clearly afford tapping.

## Serious impacts
- [x] **Misleading job or revenue figures on Today** — Reconciling client schedule data with `/tradies/dashboard` must never invent numbers when either endpoint fails (ADR-0058). Mitigation: reconciliation only runs when both reads succeed; failed reads still trigger `ReadStatus` without faking counts or totals.
- [x] **Timezone regression in `GET /tradies/dashboard`** — Changing day-boundary math affects every tradie's Today count and today revenue query. Mitigation: add unit/integration tests covering AEST/AEDT day boundaries around midnight and `IN_PROGRESS` / recently-started jobs in `tradie-mate-api`.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `tradie-mate-app`, `packages/ui-native`, `tradie-mate-api`
- **Related spec:** [Native UI](../../specs/2026-12-02-ui-native-package.md), [Design rules](../../design/design-rules.json), [Product guide](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md)
- **Prior decisions:** [ADR-0015 Scope freeze](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0058 Mobile data states](../2026-12-19-mobile-data-states-and-sign-in-accessibility.md), [ADR-0059 Mobile headers](../2026-12-21-mobile-header-and-ux-optimization.md), [ADR-0060 Mobile UX overhaul](../2026-12-21-mobile-ux-skeleton-copy-and-account-ia.md)

---

## 1. Context & Problem to Solve

Screenshot review of the Today (`DashboardScreen`) view surfaced four immediate visual and functional issues:

1. **Broken currency format (`$339.9`):** `DashboardScreen` formats AUD with `minimumFractionDigits: 0`, which drops the trailing zero on `.90` and prints `$339.9` instead of `$339.90`.
2. **Contradictory schedule (`0 Jobs` above a `9:00 AM` job today):**
   - `tradie-mate-api/src/routes/tradies/handler.ts` computes `todayStart = startOfDay(toZonedTime(now, AEST))` without converting back via `fromZonedTime`, shifting the DB query window by 10–11 hours on UTC servers. It also excludes `IN_PROGRESS` jobs and jobs whose start time just passed from `next_job`.
   - As a result, `DashboardScreen` displays `0 Jobs`, hides the Next Job hero card, and drops the `9:00 AM` job into `Later today`.
3. **Sparse, non-interactive top metrics & bare utility bar:**
   - `● Online` floats without a chip container next to bare outline Calendar/Bell icons.
   - The 3 summary metrics (`Jobs`, `To invoice`, `Expected`) are static text — tapping `2 To invoice` or `$339.90 Expected` does nothing.
4. **Bare `Later today` rows:**
   - Schedule rows have no count metadata, no status cue, and no chevron to signal that tapping opens job details.
5. **Low-salience active tab in `BottomTabBar`:**
   - Active tab uses `#1A1A1A` text/icon while inactive tabs use `#686660` with no pill or brand accent, making the selected tab hard to distinguish at a glance.

### Constraints
- Stay inside **ADR-0015** boundaries (no new routes, tables, dependencies, or out-of-scope features).
- Comply with **`docs/design/design-rules.json` (v2.2)**: flat canvas/fill tokens, `1px hairline` dividers, no gradients, no new box-shadows, WCAG AA Light & Dark contrast.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Fix API timezone + mobile currency/reconciliation and upgrade Today visual polish & interactivity
- **Currency (`tradie-mate-app/src/screens/dashboard/DashboardScreen.tsx`):**
  - Use `minimumFractionDigits: cents % 100 === 0 ? 0 : 2` and `maximumFractionDigits: 2` so `$340` stays compact and `33990` formats cleanly as `$339.90`.
- **Timezone & Next Job fix (`tradie-mate-api/src/routes/tradies/handler.ts` + `DashboardScreen.tsx`):**
  - Use `fromZonedTime(startOfDay(aestNow), AEST)` and `fromZonedTime(endOfDay(aestNow), AEST)` for today's UTC bounds.
  - Query `next_job` across `['IN_PROGRESS', 'COMMUTING', 'UPCOMING']` (preferring active `IN_PROGRESS` / `COMMUTING` jobs or upcoming jobs from `todayStart` onward so an in-progress or just-started job stays prominent).
  - On `DashboardScreen`, when both `summary` and `schedule` succeed: if `stats.next_job` is null but `schedule.data` contains active today jobs, promote the earliest active today job into the Next Job hero card and display `Math.max(stats.jobs_today, activeTodayCount)` for `Jobs`.
- **Today header polish (`DashboardScreen.tsx`):**
  - Style the sync status button as a rounded pill (`ctaTint` for Online, `warnTint` for Offline/Syncing, `fill` for Connecting) with `minHeight: 36` inside a `44 pt` hit target (`hitSlop`).
  - Render Calendar and Bell with `IconButton appearance="soft"` (44×44 `fill` circles) and a canvas-ringed unread dot on Bell.
- **Interactive `StatStrip` (`packages/ui-native/src/components/ds/StatStrip.tsx` + `DashboardScreen.tsx`):**
  - Add optional `onPress?: () => void`, `accessibilityHint?: string`, and `tone?: 'default' | 'accent'` to `Stat` items, rendering pressable cells with subtle press feedback and optional small trailing `chevronRight` cue when tappable.
  - Wire Today's 3 metrics: `Jobs` → `Jobs` tab, `To invoice` → `Invoices` tab (accent tone when `> 0`), `Expected` → `Profile → Earnings`.
- **`Later today` list polish (`DashboardScreen.tsx`):**
  - Add `meta` job count on `SectionLabel` (e.g. `"1 job"` / `"3 jobs"`).
  - Frame `Later today` rows inside a rounded `fill` card (`ListGroup` inside `Card` or clean hairline list with leading tabular time badge, job title + suburb/customer, status dot + `chevronRight`).
- **Active tab highlight (`packages/ui-native/src/components/ds/BottomTabBar.tsx`):**
  - Wrap the active tab icon in a flat `56×32` pill (`borderRadius: 16`, `backgroundColor: t.colors.ctaTint`), colour the active icon with `t.colors.ctaTintText` (Light `#1F3D2B` — 10.39:1 on `ctaTint`; Dark `#6FBF8A` — 7.03:1 on `darkFill`) and the active label with `t.colors.accentText` (`weight="600"`), while inactive tabs remain `t.colors.textSubtle`. This adds both a clear shape indicator and brand-green highlight without adding shadows or gradients.

- **Advantages:** Fixes both real data bugs (`$339.9` and `0 Jobs` mismatch) and directly elevates the visual polish and usefulness of the primary landing screen while keeping full Design System v2.2 compliance.
- **Disadvantages / Trade-offs:** Touches `tradie-mate-api` in addition to `packages/ui-native` and `tradie-mate-app`, requiring backend type-check and test verification as well.

### Option B (Alternative considered): Client-only visual tweak without fixing `GET /tradies/dashboard`
- **Reason for not choosing it:** Leaves the root UTC/AEST timezone bug in the backend, which would continue returning wrong `jobs_today` and `todayRevenue` figures on other clients and whenever `schedule` hasn't loaded yet.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Interactive `StatStrip` cells use `accessibilityRole="button"`, clear `accessibilityLabel` (e.g. `"To invoice: 2"`), and `accessibilityHint` (`"Opens invoices"`). Non-interactive callers keep static `accessible` views.
- Status pill retains `accessibilityRole="button"`, `accessibilityLabel="Sync status: Online"`, and `accessibilityHint="Opens offline and sync status"`.
- `Later today` rows keep `accessibilityRole="button"` with full spoken time, title, suburb/customer, and status.

### 3.2. Keyboard & Navigation
- Focus order flows naturally: date/status/Calendar/Bell → greeting → 3 interactive stat cells → Next Job card (Navigate / Call) → Later today rows → FAB.
- No new overlays, focus traps, or keyboard shortcuts.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** Tinted status pills (`ctaTint`/`ctaTintText` 10.39:1, `warnTint`/`warnText` 5.78:1), active `BottomTabBar` pill (`ctaTintText` on `ctaTint` 10.39:1 light / 7.03:1 dark, `accentText` on `bg` 6.08:1 light / 8.48:1 dark), soft icon buttons (`text` on `fill` 15.54:1 light / 13.75:1 dark), and accent metric values all exceed AA in Light and Dark themes. The active tab pill provides a non-colour shape cue alongside bold text and brand green.
- **Touch targets:** All interactive controls (sync pill via `hitSlop`, soft icon buttons `44×44` + `hitSlop`, interactive stat cells `minHeight: 56`, schedule rows `minHeight: 60`) exceed 44 pt iOS / 48 dp Android minimums.
- **Reduced motion:** No new animation; press feedback uses crisp opacity change only.

---

## 4. Verification Plan
- [x] `packages/ui-native`: `npm run type-check`, `npm test -- --runInBand`, `npm run check:contrast` (including new interactive `StatStrip` and active `BottomTabBar` pill highlight tests).
- [x] `tradie-mate-app`: `npm run type-check`, `npm run lint` (0 errors), `npm test -- --runInBand` (covering `$339.90` formatting, tappable stats navigation, Today job promotion/reconciliation, and ADR-0058 failure isolation).
- [x] `tradie-mate-api`: `npm run type-check`, `npm test` (covering `getDashboardStats` timezone boundary & `IN_PROGRESS` next job).

### Verification results · 2026-12-21
- `packages/ui-native`: `npm run type-check` passed, `npm test -- --runInBand` passed (44 suites, 420 tests), `npm run check:contrast` passed (Light & Dark WCAG AA).
- `tradie-mate-app`: `npm run type-check` passed, `npm run lint` passed (0 errors, 22 pre-existing warnings), `npm test -- --runInBand` passed (38 suites, 359 tests).
- `tradie-mate-api`: `npm run type-check` passed, `npm test` passed (44 passed, 13 skipped DB-gated integration suites; 252 tests passed, 0 failed).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("duyệt") including BottomTabBar active pill highlight and Today visual/data upgrades.
