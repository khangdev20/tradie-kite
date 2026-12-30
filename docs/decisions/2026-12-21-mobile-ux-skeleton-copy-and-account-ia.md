# ADR-0060: Mobile UX overhaul — Skeleton loading system, plain-English copy, structured Account IA, and unified state cards

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Replace raw text & blank-screen loading with layout-matched Skeletons** — Add `Skeleton`, `SkeletonStatStrip`, `SkeletonCard`, and `SkeletonList` to `@tradiemate/ui-native` (honouring `useReducedMotion`) and replace raw `"Loading …"` text / bare full-screen spinners across Today, Jobs, Invoices, Customers, Job Detail, Documents, Earnings, Notifications, Readiness, Reviews, and Expenses.
- [x] **Upgrade `ReadStatus` & empty/error states into clear, actionable cards** — Replace raw unstyled error text with framed error cards and warning stale-data banners, unify Today's dual-failure case into one clear retry card (while keeping independent-read safety when only one request fails), fix double horizontal padding, and add clear next-step actions to empty states (e.g. Invoices → Jobs).
- [x] **Rewrite developer jargon into plain tradie English and clarify job creation** — Replace robotic strings (`"dashboard figures"`, `"scheduled jobs"`, `"Sync Health"`, raw enum queue names like `"record cash payment"`), add clear descriptions to `ActionSheet` options (`Quick job` vs `Full job details`), remove the misleading `"Add today's first job"` empty state from `QuickJobScreen`, align `Notifications` naming, and make `WebsiteScreen` copy honest.
- [x] **Reorganise `AccountScreen` into 4 clear sections and unify card styling** — Replace the 12-item flat `"Account info"` dump with grouped sections (`Business & clients`, `Money & billing`, `Tools & app`) using consistent row hierarchy, and align `ProfileScreen` and `SyncHealthScreen` cards to `@tradiemate/ui-native` `Card` / `SectionLabel` primitives.

## Serious impacts
- [x] **Data-integrity regressions on Today, Jobs, or Invoices (ADR-0058)** — Redesigning `ReadStatus` and skeleton loading must never hide read failures behind `$0` totals or misleading `"No unpaid invoices"` / `"Add today's first job"` messages. Mitigation: skeletons only show while `read.pending && !saved`; errors still hide unverified totals and explicitly flag stale saved data with retry actions, verified by updated ADR-0058 failure-matrix unit tests.
- [x] **Animation/motion sensitivity on Skeleton loaders** — Shimmering or pulsing skeletons can bother motion-sensitive users and waste battery on low-end Android devices. Mitigation: use a gentle opacity pulse (`0.55–1.0`, `useNativeDriver: true`) with zero gradients/shadows and render completely static placeholders whenever `useReducedMotion()` is enabled.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `tradie-mate-app`, `packages/ui-native`
- **Related spec:** [Native UI](../specs/2026-12-02-ui-native-package.md), [Design rules](../design/design-rules.json), [Product guide](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md)
- **Prior decisions:** [ADR-0015 Scope freeze](./2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0057 App design re-sync](./complete/2026-12-14-app-design-resync.md), [ADR-0058 Mobile data states & sign-in accessibility](./2026-12-19-mobile-data-states-and-sign-in-accessibility.md), [ADR-0059 Mobile headers & scroll UX](./2026-12-21-mobile-header-and-ux-optimization.md)

---

## 1. Context & Problem to Solve

User review of `tradie-mate-app` highlighted that the mobile app feels rough, visually unfinished during loading, and confusing to navigate:

1. **Crude loading & error presentation**
   - `ReadStatus.tsx` (used on Today, Jobs, and Invoices) renders raw unstyled black text (`"Loading dashboard figures…"`, `"Loading scheduled jobs…"`, `"Loading invoices…"`) with no skeleton or container, and suffers from double horizontal padding (`48 pt`) on `DashboardScreen` and `JobListScreen`.
   - When both requests fail on Today, `ReadStatus` stacks two separate raw error blocks and two `"Try again"` buttons.
   - `InvoiceListScreen` leaves ~70% of the screen blank while loading; `CustomersScreen` renders text-only `EmptyState("Loading customers…")`; pushed screens (`JobDetail`, `Documents`, `Earnings`, `Notifications`, `Readiness`, `Reviews`, `Expenses`) show a lone `ActivityIndicator` on a blank canvas, causing abrupt layout pop.
