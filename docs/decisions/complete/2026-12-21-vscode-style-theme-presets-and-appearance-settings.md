# ADR-0074: VS Code–Style Dynamic Theme Schemas & Live Appearance Settings

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Introduce structured `ThemeSchema` presets in `@tradiemate/ui-native` with 6 curated Light + Dark palettes** — Add `src/theme/themes.ts` defining 6 complete, WCAG AA–verified theme schemas (`forest` [TradieMate Default], `hivis` [Hi-Vis Outdoor], `tokyo-night` [Tokyo Night], `nord` [Nord], `dracula` [Dracula], `solarized` [Solarized]), each providing both `light` and `dark` `Palette` definitions plus preview swatch tokens.
- [x] **Upgrade `ThemeProvider` & `makeStyles` for instant multi-theme switching (100% backwards-compatible)** — Extend `Theme` with `themeId: ThemePresetId`, accept optional `themeId?: ThemePresetId` (default `'forest'`) on `<ThemeProvider>`, and key `makeStyles` cache by `${theme.themeId}:${theme.scheme}` so all 40+ screens, DS components, and embedded Stripe Connect modals re-theme live with zero per-screen edits.
- [x] **Add MMKV-persisted `theme.store.ts` and `Settings → Appearance` live Theme Picker in `tradie-mate-app`** — Persist `{ themeId, scheme }` synchronously via MMKV (`app-preferences`, matching `LanguageStorage`) so there is zero theme flash on cold start; add an **`Appearance`** row to `SettingsScreen` opening `AppearanceScreen` with a `System / Light / Dark` `SegmentedControl`, a live mini UI preview card, and selectable `ThemeSchema` cards with colour swatches (instant live preview on tap, just like VS Code's Color Theme Picker).
- [x] **Extend `packages/ui-native/scripts/check-contrast.mjs` to enforce WCAG AA contrast on all 12 generated palettes (6 themes × Light/Dark)** — Guarantee every single preset meets WCAG 2.x (`>= 4.5:1` text, `>= 3:1` non-text) automatically in CI.

## Serious impacts
- [x] **Preserving existing `SettingsScreen` test assertions (`designParity.test.tsx:116`)** — `designParity.test.tsx` explicitly asserts `SettingsScreen` does not render the placeholder string `'Dark mode'`. Mitigation: label the settings row **`Appearance`** (navigating to the `Appearance` screen), showing the active theme name (e.g. `Forest`) as trailing metadata — never `'Dark mode'`.
- [x] **Preserving default `lightPalette` / `darkPalette` and `<ThemeProvider>` API** — All existing tests in `packages/ui-native` and `tradie-mate-app` render `<ThemeProvider scheme="light" | "dark">` without `themeId` and assert `darkPalette.bg`. Mitigation: `forest` preset exports the exact unchanged `lightPalette` and `darkPalette` references, and `themeId` defaults to `'forest'`.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:**
  - `packages/ui-native`: `src/theme/themes.ts` (new), `src/theme/ThemeProvider.tsx`, `src/theme/index.ts`, `scripts/check-contrast.mjs`, `__tests__/themePresets.test.tsx` (new)
  - `tradie-mate-app`: `src/services/themeStorage.ts` (new), `src/store/theme.store.ts` (new), `src/screens/settings/AppearanceScreen.tsx` (new), `src/screens/settings/SettingsScreen.tsx`, `src/screens/profile/ProfileNavigator.tsx`, `src/app/navigation/types.ts`, `src/app/App.tsx`, `__tests__/screens/appearanceTheme.test.tsx` (new)
  - Zero new npm packages, zero API/DB changes.
- **Related spec:** [Native UI](../../specs/2026-12-02-ui-native-package.md), [Design rules](../../design/design-rules.json)
- **Prior decisions:** [ADR-0015 Scope freeze](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0070 Profile Tools & Sub-screens Upgrade](./2026-12-21-profile-tools-and-subscreens-upgrade.md), [ADR-0072 Stripe Connect Embedded Onboarding](./2026-12-21-stripe-connect-embedded-onboarding.md)

---

## 1. Context & Problem to Solve

Because every mobile screen now consumes `@tradiemate/ui-native` semantic colour tokens (`Palette`, ~38 keys) via `makeStyles((t) => ...)` and `useTheme()`, the design system already separates appearance from layout. However:
1. `ThemeProvider` only supports a single fixed brand palette (`lightPalette` / `darkPalette`) and always follows the OS colour scheme without an in-app preference.
2. Users have requested VS Code–style dynamic colour theme switching — both for personalization (classic themes like Tokyo Night, Nord, Dracula, Solarized) and practical job-site legibility (a Hi-Vis high-contrast theme for bright sunlight).

### Constraints
- Zero new npm packages or backend changes (uses existing `zustand` + `react-native-mmkv` already installed in `tradie-mate-app`).
- Every theme schema MUST pass `packages/ui-native`'s automated `npm run check:contrast` WCAG AA gate in both Light and Dark modes.
- Keep `ThemeProvider` zero-flash on startup by reading MMKV synchronously on store creation.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): 6 Curated VS Code–Style `ThemeSchema` Presets (Light + Dark each) + Live `AppearanceScreen`
1. **Curated `ThemeSchema` registry (`packages/ui-native/src/theme/themes.ts`):**
   | Theme ID | Display Name | Character | Light Accent / BG | Dark Accent / BG |
   |---|---|---|---|---|
   | `forest` | **TradieMate Forest** | Default brand calm stone + forest green | `#2E6B45` on `#FAFAF8` | `#2E6B45` (`#6FBF8A` text) on `#121211` |
   | `hivis` | **Hi-Vis Site** | High-contrast outdoor sun-readable safety amber | `#9A4800` on `#FFFFFF` | `#F59E0B` (`#111111` ink) on `#0D1117` |
   | `tokyo-night` | **Tokyo Night** | Cool indigo daylight & deep Tokyo night sky | `#3454B4` on `#F3F5FB` | `#7AA2F7` (`#11131C` ink) on `#1A1B26` |
   | `nord` | **Nord** | Arctic frost blue & polar night slate | `#2B6188` on `#F5F7FA` | `#88C0D0` (`#1B2028` ink) on `#2E3440` |
   | `dracula` | **Dracula** | Clean lavender light & classic Dracula charcoal | `#6B38B8` on `#F8F7FC` | `#BD93F9` (`#181922` ink) on `#1E1F29` |
   | `solarized` | **Solarized** | Warm eye-care parchment & deep teal night | `#196A9B` on `#FDF6E3` | `#2AA198` (`#001F27` ink) on `#002B36` |
   *(Exact token contrast ratios will be verified and tuned against `scripts/check-contrast.mjs` during implementation so every text & non-text pair passes WCAG AA.)*
