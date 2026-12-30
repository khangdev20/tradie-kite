# ADR-0059: Standardise mobile headers, fix safe-area bugs, and add scroll-aware header UX

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Protect `Screen` top safe-area inset** — Apply `insets.top` on the outer `Screen` container when `insetTop` is active so caller `contentStyle` (`paddingTop`) can never overwrite it (fixing status-bar/notch overlap on `AccountScreen` and `WebsiteScreen`), and remove the duplicate `SafeAreaView` in `ProfileScreen`.
- [x] **Fix `NavHeader` centering, Dynamic Type, and action states** — Optically centre titles regardless of wide right-hand actions (e.g. "Mark all read") with a left-aligned fallback when space is tight or font scale is high, switch to `minHeight` so large text never clips, add `subtitle`, `actionDisabled`, `actionLoading`, `divider="onScroll"`, and expand touch targets to ≥48 dp on Android via `hitSlop`.
- [x] **Unify all 4 tab-root headers and `StatusBar` handling** — Wrap `JobListScreen` and `InvoiceListScreen` in `<Screen>`, migrate `DashboardScreen` to `LargeTitle` with a non-crowding narrow/large-font layout, and use `NavHeader` for pushed `Account` and `Website` screens.
- [x] **Add scroll-aware sticky/compact headers and scroll-to-top** — Reveal a hairline divider and compact pinned title bar when scrolling past `LargeTitle` on long screens (`Today`, `Account`, `JobDetail`, and list headers on `Jobs` / `Invoices`), honouring `useReducedMotion` (instant snap when Reduce Motion is on), and scroll to top on active-tab re-tap.

## Serious impacts
- [x] **Accidental header clipping or layout regression across 25+ pushed screens** — `NavHeader` and `Screen` are shared primitives used by almost every screen in `tradie-mate-app`. Changing inset placement or title layout could shift spacing on existing screens. Mitigation: keep `divider={true}` and `leading="back"` defaults unchanged, preserve all existing `ui-native` unit tests (including `IconButton` 44×44 visual dimensions and `Screen` padding tests), and verify Light/Dark modes and 100%–200% text scaling on iOS and Android before merge.
- [x] **Scroll-to-top / sticky header jank or motion discomfort** — Scroll listeners or animated headers can drop frames on Android or trigger vestibular discomfort. Mitigation: use lightweight threshold state or native-driver opacity transitions (≤150 ms, zero shadows/gradients per `design-rules.json`), and snap instantaneously whenever `useReducedMotion()` is true.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `tradie-mate-app`, `packages/ui-native`
- **Related spec:** [Native UI](../specs/2026-12-02-ui-native-package.md), [Design rules](../design/design-rules.json), [Product guide](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md)
- **Prior decisions:** [ADR-0015 Scope freeze](./2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0051 Dark mode & launch polish](./2026-12-11-app-design-parity-dark-mode-and-launch-polish.md), [ADR-0057 App design re-sync](./complete/2026-12-14-app-design-resync.md), [ADR-0058 Mobile data states & sign-in accessibility](./2026-12-19-mobile-data-states-and-sign-in-accessibility.md)

---

## 1. Context & Problem to Solve

A full audit of headers and scroll UX across `packages/ui-native` and `tradie-mate-app` identified concrete layout bugs, visual inconsistencies, and interaction gaps:

| Surface | Finding | User impact |
| --- | --- | --- |
| `Screen` + `AccountScreen` / `WebsiteScreen` | `Screen.tsx` places `insetTop && { paddingTop: insets.top + theme.space.sm }` before `contentStyle`. Both `AccountScreen` (`paddingTop: t.space.s`) and `WebsiteScreen` (`paddingTop: t.space.sm`) override `paddingTop`, wiping out `insets.top`. | On notched/Dynamic Island devices, the Account profile header and Website back button render under the status bar. |
| `ProfileScreen` (Billing & Plan) | Wraps `<NavHeader>` inside React Native's legacy `<SafeAreaView>` (`from 'react-native'`), while `NavHeader` already adds `paddingTop: insets.top`. | Double top safe-area gap (~100–120 pt of blank header space) on iOS. |
| `NavHeader` (`packages/ui-native`) | Fixed `height: 56` clips large Dynamic Type text; 3-column flex layout with a 44 px leading slot and variable trailing slot (e.g. `"Mark all read"` in `NotificationsScreen`) pushes centred titles left and truncates early; lacks `actionDisabled` / `actionLoading` (causing `SuppliesScreen` to abruptly hide `"Refresh"` and `NewJobScreen` to allow double-taps on `"Save"`); touch target is 44×44 without Android 48 dp `hitSlop`. | Off-centre or truncated titles, double-submission risk, cramped Android tap targets, clipped titles at 200% font size. |
| 4 Tab-root headers (`Today`, `Jobs`, `Invoices`, `Account`) | `JobListScreen` and `InvoiceListScreen` bypass `<Screen>` (no `<StatusBar>` management); `DashboardScreen` uses a bespoke negative-margin (`marginVertical: -8`) row that squeezes date + sync status + Calendar + Bell on narrow widths or large fonts; scrolling away hides context on `Today` and `Account` with no compact sticky bar or scroll-to-top affordance. | Stale `StatusBar` contrast when returning from dark-header `SignInHero` or switching themes; crowded Today header on small screens; extra scrolling to orient or return to top. |
| Pushed screens without `<Screen>` / `NavHeader` | `SyncHealthScreen`, `QuickJobScreen`, and `DesignCatalogScreen` bypass `<Screen>`; pushed `Account` and `WebsiteScreen` render inline back buttons inside `ScrollView` that scroll off-screen. | Inconsistent status bar styling and back buttons that disappear while scrolling. |

