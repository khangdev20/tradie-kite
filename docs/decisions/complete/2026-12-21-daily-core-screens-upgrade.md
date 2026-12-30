# ADR-0068: Daily Core Screens Upgrade (Batch 1) — Calendar, Quick Job, Expenses, Add Expense & Tax Report

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Upgrade `CalendarScreen` to unified Job Cards, card skeleton, honest error state & pull-to-refresh** — Replace the full-screen `ActivityIndicator` with `SkeletonCard` + `SkeletonList`, replace `Alert.alert` load errors with an honest `EmptyState` + `Try again`, frame the calendar in a crisp `surface` card with `useScrollHeader` (`divider="onScroll"`) + `"Today"` quick jump, sort day jobs chronologically, and render day items using the same 3-tier flat Job Cards (`clock` + `duration` | `StatusText`, full-width title, `mapPin` + `Suburb · Customer`) as `Today` and `Jobs`, with an `"Add job"` CTA on empty dates.
- [x] **Upgrade `QuickJobScreen` to `SchedulePickerSheet`, 1-tap quick slots, Card framing & inline validation** — Replace the clunky inline `DateTimeField` with `SchedulePickerSheet` + 1-tap quick schedule presets (`Next slot`, `In 1 hr`, `Tomorrow 8am`, `Tomorrow 9am`) and calculated end-time preview, group fields in flat `Card`s (`Client & location` + `Schedule`), pin `"Add Quick Job"` in `ScreenFooter`, chain `returnKeyType="next"` across inputs, and replace modal `Alert.alert('Fields Required')` with per-field inline validation errors.
- [x] **Upgrade `ExpensesScreen`, `AddExpenseScreen`, and `TaxReportScreen` to Design System v2.2 parity** — Add `useScrollHeader` (`divider="onScroll"`) and pull-to-refresh across all three; frame `ExpensesScreen` items in a flat `surface` `Card` with compact `trash` `IconButton` delete (preserving exact delete `accessibilityLabel` & confirmation) instead of stacked text `"Delete"` buttons; wrap `AddExpenseScreen` in `KeyboardAvoidingView` + flat `Card` sections with quick `Today`/`Yesterday` date chips and fade-backdrop date picker; replace `TaxReportScreen`'s `ActivityIndicator` with `SkeletonList` (keeping its flat `ListGroup` layout with zero `Card`s per `taxReport.test.tsx`) and add a `"Share"` accountant summary action in `NavHeader`.

## Serious impacts
- [x] **Existing test contracts across `designParity.test.tsx`, `expenses.test.tsx`, and `taxReport.test.tsx`** — `designParity.test.tsx:327-348` fills `QuickJobScreen` by `Customer Name`, `Customer Phone`, `Street Address`, presses the `When, …` row to mount `<DateTimePicker>` and call `onValueChange({}, picked)`, and presses `Add Quick Job`. `expenses.test.tsx` asserts `Delete expense from <Supplier>, $<Amount>`, `Tax report, …`, and `AddExpenseScreen` validation strings verbatim. `taxReport.test.tsx:151` asserts `findAllByType(Card)` is `0` when the report is ready. Mitigation: preserve every exact label, prop, validation string, and flat ready-state structure on `TaxReportScreen` while upgrading loading/headers/interaction ergonomics.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `tradie-mate-app` (`CalendarScreen.tsx`, `QuickJobScreen.tsx`, `ExpensesScreen.tsx`, `AddExpenseScreen.tsx`, `TaxReportScreen.tsx`, tests) — zero API or schema changes required.
- **Related spec:** [Product guide](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Native UI](../../specs/2026-12-02-ui-native-package.md), [Design rules](../../design/design-rules.json)
- **Prior decisions:** [ADR-0015 Scope freeze](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0058 Mobile data states](../2026-12-19-mobile-data-states-and-sign-in-accessibility.md), [ADR-0064 Jobs list card redesign](./2026-12-21-jobs-list-card-redesign.md), [ADR-0065 Earnings upgrade](./2026-12-21-earnings-screen-optimization.md), [ADR-0066 New job & Date-Time selector](./2026-12-21-new-job-screen-and-datetime-selector.md), [ADR-0067 Today Command Center](./2026-12-21-today-dashboard-comprehensive-upgrade.md)

