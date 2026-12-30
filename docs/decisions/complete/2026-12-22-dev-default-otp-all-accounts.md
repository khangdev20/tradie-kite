# ADR-0079: Development-Only Default OTP (`000000`) for All Accounts Across Better Auth & Mobile Routes

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Extend `tradie-mate-api`'s existing `AUTH_DEV_MOCK=1` (development-only) gate to Better Auth's `phoneNumber` plugin (`src/config/auth.ts`) so **any valid Australian mobile number** (`+614xxxxxxxx`) can complete phone OTP verification using the 6-digit default code `000000` across Web (`/sign-in`, `/join`) and Mobile (`/auth/otp/send`, `/auth/otp/verify`) without requiring Twilio SMS delivery.
- [x] Keep **zero database schema changes** (no production column added to `user` or `tradies`). Enforce the bypass strictly behind `env.NODE_ENV === 'development' && env.AUTH_DEV_MOCK === '1'` (which `src/config/env.ts` already hard-rejects outside `development` and resets to `0` during `NODE_ENV=test`).
- [x] Route all phone numbers (including `+61412345678`) through Better Auth's real verification, session, and `ensureTradie` lifecycle in dev mock mode (requiring an active, unexpired verification record created by `send-otp`, rejecting wrong codes like `111111`, and issuing real HttpOnly cookies / bearer tokens rather than a hardcoded mock UUID).
- [x] Update `docs/qa/test-credentials.csv` so all seeded and fresh onboarding test accounts clearly list `otp_code = 000000` for local testing.

## Serious impacts
- [ ] **Risk of OTP bypass leaking into staging or production:** Accepting a fixed OTP (`000000`) outside local development would allow complete account takeover for any phone-based account. *Mitigation:* Gate both `sendOTP` skip and `verifyOTP` registration strictly on `env.NODE_ENV === 'development' && env.AUTH_DEV_MOCK === '1'`. `src/config/env.ts` already fails process startup via Zod if `AUTH_DEV_MOCK=1` whenever `NODE_ENV !== 'development'`, and defaults `AUTH_DEV_MOCK` to `'0'`. Outside dev mock mode, `verifyOTP` is left `undefined` so Better Auth runs its unmodified cryptographic DB verification.
- [ ] **Skipping `send-otp` or bypassing rate limits / phone validation:** Allowing `verify` without a prior `send-otp` could mask broken normalization, rate limiting, or expired-OTP handling during QA. *Mitigation:* Keep Better Auth's `before` hook (`normalizeAustralianPhone` + `reserveOtpSend` Redis rate limiter) active, and in the dev-only `verifyOTP` check that an unexpired verification record exists for that normalized phone before accepting `000000`.

## Metadata
- **Date created:** 2026-12-22
- **Scope of impact:** `tradie-mate-api` (`src/config/auth.ts`, `src/routes/auth/handler.ts`, `tests/unit/auth.otp.test.ts`), `docs/qa/test-credentials.csv`. No DB migrations, no UI changes, no changes to `tradie-mate-web`, `tradie-mate-app`, `tradie-mate-business`, or `packages/*`.
- **Related spec:** [ADR Auth Step 1 Hardening](../2026-11-30-auth-step-1-hardening.md)

---

## 1. Context & Problem to Solve

Currently, local QA testing of fresh tradie onboarding (`/join` on web and mobile onboarding) and phone sign-in (`/sign-in`) is blocked whenever Twilio is unconfigured or when testing arbitrary Australian mobile numbers:
- `src/routes/auth/handler.ts` only mocks OTP `000000` for a single hardcoded phone number (`+61412345678`) on the legacy/mobile `/auth/otp/*` endpoints, returning a synthetic `mock-token-new` bound to `AUTH_DEV_MOCK_USER_ID`.
- Web `/sign-in` and `/join` call Better Auth directly (`/api/auth/phone-number/send-otp` and `/api/auth/phone-number/verify`), which has **no** `AUTH_DEV_MOCK` branch and always attempts to send a real Twilio SMS (returning `503 OTP_UNAVAILABLE` if Twilio is unavailable).

