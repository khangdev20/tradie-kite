# ADR-0058: Distinguish unavailable mobile data from empty results and make sign-in accessible

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Invoices** — Show totals and empty states only from valid results. Label saved figures when a refresh fails.
- [x] **Today** — Load statistics and jobs independently. Keep available sections visible and flag any missing schedule data.
- [x] **Jobs** — Label cached jobs and offer retry when loading fails, even with an empty cache.
- [x] **Mobile sign-in** — Display +61 as plain text whenever the country code is fixed.
- [x] **Text scaling** — Let the sign-in layout wrap and scroll so large text stays readable.

## Serious impacts
- [x] **Missed payments** — A failed read can make unpaid invoices look settled. Hide unknown totals and flag stale figures.
- [x] **Missed appointments** — A failed schedule request can make the day look free. Show which data is unavailable and provide a retry action.

## Metadata
- **Date created:** 2026-12-19
- **Scope of impact:** `tradie-mate-app`, `packages/ui-native`
- **Related spec:** [Native UI](../specs/2026-12-02-ui-native-package.md), [Authentication](../specs/2026-11-30-auth-flow.md), [Product guide](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Design rules](../design/design-rules.json)
- **Prior decisions:** [Launch scope](./2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [Mobile sign-in](./2026-12-01-mobile-sign-in-flow-completion.md), [Launch wiring](./2026-12-10-app-launch-screens-wiring.md), [Dark mode](./2026-12-11-app-design-parity-dark-mode-and-launch-polish.md), [Design parity](./complete/2026-12-14-app-design-resync.md)

---

## 1. Context & Problem to Solve

The 19 December review found five issues. The iPhone 17 simulator reproduced clipping in the sign-in header and country prefix at maximum Dynamic Type. Code inspection identified the other four issues. Authenticated failure scenarios still need runtime verification.

| Surface | Finding | User impact |
| --- | --- | --- |
| Invoices | InvoiceListScreen logs or suppresses failed reads. Its initial empty array produces zero totals and an empty list. | A tradie may miss an unpaid invoice. |
| Today | DashboardScreen falls back to initial values when fetching statistics or jobs fails. | A missing schedule can appear clear. |
| Jobs | JobListScreen falls back to local data without explaining its freshness. An empty cache can trigger “Add First Job”. | A tradie may recreate an existing job. |
| Mobile sign-in | PhoneField renders a button, hint and chevron even when LoginScreen supplies no country action. | Touch and screen reader users encounter a control that does nothing. |
| Sign-in text scaling | The brand, headline and +61 prefix lose text at large sizes. | Users who enlarge text lose context and may misread the dialling code. |

## 2. Proposed Options & Trade-offs

### Option A (Proposed) — Show the outcome of each read and let sign-in content grow

Keep existing services, cache, navigation, visual tokens and Australian phone validation. No API, schema, country picker, sync engine, payment or web changes.

**Rules for Today, Jobs and Invoices**

- Start with a labelled loading state. Show an empty message or a zero derived from a list only after a successful, valid response for that view. Treat unsuccessful responses, missing required values and rejected requests as failures. Preserve legitimate zero values.
- With no usable data, show a specific message such as “Couldn’t load invoices” and a visible “Try again” action. Use offline wording only when connectivity is known to be offline. Explain when reconnection is required. Keep existing offline actions available.
- During refresh, keep usable results visible. On failure, identify saved data with “Showing saved jobs. They may be out of date.” or equivalent screen-specific copy. Only reuse results for the current account and view. Never present a stale empty result as proof there is nothing due. Clear the warning after a successful refresh.
- Apply the same rules on mount, focus, pull-to-refresh and retry. Preserve selection, search and filters. Prevent duplicate retries and ignore late responses from earlier requests. Retry reads only.

| Surface | Acceptance criteria |
| --- | --- |
| Invoices | The list and totals use the same successful snapshot. If unavailable, hide unverified amounts and payment conclusions. A valid empty unpaid tab may show “No unpaid invoices”. |
| Today | Load statistics and the jobs list independently. Keep successful sections usable. If the next job is unknown, avoid claiming there are no other jobs. Show the available list under “Today’s jobs” without excluding an assumed next job. A bell count failure never blocks the schedule. |
| Jobs | On read failure, distinguish saved rows from an empty or failed cache. Offer retry even without a scrollable list. Reserve first-job guidance for a confirmed empty job collection. Filtered results offer a way to clear filters. |
| Country prefix | Render +61 as static text when no handler exists. Remove the chevron, button role and change hint. Include the country code once in the accessible field context. Preserve button semantics and activation when a handler exists. |
| Text scaling | Use flexible heights, wrapping and vertical scrolling across Mobile and Email. Allow decorative receipt art to move or disappear before it obscures text. Keep the full prefix, entered text, validation messages and submit action accessible with the keyboard open. Avoid disabling font scaling. |

**Advantages and trade-offs.** Users retain useful cached work and can tell when a read failed. Each section needs explicit loading and refresh handling. Large text may require more scrolling. Limit shared component changes to the affected fields and test other consumers, especially registration and mobile verification.

### Option B (Alternative considered) — Use one blocking error screen and cap text sizes

A single error screen is simpler but hides valid results when only one request fails. A smaller font cap preserves spacing at the expense of readability. Neither addresses the misleading country control.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Mark screen and section titles as headers in reading order. Provide contextual retry labels such as “Retry loading invoices” and expose busy and disabled states.
- Announce failures and recovery once via a native live region or accessibility announcement. Avoid repeated announcements on background refresh. Hide decorative art from assistive technology. Verify the static prefix creates no actionable focus stop.

### 3.2. Keyboard & Navigation
- Follow visual order with hardware keyboard, VoiceOver and TalkBack. Show visible focus. Support standard button activation, preserve focus during refresh and move it to the affected heading if the focused retry disappears.
- Keep focused fields and actions reachable above the keyboard. No new overlays, focus traps or shortcuts.

### 3.3. Visual, Cognitive & Motor
- Check light and dark themes against WCAG AA. Require 4.5:1 for normal text and 3:1 for large text, focus indicators and essential controls. Use words alongside any colour or icon.
- Minimum targets are 44 × 44 pt on iOS and 48 × 48 dp on Android. Prefer 48 × 48 or larger for field use. Respect native Reduce Motion and provide static loading feedback.
- Check narrow screens at default, 200% and maximum supported text size. Keep content legible without overlap or lost actions.

---

## 4. Verification Plan

- [x] In `tradie-mate-app`, run `npm run type-check`, `npm run lint` (zero errors) and `npm test -- --runInBand`.
- [x] In `packages/ui-native`, run `npm run type-check`, `npm test -- --runInBand` and `npm run check:contrast`.
- [ ] Test each data screen with delayed success, valid empty and populated responses, malformed response, timeout, offline with and without cache, failed refresh, retry success and out-of-order completion. Assert no misleading totals or empty messages.
- [ ] Test Today with either request failing independently. Check Jobs search and filters, invoice tab changes, and refresh on return from detail screens.
- [ ] Test PhoneField with and without an action. Verify Mobile and Email sign-in, registration and verification with large text, validation errors and keyboard visible. Check the +61 prefix and existing Australian number handling.
- [ ] On iOS and Android, capture light and dark screenshots at the sizes in §3.3. Verify VoiceOver, TalkBack, keyboard focus, target dimensions and reduced motion. Record device, build and any untested cases.
- [x] Smoke-test with mocked services from Today → Job → Invoice → Payment using test data, including reconnect and retry. Confirm no duplicate writes or real charges.

### Verification results · 2026-12-19

- App type-check passed. Lint reported 0 errors and 23 warnings. All 349 app tests and 395 native UI tests passed. Native type-check and contrast checks passed.
- Screen tests cover failed, malformed and empty reads, recovery, account changes, saved jobs and invoices, late responses and independent Today failures. The mocked reconnect flow reached Payment via Signature with one invoice creation and one signature submission. No payment was initiated.
- Checked mobile sign-in on iPhone 17 (iOS 27.2 simulator) and Pixel 9 (Android 17 emulator) in light and dark modes. The Android accessibility tree exposed the country code once in the input label. The fixed prefix had no button role.
- Changing the Android font size exposed a native crash during activity restoration. Installed the existing react-native-screens fragment factory before activity creation. The rebuilt arm64 debug APK survived 200% → 100% → 200% with the same process and an empty crash log.
- Remaining manual checks include VoiceOver and TalkBack speech, external keyboard focus, reduced motion, the full device and error matrix, registration and verification, and authenticated testing against a live backend. The local Jobs repository currently returns no saved rows. In-session results survive failed refreshes. Persistent offline storage remains outside this change.

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** 2026-12-19
- **Notes / Attached conditions:** Option A approved for all five issues.
