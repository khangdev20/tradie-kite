# ADR-0073: In-App Payout Schedule Configuration & Embedded Stripe `<ConnectPayouts />` Management

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Expose live payout schedule on `GET /api/v1/earnings/connect-status` and add `PATCH /api/v1/earnings/payout-schedule` (owner-only) in `tradie-mate-api`** — Read `account.settings.payouts.schedule` (`interval`, `weeklyAnchor`, `monthlyAnchor`, `delayDays`) from Stripe and let owners update their payout schedule directly via `stripe.accounts.update(accountId, { settings: { payouts: { schedule } } })` supporting `daily`, `weekly` (Monday–Friday), `monthly` (day 1–28), and `manual` — validated with strict Zod rules and zero DB migrations.
- [x] **Enable `payouts` component in `POST /api/v1/earnings/connect-session` for embedded `<ConnectPayouts />`** — Extend `createOrganisationStripeAccountSession` to accept an optional `component: 'onboarding' | 'payouts'` (default `'onboarding'` for backwards compatibility) so requesting `'payouts'` enables `components: { payouts: { enabled: true, features: { edit_payout_schedule: true, external_account_collection: true, instant_payouts: true, standard_payouts: true } } }`.
- [x] **Make `Schedule` interactive and replace browser redirect for `Manage Stripe payouts` with an in-app `<ConnectPayouts />` modal on `PayoutSetupScreen`** — Display the real live schedule (e.g. `Daily`, `Weekly · Every Friday`, `Monthly · Day 1`, `Manual`, falling back to `Next business day` only when Stripe is not yet connected); tapping `Schedule` when connected opens a native fade `ActionSheet` to change cadence in 1 tap; tapping `Manage Stripe payouts` (when active + embedded available) opens an in-app `<Modal>` (`NavHeader` leading Close + `<ConnectComponentsProvider>` + `<ConnectPayouts />`) so the entire money lifecycle stays 100% inside the app (retaining `Open in browser` fallback on error or unconfigured key).

## Serious impacts
- [x] **Preserving existing test contracts (`businessResync.test.tsx`, `stripeConnectEmbedded.test.tsx`, `stripe-connect-embedded.test.ts`)** — `businessResync.test.tsx` mounts `PayoutSetupScreen` without `/earnings/connect-status` and asserts the `Payouts` section heading, `Schedule` row, and `ScreenFooter` without divider. `stripeConnectEmbedded.test.tsx` asserts `POST /earnings/connect-session` and `Manage Stripe payouts` once active. Mitigation: default `POST /earnings/connect-session` to `component: 'onboarding'` when body is omitted, keep `"Next business day"` fallback when unconnected, keep `Schedule` row non-destructive and clean, and mock `ConnectPayouts` in `jest.setup.js`.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:**
  - `tradie-mate-api`: `src/services/stripe-account.service.ts`, `src/routes/earnings/index.ts`, `tests/unit/stripe-connect-embedded.test.ts`
  - `tradie-mate-app`: `src/services/stripeConnect.ts`, `src/screens/profile/PayoutSetupScreen.tsx`, `jest.setup.js`, `__tests__/screens/stripeConnectEmbedded.test.tsx`
  - Zero new npm packages, zero DB migrations, zero web breaking changes.
- **Related spec:** [Product guide](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Native UI](../../specs/2026-12-02-ui-native-package.md), [Design rules](../../design/design-rules.json)
- **Prior decisions:** [ADR-0015 Scope freeze](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0057 Mobile design resync](./2026-12-14-app-design-resync.md), [ADR-0072 Stripe Connect Embedded Onboarding](./2026-12-21-stripe-connect-embedded-onboarding.md)

---

## 1. Context & Problem to Solve

After ADR-0072 moved initial Stripe Connect onboarding into the app (`ConnectAccountOnboarding`), two payout management actions still leave the app or remain static:
1. **`Schedule` row on `PayoutSetupScreen`** is hardcoded to `"Next business day"` instead of showing the tradie's real Stripe payout cadence or allowing them to switch between Daily, Weekly, Monthly, and Manual payouts.
2. **`Manage Stripe payouts` CTA (once fully onboarded)** still calls `POST /earnings/connect-onboarding` to open a Stripe Express Dashboard `LoginLink` in Safari/Chrome whenever a tradie wants to inspect Stripe balances, edit their bank account, or review transfer details.

`@stripe/stripe-react-native@^0.65.0` (already installed) exports `<ConnectPayouts />` alongside `<ConnectAccountOnboarding />`, and Stripe's Node SDK (`stripe@^17.0.0`) supports both `stripe.accounts.update(..., { settings: { payouts: { schedule } } })` and `stripe.accountSessions.create({ components: { payouts: { enabled: true, features: ... } } })`.

### Constraints
- Zero new npm packages or DB tables (ADR-0015).
- Owner-only (`role === 'owner'`); non-owners receive `403 FORBIDDEN`.
- Respect `useReducedMotion()`, fade modal backdrop, Light & Dark WCAG AA contrast, and `>= 44x44pt` touch targets.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Native 1-Tap Payout Schedule Sheet + Embedded `<ConnectPayouts />` Modal
1. **Backend (`tradie-mate-api`):**
   - Extend `StripeConnectStatusSummary` (returned by `GET /api/v1/earnings/connect-status`) with `payoutSchedule`:
     ```ts
     payoutSchedule: {
       interval: 'daily' | 'weekly' | 'monthly' | 'manual'
       weeklyAnchor: 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | null
       monthlyAnchor: number | null
       delayDays: number | null
     } | null
     ```
   - Add `PATCH /api/v1/earnings/payout-schedule` (owner-only, Zod-validated):
     - Accepts `{ interval: 'daily' | 'weekly' | 'monthly' | 'manual', weeklyAnchor?: 'monday'|'tuesday'|'wednesday'|'thursday'|'friday', monthlyAnchor?: number (1..28) }`.
     - Updates Stripe Express account via `stripe.accounts.update(accountId, { settings: { payouts: { schedule } } })` and returns the updated `StripeConnectStatusSummary`.
   - Extend `POST /api/v1/earnings/connect-session` to accept optional `{ component?: 'onboarding' | 'payouts' }` (default `'onboarding'`). When `'payouts'`, requests `components: { payouts: { enabled: true, features: { edit_payout_schedule: true, external_account_collection: true, instant_payouts: true, standard_payouts: true } } }`.