The owner requested enabling a default OTP in development so **any account** can complete phone OTP verification locally, alongside updating the QA credentials CSV.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Dev-Only Default OTP (`000000`) in Better Auth `phoneNumber` Plugin Behind `AUTH_DEV_MOCK=1`
- **Technical description:**
  - Export `DEV_DEFAULT_OTP_CODE = '000000'` and `isDevAuthMockEnabled()` (`env.NODE_ENV === 'development' && env.AUTH_DEV_MOCK === '1'`) from `tradie-mate-api/src/config/auth.ts`.
  - In Better Auth's `phoneNumber({ ... })` plugin (`src/config/auth.ts`):
    - In `sendOTP`: if `isDevAuthMockEnabled()`, skip `sendOtpSms(...)` and return immediately (the 5-minute verification row is still created by Better Auth).
    - Register `verifyOTP` **only** when `isDevAuthMockEnabled()` is `true`: look up the pending verification record via `ctx?.context.internalAdapter.findVerificationValue(phoneNumber)`, verify it exists and has not expired (`expiresAt >= now`), and return `code === DEV_DEFAULT_OTP_CODE`. Better Auth then deletes the verification row and runs its real user/session/cookie/tradie provisioning flow.
  - In `tradie-mate-api/src/routes/auth/handler.ts`:
    - Remove the `+61412345678`-only OTP shortcut so both `/auth/otp/send` + `/auth/otp/verify` and `/api/auth/phone-number/*` share the single Better Auth dev OTP path for **every** valid Australian mobile number (issuing real sessions and matching the seeded Dave Plumber UUID when signing in with `+61412345678`).
    - Keep `mock-token-*` bearer acceptance and `emailLoginHandler` dev fixture (`test@tradiemate.com` / `Password123!`) untouched for existing Swagger/dev workflows.
  - Add unit tests in `tradie-mate-api/tests/unit/auth.otp.test.ts` verifying:
    1. When `AUTH_DEV_MOCK=0` (default/test/prod), `000000` is rejected and real Twilio SMS + DB OTP verification is enforced.
    2. When `NODE_ENV=development` and `AUTH_DEV_MOCK=1`, any normalized AU mobile number succeeds through `send-otp` → `verify` with `000000` without calling Twilio, rejects wrong codes (`111111`), and rejects verification without an unexpired `send-otp` record.
  - Update `docs/qa/test-credentials.csv` `otp_code` column to `000000` across all dev test accounts and note `AUTH_DEV_MOCK=1`.
- **Advantages:**
  - Zero DB migration or production schema footprint.
  - Unifies Web (`/sign-in`, `/join`) and Mobile (`/auth/otp/*`) on one real Better Auth session lifecycle.
  - Hard fail-closed outside `NODE_ENV=development` via existing Zod startup guard.
- **Disadvantages / Trade-offs:**
  - Requires `AUTH_DEV_MOCK=1` in local `tradie-mate-api/.env` (still defaults to `0` for safety).
  - Because `verifyOTP` is evaluated inside Better Auth's plugin config, `isDevAuthMockEnabled()` is checked at startup (restart API after toggling `AUTH_DEV_MOCK`).
- **Risks & mitigations:**
  - *Accidental production enablement:* Blocked at startup by `src/config/env.ts` (`AUTH_DEV_MOCK=1 requires NODE_ENV=development`).
  - *Auth test regressions:* Keep `NODE_ENV=test` forcing `AUTH_DEV_MOCK=0` globally; test the dev mock branch in isolation without leaking env mutations.

### Option B (Alternative considered): Add a `dev_default_otp` Boolean Column to `tradies` / `user` Table
- **Reason for not choosing it:** Pollutes the production database schema with a development-only test flag, requires a migration, and does not work before a `user` row exists (fresh phone onboarding creates the user only *during* `verify`).

---

## 3. Pre-Decision Human Accessibility & UX Audit
`N/A — Backend/Infra & QA CSV only.` This change modifies only `tradie-mate-api` authentication config/handlers/tests and `docs/qa/test-credentials.csv`, with no modifications to any user interface, ARIA attributes, keyboard flows, or visual styling in `tradie-mate-web`, `tradie-mate-app`, or `packages/ui`.

---

## 4. Verification Plan
- [x] Run `npm run type-check` and `npm test` in `tradie-mate-api` (including `tests/unit/auth.dev-otp.test.ts`, `tests/unit/auth.otp.test.ts`, and `tests/unit/p0_onboarding_high_priority.test.ts`).
- [x] Verify `docs/qa/test-credentials.csv` parses cleanly with 0 malformed rows (22 rows × 19 columns).
- [x] Verify `AUTH_DEV_MOCK=1` outside `NODE_ENV=development` remains rejected at startup (`src/config/env.ts` Zod `.superRefine` guard untouched).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Repository owner (chat)
- **Date approved:** `2026-12-22`
- **Notes / Attached conditions:** Approved Option A dev-only default OTP `000000` for all Australian mobile numbers across Better Auth & Mobile routes behind `NODE_ENV=development && AUTH_DEV_MOCK=1`, plus updating `docs/qa/test-credentials.csv`.
