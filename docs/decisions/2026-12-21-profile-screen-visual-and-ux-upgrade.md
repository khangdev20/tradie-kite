# ADR-0062: Upgrade Profile screen (`AccountScreen`) identity hero, readiness progress card, grouped icon cards, and profile switcher

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Upgrade the Profile Identity Hero** — Show `displayName`, business & trade subtitle, a subtle plan pill (`Solo` / `Free`), and a `strong`-tone `Avatar` (`64×64`), plus a quick profile-switch pill when the tradie belongs to multiple organisations.
- [x] **Replace the bare readiness text link with a Readiness Progress Card** — Render a semantic tinted card (`ctaTint` when all checks pass, `warnTint` when items are pending/expiring, `dangerTint` when expired) featuring `ProgressSegments`, a clear completion summary (`"2 of 4 ready for jobs"`), the next recommended action, and a trailing `chevronRight`; show a compact `Skeleton` while initial readiness data is loading instead of prematurely flashing `"Ready for jobs"`.
- [x] **Polish the 4 quick-action tiles with icon badges and attention indicator** — Wrap each quick-action icon (`Documents`, `Earnings`, `Expenses`, `Settings`) in a crisp `36×36` canvas circle inside the tile, and display a subtle status dot on `Documents` whenever a licence/insurance item needs action.
- [x] **Frame the 3 grouped sections in rounded `Card` containers with consistent leading icons** — Unify all rows across `Business & clients`, `Money & billing`, and `Tools & app` using consistent `ListRow` typography and leading `36×36` soft icon badges (removing the jarring `InfoRow` vs `ListRow` visual mismatch), show a warning dot on `Offline & sync` when changes are queued, and replace `Alert.alert` multi-org switching with `ActionSheet`.
- [x] **Polish the Sign out button** — Add a leading `logOut` icon inside a subtle danger-tinted pressable button (`dangerTint` in Light / `darkFill` in Dark) while keeping the existing unsent-queue guard alert.

## Serious impacts
- [x] **False-positive "Ready for jobs" status during initial load** — Previously `AccountScreen` showed green `"Ready for jobs"` before `/onboarding/status` and `/documents` returned. Mitigation: track `loadingSummary` and render a calm `Skeleton` placeholder inside the readiness card until the initial fetch settles (or show `"Check job readiness"` neutral fallback if both requests fail).

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `tradie-mate-app` (`AccountScreen.tsx` and tests)
- **Related spec:** [Native UI](../specs/2026-12-02-ui-native-package.md), [Design rules](../design/design-rules.json), [Product guide](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md)
- **Prior decisions:** [ADR-0015 Scope freeze](./2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0059 Mobile headers](./2026-12-21-mobile-header-and-ux-optimization.md), [ADR-0060 Mobile UX overhaul](./2026-12-21-mobile-ux-skeleton-copy-and-account-ia.md), [ADR-0061 Today & active tab upgrade](./complete/2026-12-21-today-dashboard-visual-and-data-upgrade.md)

---

## 1. Context & Problem to Solve

While ADR-0060 split the 12-item flat list in `AccountScreen` (the `Profile` tab) into 3 logical sections, the screen still feels visually flat and unfinished:
- The readiness link (`"Plumber · 2 of 4 ready for jobs"`) floats as plain text under the user's name with no visual card, progress bar, or chevron, and falsely shows green `"Ready for jobs"` while the API is still loading.
- The 4 quick-action tiles (`Documents`, `Earnings`, `Expenses`, `Settings`) lack visual hierarchy or attention cues when a document is missing/expired.
- The 3 grouped sections sit directly on the plain canvas with no card framing, no leading icons, and mix two incompatible row layouts (`InfoRow` vs `ListRow`) inside the same group (`Business & clients`).
- Multi-organisation switching opens a bare system `Alert.alert` instead of the app's polished `ActionSheet`.