2. **Developer jargon & confusing copy**
   - `"Loading dashboard figures…"`, `"Sync Health"`, raw underscore-stripped action enums (`"record cash payment"`), and unexplained `"Quick job"` vs `"New job"` choices in Today's `ActionSheet`.
   - `QuickJobScreen` displays an `EmptyState` titled `"Add today's first job"` at the top of the form even for experienced tradies with many jobs.
   - `InvoiceListScreen` empty states offer no next-step button; `NotificationsScreen` uses `"Inbox"` while Today labels the bell `"Notifications"`; `WebsiteScreen` prints `"Website setup preview"` with no clear explanation.
3. **Flat, ungrouped `AccountScreen` and mixed card styles**
   - `AccountScreen` places 12 unrelated items in one flat list under `"Account info"` and mixes `InfoRow` and `ListRow` typography randomly, making settings and money items hard to scan.
   - `ProfileScreen` and `SyncHealthScreen` draw bespoke bordered white cards that clash with `@tradiemate/ui-native`'s flat `Card` design system (`docs/design/design-rules.json` v2.2).

### Constraints
- Stay strictly within **ADR-0015** boundaries: no new workspaces, packages, external dependencies, API endpoints, or DB schema changes.
- Follow **`docs/design/design-rules.json` (v2.2)**: flat canvas/fill tokens, `1px hairline` dividers, no gradients, no new box-shadows, full Light & Dark WCAG AA parity.
- Preserve every **ADR-0058** safety invariant (honest error/stale states, zero invented numbers, Dynamic Type support).

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Comprehensive UX polish — Skeleton system, unified state cards, plain-English copy, and structured Account IA

#### 2.1. Skeleton & StateCard primitives (`packages/ui-native`)
- **`Skeleton.tsx`**:
  - `Skeleton` (`width`, `height`, `radius`, `circle`) using `colors.fill` (Light) / `colors.darkFill` (Dark), subtle `0.55 ↔ 1.0` opacity pulse (`900 ms`, `useNativeDriver: true`), completely static when `useReducedMotion()` is enabled.
  - Reusable layout presets matching real DS components:
    - `SkeletonStatStrip` (2–3 columns with hairline dividers)
    - `SkeletonCard` (hero time/title/CTA card or chart card)
    - `SkeletonList` (`rows`, optional `avatar`, optional `trailing`, matching `ListRow` heights & hairlines)
- **`StateCard.tsx`** (or upgraded `ReadStatus` built on `Card` + `Banner`):
  - Clean framed error/offline card (`tone="fill"`, `radius=16`, circular `Icon` badge, clear title, concise 1-line guidance, `"Try again"` button with loading state) and compact stale-data warning `Banner` with inline retry when cached/in-session rows remain visible.
  - Eliminates double horizontal padding via optional `inset` prop (`false` when already inside padded containers).

#### 2.2. Screen-by-screen loading & copy improvements (`tradie-mate-app`)
- **Shared `formatQueueAction()` utility (`src/utils/queueLabels.ts`)**: Single source of truth for human-readable offline queue items (`Cash payment`, `Customer signature`, `Draft invoice`, `New job`, `Job status update`) shared between `DashboardScreen` and `SyncHealthScreen`.
- **`ActionSheet.tsx`**: Support optional `description?: string` and `icon?: IconName` on each option so `DashboardScreen`'s `+` sheet explains clearly:
  - **Quick job** — *"Just the basics: customer, address & time"*
  - **Full job details** — *"Add description, duration, notes & schedule"*
- **`DashboardScreen` (Today)**:
  - Render `SkeletonStatStrip` + `SkeletonCard` while summary is loading and `SkeletonList` while today's schedule is loading (zero raw `"Loading dashboard figures…"` text).
  - Unify error display when both `summary` and `schedule` fail with no saved data into ONE clear `StateCard` (`"Couldn't load today's work"` + single `"Try again"` button retrying both). When only one fails, keep the loaded section intact and show a compact error card for the failed section (`"today's summary"` / `"today's schedule"`).
  - Replace `"Checking connection"` with `"Connecting…"` and add `accessibilityHint="Opens offline and sync status"`.
