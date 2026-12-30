# ADR-0065: Optimize Earnings Screen — Accurate Timezone & Overdue Stats, Interactive Chart, GST Breakdown, and Connected Shortcuts

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Fix Sydney timezone & overdue pending calculation in `GET /api/v1/earnings/stats`, plus additive GST/Net breakdown** — Convert `periodStart`/`periodEnd` with `fromZonedTime(..., 'Australia/Sydney')`, include both `SENT` and `OVERDUE` invoices in `pendingPayout`, and return additive `netEarned` (`subtotalCents`) and `gstCollected` (`gstCents`) from the existing `paidInvoices` query (zero schema changes, zero extra queries).
- [x] **Upgrade `EarningsScreen` with interactive tap-to-inspect bar chart & honest loading/error states** — Make chart bars tappable (`Pressable` preserving exact `"<label>, $<amount>"` `accessibilityLabel`) to inspect any day/month total with a live readout bar and peak scale label; guard rapid `Week / Month / Year` switching against race conditions; replace jarring `Alert.alert` + fake `$0.00` fallback on stats failure with an honest inline `EmptyState` / retry `Banner`.
- [x] **Connect `EarningsScreen` to real financial workflows (`Recent` invoices, `Expenses`, `TaxReport`, `PayoutSetup`)** — Show customer/job names on tappable `Recent` invoice rows (`→ Invoices / InvoiceDetail`) with a `"See all"` link, add role-aware quick shortcuts to `Expenses` (owner/manager) and `Tax report` (owner), frame the Early Payout CTA in a clean `Card` with a `"Payout settings"` link (`→ PayoutSetup`), replace the raw `ActivityIndicator` in Payouts with `SkeletonList`, and add scroll-aware `NavHeader` (`divider="onScroll"`).

## Serious impacts
- [x] **Existing `EarningsScreen` test contracts & role gating** — Several test suites (`earningsPayouts.test.tsx`, `moneyResync.test.tsx`, `designParity.test.tsx`, `hotfixes.test.tsx`) assert exact bar `accessibilityLabel`s (`21, $50.00`), `testID="earnings-chart-baseline"`, `HERO_LABELS`, `StatStrip` labels (`Jobs`, `Avg job`, `Pending`), `Request Early Payout` confirmation flow, and strict hiding of `/earnings/payouts` for `manager`/`tradie`. Mitigation: preserve every contract verbatim and add explicit role tests for new shortcuts (`Expenses` hidden for `tradie`, `Tax report` & `Payout settings` owner-only).
- [x] **Honest GST display (ADR-0058)** — Never invent or estimate GST on the client when the API does not return `gstCollected` / `netEarned` (e.g., older payloads or mocked stubs). Mitigation: render the `Ex-GST · GST` breakdown strip only when `typeof data.netEarned === 'number' && typeof data.gstCollected === 'number'`.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `tradie-mate-api` (`src/routes/earnings/index.ts`), `tradie-mate-app` (`src/screens/earnings/EarningsScreen.tsx`, tests)
- **Related spec:** [Product guide](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Native UI](../../specs/2026-12-02-ui-native-package.md), [Design rules](../../design/design-rules.json)
- **Prior decisions:** [ADR-0015 Scope freeze](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0057 App design resync](./2026-12-14-app-design-resync.md), [ADR-0058 Mobile data states](../2026-12-19-mobile-data-states-and-sign-in-accessibility.md), [ADR-0060 Mobile UX overhaul](../2026-12-21-mobile-ux-skeleton-copy-and-account-ia.md), [ADR-0061 Today dashboard upgrade](./2026-12-21-today-dashboard-visual-and-data-upgrade.md), [ADR-0063 Invoice & Customer upgrade](../2026-12-21-invoice-and-customer-management-upgrade.md)

---

## 1. Context & Problem to Solve

Auditing both `tradie-mate-api/src/routes/earnings/index.ts` and `tradie-mate-app/src/screens/earnings/EarningsScreen.tsx` revealed both backend accuracy bugs and mobile UX gaps:

### Backend accuracy gaps
1. **Sydney timezone boundary bug (`GET /api/v1/earnings/stats`):** Period boundaries (`startOfWeek`, `startOfMonth`, `startOfYear`) are computed on `toZonedTime(nowUtc, 'Australia/Sydney')` without converting back via `fromZonedTime(..., 'Australia/Sydney')`, shifting SQL date bounds by 10–11 hours on UTC servers.
2. **Overdue invoices dropped from `pendingPayout`:** The SQL query filters only `status = 'SENT'`, so as soon as an invoice becomes `OVERDUE`, it disappears from the tradie's Pending balance on Earnings (contradicting `InvoiceListScreen`'s "To collect").
3. **No GST / Ex-GST breakdown:** Hero text says `"Earned this month, incl. GST"`, but the API omits `subtotalCents` (`netEarned`) and `gstCents` (`gstCollected`) even though both columns are on the same `invoices` table.

