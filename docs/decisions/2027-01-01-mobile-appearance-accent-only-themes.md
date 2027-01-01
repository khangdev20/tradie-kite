# ADR-0181 · Accent-Only Mobile Appearance Themes on Shared Black & White Light/Dark Base

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Lock Light and Dark base surfaces, text, borders, and semantic status tokens to a single neutral Black & White base across every mobile theme** — Light mode always uses pure white (`#FFFFFF`) background/cards with neutral zinc greys and near-black (`#111111`) text; Dark mode always uses deep neutral black (`#09090B`) background, dark charcoal cards (`#141416` / `#1D1D20`), and white (`#FAFAFA`) text. Switching themes no longer tints the page background, cards, typography, dividers, or status colours.
- [x] **Scope theme selection strictly to Primary & Secondary button and highlight tokens** — Each preset overrides only 10 accent tokens derived from a curated Primary + Secondary pair: Primary (`accent`, `onAccent`, `accentText`, `fabBg`, `fabFg`, `chartBarActive`) and Secondary (`fillButton`, `ctaTint`, `ctaTintText`, `chartBar`).
- [x] **Preserve all 7 existing `ThemePresetId` keys (`blue` default, `forest`, `hivis`, `tokyo-night`, `nord`, `dracula`, `solarized`) with zero breaking changes to saved MMKV preferences** — Keep `DEFAULT_THEME_ID = 'blue'` and retain exported Brand Pack 01A reference palettes (`forestLight` / `forestDark`) for design-rules parity tests while generating all 7 runtime `THEME_SCHEMAS` from the shared neutral base + per-preset Primary/Secondary accents.
- [x] **Update `AppearanceScreen` live preview, 2-dot Primary/Secondary swatches, and EN/ZH copy** — Show only the 2 changing colours `[Primary, Secondary]` on each theme row, render a neutral Black & White live preview card containing Primary button, Secondary button, and Highlight badge previews, and update `en-AU` / `zh-Hans` descriptions so they accurately describe accent-only themes.
- [x] **Pass automated WCAG AA contrast checks (`npm run check:contrast`) across all 14 palettes with zero dark-mode exemptions needed** — Including `forest` Dark (`accent` `#4CC38A` on `#09090B` = `8.98:1`, `onAccent` `#061F14` = `7.81:1`).

## Serious impacts
- [x] **Existing tests asserting legacy tinted backgrounds (`forest` `#FFFDF2` / `#121211`, `tokyo-night` `#1A1B26`, `darkPalette` `#0B1220`)** — Affects `@tradiemate/ui-native` unit tests (`themePresets.test.tsx`, `contrast.test.ts`). Mitigation: keep `forestLight` and `forestDark` exported unchanged for `palette.test.ts` and `parity.test.ts`, update `lightPalette` / `darkPalette` to the neutral Black & White base + Blue accent, and update `themePresets.test.tsx` to explicitly assert that all 7 presets share identical neutral base tokens while changing Primary/Secondary tokens.
- [x] **Outdoor legibility and dark-mode contrast on tinted secondary buttons (`fillButton`) and highlight cards (`ctaTint`)** — Affects tradies reading screens in bright sun or dark mode. Mitigation: enforce `>= 4.5:1` for `text` and `textMuted` on `fillButton`, `ctaTintText` on `ctaTint`, `onAccent` on `accent`, and `>= 3:1` for `accent` on `bg` across all 14 palettes in `scripts/check-contrast.mjs`.
- [x] **Native iOS floating dock (`TMGlassDock`) and embedded Stripe Connect modals** — Affects tab bar and payout onboarding surfaces. Mitigation: both already read `colors.surface` (now neutral white/black), `colors.accent`, `colors.accentText`, `colors.ctaTint`, and `colors.ctaTintText`, so they inherit the neutral base + Primary/Secondary accent automatically without native code changes.

