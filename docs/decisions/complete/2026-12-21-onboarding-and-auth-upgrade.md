# ADR-0069: Onboarding & Auth Upgrade (Batch 2) — TradeType Rewrite, ABN & DocumentUpload Modernization, and Unified 3-Step Progress

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Rewrite `TradeTypeScreen` completely to `@tradiemate/ui-native` (Step 1 of 3)** — Remove legacy `StyleSheet.create`, deprecated `SafeAreaView`, hardcoded hex colours, emoji icons, and `ActivityIndicator`; replace with `<Screen>`, `ProgressSegments` (`Step 1 of 3`), a clean 2-column flat selectable card grid (`surface` / selected `ctaTint` + `accent` border + `CheckCircle`, title-case trade names & helpful subtitles), and pinned `ScreenFooter` (`Continue` + `Sign out`) with full Light & Dark mode WCAG AA contrast.
- [x] **Modernize `ABNScreen` (Step 2 of 3) to `<Screen>`, grouped Cards, `CheckCircle` consents, and zero lint/deprecation warnings** — Replace deprecated RN `SafeAreaView`, inline `style={{ flex: 1 }}`, bespoke back arrow, and `MaterialCommunityIcons` checkboxes with `<Screen scroll>`, `NavHeader` (`divider="onScroll"`), `ProgressSegments` (`Step 2 of 3`), 3 flat `surface` `Card` groups (`Personal details`, `Business & ABN`, `Legal Agreements`), `@tradiemate/ui-native` `CheckCircle` rows, and pinned `ScreenFooter` — keeping all ABR checksum/lookup/screen-reader announcement & legal consent modal contracts 100% intact.
- [x] **Modernize `DocumentUploadScreen` (Step 3 of 3) to unified Design System v2.2 & human-readable copy** — Replace deprecated RN `SafeAreaView` with `useSafeAreaInsets()`, switch camera `Modal` to fade (`useReducedMotion()`), replace `MaterialCommunityIcons` with `Icon`, use `ProgressSegments` (`Step 3 of 3`), format raw enum titles/statuses into plain English (`"Trade Licence"`, `"Public Liability Insurance"`, `"Required"`, `"Under review"`, `"Verified"`, `"Needs attention"`), replace the leftover Vietnamese `"Tạm tắt"` test alert with clear English guidance, and clean up 2 pre-existing `no-void` lint warnings in `VerifyMobileScreen.tsx`.

## Serious impacts
- [x] **Existing onboarding & ABN test contracts (`boardlessScreens.test.tsx`, `migratedScreens.test.tsx`)** — `boardlessScreens.test.tsx` asserts `'Activate Profile'`, `'First Name'`, `'Legal Agreements'`, `accessibilityLabel === 'ABN (Australian Business Number)'`, checksum error/success hints, and `AccessibilityInfo.announceForAccessibility` calls. `migratedScreens.test.tsx` asserts `'Document Verification'` and `'Scan Document'`. Mitigation: preserve every exact field label, hint, announcement, and button label verbatim while upgrading layout, safe-area handling, and components.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `tradie-mate-app` (`TradeTypeScreen.tsx`, `ABNScreen.tsx`, `DocumentUploadScreen.tsx`, `VerifyMobileScreen.tsx`, tests) — zero API or schema changes required.
- **Related spec:** [Product guide](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Native UI](../../specs/2026-12-02-ui-native-package.md), [Design rules](../../design/design-rules.json)
- **Prior decisions:** [ADR-0015 Scope freeze](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0058 Mobile data states](../2026-12-19-mobile-data-states-and-sign-in-accessibility.md), [ADR-0059 Mobile header optimization](../2026-12-21-mobile-header-and-ux-optimization.md), [ADR-0068 Daily Core upgrade](./2026-12-21-daily-core-screens-upgrade.md)

---

## 1. Context & Problem to Solve

Auditing all Auth & Onboarding screens showed that the sign-in/password screens (`LoginScreen`, `RegisterScreen`, `ForgotPasswordScreen`, `ResetPasswordScreen`, `VerifyMobileScreen`) already use `react-native-safe-area-context` and `@tradiemate/ui-native`, whereas the **3-step new-tradie onboarding flow** still contains the oldest legacy code in the repository:

1. **`TradeTypeScreen.tsx`:** Zero `@tradiemate/ui-native` usage — hardcoded white background (`#fff`), hardcoded greys (`#333`/`#666`), broken Dark mode, deprecated RN `SafeAreaView`, SHOUTING uppercase labels (`PLUMBER`, `ELECTRICIAN`), raw emojis, and `ActivityIndicator`.
2. **`ABNScreen.tsx`:** Uses deprecated RN `SafeAreaView` (emitting deprecation warnings in tests/runtime), triggers an ESLint `no-inline-styles` warning (`style={{ flex: 1 }}`), uses a custom `TouchableOpacity` back button instead of `NavHeader`, and uses `MaterialCommunityIcons` checkboxes instead of `CheckCircle`.
3. **`DocumentUploadScreen.tsx`:** Uses deprecated RN `SafeAreaView` inside a `Modal animationType="slide"` (sliding backdrop), renders raw enum text (`TRADE_LICENCE`, `MISSING`), uses `MaterialCommunityIcons` and `ActivityIndicator`, and displays a leftover Vietnamese debug alert (`"Tạm tắt"`) when choosing a file.
4. **`VerifyMobileScreen.tsx`:** Carries 2 minor `no-void` ESLint warnings.