---

## 1. Context & Problem to Solve

After upgrading the core tabs (`Today`, `Jobs`, `Invoices`, `Customers`, `Earnings`, `Profile`, `NewJob`), five frequently used daily sub-screens reached directly from `Today` and `Earnings` still lag behind Design System v2.2:

1. **`CalendarScreen` (opened from Today header):** Uses a full-screen `ActivityIndicator`, pops `Alert.alert` on load failure (leaving an empty calendar), renders day jobs as plain `ListRow`s without clock time or `StatusText`, lacks a `"Today"` jump button, and offers no `"Add job"` shortcut on empty days.
2. **`QuickJobScreen` (opened from Today `+` FAB):** Still uses the old inline `DateTimeField` (layout jump, no quick presets, no `Done` button) and generic `Alert.alert('Fields Required')` validation.
3. **`ExpensesScreen`:** Lacks `useScrollHeader` (`divider="onScroll"`) and pull-to-refresh; renders unframed rows where a full `"Delete"` text button sits vertically under every price, bloating row height to `84px+`.
4. **`AddExpenseScreen`:** Lacks `KeyboardAvoidingView`, `useScrollHeader`, and quick `Today`/`Yesterday` date shortcuts; inline calendar jumps layout; errors don't clear while typing.
5. **`TaxReportScreen` (linked from Earnings & Expenses):** Still uses a raw `ActivityIndicator` spinner during loading, lacks `useScrollHeader` (`divider="onScroll"`) and pull-to-refresh, and has no quick way to share the BAS summary with an accountant.

### Constraints
- Zero new packages, API endpoints, or DB tables (ADR-0015).
- Strict compliance with `design-rules.json` v2.2 (flat surfaces, hairlines, fade backdrop on modals, WCAG AA Light & Dark contrast, `useReducedMotion()`).

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Unified Batch 1 Upgrade across all 5 Daily Core screens

1. **`CalendarScreen.tsx`:**
   - Add `useScrollHeader()` (`divider="onScroll"`), `RefreshControl`, and a `"Today"` header action whenever `selectedDate !== todayKey`.
   - Replace `ActivityIndicator` with `SkeletonCard` (`variant="chart"`) + `SkeletonList` (`rows={3}`), and replace `Alert.alert` load errors with honest `EmptyState` + `Try again`.
   - Frame `<Calendar />` in a crisp `surface` card (`1px` `hairline`, `radius.card`).
   - Sort selected day's jobs chronologically (`scheduledAt` asc) and render them using the same 3-tier flat Job Card pattern as `Today` & `Jobs` (`clock` + `duration` | `StatusText`, full-width 2-line title, `mapPin` + `Suburb · Customer` + chevron), plus an `"Add job"` button on the empty day state (`→ Jobs / NewJob`).
2. **`QuickJobScreen.tsx`:**
   - Replace `DateTimeField` with `SchedulePickerSheet` + 1-tap quick schedule presets (`Next slot`, `In 1 hr`, `Today 2pm`, `Tomorrow 8am`, `Tomorrow 9am`) + calculated finish window (`Ends … · 1 hr`).
   - Group form into 2 crisp `surface` Cards (`Client & location`, `Schedule`), pin `"Add Quick Job"` in `ScreenFooter divider`, chain `returnKeyType="next"` across inputs, and validate `Customer Name`, `Customer Phone`, and `Street Address` inline (`accessibilityRole="alert"`).
3. **`ExpensesScreen.tsx`:**
   - Add `useScrollHeader()` (`divider="onScroll"`) and `RefreshControl`.
   - Frame the expense rows inside a clean `surface` `Card` (`borderWidth: 1`, `hairline`), add a subtle `receipt` icon badge on each row, and replace the stacked `"Delete"` text button with a compact `trash` `IconButton` (`color={colors.dangerText}`, keeping exact `accessibilityLabel="Delete expense from ${expenseName(expense)}"`).