## Metadata
- **Date created:** 2027-01-01
- **Scope of impact:**
  - `packages/ui-native`: `src/theme/palette.ts`, `src/theme/themes.ts`, `scripts/check-contrast.mjs`, `__tests__/themePresets.test.tsx`
  - `tradie-kite-app`: `src/screens/settings/AppearanceScreen.tsx`, `src/screens/profile/ProfileReadinessCard.tsx`, `src/i18n/locales/en-AU/main.json`, `src/i18n/locales/zh-Hans/main.json`, `__tests__/screens/appearanceTheme.test.tsx`
  - Zero new dependencies, zero API/DB/storage schema changes, zero changes to `tradie-kite-web` or `tradie-kite-business`.
- **Related spec:** [UI Native Package](../specs/2026-12-02-ui-native-package.md), [Design Rules](../design/design-rules.json)
- **Prior decisions:**
  - [ADR-0015 Scope Freeze](./2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) (no new packages, screens, or storage keys)
  - [ADR-0074 VS Code–Style Theme Presets](./complete/2026-12-21-vscode-style-theme-presets-and-appearance-settings.md) (narrowed by this ADR from full-palette overrides to accent-only overrides)
  - [ADR-0145 Mobile Option B App-Wide](./2026-12-30-mobile-option-b-app-wide.md) (retains `blue` as default and keeps bottom dock structure unchanged)

---

## 1. Context & Problem to Solve

Under [ADR-0074](./complete/2026-12-21-vscode-style-theme-presets-and-appearance-settings.md) and [ADR-0145](./2026-12-30-mobile-option-b-app-wide.md), `Settings → Appearance` offers 7 colour themes (`blue`, `forest`, `hivis`, `tokyo-night`, `nord`, `dracula`, `solarized`) across `System / Light / Dark`. Currently, each preset replaces **all 38 tokens** of [`Palette`](../../packages/ui-native/src/theme/palette.ts):

- `solarized` turns Light backgrounds yellow parchment (`#FDF6E3`) and Dark backgrounds deep teal (`#002B36`).
- `forest` turns Light backgrounds warm cream (`#FFFDF2`) and typography green-black (`#142D24`).
- `tokyo-night`, `nord`, `dracula`, and even default `blue` Dark (`#0B1220`) tint backgrounds, cards, borders, text, and semantic dots.

**Problem:** Changing a theme alters too much of the app's visual foundation, creating inconsistent readability and visual clutter across screens. The product owner requested that Light and Dark modes keep a consistent **Black & White neutral foundation** (white background / black ink in Light; black background / white ink in Dark), while theme selection **only changes Primary and Secondary colours** — specifically buttons and highlights.

### Constraints
- Keep `ThemeProvider`, `makeStyles`, `Palette` interface keys, `ThemePresetId` values, and MMKV persistence (`theme_id`, `theme_scheme`) 100% backwards-compatible.
- Do not break `palette.test.ts` / `parity.test.ts` Brand Pack 01A checks on `forestLight` / `forestDark`.
- Maintain strict WCAG AA contrast (`>= 4.5:1` text, `>= 3:1` non-text) across all 14 palettes via [`scripts/contrast.js`](../../packages/ui-native/scripts/contrast.js).
- Keep the floating bottom dock layout and behaviour ([ADR-0145](./2026-12-30-mobile-option-b-app-wide.md)) unchanged.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Shared Neutral Black & White Base + Accent-Only Primary/Secondary Theme Presets

#### 2.1. Token Partitioning (`packages/ui-native/src/theme/palette.ts` & `themes.ts`)

Split the 38 `Palette` tokens into two clear layers:

1. **Invariant Neutral & Semantic Base (28 tokens — identical across all 7 themes in each scheme):**

   | Group | Tokens | Light Base (White & Black) | Dark Base (Black & White) |
   | --- | --- | --- | --- |
   | Canvas & Surfaces | `bg`, `surface`, `fill`, `fillSoft`, `segmentSelected` | `#FFFFFF`, `#FFFFFF`, `#F4F4F5`, `#EFEFF1`, `#FFFFFF` | `#09090B`, `#141416`, `#1D1D20`, `#17171A`, `#2C2C31` |
   | Typography & Ink | `text`, `textMuted`, `textSubtle`, `ink`, `knob` | `#111111`, `#52525B`, `#5C5C66`, `#111111`, `#FFFFFF` | `#FAFAFA`, `#B8B8C2`, `#A8A8B3`, `#FAFAFA`, `#FFFFFF` |
   | Borders & Tracks | `hairline`, `hairlineStrong`, `hairlineOnFill`, `track`, `chartBarEmpty` | `#E4E4E7`, `#A1A1AA`, `#D4D4D8`, `#C7C7CE`, `#E4E4E7` | `#27272A`, `#71717A`, `#3F3F46`, `#52525B`, `#27272A` |
   | Strong Neutrals | `inverse`, `onInverse`, `avatarStrongBg`, `avatarStrongFg` | `#111111`, `#FFFFFF`, `#111111`, `#FFFFFF` | `#FAFAFA`, `#09090B`, `#E4E4E7`, `#09090B` |
   | Semantic Status | `positiveDot`, `warn*`, `danger*`, `neutralDot` | `#0B7355`, `#854500`/`#AD5F08`/`#FFF3D6`, `#B1342B`/`#C63F38`/`#FFECEB`, `#6B6B74` | `#5DDEB1`, `#FFD188`/`#FFBC5D`/`#362610`, `#FFB5AF`/`#FF918C`/`#3D1D22`, `#8E8E98` |

2. **Theme-Varying Primary & Secondary Tokens (10 tokens — ONLY these change when switching theme):**
   - **Primary (buttons & primary highlights):**
     - `accent` — Primary `Button`, active `Switch`, `SlideAction`, radio dot, `TapToPayStatus` done circle
     - `onAccent` — Text/icon on `accent`
     - `accentText` — Text buttons/links, focused `TextField` border, active tab label/badge dot, `SelectableRow` check, spinner
     - `fabBg` (`= accent`), `fabFg` (`= onAccent`), `chartBarActive` (`= accent`)
   - **Secondary (secondary buttons & soft highlights):**
     - `fillButton` — Secondary `Button` background (soft secondary tint with `>= 13.9:1` contrast against `text` and `>= 4.5:1` against `textMuted`)
     - `ctaTint` — Highlight cards (`Card variant="ctaTint"`), active dock tab pill (`BottomTabBar` & iOS `TMGlassDock`), Today money summary card, positive `Banner`
     - `ctaTintText` — Foreground text/icon inside `ctaTint` highlights
     - `chartBar` — Non-active bars in `BarChart`

#### 2.2. Pre-Verified Accent Presets (All 14 Palettes Verified Against `scripts/contrast.js`)

| Preset ID | Display Name | Light Primary (`accent`) | Light Secondary (`ctaTint` / `fillButton`) | Dark Primary (`accent` / `onAccent`) | Dark Secondary (`ctaTint` / `fillButton`) | Min `accent/bg` / `onAccent` |
| --- | --- | --- | --- | --- | --- | --- |
| `blue` *(default)* | TradieKite Blue | `#124FED` | `#EDF3FF` / `#E6EEFF` | `#6EA3FF` / `#071633` | `#162540` / `#1B2942` | `6.24` / `6.24` (L), `7.91` / `7.12` (D) |
| `forest` | TradieKite Forest | `#104B38` | `#E8F4ED` / `#E2EFE8` | `#4CC38A` / `#061F14` | `#132920` / `#162B22` | `10.07` / `10.07` (L), `8.98` / `7.81` (D) |
| `hivis` | Hi-Vis Site | `#9A4800` | `#FFF1E0` / `#FCEBD8` | `#F59E0B` / `#140D02` | `#2B2010` / `#2E2313` | `6.36` / `6.36` (L), `9.26` / `8.99` (D) |
| `tokyo-night` | Tokyo Night | `#3454B4` | `#EBF0FC` / `#E4EAF9` | `#7AA2F7` / `#0D1326` | `#1A233A` / `#1E263D` | `6.83` / `6.83` (L), `7.90` / `7.33` (D) |
| `nord` | Nord | `#2B6188` | `#E8F2F8` / `#E1EDF5` | `#88C0D0` / `#0D1A1F` | `#17282E` / `#1A2A30` | `6.63` / `6.63` (L), `9.95` / `8.86` (D) |
| `dracula` | Dracula | `#6B38B8` | `#F1EBFC` / `#ECE4FA` | `#BD93F9` / `#170C29` | `#261D36` / `#2A203B` | `7.28` / `7.28` (L), `8.25` / `7.77` (D) |
| `solarized` | Solarized | `#146670` | `#E7F4F6` / `#DFEFF1` | `#2AA198` / `#041C1A` | `#102927` / `#132B2A` | `6.64` / `6.64` (L), `6.30` / `5.61` (D) |

