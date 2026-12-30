# ADR-0072: Built-In Stripe Connect Embedded Onboarding (`ConnectAccountOnboarding`) & Live Payout Status

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Add `POST /api/v1/earnings/connect-session` and `GET /api/v1/earnings/connect-status` to `tradie-mate-api`** — Create short-lived Stripe `AccountSession` tokens (`components: { account_onboarding: { enabled: true } }`) for the organisation's AU Express Connected Account (owner-only), and expose live Connect verification status (`identityStatus`, `bankStatus`, `detailsSubmitted`, `chargesEnabled`, `payoutsEnabled`, `requirementsCurrentlyDue`) while keeping the existing `POST /api/v1/earnings/connect-onboarding` (`AccountLink` / `LoginLink`) endpoint 100% intact for web sign-up and fallback.
- [x] **Embed Stripe Connect onboarding natively inside `PayoutSetupScreen` using `@stripe/stripe-react-native`** — Use the already-installed `@stripe/stripe-react-native@^0.65.0` (`loadConnectAndInitialize`, `ConnectComponentsProvider`, `ConnectAccountOnboarding`) with zero new npm packages. Present a full-screen native in-app onboarding modal styled with TradieMate's Light & Dark tokens (`#2E6B45` accent, flat surfaces, hairlines), refresh live status automatically in `onExit`, and fall back gracefully to `POST /earnings/connect-onboarding` (`Linking.openURL`) if `STRIPE_PUBLISHABLE_KEY` is unconfigured, the account is already fully active (Express Dashboard login), or embedded load fails.
- [x] **Replace sample identity/bank statuses on `PayoutSetupScreen` with live Stripe status (when loaded) and polish header (`divider="onScroll"`)** — Show real `Done` / `In review` / `To do` badges from `GET /earnings/connect-status` (falling back to ADR-0057 dev-only sample / release-blank behavior only when the status endpoint is unavailable), and surface an inline error `Banner` with a `Try in browser` fallback option if embedded loading fails.

## Serious impacts
- [x] **Stripe publishable key alignment (`STRIPE_PUBLISHABLE_KEY` vs `STRIPE_SECRET_KEY`)** — Stripe Connect embedded components require `tradie-mate-app`'s `STRIPE_PUBLISHABLE_KEY` (`pk_test_...` / `pk_live_...`) to belong to the exact same Stripe account as `tradie-mate-api`'s `STRIPE_SECRET_KEY`. Mitigation: check that `AppConfig.stripePublishableKey` is a non-placeholder `pk_...` key before launching embedded onboarding, and automatically fall back to the hosted `AccountLink` URL (`POST /earnings/connect-onboarding`) if the key is missing or `onLoadError` fires.
- [x] **Preserving existing web & mobile test contracts (`businessResync.test.tsx`, `cors-policy.ts`)** — `tradie-mate-web` calls `POST /api/v1/earnings/connect-onboarding` (whitelisted in `CREDENTIALED_WEB_PATHS`), and `businessResync.test.tsx` tests `PayoutSetupScreen` without a configured `STRIPE_PUBLISHABLE_KEY`, expecting fallback to `POST /earnings/connect-onboarding` + `Linking.openURL`. Mitigation: keep `POST /earnings/connect-onboarding` unchanged, mock Connect components in `jest.setup.js`, and keep `businessResync.test.tsx` passing while adding dedicated embedded-onboarding tests.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:**
  - `tradie-mate-api`: `src/services/stripe-account.service.ts`, `src/routes/earnings/index.ts`, API unit tests
  - `tradie-mate-app`: `src/services/stripeConnect.ts` (new helper), `src/screens/profile/PayoutSetupScreen.tsx`, `jest.setup.js`, screen unit tests
  - Zero new npm packages, zero DB migrations, zero web breaking changes.
- **Related spec:** [Product guide](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Native UI](../../specs/2026-12-02-ui-native-package.md), [Design rules](../../design/design-rules.json)
- **Prior decisions:** [ADR-0015 Scope freeze](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0057 Mobile design resync](./2026-12-14-app-design-resync.md)

