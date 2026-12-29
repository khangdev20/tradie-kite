# TradieKite 01A (Lift) — Brand Asset Inventory & Compatibility Exceptions

- **Decision:** [ADR-0075](../../docs/decisions/2026-12-21-tradiekite-brand-pack-01a.md) (`STATUS: APPROVED`, 2026-12-21)
- **Canonical source:** `branding/tradiekite/01a/` (originals unchanged)
- **Canonical palette (`07-Brand/colours.json`):**
  - Forest: `#104B38` (primary brand / CTA / dark branded backgrounds; 9.87:1 vs Ivory, 10.07:1 vs White)
  - Ivory: `#FFFDF2` (branded light surface / primary text on Forest)
  - Gold: `#FFCB4B` (decorative accent & CTA fill on dark Forest/Deep Forest — Forest text `#104B38` on Gold = 6.65:1; never text on Ivory)
  - Amber: `#EFAE22` (decorative kite accent on light surfaces only — never foreground text or sole focus ring on Ivory)

---

## 1. Export Inventory (Source → Destination)

### 1.1. Mobile — iOS (`tradie-kite-app/ios/`)
| Source (`branding/tradiekite/01a/...`) | Destination | Dimensions / Spec | Usage |
| --- | --- | --- | --- |
| `03-iOS/AppIcon.appiconset/*` (18 PNGs + `Contents.json`) | `tradie-kite-app/ios/TradieMate/Images.xcassets/AppIcon.appiconset/` | iPhone 20/29/40/60pt (@2x/@3x), iPad 20/29/40/76/83.5pt, Marketing 1024×1024 | Xcode target `AppIcon` launcher & App Store icon (`ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon`) |
| `07-Brand/colours.json` (`#104B38`, `#FFFDF2`, `#FFCB4B`) | `tradie-kite-app/ios/TradieMate/LaunchScreen.storyboard` | Launch storyboard | Forest background, Ivory "TradieKite" title, Gold tagline |

### 1.2. Mobile — Android (`tradie-kite-app/android/`)
| Source (`branding/tradiekite/01a/...`) | Destination | Dimensions / Spec | Usage |
| --- | --- | --- | --- |
| `04-Android/res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher.png` | `tradie-kite-app/android/app/src/main/res/mipmap-*/ic_launcher.png` | 48 / 72 / 96 / 144 / 192 px | Legacy launcher icons |
| `04-Android/res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher_round.png` | `tradie-kite-app/android/app/src/main/res/mipmap-*/ic_launcher_round.png` | 48 / 72 / 96 / 144 / 192 px | Round launcher icons |
| `04-Android/res/mipmap-anydpi-v26/ic_launcher{,_round}.xml` | `tradie-kite-app/android/app/src/main/res/mipmap-anydpi-v26/` | Adaptive XML (API 26+) | Adaptive icon background (`@color/tk_forest`) + foreground (`@drawable/tk_foreground`) |
| `04-Android/res/mipmap-anydpi-v33/ic_launcher{,_round}.xml` | `tradie-kite-app/android/app/src/main/res/mipmap-anydpi-v33/` | Adaptive + Monochrome XML (API 33+) | Android 13+ themed monochrome launcher mask (`@drawable/tk_mono`) |
| `04-Android/res/drawable/tk_foreground.xml`, `tk_mono.xml` | `tradie-kite-app/android/app/src/main/res/drawable/` | 108dp vector drawables | Adaptive foreground & monochrome layers |
| `04-Android/res/values/tk_colors.xml` | `tradie-kite-app/android/app/src/main/res/values/tk_colors.xml` | `#104B38` | Adaptive background colour resource |
| `04-Android/google-play-512.png` | Kept in `branding/tradiekite/01a/04-Android/` | 512×512 PNG | Store listing export only (not packaged into APK) |

### 1.3. Mobile — React Native UI & Shared Native Design System
| Source | Destination | Usage |
| --- | --- | --- |
| `01-Logos/mark/tradiekite-mark-on-{light,dark}.svg` | `packages/ui-native/src/components/ds/Decor.tsx` (`BrandMark`) | Exact kite vector mark + accessible `"TradieKite"` label across onboarding/auth |
| `01-Logos/mark/tradiekite-mark-on-dark.svg` + `07-Brand/colours.json` | `tradie-kite-app/src/screens/auth/SignInHero.tsx` | Forest `#104B38` hero, Ivory + Gold kite mark, Ivory receipt |
| `07-Brand/colours.json` | `packages/ui-native/src/theme/palette.ts`, `themes.ts`, `docs/design/design-rules.json` | Canonical `TradieKite Forest` theme palette (12/12 contrast pairs pass WCAG AA) |