*Note on `ProfileReadinessCard`:* Update its Forest Light special-case (`#133F33` override) or keep using `colors.accent` (`#104B38`) consistently so readiness banner highlights follow the active Primary accent cleanly.

#### 2.3. `AppearanceScreen` UX Refinements

- **Swatches:** Change `ThemeSchema.swatches` from 4 dots `[bg, surface, accent, text]` (where 3 dots would now be identical across every theme) to **2 overlapping dots `[accent, ctaTint]`** (Primary + Secondary) with a subtle hairline border so each option immediately communicates its Primary button and Secondary highlight colours.
- **Live Preview Card:** Render the preview card on neutral `colors.surface` with a `colors.hairline` border (showing the Black & White base stays constant) containing:
  - Secondary highlight pill (`colors.ctaTint` background + `colors.ctaTintText` text/icon: `INV-0042`) alongside `Paid` status
  - Job title (`Kitchen Mixer Repair`) and amount (`$280.50`) in neutral `colors.text`
  - Visual-only preview row of a **Primary button** (`colors.accent` / `colors.onAccent`) and **Secondary button** (`colors.fillButton` / `colors.text`) inside the single accessible preview block.
- **Copy (`en-AU` / `zh-Hans`):** Update theme descriptions (and section label if helpful, e.g., `Accent colour` / `强调色` or keep `Colour theme`) so none mention tinted parchment/ivory/charcoal backgrounds.

- **Advantages:**
  - Directly solves the visual noise issue: crisp, high-legibility Black & White foundation in Light and Dark modes across all 49 screens.
  - Zero storage migration or breaking changes to `theme.store.ts`, `ThemeStorage`, or `ThemeProvider`.
  - Dramatically reduces maintenance in `themes.ts` (a single `createAccentPalette(base, accent)` builder instead of ~500 lines of hand-duplicated palettes).
  - Eliminates the last dark-mode contrast exemption in `THEME_SCHEMAS`.
- **Disadvantages / Trade-offs:**
  - Users who previously wanted full tinted backgrounds (e.g., yellow Solarized parchment or blue-slate Nord dark) now get neutral white/black canvases with Solarized Teal or Nord Frost buttons/highlights instead.
- **Risks & mitigations:**
  - *Risk:* `palette.test.ts` / `parity.test.ts` fail if `forestLight`/`forestDark` are mutated. *Mitigation:* Leave exported `forestLight` and `forestDark` constants untouched as Brand Pack 01A references; build `THEME_SCHEMAS.forest` via `createAccentPalette`.

### Option B (Alternative considered): Separate Primary Colour Picker + Independent Secondary Colour Picker
- **Description:** Let the user pick any Primary colour and any Secondary colour independently (e.g., 7 × 7 = 49 combinations), storing two keys in MMKV (`primary_id`, `secondary_id`).
- **Reason for not choosing it:**
  - Mismatched combinations (e.g., Hi-Vis Amber primary + Dracula Violet secondary highlight) look clashing and require verifying 98 Light/Dark palette combinations plus adding new MMKV persistence keys and extra `AppearanceScreen` controls.
  - Curated Primary + Secondary pairs (Option A) guarantee harmonious buttons + highlights and instant one-tap switching while keeping the scope minimal per [ADR-0015](./2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md). *(If you prefer independent Primary and Secondary pickers instead, reply during approval and we will switch to Option B.)*

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- **Roles & Labels:**
  - Mode selector keeps `SegmentedControl` with `accessibilityLabel="Colour mode"` (`System`, `Light`, `Dark`).
  - Theme list remains an `accessibilityRole="radiogroup"` with each row using `accessibilityRole="radio"`, `accessibilityState={{ selected, checked: selected }}`, and spoken label `"${preset.name}, ${description}"` updated to reflect button & highlight colours rather than background tints.
  - Decorative 2-dot Primary/Secondary swatches stay `accessible={false}` / hidden from screen readers.
  - Live preview card remains a single grouped `accessible` container (`accessibilityLabel` summarising active accent theme, mode, job, and amount) so the non-interactive preview buttons inside do not trap or confuse VoiceOver/TalkBack focus as fake clickable buttons.
  - Mode/theme selection and Reset continue announcing updates once via `AccessibilityInfo.announceForAccessibility`.