- **`JobListScreen` (Jobs)**:
  - Show `SkeletonList` while initial jobs load; use framed `StateCard` / warning `Banner` for failures & stale data without double indentation.
- **`InvoiceListScreen` (Invoices)**:
  - Show `SkeletonStatStrip` + `SkeletonList` while loading (removing the blank lower 70% void).
  - Add actionable empty states per tab (Unpaid: `"All caught up"` + `"View jobs"` button; Drafts: `"No drafts"` + `"Go to jobs"` button; Paid: `"No paid invoices yet"` with clear explanation).
- **`QuickJobScreen`**:
  - Replace the confusing `<EmptyState title="Add today's first job" />` header with a clean intro caption (`"Just the essentials — name, phone, address, and time."`) so the form feels fast and intentional for every tradie.
- **`SyncHealthScreen`**:
  - Rename header title to `"Offline & sync"`, use unified `Card` styling, display friendly queue labels from `formatQueueAction()`, clarify status messaging (`"Saved on this phone — will upload automatically when you're back online"`), and rename `"Clear queue"` to `"Discard unsent changes"`.
- **`NotificationsScreen`**:
  - Unify header title to `"Notifications"` (matching Today's bell button), replace blank-screen spinner with `SkeletonList`, and keep `"Mark all read"` loading/disabled feedback.
- **`WebsiteScreen`**:
  - Replace `"Website setup preview"` banner copy with clear, honest `"Coming soon — your free TradieMate profile is already active. Custom websites will launch here soon."`.
- **Skeletons on secondary screens**:
  - Replace bare `ActivityIndicator` screens with layout-matched skeletons on `CustomersScreen`, `JobDetailScreen`, `DocumentsScreen`, `EarningsScreen`, `ReadinessScreen`, `ReviewsScreen`, and `ExpensesScreen`.

#### 2.3. Structured `AccountScreen` IA & unified card language (`tradie-mate-app`)
- Reorganise `AccountScreen` below the 4 quick-action tiles (`Documents`, `Earnings`, `Expenses`, `Settings`) into 3 clear sections with `SectionLabel` + grouped `Card`/`ListGroup` containers:
  1. **Business & clients**: `Customers`, `Business` (with ABN & profile switcher when multi-org), `Contact` (when available), `Reviews`, `Your website`.
  2. **Money & billing**: `Get paid`, `Plan & billing`, `Integrations` (`Xero accounting`).
  3. **Tools & app**: `Nearby supplies`, `Team`, `Language`, `Offline & sync`.
- Unify `ProfileScreen` (Billing & Plan) cards to use `@tradiemate/ui-native`'s `Card` and `SectionLabel` tokens so the visual language matches the rest of the app.

- **Advantages:** Immediately removes the unfinished "raw text / blank spinner" impression, eliminates dev jargon, makes every screen self-explanatory with clear next steps, and makes Account effortless to scan — all within the existing design system and zero new dependencies.
- **Disadvantages / Trade-offs:** Touches copy assertions in existing tests (`designResyncJobs.test.tsx`, `notificationsSignature.test.tsx`, `boardlessScreens.test.tsx`), which must be updated in lockstep while keeping every ADR-0058 failure/staleness invariant tested.
- **Risks & mitigations:**
  - *Risk:* Screen-reader noise from skeleton sub-blocks. *Mitigation:* Wrap each skeleton group in a single `accessible` container with `accessibilityLabel="Loading …"` and `accessibilityState={{ busy: true }}`, hiding decorative placeholder bars inside.

### Option B (Alternative considered): Introduce a third-party shimmer library (`react-native-skeleton-placeholder` / `masked-view`)
- **Reason for not choosing it:** Adds native dependencies requiring CocoaPods/Gradle rebuilds, violates `design-rules.json`'s no-gradient rule, and conflicts with **ADR-0015** anti-over-engineering boundaries. React Native's built-in `Animated` opacity pulse is lightweight, works identically on iOS/Android/Jest, and cleanly respects `useReducedMotion()`.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- **Single busy announcement per loading region:** Each skeleton preset (`SkeletonStatStrip`, `SkeletonCard`, `SkeletonList`) exposes a single `accessible` wrapper with `accessibilityLabel="Loading …"` and `accessibilityState={{ busy: true }}`, hiding internal visual placeholder rectangles (`accessibilityElementsHidden` / `importantForAccessibility="no-hide-descendants"`).
- **Clear error & recovery announcements:** `ReadStatus` continues to announce failure and recovery via `AccessibilityInfo.announceForAccessibility` once per state transition and returns focus to the section heading after a manual retry succeeds (preserving ADR-0058).
- **Section hierarchy:** `AccountScreen` section headings (`Business & clients`, `Money & billing`, `Tools & app`) use `SectionLabel` (`accessibilityRole="header"`) so VoiceOver/TalkBack users can jump directly between groups.
- **ActionSheet descriptions:** Each option button speaks both its title and concise description together (`accessibilityLabel`), avoiding duplicate focus stops.

### 3.2. Keyboard & Navigation
- Natural reading order preserved across all screens.
- Empty states with actionable CTAs (`View jobs`, `Try again`, `Add First Job`) are standard `@tradiemate/ui-native` `Button` controls with visible press/focus states.
- `ActionSheet` remains a modal with `accessibilityViewIsModal`, backdrop dismiss, swipe down, Android back (`onRequestClose`), and explicit `Cancel` exit.

### 3.3. Visual, Cognitive & Motor
- **Color contrast (WCAG AA):** All new skeleton fills, error cards, warning banners, and section headings use existing Light & Dark tokens verified by `packages/ui-native/__tests__/contrast.test.ts` (≥4.5:1 text, ≥3:1 non-text UI).
- **Cognitive load reduction:** Replacing technical jargon with plain everyday English, unifying dual errors on Today, explaining `Quick job` vs `Full job details`, and grouping Account into 3 clear sections measurably reduces scanning and decision friction.
- **Touch targets:** All interactive rows, retry buttons, and `ActionSheet` options maintain ≥44 pt (iOS) / ≥48 dp (Android) target heights (`minHeight: 52–60`).
- **Reduced motion support:** `Skeleton` pulse animations disable automatically when `useReducedMotion()` is true, rendering calm static placeholders.

---

## 4. Verification Plan
- [x] In `packages/ui-native`: run `npm run type-check`, `npm test -- --runInBand`, and `npm run check:contrast`.
- [x] Add unit tests in `packages/ui-native/__tests__/` for `Skeleton` (Light & Dark, Reduce Motion static fallback, single busy accessibility container), `SkeletonStatStrip`, `SkeletonCard`, `SkeletonList`, and `exports.test.ts`.
- [x] In `tradie-mate-app`: run `npm run type-check`, `npm run lint` (0 errors), and `npm test -- --runInBand`.
- [x] Update & expand tests in `tradie-mate-app/__tests__/` covering:
  - Skeleton loading states on Today, Jobs, Invoices, Customers, JobDetail, Documents, Earnings, Notifications, Readiness.
  - ADR-0058 failure/staleness invariants (unified dual error on Today, independent single-section failure, stale saved banner with retry, no misleading zeros or empty states).
  - Plain-English copy (`Offline & sync`, `Quick job` vs `Full job details` descriptions, `Notifications` title, `QuickJobScreen` intro, `InvoiceListScreen` empty-state actions) and grouped `AccountScreen` sections.
- [ ] Manual/simulator walkthrough on iOS & Android (Light & Dark, slow/throttled network, offline, 100%–200% font size, Reduce Motion on/off).

### Verification results · 2026-12-21
- `packages/ui-native`: `npm run type-check` passed, `npm test -- --runInBand` passed (44 suites, 416 tests), `npm run check:contrast` passed (Light & Dark WCAG AA).
- `tradie-mate-app`: `npm run type-check` passed, `npm run lint` passed (0 errors, 22 pre-existing warnings), `npm test -- --runInBand` passed (38 suites, 357 tests).
- Remaining manual check: visual walkthrough on iOS simulator / Android emulator across Light & Dark themes, slow/offline states, 100%–200% font scale, and Reduce Motion on/off.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("approved") for ADR-0060 mobile UX overhaul.