---

## 1. Context & Problem to Solve

Currently, when a tradie taps **Continue with Stripe**, **Identity check**, or **Bank account** on `PayoutSetupScreen` (`Get paid`), the app calls `POST /api/v1/earnings/connect-onboarding` to create a hosted Stripe `AccountLink` and opens an external browser (`Linking.openURL(data.url)`):
1. Leaving the app to Safari/Chrome breaks the native experience and forces tradies to manually switch back to TradieMate after finishing onboarding.
2. `PayoutSetupScreen` currently has no backend endpoint to read real Stripe Connect `identity` and `bank` completion status, so release builds display blank status badges and dev builds rely on static sample data (ADR-0057).

Checking our installed dependencies confirms that `@stripe/stripe-react-native@^0.65.0` is **already installed** in `tradie-mate-app` and natively bundles `loadConnectAndInitialize`, `ConnectComponentsProvider`, and `ConnectAccountOnboarding` (including iOS `ConnectAccountOnboardingViewController.swift` and Android modal views).

### Constraints
- Zero new packages, DB tables, or Custom Connect compliance liability (ADR-0015).
- Keep Stripe Express (`type: 'express'`, `country: 'AU'`) so Stripe continues owning AUSTRAC/KYC verification, identity document capture, and bank detail custody.
- Never log or persist `AccountSession.client_secret`.
- Owner-only access (`role === 'owner'`); managers and tradies receive `403 FORBIDDEN`.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Stripe Connect Embedded Onboarding (`ConnectAccountOnboarding`) + Live Status Endpoint + Hosted Fallback
1. **Backend (`tradie-mate-api`):**
   - Extract `getOrganisationStripeStatus(orgId)` and `createOrganisationStripeAccountSession(orgId, email)` in `src/services/stripe-account.service.ts`.
   - `GET /api/v1/earnings/connect-status` (owner-only): returns `{ connected, accountId, detailsSubmitted, chargesEnabled, payoutsEnabled, identityStatus: 'done' | 'in_review' | 'todo', bankStatus: 'done' | 'todo', requirementsCurrentlyDue }`.
   - `POST /api/v1/earnings/connect-session` (owner-only): calls `connectOrganisationStripe` + `stripe.accountSessions.create({ account: account.id, components: { account_onboarding: { enabled: true } } })` and returns `{ clientSecret, accountId, expiresAt, detailsSubmitted, chargesEnabled, payoutsEnabled }`.
   - Keep `POST /api/v1/earnings/connect-onboarding` completely intact.
2. **Mobile (`tradie-mate-app`):**
   - Create `src/services/stripeConnect.ts` encapsulating:
     - Checking embedded availability (`canUseEmbeddedConnect()` — verifies real `pk_` publishable key and SDK exports).
     - Building theme-matched `AppearanceOptions` from `@tradiemate/ui-native` tokens (`colorPrimary`, `colorBackground`, `colorText`, `colorSecondaryText`, `colorDanger`, `buttonPrimaryColorBackground`, `buttonPrimaryColorText`, `formBackgroundColor`, `colorBorder`, `borderRadius: '12px'`, `buttonBorderRadius: '12px'`).
   - Upgrade `PayoutSetupScreen.tsx`:
     - Add `useScrollHeader()` + `NavHeader` (`divider="onScroll"`).
     - Fetch `/onboarding/status` and `/earnings/connect-status` on mount and whenever onboarding exits.
     - On **Continue with Stripe** / **Identity check** / **Bank account**:
       - If already fully enabled (`detailsSubmitted && chargesEnabled && payoutsEnabled`), open Express Dashboard login link via `POST /earnings/connect-onboarding` (label switches to `Manage Stripe payouts`).
       - Otherwise, if embedded Connect is available, launch `<ConnectComponentsProvider>` + `<ConnectAccountOnboarding title="Get paid setup" collectionOptions={{ fields: 'currently_due', futureRequirements: 'include' }} onExit={handleEmbeddedExit} onLoadError={handleEmbeddedError} />` in-app!
       - If embedded Connect is unavailable or errors, fall back cleanly to `POST /earnings/connect-onboarding` (`Linking.openURL`).