4. **`AddExpenseScreen.tsx`:**
   - Wrap in `KeyboardAvoidingView` (`keyboardShouldPersistTaps="handled"`), add `useScrollHeader()` (`divider="onScroll"`), and frame form fields cleanly into `surface` `Card`s (`Details` + `Amount & GST`) with `ScreenFooter divider`.
   - Add 1-tap `Today` / `Yesterday` date pills right under `Date` alongside `DateTimeField` (with `mode="date"`), and clear field errors immediately on edit.
5. **`TaxReportScreen.tsx`:**
   - Add `useScrollHeader()` (`divider="onScroll"`), `RefreshControl`, and a `"Share"` header action (when a non-empty BAS report is ready) using `Share.share` so the owner can text/email the BAS estimate to their accountant.
   - Replace raw `ActivityIndicator` with `SkeletonList` (`rows={4}`, `accessibilityLabel="Loading tax report"`), while preserving the flat `ListGroup` + `KeyValue` layout (zero `<Card>`s in ready state per `taxReport.test.tsx`).

- **Pros:** Brings every daily-use sub-screen off Today & Earnings up to the exact visual, loading, and interaction quality of our upgraded core tabs with zero backend risk.
- **Cons:** Touches 5 screens in one batch; mitigated by keeping all changes strictly inside `tradie-mate-app` and preserving every existing test contract.

### Option B (Alternative considered): Upgrade only `CalendarScreen` and `QuickJobScreen` now
- **Reason for not choosing it:** Earnings (ADR-0065) now links directly into `Expenses` and `TaxReport`, so leaving `TaxReportScreen` with a raw spinner and `ExpensesScreen` with stacked `"Delete"` text buttons breaks visual continuity immediately when tapping those new shortcuts.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Every loading state uses `SkeletonCard` / `SkeletonList` with `accessibilityState={{ busy: true }}` (zero unlabeled spinners).
- `CalendarScreen` day job cards speak title, time, duration, suburb/customer, and status in one coherent `accessibilityLabel`.
- `QuickJobScreen` inline validation errors use `accessibilityRole="alert"` / `accessibilityLiveRegion="polite"`, and `SchedulePickerSheet` uses `accessibilityViewIsModal`.
- `ExpensesScreen` compact delete `IconButton` preserves the exact named `accessibilityLabel` (`"Delete expense from Bunnings, $45.00"`) and named destructive confirmation dialog.

### 3.2. Keyboard & Navigation
- `QuickJobScreen` and `AddExpenseScreen` wrap inputs in `KeyboardAvoidingView`, use `keyboardShouldPersistTaps="handled"`, and chain `returnKeyType="next"`.
- Every screen uses scroll-aware `NavHeader` (`divider="onScroll"`) with clear back/close navigation.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** Flat `surface`/`fill`/`ctaTint` surfaces, `dangerText` trash icon, and `StatusText` badges meet WCAG AA in Light & Dark modes (`design-rules.json` v2.2).
- **Touch targets:** All `IconButton`s (`44×44`), quick schedule/date pills (`minHeight: 36–44`), job cards (`minHeight: 88`), and `ScreenFooter` CTAs (`56pt`) satisfy touch minimums.
- **Reduced motion:** `SchedulePickerSheet` and skeletons honour `useReducedMotion()`.

---

## 4. Verification Plan
- [x] `tradie-mate-app`: `npm run type-check`
- [x] `tradie-mate-app`: `npm run lint` (`0 errors`)
- [x] `tradie-mate-app`: `npm test -- --runInBand` (all existing tests including `expenses.test.tsx`, `taxReport.test.tsx`, `designParity.test.tsx`, `hotfixes.test.tsx` pass, plus new unit tests in `__tests__/screens/dailyCoreUpgrade.test.tsx` covering `CalendarScreen`, `QuickJobScreen`, `ExpensesScreen`, `AddExpenseScreen`, and `TaxReportScreen` in Light & Dark modes).

### Verification results · 2026-12-21
- `tradie-mate-app`:
  - `npm run type-check` — PASS
  - `npm run lint` — PASS (`0 errors`, 21 pre-existing warnings)
  - `npm test -- --runInBand` — PASS (`44/44` suites, `381/381` tests, including `__tests__/screens/dailyCoreUpgrade.test.tsx`).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("approved") for Batch 1 Daily Core screens upgrade.