### Constraints
- Stay strictly within **ADR-0015** launch scope (no new routes, API endpoints, dependencies, or out-of-scope features).
- Comply with **`docs/design/design-rules.json` (v2.2)**: flat fill/tint surfaces, `1px hairlineOnFill` dividers inside `fill` cards, no gradients, no box-shadows, Light & Dark WCAG AA contrast.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Redesign `AccountScreen` using existing `@tradiemate/ui-native` primitives (`Card`, `ProgressSegments`, `Skeleton`, `Avatar`, `ListRow`, `ActionSheet`)
- **Identity hero:** `displayName` (`title` 28/600), muted `businessName · tradeLabel` line, subtle plan pill (`Solo` / `Free`, tapping navigates to `BillingPlan`), and `Avatar` (`tone="strong"`, `size={64}`).
- **Readiness Progress Card:** Full-width pressable card tinted by worst state (`ctaTint` / `warnTint` / `dangerTint`), displaying status dot + title (`"Ready for jobs"` or `"2 of 4 ready for jobs"`), `ProgressSegments`, concise next-step guidance (e.g. `"Tap to review missing documents"` / `"All checks complete"`), and trailing `chevronRight`. Renders a `Skeleton` while initial summary loads.
- **Quick-action tiles:** Keep responsive 4-up / 2×2 grid (`Documents`, `Earnings`, `Expenses`, `Settings`), add a `36×36` `bg` circle around each icon, and show a subtle status dot on `Documents` if any document is expired/missing/expiring.
- **Card-framed grouped sections:** Wrap `Business & clients`, `Money & billing`, and `Tools & app` inside `Card tone="fill"` containers with `1px hairlineOnFill` dividers, consistent `ListRow` typography, and `36×36` soft icon badges (`user`, `briefcase`, `phone`, `star`, `link`, `bank`, `card`, `sync`, `mapPin`, `settings`). Use `ActionSheet` for multi-org profile switching.
- **Sign out:** Danger-tinted full-width button with `logOut` icon (`dangerTint` / `dangerText`), preserving the offline-queue confirmation guard.

- **Advantages:** Dramatically elevates perceived quality, scanability, and clarity on the Profile tab using 100% existing `@tradiemate/ui-native` tokens and components; fixes the premature `"Ready for jobs"` flash on load.
- **Disadvantages / Trade-offs:** Slightly taller scroll height due to the readiness card and section card padding (mitigated by existing `CompactHeaderBar` and tab scroll-to-top from ADR-0059).

### Option B (Alternative considered): Only add leading icons to the existing unframed rows
- **Reason for not choosing it:** Leaves the floating readiness text link, the `InfoRow`/`ListRow` mismatch, the premature `"Ready for jobs"` loading bug, and the flat ungrouped visual feel unresolved.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- `displayName` keeps `accessibilityRole="header"`; each section keeps `SectionLabel` (`accessibilityRole="header"`).
- Readiness card is a single `accessibilityRole="button"` with full spoken summary (`"2 of 4 ready for jobs, Plumber"` + `accessibilityHint="Opens the readiness checklist"`), hiding decorative segments inside; loading skeleton exposes `accessibilityState={{ busy: true }}`.
- Every row preserves clear spoken `accessibilityLabel` (title + subtitle/value together) and `accessibilityRole="button"` when tappable; leading icons are decorative (`accessibilityElementsHidden`).

### 3.2. Keyboard & Navigation
- Natural top-to-bottom reading order: Identity hero → Readiness card → 4 quick-action tiles → 3 grouped sections → Sign out.
- Multi-org `ActionSheet` uses `accessibilityViewIsModal`, fade backdrop, swipe-down, Android back, and `Cancel`.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** `ctaTintText` on `ctaTint` (10.39:1 light / 7.03:1 dark), `warnText` on `warnTint` (5.78:1 light / 6.99:1 dark), `dangerText` on `dangerTint` (6.21:1 light / 6.44:1 dark), `text` & `textMuted` on `fill` (15.54:1 / 5.79:1 light; 13.75:1 / 6.01:1 dark) all pass WCAG AA.
- **Touch targets:** Readiness card, tiles (`minHeight: 92`), `ListRow` (`minHeight: 60`), plan pill (`hitSlop`), and Sign out button (`minHeight: 52`) all exceed 44 pt iOS / 48 dp Android targets.
- **Reduced motion:** Skeleton and `ActionSheet` honour `useReducedMotion()`.

---

## 4. Verification Plan
- [x] In `tradie-mate-app`: run `npm run type-check`, `npm run lint` (0 errors), and `npm test -- --runInBand`.
- [x] Verify existing tests (`accountReadiness.test.tsx`, `moneyResync.test.tsx`, `headerOptimization.test.tsx`) plus new assertions covering the readiness skeleton/card, grouped card sections, and multi-profile `ActionSheet`.
- [ ] Visual check in Light & Dark mode at 100% and 200% text scale.

### Verification results · 2026-12-21
- `tradie-mate-app`: `npm run type-check` passed, `npm run lint` passed (0 errors, 22 pre-existing warnings), `npm test -- --runInBand` passed (38 suites, 361 tests).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("duyệt") for AccountScreen / Profile tab upgrade.