- **Pros:** 100% in-app native onboarding flow; matches TradieMate Light & Dark theme; zero new dependencies; Stripe retains full KYC/bank custody & AUSTRAC compliance; live checklist statuses replace guesswork; graceful browser fallback prevents dead-ends.
- **Cons:** Stripe Express accounts still show a quick Stripe SMS/email verification step inside the embedded modal (mandatory by Stripe for Express payout protection).

### Option B (Alternative considered): Fully custom React Native KYC & bank forms (Custom Connect)
- **Reason for not choosing it:** Requires switching from Express to Custom Connect (`controller.requirement_collection = 'application'`), building and maintaining dozens of AU KYC fields, document capture/upload pipelines, and shifting fraud/regulatory/loss liability onto TradieMate.

### Option C (Alternative considered): Render hosted `AccountLink` inside `react-native-webview`
- **Reason for not choosing it:** Stripe blocks or degrades camera KYC and passkey verification inside generic WebViews, cannot apply TradieMate appearance tokens, and provides worse native modal ergonomics than `ConnectAccountOnboarding`.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- `PayoutSetupScreen` announces onboarding completion (`"Payout setup closed. Refreshing your status."`) and errors via `AccessibilityInfo.announceForAccessibility`.
- Each checklist `ListRow` announces its live status (`"Identity check, Driver licence, Done"` / `"In review"` / `"To do"`) and updates `accessibilityHint` accurately (`"Opens Stripe setup in app"` when embedded is active vs `"Opens Stripe in your browser"` on fallback).
- The native `ConnectAccountOnboarding` modal uses UIKit navigation bar (iOS) / accessible RN Modal header (Android) with an explicit Close/Exit control wired to `onExit`.

### 3.2. Keyboard & Navigation
- `ConnectAccountOnboarding` runs inside a native full-screen modal with built-in keyboard scrolling and form navigation; closing returns focus cleanly to `PayoutSetupScreen` and refreshes checklist state without losing navigation stack position.
- `NavHeader` preserves standard back navigation (`Go back`) with `divider="onScroll"`.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** Both `PayoutSetupScreen` and the Stripe embedded `AppearanceOptions` map directly from verified Light & Dark `@tradiemate/ui-native` tokens (`colors.accent`, `colors.onAccent`, `colors.bg`, `colors.surface`, `colors.text`, `colors.textMuted`, `colors.dangerText`), ensuring WCAG AA contrast in both color schemes.
- **Touch targets:** All `ListRow` rows (`>= 60pt`), `Button` CTA (`56pt`), and error fallback `Banner` (`>= 44pt`) meet motor accessibility standards.
- **Reduced motion:** Native modal presentation respects OS Reduce Motion settings; no custom decorative animations are added.

---

## 4. Verification Plan
- [x] `tradie-mate-api`: `npm run type-check` and `npm test` (including new unit tests for `POST /earnings/connect-session`, `GET /earnings/connect-status`, owner-only 403 guard, and status derivation from Stripe `requirements`)
- [x] `tradie-mate-app`: `npm run type-check`, `npm run lint` (`0 errors`), and `npm test -- --runInBand` (all 46 existing suites including `businessResync.test.tsx` pass + new tests covering embedded `ConnectAccountOnboarding` open/exit/refresh, live status mapping, and graceful fallback on load error in Light & Dark modes)

### Verification results · 2026-12-21
- `tradie-mate-api`: `npm run type-check` PASS; `npm test` PASS (`48 passed | 13 DB-gated skipped (61)`, `264 passed tests` including 5 new tests in `stripe-connect-embedded.test.ts`)
- `tradie-mate-app`: `npm run type-check` PASS; `npm run lint` PASS (`0 errors`, `18 warnings`); `npm test -- --runInBand` PASS (`47/47` suites, `399/399` tests including 4 new tests in `stripeConnectEmbedded.test.tsx` and existing `businessResync.test.tsx`)

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("approved") for Stripe Connect Embedded Onboarding & live status endpoints.
