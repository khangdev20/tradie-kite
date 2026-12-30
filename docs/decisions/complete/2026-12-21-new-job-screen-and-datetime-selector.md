# ADR-0066: Optimize New Job Screen — Upgraded Date-Time Selector Sheet, Quick Slots, Duration Chips, Grouped Cards & Inline Validation

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Replace awkward inline calendar injection with a dedicated Date-Time Selector Sheet + 1-tap Quick Presets** — Add 1-tap quick schedule presets right below the `When` row (e.g., `Next slot`, `In 1 hr`, `Tomorrow 8am`, `Tomorrow 9am`) and open a fade-backdrop Bottom Sheet modal when tapping `When` (honouring `useReducedMotion()`), featuring a live job-window summary (`"Thu 17 Dec, 9:00 AM – 10:00 AM"`), quick day & time pills (`Today`, `Tomorrow`, `+2 days` + common trade start times), native `<DateTimePicker>` (`themeVariant={scheme}`, `accentColor={colors.accent}`), Android date/time buttons with safe cancel handling, and an explicit `"Done"` button.
- [x] **Group the New Job form into 3 clear flat Cards (`Client`, `Job details`, `Schedule`) with 1-tap Duration presets** — Replace the single unstructured wall of 6 hairline rows with `Card`-framed sections matching Design System v2.2, show the calculated job end time alongside `When`, add 1-tap duration chips (`30 min`, `45 min`, `1 hr`, `1.5 hr`, `2 hr`, `4 hr`) synced with the `Est. duration` input, and add an optional `Notes` field (already supported by `POST /api/v1/jobs`).
- [x] **Replace generic `Fields Required` modal alert with per-field inline validation, keyboard `Next` chaining, and `submitJob` error handling** — Validate `Customer`, `Phone`, `Job`, `Address`, and `Est. duration` inline on each field (`accessibilityRole="alert"`), wire `returnKeyType="next"` across inputs so tradies can enter details with one hand, and wrap `"Save Anyway"` (low-confidence geocode path) with proper loading & error handling to prevent unhandled promise rejections.

## Serious impacts
- [x] **Existing `NewJobScreen` test contracts (`designResyncJobs.test.tsx` & `designParity.test.tsx`)** — Existing tests look up inputs by `n.props.label` (`Customer`, `Phone`, `Job`, `Address`, `Est. duration`) with `onChangeText`, tap the `When, …` row to reveal `<DateTimePicker>` and call `onValueChange({}, picked)`, verify `'Add photo'` and `'Scheduled Date / Time'` do not appear, and submit via both header `'Save'` and footer `'Save job'`. Mitigation: keep exact field labels and `onChangeText` props, mount `<DateTimePicker>` inside the opened schedule sheet with direct `onValueChange` updates to `scheduledAt`, and keep header/footer save actions intact.
- [x] **Past-time / midnight edge cases on quick presets & Android picker dismiss** — Quick chips like `Today 2:00 PM` shouldn't offer a time already in the past, and dismissing Android's native `DateTimePickerAndroid` dialog passes `event.type === 'dismissed'` or an undefined date. Mitigation: compute quick presets dynamically from `now` (hiding or rolling past slots to tomorrow) and guard `event?.type === 'set' && next` on Android.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `tradie-mate-app` (`src/screens/jobs/NewJobScreen.tsx`, optional reusable `src/components/jobs/SchedulePickerSheet.tsx`, `src/utils/when.ts`, tests) — zero API or schema changes required.
- **Related spec:** [Product guide](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Native UI](../../specs/2026-12-02-ui-native-package.md), [Design rules](../../design/design-rules.json)
- **Prior decisions:** [ADR-0015 Scope freeze](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0057 App design resync](./2026-12-14-app-design-resync.md), [ADR-0059 Mobile header optimization](../2026-12-21-mobile-header-and-ux-optimization.md), [ADR-0060 Mobile UX overhaul](../2026-12-21-mobile-ux-skeleton-copy-and-account-ia.md), [ADR-0063 Invoice & Customer upgrade](../2026-12-21-invoice-and-customer-management-upgrade.md)

---

## 1. Context & Problem to Solve

Reviewing `tradie-mate-app/src/screens/jobs/NewJobScreen.tsx` revealed major friction during job creation, especially in scheduling:

1. **Clunky Date-Time Selector:**
   - On iOS, tapping `"When"` injects a ~380px full-month inline `<DateTimePicker display="inline" />` straight into the form flow, causing a jarring layout jump with no `"Done"` button, no quick presets, and no preview of when the job finishes.
   - On Android, `DateTimePickerAndroid.open` fires two chained raw dialogs back-to-back without guarding cancelled/dismissed events or letting the user pick only time or only date.
   - Tradies scheduling jobs on the phone or in the van almost always want common slots (`Next slot`, `In 1 hr`, `Tomorrow 8:00 AM`, `Tomorrow 9:00 AM`), yet must scroll a full calendar every time.
2. **Flat unstructured form & manual duration typing:**
   - All 6 inputs sit in one uniform vertical stack with no grouping (`Client` vs `Job details` vs `Schedule`).
   - `Est. duration` requires opening the numeric keyboard and typing minutes (`60`, `90`, `120`) instead of 1-tap presets (`30m`, `45m`, `1 hr`, `1.5 hr`, `2 hr`, `4 hr`).
3. **Poor validation & keyboard ergonomics:**
   - Submitting with a missing field triggers a generic `Alert.alert('Fields Required', 'Please enter all details.')` instead of pointing directly to the invalid field.
   - No `returnKeyType="next"` focus chaining across fields.
   - Choosing `"Save Anyway"` on a low-confidence Mapbox geocode calls `submitJob(payload)` outside `try/catch/finally`, risking an unhandled rejection and missing spinner state.

### Constraints
- Zero new npm dependencies, API endpoints, or database tables (ADR-0015).
- Strict adherence to `design-rules.json` v2.2 (flat surfaces, hairlines, no drop shadows/gradients, fade backdrop on sheets, Light & Dark WCAG AA contrast, `useReducedMotion()`).

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Grouped New Job Form + Quick Presets + Fade-Backdrop Schedule Sheet

#### 2.1. Upgraded Date-Time Selector (`SchedulePickerSheet` + inline Quick Slots)
- **Inline `When` Row (inside `Schedule` Card):**
  - Displays calendar icon, formatted start (`Today, 3:30 AM`), calculated job window subtitle (`Ends 4:30 AM · 1 hr`), and chevron.
  - Directly beneath `When`: horizontal 1-tap **Quick schedule chips** computed dynamically from `now` (e.g., `Next slot`, `In 1 hr`, `Today 2:00 PM` if still ahead, `Tomorrow 8:00 AM`, `Tomorrow 9:00 AM`) — tapping highlights the active preset and updates `scheduledAt` immediately in 1 tap.
- **Schedule Picker Sheet (on tapping `When`):**
  - Fade-backdrop `Modal` (`animationType={reducedMotion ? 'none' : 'fade'}`, matching `ActionSheet.tsx` — backdrop fades cleanly, sheet slides gently).
  - Top bar with live summary (`"Thu 17 Dec · 9:00 AM – 10:00 AM"`) and explicit **"Done"** button (`variant="primary"`, `size="sm"`).
  - **Quick day strip** (`Today`, `Tomorrow`, `+2 days`) preserving the currently picked clock time.
  - **Quick time strip** (`7:30 AM`, `8:00 AM`, `9:00 AM`, `10:30 AM`, `12:00 PM`, `1:00 PM`, `2:30 PM`, `4:00 PM`) preserving the currently picked day.
  - **Custom native picker:**
    - iOS: clean framed `<DateTimePicker mode="datetime" display="inline" minuteInterval={5} themeVariant={scheme} accentColor={colors.accent} />` calling `onChange(next)` immediately on selection.
    - Android: two clear pill triggers (`Change date`, `Change time`) opening `DateTimePickerAndroid` independently with `event?.type === 'set' && next` cancel guards — no more forced 2-step dialog trap!

#### 2.2. Grouped `NewJobScreen` Form & Ergonomics
- **3 flat `Card` sections with `SectionLabel`:**
  1. **Client:** `Customer`, `Phone` (with optional `"Prefilled from customer"` caption when opened from `CustomerDetail`).
  2. **Job details:** `Job`, `Address`, and optional `Notes` (multiline, sent as `notes` when non-empty).
  3. **Schedule:** `When` row + Quick schedule chips + `Est. duration` numeric input + 1-tap Duration chips (`30m`, `45m`, `1 hr`, `1.5 hr`, `2 hr`, `4 hr`) that stay two-way synced with `durationMin`.