2. **Mobile (`tradie-mate-app`):**
   - Export `ConnectPayouts` and `canUseEmbeddedPayouts()` from `src/services/stripeConnect.ts`.
   - On `PayoutSetupScreen.tsx`:
     - Show formatted live schedule on the `Schedule` row (e.g. `Daily`, `Weekly · Every Monday`, `Weekly · Every Friday`, `Monthly · Day 1`, `Manual`, or `Next business day` before Connect is active).
     - When `connectStatus?.connected` is true, make the `Schedule` row tappable (with chevron) opening our fade-backdrop `ActionSheet` with 5 practical Australian tradie presets (`Daily (Next business day)`, `Weekly · Every Monday`, `Weekly · Every Friday`, `Monthly · 1st of month`, `Manual (On demand)`), persisting immediately via `PATCH /earnings/payout-schedule` and announcing the saved schedule to screen readers.
     - When `isFullyActive` and `canUseEmbeddedPayouts()`, pressing **`Manage Stripe payouts`** fetches `POST /earnings/connect-session` (`{ component: 'payouts' }`) and presents an in-app `<Modal>` (`animationType={reducedMotion ? 'none' : 'fade'}`, `accessibilityViewIsModal`, safe-area `<Screen scroll={false}>` with `<NavHeader title="Stripe payouts" leading="close" onLeadingPress={handlePayoutsClose} />` and `<ConnectPayouts style={{ flex: 1 }} />`), refreshing `/earnings/connect-status` when closed!
     - Keep graceful fallback to `POST /earnings/connect-onboarding` (`Open in browser`) if embedded fails or `STRIPE_PUBLISHABLE_KEY` is unconfigured.

- **Pros:** Closes the entire financial loop 100% inside the app (onboarding, schedule, instant payout, payout/bank management); zero new packages; zero extra browser hops; clean fallback safety net.
- **Cons:** Adds 1 new `PATCH` endpoint and 1 modal view to test.

### Option B (Alternative considered): Only add `<ConnectPayouts />` without native `Schedule` picker
- **Reason for not choosing it:** Leaving `Schedule: Next business day` as hardcoded static text on `PayoutSetupScreen` would contradict the real schedule if the tradie changed it inside `<ConnectPayouts />`. Reading live `payoutSchedule` and making `Schedule` directly editable keeps both surfaces 100% synchronized.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- `Schedule` row exposes `accessibilityLabel="Schedule, ${scheduleLabel}"` and `accessibilityHint="Choose how often Stripe pays out to your bank"` when editable.
- Saving a schedule announces `"Payout schedule updated to ${label}."` via `AccessibilityInfo.announceForAccessibility`.
- The `<ConnectPayouts />` modal sets `accessibilityViewIsModal`, includes a standard `<NavHeader title="Stripe payouts" leading="close" />` (`accessibilityLabel="Close"`), and announces status refresh on close.

### 3.2. Keyboard & Navigation
- `ActionSheet` supports backdrop tap and hardware back (`onRequestClose`) to cancel schedule changes.
- `<ConnectPayouts />` modal supports `onRequestClose` and top-left `Close` button to return seamlessly to `PayoutSetupScreen`.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** Both the `ActionSheet` and `<ConnectPayouts />` inherit `@tradiemate/ui-native` Light & Dark palette tokens (`buildConnectAppearance(colors)`).
- **Touch targets:** `Schedule` row (`60pt`), `ActionSheet` rows (`>= 52pt`), `Close` button (`44x44pt`), and `Manage Stripe payouts` CTA (`56pt`) all exceed WCAG AA minimums.
- **Reduced motion:** `<Modal>` and `ActionSheet` use `animationType={reducedMotion ? 'none' : 'fade'}`.

---

## 4. Verification Plan
- [x] `tradie-mate-api`: `npm run type-check` and `npm test` (new unit tests for `payoutSchedule` derivation, `updateOrganisationPayoutSchedule` validation/Stripe update, and `component: 'payouts'` AccountSession creation)
- [x] `tradie-mate-app`: `npm run type-check`, `npm run lint` (`0 errors`), and `npm test -- --runInBand` (all 47 existing suites pass + new tests verifying live `Schedule` display, 1-tap `PATCH /earnings/payout-schedule` update, and in-app `<ConnectPayouts />` modal open/close/refresh in Light & Dark modes)

### Verification results · 2026-12-21
- `tradie-mate-api`: `npm run type-check` PASS; `npm test` PASS (`48 passed | 13 DB-gated skipped (61)`, `266 passed tests`)
- `tradie-mate-app`: `npm run type-check` PASS; `npm run lint` PASS (`0 errors`, `18 warnings`); `npm test -- --runInBand` PASS (`47/47` suites, `400/400` tests)

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("duyệt nhé") for in-app payout schedule configuration and embedded `<ConnectPayouts />` modal.