### 1.4. Official Web (`tradie-kite-web/`)
| Source (`branding/tradiekite/01a/...`) | Destination | Dimensions / Spec | Usage |
| --- | --- | --- | --- |
| `01-Logos/horizontal/tradiekite-horizontal-on-{light,dark}.svg` | `tradie-kite-web/public/brand/` | 330×88 viewBox (outlined Avenir Next Bold) | `StitchLogo` & `Wordmark` headers, footers, auth rails |
| `01-Logos/mark/tradiekite-mark-on-{light,dark}.svg` | `tradie-kite-web/public/brand/` + `StitchKiteMark` | 100×100 viewBox | Compact <120px marks and phone mockups |
| `05-Web/favicon.ico` | `tradie-kite-web/app/favicon.ico` | Multi-size ICO | Next.js root favicon (replaces legacy default; no duplicate) |
| `05-Web/favicon.svg`, `favicon-{16,32,48}.png`, `apple-touch-icon.png` | `tradie-kite-web/public/` | SVG, 16/32/48px, 180×180px | Browser tab & iOS home-screen icons via `app/layout.tsx` |
| `05-Web/icon-{any,maskable}-{192,512}.png` | `tradie-kite-web/public/` | 192×192 & 512×512 PNG | PWA manifest icons |
| `05-Web/site.webmanifest` (paths prefixed with `/`) | `tradie-kite-web/public/site.webmanifest` | `theme_color: #104B38`, `background_color: #FFFDF2`, `start_url: /` | Web app manifest |
| Derived from `01-Logos/horizontal/tradiekite-horizontal-on-dark.svg` on `#104B38` | `tradie-kite-web/public/og-image.png` | 1200×630 PNG (logo-only) | Social preview (`og:image` / `twitter:image`) — omits `tradiekite.com.au` until verified live per ADR-0075 |

### 1.5. Business Panel & Shared Web UI (`packages/ui/`, `tradie-kite-business/panel/`)
| Source (`branding/tradiekite/01a/...`) | Destination | Dimensions / Spec | Usage |
| --- | --- | --- | --- |
| `07-Brand/colours.json` | `packages/ui/src/tokens.ts`, `packages/ui/src/styles/tokens.css` | Forest `#104B38`, Ivory `#FFFDF2`, Gold `#FFCB4B`, Amber `#EFAE22` | Shared web & Panel design tokens |
| `01-Logos/mark/tradiekite-mark-on-light.svg` | `packages/ui/src/dash/Sidebar.tsx`, `tradie-kite-business/panel/app/dashboard/digest/page.tsx` | 24–32px inline SVG | Panel sidebar & weekly digest header mark |
| `01-Logos/horizontal/tradiekite-horizontal-on-light.svg`, `01-Logos/mark/tradiekite-mark-on-light.svg` | `tradie-kite-business/panel/public/brand/` | SVG | Static Panel brand assets |
| `05-Web/favicon.ico` | `tradie-kite-business/panel/app/favicon.ico` | Multi-size ICO | Panel Next.js favicon |
| `05-Web/{favicon*,apple-touch-icon,icon-*}.png/.svg` + adapted `site.webmanifest` | `tradie-kite-business/panel/public/` | `start_url: /dashboard`, `theme_color: #104B38` | Panel browser/install icons & metadata in `panel/app/layout.tsx` |

### 1.6. API Communications & Scripts
| Source | Destination | Usage |
| --- | --- | --- |
| `07-Brand/colours.json` | `tradie-kite-api/src/services/email.service.ts` | Password reset HTML email styled with Forest `#104B38` & Ivory `#FFFDF2`, text fallback preserved, sender unchanged |
| Guard update | `branding/render.mjs` | Refuses overwriting `branding/tradiekite/01a/` and removes legacy `tradieflow-mark.svg` default |

---

## 2. Intentional Legacy & Historical Exceptions

Per ADR-0074 & ADR-0075 compatibility boundaries, the following references are **intentionally retained** and must not be renamed without a dedicated infrastructure/store migration ADR:

| Category | Examples | Reason Retained |
| --- | --- | --- |
| **App & Store Identifiers** | `com.tradiemate`, `merchant.com.tradiemate`, `com.tradiemate.session`, iOS Xcode target `TradieMate`, Android `MainApplication` | Preserves App Store / Play Store continuity, existing sessions, Keychain/Keystore entries, and Apple Pay merchant registration |
| **Deep Links & Associated Domains** | `tradiemate://`, `apple-app-site-association`, `assetlinks.json` | Preserves existing installed app deep links and password reset links |
| **Package names** | `@tradiemate/ui`, `@tradiemate/ui-native`, `@tradiemate/domain`, `@tradiemate/contracts`, `@tradiemate/site-schema`, `@tradiemate/site-sections`, `tradiemate-backend`, `tradie-mate-web` | Package names remain stable after the move to `tradie-kite-*` folders |
| **Live Domains, Senders & Headers** | `tradiemate.com.au`, `api.tradiemate.com.au`, `tradiemate.site`, `tradiemate-docs`, `X-TradieMate-Signature`, `x-tradiemate-client-ip`, `_tradiemate` DNS TXT, `@phone.tradiemate.local` | Live DNS, OAuth callbacks, webhook signatures, and R2 buckets require a separate migration ADR |
| **Storage & DB Identifiers** | `tradiemate-offline-key-secure`, `tradiemate_test`, `tradiemate_business`, DB check constraint `'tradiemate'` in `tradie-kite-business/db` | Prevents local data loss or breaking DB migrations |
| **Merchant / Tenant Identity** | `tradie-kite-api/src/services/pdf.service.ts` (`tradieName`, `abn`), `tradie-kite-business/sites/*`, `packages/site-sections/*` | Customer-facing invoices and hosted sites must identify the merchant, never substitute TradieKite as the payee |
| **Historical Assets & ADRs** | `branding/tradieflow-*`, `branding/variant-*`, `branding/app-icon*.svg`, `docs/decisions/2026-11-*` .. `2026-12-20-*` | Historical archive only; not shipped to runtime targets |
| **Social Preview with Domain** | `branding/tradiekite/01a/06-Social/link-preview-1200x630.png` (prints `tradiekite.com.au`) | Held in source pack until `tradiekite.com.au` is confirmed live; logo-only `tradie-kite-web/public/og-image.png` ships in the meantime |