### Mobile UX & visual gaps (`EarningsScreen`)
1. **Race conditions & dishonest error fallback:** Switching `Week / Month / Year` shows no loading cue and has no stale-response guard; a failed stats fetch shows `Alert.alert` and falls through to misleading `$0.00` numbers (violating ADR-0058).
2. **Non-interactive chart with no scale or empty state:** Users cannot tap a bar to inspect that day/month's dollar amount, there is no peak scale label, and a zero-earning period renders a flat unlabeled grey line.
3. **Disconnected, passive `Recent` invoices:** Rows are non-tappable `<View>`s showing only bare `INV-0040` numbers (ignoring `customerName` / `jobTitle` already returned by `GET /invoices` after ADR-0063) with no `"See all"` link to Invoices.
4. **Missing quick links & unpolished Payouts section:** No direct shortcuts to `Expenses` or `TaxReport` (which live in the same Profile stack), Payouts still uses a raw `<ActivityIndicator />` instead of `SkeletonList`, the Early Payout button sits unframed with no link to `PayoutSetup`, and `NavHeader` lacks `divider="onScroll"`.

### Constraints
- Zero new packages, tables, or routes (ADR-0015).
- Strict compliance with `design-rules.json` v2.2 (flat surfaces, hairlines, no gradients/drop shadows, WCAG AA Light & Dark contrast) and all existing Earnings unit tests.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Backend accuracy fix + Interactive, Connected `EarningsScreen`

#### 2.1. Backend (`tradie-mate-api/src/routes/earnings/index.ts`)
- Convert `periodStart` and `periodEnd` using `fromZonedTime(..., SYDNEY_TZ)` (keeping Sydney local day/week/month/year boundaries accurate on UTC servers).
- Compute `pendingPayout` using `inArray(invoices.status, ['SENT', 'OVERDUE'])`.
- Select `subtotalCents` and `gstCents` alongside `totalCents` and `paidAt` on the existing paid-invoices query, returning additive `netEarned` and `gstCollected` fields in `/earnings/stats`.

#### 2.2. Mobile (`tradie-mate-app/src/screens/earnings/EarningsScreen.tsx`)
- **Header & Honest Data States:**
  - Add `useScrollHeader()` (`divider="onScroll"`) on `NavHeader`.
  - Track active fetch with a request counter ref so rapid `Week ↔ Month ↔ Year` switches never apply stale responses; show subtle updating feedback while switching periods.
  - On initial stats failure (no data loaded), render `EmptyState` (`Couldn’t load earnings` + `Try again`); on refresh/period-switch error with existing data, show an inline `Banner` (`tone="warning"`) with retry instead of `Alert.alert`.
- **Hero + GST Strip + Interactive Chart Card:**
  - Keep `SegmentedControl` (`Week / Month / Year`) and `HeroValue` (`Earned this week/month/year, incl. GST`).
  - When API provides `netEarned` & `gstCollected`, show a concise muted breakdown row (`Ex-GST $x · GST $y`) right below the Hero.
  - Frame the bar chart in a clean flat `Card` (`tone="surface"`, `hairline` border) with:
    - Top header row showing either the **selected bar readout** (e.g. `"21 · $50.00"`, `tone="accent"`, with a subtle tap-to-clear affordance) or the **period peak** (`Peak $620.00` when earnings > 0, or `"No paid invoices in this period"` when all bars are 0).
    - Tappable bar slots (`Pressable` with `accessibilityRole="button"` and `accessibilityLabel="${item.label}, ${formatAUD(item.amount)}"` — preserving `designParity.test.tsx:291`) that highlight the tapped bar in `accent`.
    - Preserve `testID="earnings-chart-baseline"` and smart x-axis label thinning for 30/31-day month views.
- **StatStrip + Quick Financial Shortcuts:**
  - Keep `StatStrip` (`Jobs`, `Avg job`, `Pending`), making `Pending` tappable (`→ Invoices` tab) when `pendingPayout > 0`.
  - Add role-aware flat quick-action tiles below `StatStrip`:
    - **Expenses** (`owner` & `manager`) → `navigation.navigate('Expenses')`
    - **Tax & BAS** (`owner` only) → `navigation.navigate('TaxReport')`