### Constraints
- Stay strictly within **ADR-0015** launch boundaries: no new workspaces, packages, external dependencies, API routes, or schema changes.
- Comply with **`docs/design/design-rules.json` (v2.2)**: flat canvas surfaces, `1px hairline` dividers, no gradients, no new box-shadows, Light & Dark theme token parity (`contrast.test.ts`).
- Preserve **ADR-0057** design parity (`LargeTitle` 28px/600, `NavHeader` 17px/600) and **ADR-0058** data-state and Dynamic Type rules.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Standardise `Screen`, `NavHeader`, and `LargeTitle` with opt-in scroll-aware sticky headers

#### 2.1. Safe-area & `Screen` standardisation (`packages/ui-native`)
- **`Screen.tsx`**:
  - When `insetTop` is `true` (i.e. no `header` provided), apply `{ paddingTop: insets.top }` on the outer `root` container (which paints `t.colors.bg`) instead of inside `contentContainerStyle`.
  - Keep default inner top spacing (`theme.space.sm` when `insetTop` is true) before `contentStyle`, so callers can adjust content spacing freely without ever clobbering `insets.top`, and scrolled content never collides with status-bar icons.
  - Add optional `onScroll` / `scrollEventThrottle` forwarding and `scrollRef` support on `Screen` so scrollable screens can drive scroll-aware headers and scroll-to-top cleanly.
- **`LargeTitle.tsx`**:
  - Keep `BOARD_TOP` alignment calculation consistent with `Screen`'s protected `insets.top`, and add `wrapEyebrow` / responsive stacking when `fontScale >= 1.3` or narrow width so `eyebrow` and `eyebrowRight` never clip each other.

#### 2.2. `NavHeader` & `IconButton` upgrades (`packages/ui-native`)
- **Balanced optical centering + safe fallback**:
  - Measure leading and trailing slot widths (`onLayout`) and apply symmetric horizontal insets for the centred title when enough width remains (`available >= 120 pt` and `fontScale < 1.4`).
  - Automatically fall back to clean left-aligned title flow (between leading and trailing slots, allowing up to 2 lines at `fontScale >= 1.4`) when a wide action + long title or large Dynamic Type would otherwise squeeze the title.
- **Flexible bar height & optional `subtitle`**:
  - Replace fixed `height: t.size.header` with `minHeight: t.size.header` + `paddingVertical: t.space.xs` so titles never clip at 200% Dynamic Type.
  - Add optional `subtitle?: string` (13px muted caption below `navTitle`).
- **Header action states**:
  - Add `actionDisabled?: boolean`, `actionLoading?: boolean`, and `actionAccessibilityLabel?: string`.
  - When `actionLoading` is true, disable presses, expose `accessibilityState={{ disabled: true, busy: true }}`, and render a small `ActivityIndicator` (or static `"Saving…"` / dimmed label when `useReducedMotion()` is enabled) instead of hiding the action button.
- **Scroll-aware divider**:
  - Support `divider?: boolean | 'onScroll'` together with `scrolled?: boolean` (default `divider = true` so all existing callers behave identically; when `divider="onScroll"`, the `1px hairline` appears only when `scrolled` is true).
- **Field-ready touch targets**:
  - Add default `hitSlop` on `IconButton` (`Platform.OS === 'android' ? 4 : 2`, preserving visual `44×44` box per `design-rules.json` and `IconButton.test.tsx`) and `minHeight: Platform.OS === 'android' ? 48 : 44` on `NavHeader` text action pressables.

