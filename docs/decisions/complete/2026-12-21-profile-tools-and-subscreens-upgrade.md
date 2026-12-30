# ADR-0070: Profile Tools & Sub-screens Upgrade (Batch 3) — Zero Legacy Spinners, Zero MaterialCommunityIcons, Full `<Screen>` & `divider="onScroll"` Parity

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Upgrade `IntegrationsScreen` and `VoiceAgentScreen` from raw `<View>` + `<ScrollView>` to `<Screen>`, `Card`, `SwitchRow`, `TextField`, `ScreenFooter`, and `SkeletonCard`** — Fix missing safe-area handling on notched devices, remove raw `ActivityIndicator` spinners and bespoke `<TextInput>` boxes, add `useScrollHeader()` + `NavHeader` (`divider="onScroll"`), add pull-to-refresh + confirmation dialog on Xero disconnect + plain-English sync summary on `IntegrationsScreen`, and pin `Save settings` in `<ScreenFooter divider>` with `KeyboardAvoidingView` on `VoiceAgentScreen`.
- [x] **Upgrade `TeamScreen` and `SuppliesScreen` with `SkeletonList`, `ListGroup`, scroll-aware headers, honest error states, and quick supplier filters** — Replace `ActivityIndicator` loading states with `SkeletonList`, wrap lists in flat `ListGroup`, add `useScrollHeader()` + `divider="onScroll"`, replace startup `Alert` on `TeamScreen` with an inline `EmptyState` retry, upgrade `TeamScreen`'s invite modal (`useReducedMotion()`, `accessibilityViewIsModal`, `KeyboardAvoidingView`), and add client-side `ChipGroup` filters (`All` / `Trade only` / `Open now`) to `SuppliesScreen`.
- [x] **Remove the final `MaterialCommunityIcons` and `ActivityIndicator` usages across `ReviewsScreen`, `ProfileScreen`, `DocumentsScreen`, and add `divider="onScroll"` to `DocumentsScreen` & `SettingsScreen`** — Replace `MaterialCommunityIcons` stars in `ReviewsScreen` with crisp `react-native-svg` stars (same geometry as `Icon.tsx`), add `useReducedMotion()` + `KeyboardAvoidingView` + inline error retry to `ReviewsScreen`; migrate `ProfileScreen` (Account & Plan) menu rows to `ListGroup` + `ListRow` + `@tradiemate/ui-native` `Icon` with human-readable plan/status labels; add `useScrollHeader()` + `divider="onScroll"` to `DocumentsScreen` and `SettingsScreen` and replace the last inline `ActivityIndicator` in `DocumentsScreen` with `StatusText("Uploading…")`.

## Serious impacts
- [x] **Preserving existing test contracts across 5 test files (`boardlessScreens.test.tsx`, `hotfixes.test.tsx`, `headerOptimization.test.tsx`, `darkModeAndLegacyScreens.test.tsx`, `documentsUpload.test.tsx`)** — `boardlessScreens.test.tsx` mounts `<IntegrationsScreen />` and `<VoiceAgentScreen />` **without** a `navigation` prop and asserts `'Integrations'`, `'Xero Accounting'`, `'Connect Xero'`, `'AI Voice Agent'`, `'Save settings'`, `'Account & Plan'`, `'Current Plan'`, `'Upgrade plan'`. `headerOptimization.test.tsx` asserts `SuppliesScreen`'s `NavHeader` keeps `actionLabel="Refresh"`, `actionDisabled={true}`, `actionLoading={true}` while busy. `hotfixes.test.tsx` asserts Back works both while loading and once loaded on all pushed screens. Mitigation: guard `navigation?.goBack?.()` safely, keep every exact title/button/action label intact, and keep `NavHeader` rendered in both loading and loaded states.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `tradie-mate-app` (`TeamScreen.tsx`, `SuppliesScreen.tsx`, `IntegrationsScreen.tsx`, `VoiceAgentScreen.tsx`, `ReviewsScreen.tsx`, `ProfileScreen.tsx`, `DocumentsScreen.tsx`, `SettingsScreen.tsx`, tests) — zero API, schema, or package changes.
- **Related spec:** [Product guide](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Native UI](../../specs/2026-12-02-ui-native-package.md), [Design rules](../../design/design-rules.json)
- **Prior decisions:** [ADR-0015 Scope freeze](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0059 Mobile header optimization](../2026-12-21-mobile-header-and-ux-optimization.md), [ADR-0068 Daily Core upgrade](./2026-12-21-daily-core-screens-upgrade.md), [ADR-0069 Onboarding & Auth upgrade](./2026-12-21-onboarding-and-auth-upgrade.md)

---

## 1. Context & Problem to Solve

After completing Batch 1 (Daily Core) and Batch 2 (Onboarding & Auth), a codebase audit of `tradie-mate-app/src/screens/` shows that only **8 secondary / Profile-tab tool screens** still contain legacy primitives or visual drift:

1. **Raw `<View>` + `<ScrollView>` without `<Screen>` (missing safe-area handling):** `IntegrationsScreen.tsx` and `VoiceAgentScreen.tsx` render raw `View` + `ScrollView`, raw `ActivityIndicator`, and raw `<TextInput>`/`<Switch>` instead of `@tradiemate/ui-native` `Screen`, `Card`, `SwitchRow`, `TextField`, `SkeletonCard`, and `ScreenFooter`.
2. **Remaining `ActivityIndicator` spinners in `src/screens/`:** Only 5 screens still use `ActivityIndicator` (`TeamScreen`, `SuppliesScreen`, `IntegrationsScreen`, `VoiceAgentScreen`, and inline row upload in `DocumentsScreen`).
3. **Remaining `MaterialCommunityIcons` in `src/screens/`:** Only 2 screens still import `MaterialCommunityIcons` (`ReviewsScreen` for star icons and `ProfileScreen` for feature rows and billing portal link).
4. **Missing scroll-aware `NavHeader` (`divider="onScroll"`):** `TeamScreen`, `SuppliesScreen`, `IntegrationsScreen`, `VoiceAgentScreen`, `DocumentsScreen`, and `SettingsScreen` still use static/missing header dividers instead of `useScrollHeader()` + `divider="onScroll"`.
5. **UX & modal gaps:** `TeamScreen` and `ReviewsScreen` pop blocking `Alert` dialogs on initial load failure instead of honest inline `EmptyState` retry; `TeamScreen` and `ReviewsScreen` modals omit `useReducedMotion()`, `accessibilityViewIsModal`, and `KeyboardAvoidingView`; `IntegrationsScreen` disconnects Xero immediately without confirmation; `SuppliesScreen` lacks a quick filter for open/trade-only suppliers; `ProfileScreen` displays raw uppercase subscription status (`TRIALING`, `SOLO STARTER`).

### Constraints
- Strictly obey ADR-0015 launch scope freeze: zero new npm packages, API endpoints, DB tables, or routes.
- Strictly obey `design-rules.json` v2.2: flat surfaces, hairlines, fade modals respecting `useReducedMotion()`, WCAG AA Light & Dark contrast, `0` ESLint errors.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Complete Design System v2.2 Parity Across All 8 Profile Tools & Sub-screens
1. **`IntegrationsScreen.tsx`:**
   - Migrate to `<Screen scroll>` + `useScrollHeader()` + `NavHeader` (`divider="onScroll"`, safe `navigation?.goBack?.()`), `RefreshControl`, `SkeletonCard` while loading, `Card tone="surface"` with `StatusText`, plain-English Xero sync summary (invoices, contacts, GST), `KeyValue` metadata when connected (`Organisation`, `Last synced`), plan `Banner` when `!xeroEnabled`, and confirmation `Alert` before `Disconnect Xero`.
2. **`VoiceAgentScreen.tsx`:**
   - Migrate to `KeyboardAvoidingView` + `<Screen scroll>` + `useScrollHeader()` + `NavHeader` (`divider="onScroll"`, safe `navigation?.goBack?.()`), `SkeletonCard` while loading, `Banner` when `!aiEnabled`, 2 flat `Card tone="surface"` groups (`Voice agent status` with `SwitchRow`, and `Call script & compliance` with `@tradiemate/ui-native` `TextField` multiline inputs), and pinned `<ScreenFooter divider>` with `Save settings`.
3. **`TeamScreen.tsx`:**
   - Add `useScrollHeader()` + `NavHeader` (`divider="onScroll"`), `SkeletonList` (`rows={4}`) while loading, inline `EmptyState` retry on load error, compact member count header + `ListGroup` member rows, and accessible invite `Modal` (`useReducedMotion()`, `accessibilityViewIsModal`, `KeyboardAvoidingView`, inline validation).
4. **`SuppliesScreen.tsx`:**
   - Add `useScrollHeader()` + `NavHeader` (`divider="onScroll"`, preserving `actionLabel="Refresh"`, `actionDisabled={busy}`, `actionLoading={busy}`), `SkeletonList` while loading initial results, client-side `ChipGroup` filter (`All`, `Trade only`, `Open now`), and `ListGroup` supplier rows.
5. **`ReviewsScreen.tsx`:**
   - Replace `MaterialCommunityIcons` with crisp `react-native-svg` stars (matching `Icon.tsx` geometry, filled vs outline), add inline `EmptyState` retry on load error, and add `useReducedMotion()`, `accessibilityViewIsModal`, and `KeyboardAvoidingView` to the reply modal.