### Constraints
- Zero new packages, routes, API endpoints, or DB tables (ADR-0015).
- Strict compliance with `design-rules.json` v2.2 (flat surfaces, hairlines, fade modals, Light & Dark WCAG AA contrast, `useReducedMotion()`).

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Unified 3-Step Onboarding Upgrade (`TradeType`, `ABN`, `DocumentUpload`) + Auth Lint Cleanup
1. **Shared visual rhythm across all 3 onboarding steps:**
   - Top `ProgressSegments` step header (`Step 1 of 3`, `Step 2 of 3`, `Step 3 of 3`) so new tradies always know how close they are to finishing setup.
2. **`TradeTypeScreen.tsx`:**
   - Full rewrite to `<Screen scroll>`, `ProgressSegments` (`Step 1 of 3`), 2-column selectable flat `Card` tiles (`Plumber`, `Electrician`, `Carpenter`, `HVAC`, `Painter`, `Tiler`, `Roofer`, `Other` with short scope descriptions, `CheckCircle` selection indicator, `ctaTint` + `accent` border when selected), and pinned `ScreenFooter` (`Continue` + `Sign out`).
3. **`ABNScreen.tsx`:**
   - Migrate to `<Screen scroll>` + `NavHeader` (`divider="onScroll"`) + `ProgressSegments` (`Step 2 of 3`) + 3 flat `surface` `Card` groups (`Personal details`, `Business & ABN`, `Legal Agreements`) + `@tradiemate/ui-native` `CheckCircle` consent rows + pinned `ScreenFooter` (`Activate Profile` + `"Still needed: ..."`).
   - Remove deprecated RN `SafeAreaView`, `MaterialCommunityIcons`, and `style={{ flex: 1 }}`.
4. **`DocumentUploadScreen.tsx`:**
   - Migrate to `ProgressSegments` (`Step 3 of 3`), human-readable document names (`Trade Licence`, `Public Liability Insurance`) and status words (`Required`, `Under review`, `Verified`, `Needs attention`), `@tradiemate/ui-native` `Icon` (`clock`, `document`, `camera`) instead of `MaterialCommunityIcons`, `useSafeAreaInsets()` + fade `Modal` (`useReducedMotion()`) for the camera scanner, clean `Button variant="text"` for `Sign out`, and clear English fallback message on `Choose File`.
5. **`VerifyMobileScreen.tsx`:** Remove the 2 `no-void` ESLint warnings.

- **Pros:** Eliminates the worst visual/dark-mode break in the entire app (`TradeTypeScreen`), removes all deprecated RN `SafeAreaView` warnings from onboarding, cuts ESLint warnings from 21 to 18, and makes onboarding feel like a cohesive, trustworthy first impression.
- **Cons:** Leaves `LoginScreen` / `RegisterScreen` untouched since they already follow `ui-native` + `react-native-safe-area-context` + i18n cleanly.

### Option B (Alternative considered): Rewrite only `TradeTypeScreen`
- **Reason for not choosing it:** Stepping from a fresh `TradeTypeScreen` directly into a legacy `ABNScreen` and `DocumentUploadScreen` with raw `MISSING` badges and deprecated `SafeAreaView` would feel jarring mid-onboarding.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- `TradeTypeScreen` tiles use `accessibilityRole="radio"` / `accessibilityState={{ selected }}` with full spoken trade name + description.
- `ProgressSegments` announces `"Step 1 of 3"`, `"Step 2 of 3"`, `"Step 3 of 3"` as `accessibilityRole="progressbar"`.
- `ABNScreen` preserves every existing `accessibilityLabel`, error/success status text, and `AccessibilityInfo.announceForAccessibility` announcement.
- `DocumentUploadScreen` speaks friendly English document names and statuses (never raw `MISSING` / `TRADE_LICENCE` enum strings) and uses `accessibilityViewIsModal` on the camera modal.

### 3.2. Keyboard & Navigation
- `ABNScreen` wraps `<Screen scroll>` in `KeyboardAvoidingView` with `keyboardShouldPersistTaps="handled"` and pinned `ScreenFooter` so `"Activate Profile"` stays reachable.
- `NavHeader` on `ABNScreen` provides standard back navigation (`Go back`).

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** Fixes complete Dark Mode breakage on `TradeTypeScreen`; all selected cards (`ctaTint` + `ctaTintText`), headers, and status text pass WCAG AA in Light & Dark modes.
- **Touch targets:** Trade cards (`minHeight: 88`), consent rows (`minHeight: 48`), `Scan Document` (`minHeight: 48`), and footer CTAs (`56pt`) all exceed minimum touch sizes.
- **Reduced motion:** Camera modal and consent modals respect `useReducedMotion()`.

---

## 4. Verification Plan
- [x] `tradie-mate-app`: `npm run type-check`
- [x] `tradie-mate-app`: `npm run lint` (`0 errors`, warnings reduced from 21 to 18)
- [x] `tradie-mate-app`: `npm test -- --runInBand` (all existing tests including `boardlessScreens.test.tsx`, `migratedScreens.test.tsx`, `signInHero.test.tsx` pass, plus new unit tests in `__tests__/screens/onboardingUpgrade.test.tsx` covering `TradeTypeScreen`, `ABNScreen`, and `DocumentUploadScreen` in Light & Dark modes).

### Verification results · 2026-12-21
- `tradie-mate-app`: `npm run type-check` PASS
- `tradie-mate-app`: `npm run lint` PASS (`0 errors`, `18 warnings` — down from `21`)
- `tradie-mate-app`: `npm test -- --runInBand` PASS (`45/45` suites, `388/388` tests including 7 new Light/Dark tests in `onboardingUpgrade.test.tsx`)

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("approve nhé") for Batch 2 Onboarding & Auth upgrade.