#### 2.3. Scroll-aware sticky/compact header UX (`packages/ui-native` + `tradie-mate-app`)
- Add a lightweight `useScrollHeader(threshold = 44)` hook and a small `CompactHeaderBar` (or `StickyHeader` mode on `NavHeader`) in `packages/ui-native`:
  - Tracks `scrolled` (`y > 4`, for hairline reveal) and `compact` (`y > threshold`, for compact title bar reveal) with zero heavy re-renders (only flips booleans on threshold crossing).
  - Animates compact title/divider opacity with `Animated.timing` (120 ms, `useNativeDriver: true`) when motion is allowed, and snaps immediately when `useReducedMotion()` is true.
  - Exposes `scrollToTop(ref)` (animated when motion allowed, instant when `useReducedMotion()` is true).
- **Tab-root alignment (`tradie-mate-app`)**:
  - **`DashboardScreen` (Today)**: Replace bespoke negative-margin header with `LargeTitle` + responsive top utility bar (date + sync status cleanly separated/wrappable from Calendar & Bell actions at large text sizes; canvas ring around unread dot). Reveal compact sticky bar (`"Today"` + Calendar/Bell + hairline) when scrolled past the greeting.
  - **`JobListScreen` (Jobs)**: Wrap in `<Screen padded={false}>` so `StatusBar` stays synced; keep `LargeTitle` + SearchField + `SegmentedControl` pinned cleanly above `FlatList` with a scroll-triggered `1px hairline` divider under the pinned header block when scrolled.
  - **`InvoiceListScreen` (Invoices)**: Wrap in `<Screen padded={false}>`; pin `LargeTitle` + `SegmentedControl` cleanly with scroll-triggered hairline divider so the summary & list have clean visual separation when scrolling.
  - **`AccountScreen` (Profile tab & pushed `Account`)**: Fix safe-area overlap via `Screen`; when pushed (`route.name === 'Account'`), use pinned `NavHeader` (`title="Account"`); on tab root, reveal a compact sticky bar (`displayName` + hairline) when scrolled past the avatar header block.
  - **Active-tab re-tap scroll-to-top**: In `AppTabBar` / tab-root screens, listen to React Navigation's `tabPress` event on the already-focused tab root to scroll the primary `ScrollView` / `FlatList` back to top.
- **Pushed screens cleanup (`tradie-mate-app`)**:
  - **`ProfileScreen` (Billing & Plan)**: Migrate from legacy `SafeAreaView` to `<Screen header={...}>` (eliminates double safe-area gap on iOS).
  - **`WebsiteScreen`**: Use pinned `<NavHeader title="Your website" divider="onScroll" scrolled={scrolled} leadingLabel="Back to Account" />` so the back button stays reachable while scrolling.
  - **`SyncHealthScreen` & `QuickJobScreen`**: Wrap in `<Screen header={<NavHeader ... />}>` for consistent `StatusBar` and safe-area handling.
  - **Wire `actionDisabled` / `actionLoading`**: `NewJobScreen` (`Save`), `SuppliesScreen` (`Refresh`), `NotificationsScreen` (`Mark all read`), `CustomerDetailScreen` (`Edit`).

- **Advantages:** Fixes all verified safe-area and centering bugs at the design-system level so every screen benefits automatically; keeps full parity with `design-rules.json` v2.2; zero new dependencies; respects Reduce Motion and Dynamic Type.
- **Disadvantages / Trade-offs:** Touching `Screen` and `NavHeader` affects ~25 screens and requires careful regression testing across Light/Dark themes and iOS/Android insets. Compact sticky bar on `Today` and `Account` introduces a slight height transition at the threshold (kept subtle via opacity-only crossfade inside a pinned bar or clean reveal without shifting scroll content).
- **Risks & mitigations:**
  - *Risk:* `onLayout` measurement in `NavHeader` causes a single-frame title jump on mount. *Mitigation:* Default initial side inset to `t.size.touch` (44 px) and only widen symmetrically if a slot actually exceeds 44 px, avoiding jumps on standard back-only headers.
  - *Risk:* `scrollToTop` on `tabPress` conflicts with stack pop-to-top. *Mitigation:* Only trigger scroll-to-top when the tab stack is already on its root screen (standard React Navigation `useScrollToTop` behaviour).