6. **`ProfileScreen.tsx` (Account & Plan):**
   - Replace all `MaterialCommunityIcons` and bespoke `TouchableOpacity` feature rows with `@tradiemate/ui-native` `Icon`, `ListGroup`, and `ListRow`. Format subscription status (`Active`, `Trialing`, `Past due`, `Canceled`) and plan code cleanly while preserving all exact test strings and routes.
7. **`DocumentsScreen.tsx` & `SettingsScreen.tsx`:**
   - Add `useScrollHeader()` + `NavHeader` (`divider="onScroll"`), and replace the final inline `<ActivityIndicator>` in `DocumentsScreen.tsx` with `<StatusText label="Uploading…" tone="neutral" />`.

- **Pros:** Achieves **100% Design System v2.2 parity** across every user-facing screen in `tradie-mate-app` — **0** `ActivityIndicator`s, **0** `MaterialCommunityIcons`, **0** deprecated RN `SafeAreaView`s, and consistent `divider="onScroll"` + Light/Dark WCAG AA polish everywhere.
- **Cons:** Touches 8 files in one batch, requiring careful preservation of existing test contracts across 5 test suites.

### Option B (Alternative considered): Upgrade only `IntegrationsScreen` and `VoiceAgentScreen`
- **Reason for not choosing it:** Leaves `ActivityIndicator` in `TeamScreen`/`SuppliesScreen`/`DocumentsScreen` and `MaterialCommunityIcons` in `ReviewsScreen`/`ProfileScreen`, forcing a tiny Batch 4 later for leftover cleanup.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Every screen preserves `NavHeader` with `accessibilityLabel="Back"` in both loading and loaded states so VoiceOver/TalkBack users always have an exit.
- `StarRating` in `ReviewsScreen` preserves `accessibilityLabel="{rating} out of 5 stars"` and marks individual SVG stars decorative (`accessibilityElementsHidden`).
- `TeamScreen` and `ReviewsScreen` modals set `accessibilityViewIsModal` and clear `accessibilityRole="header"` titles.
- `SuppliesScreen` `ChipGroup` filter uses proper `accessibilityRole="button"` / `accessibilityState={{ selected }}` semantics via `@tradiemate/ui-native`.
- `VoiceAgentScreen` preserves `accessibilityLabel="Call script"` and `accessibilityLabel="Recording disclosure (ACMA)"` and uses `SwitchRow` for a single unified toggle row target.

### 3.2. Keyboard & Navigation
- `VoiceAgentScreen`, `TeamScreen` invite modal, and `ReviewsScreen` reply modal wrap inputs in `KeyboardAvoidingView` (`behavior={Platform.OS === 'ios' ? 'padding' : undefined}`) with `keyboardShouldPersistTaps="handled"`.
- `VoiceAgentScreen` pins `Save settings` inside `<ScreenFooter divider>` so it remains reachable without hunting at the bottom of a scrolled form.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** All flat `surface` / `fill` cards, `StatusText`, `ChipGroup`, `ListRow`, and SVG stars use semantic `@tradiemate/ui-native` tokens verified in both Light & Dark themes.
- **Touch targets:** All `ListRow` (`>= 48pt`), `SwitchRow` (`>= 56pt`), `ChipGroup` chips (`>= 44pt`), `Button` CTAs (`44–56pt`), and `NavHeader` controls (`44x44pt`) meet WCAG AA motor targets.
- **Reduced motion:** All modals (`TeamScreen`, `ReviewsScreen`) switch `animationType` to `'none'` when `useReducedMotion()` is true, and fade smoothly otherwise.

---

## 4. Verification Plan
- [x] `tradie-mate-app`: `npm run type-check`
- [x] `tradie-mate-app`: `npm run lint` (`0 errors`)
- [x] `tradie-mate-app`: `npm test -- --runInBand` (all 45 existing suites pass + new `__tests__/screens/profileToolsUpgrade.test.tsx` covering `TeamScreen`, `SuppliesScreen`, `IntegrationsScreen`, `VoiceAgentScreen`, `ReviewsScreen`, and `ProfileScreen` in Light & Dark modes)
- [x] Grep audit confirms **0** `ActivityIndicator`, **0** `MaterialCommunityIcons`, and **0** deprecated RN `SafeAreaView` across `tradie-mate-app/src/screens/`.

### Verification results · 2026-12-21
- `tradie-mate-app`: `npm run type-check` PASS
- `tradie-mate-app`: `npm run lint` PASS (`0 errors`, `18 warnings` — zero warnings in `src/screens/`)
- `tradie-mate-app`: `npm test -- --runInBand` PASS (`46/46` suites, `395/395` tests including 7 new tests in `profileToolsUpgrade.test.tsx`)
- Legacy audit on `tradie-mate-app/src/screens/`: **0** `ActivityIndicator`, **0** `MaterialCommunityIcons`, **0** `animationType="slide"`, **0** deprecated RN `SafeAreaView` imports.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("approve") for Batch 3 Profile Tools & Sub-screens upgrade.