2. **Theme Engine (`ThemeProvider.tsx`):**
   - `Theme` exposes `themeId: ThemePresetId` alongside `scheme: ColorScheme` and `colors: Palette`.
   - `makeStyles` caches StyleSheets by `${theme.themeId}:${theme.scheme}` (bounded to 12 entries max).
   - `StatusBar` in `App.tsx` automatically follows the resolved `scheme` (`light-content` vs `dark-content`).
3. **Persistence & UI (`tradie-mate-app`):**
   - `ThemeStorage` (`MMKV` id `'app-preferences'`) + `useThemeStore` (`themeId`, `scheme`, `setThemeId`, `setScheme`, `resetTheme`) mirroring `useLanguageStore`.
   - `SettingsScreen` adds **`Appearance`** row showing active theme name (`Forest`, `Tokyo Night`, etc.).
   - `AppearanceScreen` renders:
     - `NavHeader` (`title="Appearance"`, `divider="onScroll"`).
     - `SegmentedControl` for Mode (`System` / `Light` / `Dark`).
     - Compact live preview card showing a realistic mini job badge, amount, and accent pill updating in real time.
     - Selectable flat `ThemeSchema` cards (`accessibilityRole="radio"`) with 4 colour swatch dots (`bg`, `surface`, `accent`, `text`), title, description, and `CheckCircle`.
     - Pinned `ScreenFooter` with `Reset to default` text button whenever customized.

- **Pros:** Instant VS Code–like live theme switching across every screen (including embedded Stripe Connect modals); 100% WCAG AA verified via automated contrast gate; zero new dependencies; zero flash on launch; extensible schema format (`ThemeSchema`) if custom JSON themes are ever added later.
- **Cons:** Fixed to 6 curated themes initially rather than arbitrary user hex sliders (deliberate choice to guarantee WCAG AA legibility and avoid broken contrast).

### Option B (Alternative considered): Arbitrary hex colour picker / custom JSON import
- **Reason for not choosing it:** Free-form hex pickers easily produce unreadable contrast outdoors and add significant UI/validation complexity outside launch scope (ADR-0015). Starting with structured `ThemeSchema` objects keeps the door open to JSON import later while guaranteeing WCAG AA quality today.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Mode selector uses `SegmentedControl` (`accessibilityLabel="Colour mode"`, options `System`, `Light`, `Dark`).
- Each theme card uses `accessibilityRole="radio"`, `accessibilityState={{ selected, checked: selected }}`, and full spoken label (`"${theme.name}, ${theme.description}"`), grouped inside `accessibilityRole="radiogroup"`.
- Decorative preview colour swatch dots set `accessibilityElementsHidden` and `importantForAccessibility="no-hide-descendants"`.
- Selecting a theme announces `"Theme changed to ${theme.name}."` via `AccessibilityInfo.announceForAccessibility`.

### 3.2. Keyboard & Navigation
- Standard stack screen inside `ProfileNavigator` (`Settings → Appearance`) with `NavHeader` (`divider="onScroll"`) back navigation and `Screen scroll`.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** Every single theme preset (all 12 Light & Dark palettes) is verified by `packages/ui-native/scripts/check-contrast.mjs` (`>= 4.5:1` for text, `>= 3:1` for non-text controls/dots).
- **Touch targets:** Mode `SegmentedControl` (`44pt`), theme cards (`minHeight: 84pt`), and `Reset to default` button (`44pt`) all meet WCAG AA motor targets.
- **Reduced motion:** Instant live colour switch with no flashing or jarring transitions.

---

## 4. Verification Plan
- [x] `packages/ui-native`: `npm run check:contrast` (all 6 themes × Light/Dark = 12 palettes PASS), `npm run type-check`, `npm test`
- [x] `tradie-mate-app`: `npm run type-check`, `npm run lint` (`0 errors`), `npm test -- --runInBand` (all 47 existing suites including `designParity.test.tsx` pass + new `appearanceTheme.test.tsx` testing persistence, live theme switching, mode switching, and reset)

### Verification results · 2026-12-21
- `packages/ui-native`: `npm run check:contrast` PASS (`12/12` palettes — `6` themes × Light/Dark); `npm run type-check` PASS; `npm test` PASS (`45/45` suites, `432/432` tests including `themePresets.test.tsx`)
- `tradie-mate-app`: `npm run type-check` PASS; `npm run lint` PASS (`0 errors`, `18 warnings`); `npm test -- --runInBand` PASS (`48/48` suites, `403/403` tests including `appearanceTheme.test.tsx` and `designParity.test.tsx`)

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("approved") for VS Code–style theme schemas and live Appearance settings.