### Option B (Alternative considered): Use React Navigation's native stack header (`headerShown: true`) with iOS `headerLargeTitle`
- **Reason for not choosing it:** The app already custom-renders `NavHeader` and `LargeTitle` across 25+ screens to match `docs/design/design-rules.json` (custom `#FAFAF8` / `#121211` canvas, Inter type tokens, custom `IconButton` icons, eyebrow + sync status + Calendar/Bell on Today, avatar header on Account). Switching to native stack headers would diverge significantly between iOS and Android, lose design-board parity, and require rewriting every screen's navigation options.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- **Roles & headings:** Every `NavHeader` title and `LargeTitle` retains `accessibilityRole="header"` in natural reading order. When a compact sticky header appears alongside a scrolled-off `LargeTitle`, hide the off-screen/inactive duplicate heading from assistive technology (`accessibilityElementsHidden` / `importantForAccessibility="no-hide-descendants"`) so VoiceOver and TalkBack never announce duplicate headings.
- **Contextual labels:** Leading buttons keep descriptive `leadingLabel` (e.g. `"Back to Account"`, `"Cancel"`), and header action buttons expose `accessibilityLabel`, `accessibilityState={{ disabled, busy }}`, and clear spoken state when loading.
- **Status & badges:** Unread indicator dots on `DashboardScreen` remain `pointerEvents="none"` and decorative while the parent Bell `IconButton` speaks `"Notifications, N unread"`. Sync state continues to pair a dot with explicit text (`StatusText`).

### 3.2. Keyboard & Navigation
- **Focus order:** Pinned headers appear first in the view tree so hardware keyboard, VoiceOver, and TalkBack reach Back / Title / Action before scrolling content.
- **No focus traps or overlays:** Sticky/compact header reveal is inline (no modal overlay) and never steals focus during scroll.
- **Back navigation consistency:** Pushed `WebsiteScreen` and `Account` keep their back button pinned at the top so users never have to scroll back up to leave a screen.

### 3.3. Visual, Cognitive & Motor
- **Color contrast (WCAG AA):** All header text, icons, hairline dividers, and disabled states use existing `@tradiemate/ui-native` light and dark palette tokens verified by `packages/ui-native/__tests__/contrast.test.ts` (≥4.5:1 normal text, ≥3:1 large text and UI icons).
- **Touch target size:** Minimum `44×44 pt` on iOS and `≥48×48 dp` effective touch area on Android (via `hitSlop` on `IconButton` and `minHeight: 48` on Android `NavHeader` action pressables), suitable for one-handed field use.
- **Dynamic Type & narrow screens:** `NavHeader` uses `minHeight` (no fixed height clipping) and falls back to left-aligned 2-line wrapping at `fontScale >= 1.4`. `DashboardScreen` eyebrow/actions wrap cleanly instead of colliding at 200% text scale.
- **Reduced motion support:** All compact header transitions, divider reveals, and `scrollToTop` actions check `useReducedMotion()` and snap instantaneously without animation when enabled.

---

## 4. Verification Plan
- [x] In `packages/ui-native`: run `npm run type-check`, `npm test -- --runInBand`, and `npm run check:contrast`.
- [x] Add unit tests in `packages/ui-native/__tests__/` covering `Screen` safe-area protection when `contentStyle` specifies `paddingTop`, `NavHeader` optical centering + wide action + `actionDisabled` / `actionLoading` + `divider="onScroll"` + large `fontScale`, `IconButton` `hitSlop`, and `useScrollHeader` with Reduce Motion on/off.
- [x] In `tradie-mate-app`: run `npm run type-check`, `npm run lint` (0 errors), and `npm test -- --runInBand`.
- [x] Add/update screen tests in `tradie-mate-app` verifying `AccountScreen`, `WebsiteScreen`, `ProfileScreen`, `DashboardScreen`, `JobListScreen`, `InvoiceListScreen`, `NewJobScreen`, `SuppliesScreen`, and `NotificationsScreen` header states and scroll-to-top behaviour.
- [ ] Manual/simulator check on iOS & Android (Light & Dark modes, 100% and 200% text scale, Reduce Motion on/off) for notch/Dynamic Island clearance, header centering, sticky header reveal, and 48 dp Android touch targets.

### Verification results · 2026-12-21
- `packages/ui-native`: `npm run type-check` passed, `npm test -- --runInBand` passed (43 suites, 410 tests), `npm run check:contrast` passed (Light & Dark WCAG AA).
- `tradie-mate-app`: `npm run type-check` passed, `npm run lint` passed (0 errors, 22 pre-existing warnings), `npm test -- --runInBand` passed (38 suites, 354 tests).
- Remaining manual check: visual walkthrough on iOS simulator / Android emulator across Light & Dark themes, 100%–200% font scale, and Reduce Motion on/off.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("duyệt nhé") for mobile app (`tradie-mate-app` + `packages/ui-native`).