- **Inline per-field validation:** Clear inline error text under any missing/invalid field (clears as user types) + `AccessibilityInfo.announceForAccessibility` on validation error; removes generic `"Fields Required"` modal alert.
- **One-thumb keyboard flow:** `returnKeyType="next"` + `onSubmitEditing` chaining (`Customer` → `Phone` → `Job` → `Address`) + `keyboardShouldPersistTaps="handled"`.
- **Safe geocode fallback:** `submitJob` manages `setLoading(true/false)` and `try/catch` reliably on both direct save and `"Save Anyway"`.

- **Pros:** Cuts common job scheduling from ~6 taps + calendar scrolling down to **1 tap**; eliminates layout jumps when customizing date/time; fixes Android picker dismiss edge case and `"Save Anyway"` error handling; aligns visually with all upgraded screens.
- **Cons:** Introduces a dedicated `SchedulePickerSheet` component (~160 lines) and adds optional `Notes` + chip rows to `NewJobScreen`. Kept lightweight with zero external packages and reusable by `QuickJobScreen` later if desired.

### Option B (Alternative considered): Keep inline `DateTimePicker` in-place, just add duration chips
- **Reason for not choosing it:** Still causes a jarring ~380px vertical layout jump on iOS, provides no `"Done"` confirmation button, leaves Android stuck in a forced 2-dialog chain, and still forces full calendar interaction for routine `"Tomorrow 9am"` bookings.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- The `When` row preserves `accessibilityLabel="When, <formatted date & time>"` and announces the full window (`accessibilityHint="Opens date and time selector"`).
- `SchedulePickerSheet` uses `accessibilityViewIsModal`, Android `onRequestClose`, a live readout region (`accessibilityLiveRegion="polite"`), and an explicit `"Done"` button.
- Quick schedule chips and duration chips use `accessibilityRole="button"` with `accessibilityState={{ selected }}`.
- Inline field errors use `accessibilityRole="alert"` and `accessibilityLiveRegion="polite"` paired with visible red text (never border colour alone).

### 3.2. Keyboard & Navigation
- `Customer` → `Phone` → `Job` → `Address` chain via `returnKeyType="next"`; `KeyboardAvoidingView` + `keyboardShouldPersistTaps="handled"` keeps inputs and Save button accessible above the keyboard.
- Header `Cancel` / `Save` and pinned footer `Save job` remain consistent and reachable.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** Selected quick chips (`ctaTint` + `ctaTintText` with `accent` border), unselected chips (`fill` + `text`), card surfaces (`surface` + `hairline`), and error text (`dangerText`) all meet WCAG AA in Light & Dark modes.
- **Touch targets:** Every quick chip (`minHeight: 36–44pt` with generous `hitSlop`), `When` row (`minHeight: 60pt`), `"Done"` button (`minHeight: 44pt`), and `Save job` (`56pt`) meets WCAG / HIG / Material touch minimums.
- **Reduced motion:** Sheet backdrop uses `animationType={reducedMotion ? 'none' : 'fade'}` and disables translate animations when Reduce Motion is enabled.

---

## 4. Verification Plan
- [x] `tradie-mate-app`: `npm run type-check`
- [x] `tradie-mate-app`: `npm run lint` (`0 errors`)
- [x] `tradie-mate-app`: `npm test -- --runInBand` (all existing `NewJobScreen` tests in `designResyncJobs.test.tsx`, `designParity.test.tsx`, `migratedScreens.test.tsx` pass, plus new unit tests covering Quick schedule presets, `SchedulePickerSheet` day/time quick selection + native `DateTimePicker` sync + Done close, Duration preset chips, inline validation errors, optional `Notes`, and Light/Dark rendering).

### Verification results · 2026-12-21
- `tradie-mate-app`:
  - `npm run type-check` — PASS
  - `npm run lint` — PASS (`0 errors`, 21 pre-existing warnings)
  - `npm test -- --runInBand` — PASS (`42/42` suites, `375/375` tests, including `__tests__/screens/newJobUpgrade.test.tsx`).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("approve") for New Job screen and Date-Time selector upgrade.