- **Actionable `Recent` Invoices Card:**
  - `SectionLabel label="Recent"` with right action `"See all"` (`→ Invoices` tab).
  - Wrap rows in a flat `Card` using tappable `ListRow`s (`chevron`) showing `customerName || jobTitle || invoiceNumber` as primary title and `[invoiceNumber, paidDate or status]` as subtitle (preserving `INV-xxxx` and `StatusText` for unpaid invoices), tapping through to `Invoices → InvoiceDetail`.
- **Framed Payout Card & Skeleton Payout History:**
  - Frame `"Request Early Payout"` in a flat `Card` (`tone="surface"`) with a `bank` icon header, `"Instant transfer. Fees may apply."`, and a `"Payout settings"` text button (`→ PayoutSetup`) for owners.
  - Replace `<ActivityIndicator />` in Payouts loading state with `SkeletonList` (`rows={3}`), and frame payout history rows cleanly in a flat `Card`.

- **Pros:** Fixes 2 real money-accuracy bugs on the backend, turns Earnings from a static read-only page into an interactive financial hub (tap chart bars, drill into recent invoices, jump to Expenses / Tax / Payout Setup), and harmonizes loading/error/card language with the rest of the app.
- **Cons:** Slightly more vertical content (adding 1 compact shortcut row and card framing around Chart & Payout CTA); kept tight and scannable with zero extra API calls.

### Option B (Alternative considered): Visual polish on `EarningsScreen` only (no backend fixes)
- **Reason for not choosing it:** Leaving `pendingPayout` excluding `OVERDUE` invoices and leaving Sydney timezone shifted by 10–11h on UTC servers makes the numbers on the polished screen actively contradict `InvoiceListScreen` and the tradie's real Sydney calendar.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Every chart bar slot keeps `accessibilityRole="button"`, `accessibilityLabel="${item.label}, ${formatAUD(item.amount)}"`, and `accessibilityState={{ selected }}`; tapping announces the selected bar total via `accessibilityLiveRegion="polite"` on the chart readout.
- All financial shortcuts (`Expenses`, `Tax & BAS`, `Payout settings`, `See all` invoices) and recent invoice rows use `accessibilityRole="button"` with explicit labels and chevrons.
- Loading states use `SkeletonCard` / `SkeletonStatStrip` / `SkeletonList` with `accessibilityState={{ busy: true }}` instead of raw spinners.
- Error states use `EmptyState` / `Banner` with `accessibilityRole="alert"` / polite live regions instead of blocking modal alerts.

### 3.2. Keyboard & Navigation
- Cross-links (`Expenses`, `TaxReport`, `PayoutSetup`, `Invoices → InvoiceDetail`) use existing stack/tab navigation routes with clean back navigation.
- Scroll header divider updates smoothly on scroll without trapping focus.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** Flat `surface` / `fill` / `ctaTint` surfaces with `text` / `textMuted` / `accentText` / `ctaTintText` meet WCAG AA in both Light & Dark themes (`design-rules.json` v2.2).
- **Touch targets:** All buttons, shortcut tiles, recent invoice rows (`minHeight: 60`), and chart bar tap zones (`height: 90`) provide generous touch areas; narrow 31-day chart bars include vertical `hitSlop` and clean selection feedback.
- **Reduced motion:** Chart selection and skeletons respect `useReducedMotion()` (immediate colour change, static skeleton when reduce motion is enabled).

---

## 4. Verification Plan
- [x] `tradie-mate-api`: `npm run type-check`, `npm test` (including new unit tests for `/earnings/stats` Sydney `fromZonedTime` boundaries, `SENT` + `OVERDUE` `pendingPayout`, and additive `netEarned` / `gstCollected`).
- [x] `tradie-mate-app`: `npm run type-check`, `npm run lint` (`0 errors`), `npm test -- --runInBand` (all existing Earnings tests pass plus new unit tests for interactive bar selection, GST breakdown display, error/retry states, tappable recent invoices, role-gated shortcuts, and Light/Dark rendering).

### Verification results · 2026-12-21
- `tradie-mate-api`:
  - `npm run type-check` — PASS
  - `npm test` — PASS (`46 passed | 13 skipped (59)`, `258 passed | 61 skipped (319)`, including `tests/unit/earnings.stats.test.ts`).
- `tradie-mate-app`:
  - `npm run type-check` — PASS
  - `npm run lint` — PASS (`0 errors`, 21 pre-existing warnings)
  - `npm test -- --runInBand` — PASS (`41/41` suites, `373/373` tests, including 3 new tests in `__tests__/screens/earningsUpgrade.test.tsx`).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("approve") for Earnings API accuracy fixes and mobile `EarningsScreen` upgrade.