- **Heading order:** `NavHeader` title → `Mode` (`accessibilityRole="header"`) → `Live preview` (`accessibilityRole="header"`) → `Colour theme` (`accessibilityRole="header"`).

### 3.2. Keyboard & Navigation
- Standard stack navigation (`Settings → Appearance`) via `NavHeader` Back button (`44pt`/`48dp` touch target) inside `Screen scroll`.
- Focus order follows top-to-bottom visual order: Back → Mode segmented control → Live preview summary → Radio options → Reset footer button (when customised).
- No focus traps, overlays, or custom keyboard shortcuts introduced.

### 3.3. Visual, Cognitive & Motor
- **Color contrast (WCAG AA):** Pre-verified via `packages/ui-native/scripts/contrast.js`:
  - All 14 palettes pass `>= 4.5:1` for every text pair (including `text` on `fillButton` at `13.95:1–16.22:1`, `textMuted` on `fillButton` >= `4.5:1`, `onAccent` on `accent` at `5.61:1–10.07:1`, `ctaTintText` on `ctaTint` at `6.56:1–11.24:1`) and `>= 3:1` for every non-text pair (`accent` on `bg` at `6.24:1–10.07:1`).
  - Neutral Black & White base improves contrast and readability compared to tinted parchment/slate themes.
- **Touch Target size:** All interactive controls preserve existing sizes (`SegmentedControl` `>= 44pt`, theme rows `minHeight: 56pt`, `Reset to default` button `>= 44pt`).
- **Clear states without colour alone:** Active theme uses bold label + check-circle icon + `accessibilityState.checked`; live preview buttons carry text labels; status uses icon + label.
- **Font scaling & narrow viewports (`width / fontScale < 320`):** Live preview action pills wrap cleanly (`flexWrap: 'wrap'`) at 200% font scale; theme rows already stack swatches above label when narrow.
- **Reduced motion:** Instant palette swap with zero flashing or decorative animation.

---

## 4. Verification Plan
- [x] `packages/ui-native`: `npm run check:contrast` (all 14 palettes PASS with 0 failures and 0 active-theme exemptions), `npm run type-check`, `npm test` (including updated `themePresets.test.tsx`, `palette.test.ts`, `parity.test.ts`, `contrast.test.ts`).
- [x] `tradie-kite-app`: `npm run type-check`, `npm run lint` (`0 errors`), `npm test -- --runInBand` (including `appearanceTheme.test.tsx`, `moneyResync.test.tsx`, `darkModeAndLegacyScreens.test.tsx`, `stripeConnectEmbedded.test.tsx`).
- [x] Capture visual verification screenshots in `docs/qa/2027-01-01-mobile-appearance-accent-only-themes/index.html` showing before/after comparison, contrast gate output, and neutral Light/Dark preview across presets.

### Verification results · 2027-01-01
- `packages/ui-native`: `npm run check:contrast` PASS (`14/14` palettes, `33` text & non-text pairs each including `text` on `fillButton`, 0 active-theme accent exemptions); `npm run type-check` PASS; `npm test` PASS (`45/45` suites, `458/458` tests).
- `tradie-kite-app`: `npm run type-check` PASS; `npm run lint` PASS (`0 errors`, `11 pre-existing warnings` outside touched files); `npm test -- --runInBand` PASS (`78/78` suites, `963/963` tests).
- Remaining unverified: physical iOS/Android simulator visual pass on `AppearanceScreen` and native `TMGlassDock` (documented in QA report).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat: "approve")
- **Date approved:** `2027-01-01`
- **Notes / Attached conditions:** Option A approved (shared neutral Black & White Light/Dark base with accent-only Primary & Secondary theme presets).
