# ADR-0076: Rebuild `tradie-mate-web` to Stitch Brand Pack 01A Design System & Web Flows

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Adopt the **Stitch Brand Pack 01A (Lift)** visual system inside `tradie-mate-web` — Warm Ivory (`#FFFDF2`), Forest Green (`#104B38`), Deep Forest (`#082E23`), Kite Gold (`#FFCB4B`), Amber (`#EFAE22`), Soft Sage (`#E8F1E9`), Warm Sand (`#F5F1E6`), Ink (`#142D24`), Muted Green (`#52675E`), Border (`#DCE5DE`), plus **Manrope** (700–800 display/section headings) and **Inter** (400–600 body/UI with `tabular-nums`) — scoped to `tradie-mate-web` without altering `packages/ui` or `tradie-mate-business/panel`.
- [x] Rebuild existing `tradie-mate-web` routes to match the Stitch designs while preserving 100% of existing Core API wiring: `/` (Homepage Desktop & Mobile), `/p/[slug]` (Public Tradie Profile), `/book` (Booking Availability + Review flow), `/track/[token]` (Live Tracking + Mapbox), and `/join` (Tradie Onboarding Phase A), plus Brand Pack 01A shell/token alignment on `/sign-in`, `/forgot-password`, `/reset-password`, `/pay`, `/welcome`, `/home`, `/offer`, `/guide`, `/design`, and `/enterprise`.
- [x] Grant a scoped **ADR-0015 §5 frontend-only exception** to add the new Stitch web routes `/find` (Find a Tradie — Search & Map, Desktop & Mobile), `/match` (Find me a Tradie — Smart Matching Intro, Guided Wizard, Results, Compare, Mobile), and `/for-tradies` (For Tradies landing) using interactive client-side mock data — with **no** backend marketplace/escrow routes, **no** new DB tables, and **0% platform cut / direct payment to tradie** preserved (ADR-0015 B7).
- [x] Replace Material Symbols webfont ligatures from the Stitch HTML exports with accessible inline SVG icons (`aria-hidden="true"` when decorative) and host the 8 Stitch editorial JPEGs locally under `tradie-mate-web/public/images/stitch/` via `next/image` (or optimised static assets).
- [x] Keep the 2 Business Panel Stitch screens (`DashboardSetup.html`, `MarketplaceProfileEditor.html`) out of this ADR; they belong to `tradie-mate-business/panel` and remain untouched.

## Serious impacts
- [ ] **Existing auth, onboarding, public profile, and live tracking regressions:** Rebuilding `/join`, `/p/[slug]`, `/track/[token]`, and `/sign-in` could break Core session cookies, ABN lookup, document uploads, Mapbox live polling, or redirect URLs. *Mitigation:* Keep `lib/core-client.ts`, `lib/api.ts`, `app/sign-in/config.ts`, and all existing Core endpoint payloads/handlers intact; refactor only the visual/presentation layer and verify with type-check, lint, production build, and live smoke checks.
- [ ] **Marketplace & escrow expectation mismatch (ADR-0015 B7 / ADR-0003):** Adding `/find`, `/match`, and `/book` interactive flows could mislead visitors into thinking live booking dispatch or platform escrow is active. *Mitigation:* Label preview/demo directory entries transparently, keep "You pay the tradie directly — 0% TradieKite cut, no escrow" copy on every booking/review step, and never route to disabled `tradie-mate-api` marketplace/escrow endpoints.
- [ ] **Brand Pack 01A colour contrast traps:** Kite Gold (`#FFCB4B`, 1.48:1) and Amber (`#EFAE22`, 1.92:1) fail WCAG AA as text or focus rings on Warm Ivory (`#FFFDF2`). *Mitigation:* Restrict Kite Gold CTA fills strictly to dark Forest Green (`#104B38`) text (6.65:1), never place white text on Gold/Amber or Gold text on light surfaces, and use 2px Forest Green (`#104B38`) or Kite Gold (`#FFCB4B` on dark surfaces only) `:focus-visible` outlines.
- [ ] **Shared `@tradiemate/ui` cross-app drift:** Modifying `packages/ui/src/styles/tokens.css` directly would silently restyle `tradie-mate-business/panel` before ADR-0075 is signed off. *Mitigation:* Override `--tm-*` CSS variables strictly inside `tradie-mate-web/app/globals.css` after `@import "@tradiemate/ui/tokens.css"`.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `tradie-mate-web` only (`app/`, `components/`, `screens/`, `public/images/stitch/`). No changes to `tradie-mate-api`, `tradie-mate-app`, `tradie-mate-business`, or `packages/*`.
- **Related specs:** [Web Design System v2](../../web_design_system_v2_spec.md), [UI Component System](../../specs/2026-11-30-ui-component-system-greenfield.md), [Auth Flow](../../specs/2026-11-30-auth-flow.md).
- **Related decisions:** [ADR-0015 Scope Freeze](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0055 Customer Live Tracking](./2026-12-13-customer-live-tracking-completion.md), [ADR-0056 Web Tradie Join Wiring](./2026-12-13-web-tradie-join-wiring.md), [ADR-0074 TradieKite Rename](../2026-12-21-tradiekite-brand-rename.md), [ADR-0075 Brand Pack 01A](../2026-12-21-tradiekite-brand-pack-01a.md).
- **Design source:** Stitch Project `16388602006218446776` (*TradieKite Field Service Marketing Platform*), synced locally under `.stitch/projects/16388602006218446776/` (17 web screens + `DESIGN.md` + `tailwind.config.js` + 8 editorial images).

---

## 1. Context & Problem to Solve

`tradie-mate-web` currently implements an earlier Design System v2.0 visual language (`#FAFAF8` canvas, `#2E6B45` CTA, Inter-only typography capped at weight 600, and a 16-section `landing.module.css` homepage ported from `design/Landing.dc.html`). Following the product rename to **TradieKite** (ADR-0074) and selection of **Brand Pack 01A (Lift)**, the owner created a complete 19-screen editorial web design system in Google Stitch (`16388602006218446776`) covering:

- The editorial marketing homepage (Desktop & Mobile, 13 sections, 8 Australian trade photographs, interactive walkthrough tabs, pricing, FAQ, and auth/sign-up entry points).
- End-to-end customer web flows: Find a Tradie search & map (`/find`), Smart Matching wizard & comparison (`/match`), Public Tradie Profile (`/p/[slug]`), Booking Availability & Review (`/book`), and Live Tracking & ETA (`/track/[token]`).
- Tradie acquisition & Phase A onboarding: For Tradies (`/for-tradies`) and Create Account + Business Setup (`/join`).

The goal is to rebuild `tradie-mate-web` to match the Stitch Brand Pack 01A visual system and screens while preserving all live backend integrations (`/join`, `/track/[token]`, `/p/[slug]`, `/sign-in`, `/forgot-password`, `/reset-password`) and keeping `tradie-mate-business/panel` and `tradie-mate-api` untouched.

### ADR-0015 Scope Freeze Check
- **B1 (Workspaces/packages):** No new workspaces or packages.
- **B2 (External services):** No new third-party services or SDKs (reuses existing Next.js 16, Tailwind CSS v4, TanStack Query, Mapbox GL, and `next/font/google` for Manrope + Inter).
- **B3 / B5 (API routes & DB tables):** Zero backend or schema changes.
- **B4 / B6 (Free & Solo launch tiers):** Homepage and `/for-tradies` keep Free (up to 30 jobs/month) and Solo (`$19/mo` founding / `$29/mo` standard); Team remains explicitly labelled "Coming soon".
- **B7 (0% platform cut / no escrow):** Direct payment to the tradie is preserved across all copy and UI flows.
- **§5 Scope Exception requested:** Adding frontend preview routes `/find`, `/match`, and `/for-tradies` (backed by interactive mock data only) widens the previously frozen marketplace UI entry points; human approval of this ADR explicitly authorises these frontend routes without activating backend marketplace/escrow APIs.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Scoped `tradie-mate-web` Brand Pack 01A Rebuild + Full Stitch Web Route Map

#### 2.1. Design Tokens & Typography (Scoped to `tradie-mate-web`)
1. Load **Manrope** (`weights: 700, 800`, `--font-manrope`) alongside **Inter** (`weights: 400, 500, 600`, `--font-inter`) via `next/font/google` in `tradie-mate-web/app/layout.tsx` (updating `viewport.themeColor` to `#FFFDF2` and root background to Warm Ivory).
2. In `tradie-mate-web/app/globals.css`:
   - Add Brand Pack 01A CSS variables and Tailwind v4 `@theme inline` tokens (`forest-green: #104B38`, `deep-forest: #082E23`, `warm-ivory: #FFFDF2`, `warm-sand: #F5F1E6`, `soft-sage: #E8F1E9`, `kite-gold: #FFCB4B`, `amber: #EFAE22`, `ink: #142D24`, `muted-green: #52675E`, `border: #DCE5DE`, `error: #BA1A1A`, radii `8/12/16/20/24px`, motion `180ms/240ms`, font families `font-display` = Manrope and `font-body` = Inter).
   - Override `--tm-*` variables from `@tradiemate/ui/tokens.css` inside `tradie-mate-web/app/globals.css` (`--tm-canvas: #FFFDF2`, `--tm-fill: #F5F1E6`, `--tm-fill-soft: #E8F1E9`, `--tm-ink: #142D24`, `--tm-muted: #52675E`, `--tm-hairline: #DCE5DE`, `--tm-cta: #104B38`, `--tm-cta-hover: #082E23`, `--tm-cta-tint: #E8F1E9`, `--tm-forest: #104B38`) so all existing `@tradiemate/ui`-powered pages automatically inherit Brand Pack 01A without changing `packages/ui`.
3. Copy the 8 Stitch photography assets (`hero_tradie_ute.jpg`, `tap_to_pay_closeup.jpg`, `day_in_life_story.jpg`, `final_cta_ute.jpg`, `trade_plumbing.jpg`, `trade_electrical.jpg`, `trade_carpentry.jpg`, `trade_landscaping.jpg`) into `tradie-mate-web/public/images/stitch/`.
4. Create a shared Brand Pack 01A navigation shell (`components/stitch/StitchHeader.tsx`, `StitchFooter.tsx`, `StitchLogo.tsx`, `StitchIcon.tsx`) with inline SVGs (no Material Symbols font CDN dependency), accessible Product mega-menu, Industries dropdown, mobile drawer, and clean route links across all web pages.

#### 2.2. Route-by-Route Implementation Plan (17 Stitch Web Screens → Next.js App Router)

| Route | Stitch Source Screen(s) | Data & Wiring Strategy |
| --- | --- | --- |
| `/` | `HomepageDesktop.html` + `HomepageMobile.html` | Responsive 13-section editorial landing page replacing `landing.module.css` & legacy `Sec*.tsx` sections: sticky nav, hero with interactive phone mockup + kite-string accent, interactive product walkthrough tabs, editorial tonal benefit blocks, Forest Green payments section, Business Panel preview, Australian trades gallery, AU business grid, Free/Solo/Team(coming soon) pricing, day-in-the-life scenario, FAQ accordion, final CTA, footer. CTAs link directly to `/join`, `/sign-in`, `/find`, `/match`, `/for-tradies`. |
| `/find` *(new)* | `FindResultsDesktop.html` + `FindResultsMobile.html` | Interactive Find a Tradie directory with trade/suburb search, filters (availability, verified licence, rating), split list + interactive map view on desktop, map + toggleable bottom sheet on mobile, linking to `/p/[slug]`, `/book`, `/match`. Uses curated AU mock directory data (`lib/stitch-mock-data.ts`). |
| `/match` *(new)* | `MatchIntro.html`, `MatchWizard.html`, `MatchResults.html`, `MatchCompare.html`, `MatchMobile.html` | Multi-step Smart Matching experience (`intro` → guided job/suburb/urgency wizard → ranked matches → side-by-side comparison up to 3 tradies, with responsive mobile layout), linking into `/p/[slug]` and `/book`. Interactive client-side matching over mock data. |
| `/for-tradies` *(new)* | `ForTradies.html` | Tradie acquisition landing page ("Run your trade. Grow your business.") with interactive value blocks, Free/Solo comparison, and direct CTAs to `/join` and `/sign-in`. |
| `/p/[slug]` | `TradieProfile.html` | Rebuilt with Stitch editorial hero, verified credentials bar (Licence/Insurance/ABN), services & rate transparency, availability quick-book sidebar, portfolio/service area, and reviews. **Preserves live `GET /public/profiles/:slug` wiring** (`useQuery` + `apiGet`), plus clean fallback/demo preview when slug matches a demo tradie from `/find` or `/match` (or standard empty state for unknown slugs). |
| `/book` | `BookingAvailability.html` + `BookingReview.html` | Two-step interactive booking flow (Step 1: Availability & Smart Scheduling slot picker + job details; Step 2: Review & Estimated Cost + direct-payment disclosure + confirmation linking to `/track/[token]` demo). Query params (`?tradie=&slot=&mode=quote`) carry selection from `/find`, `/match`, and `/p/[slug]`. Prototype UI (no API wiring, matching current `/book`). |
| `/track/[token]` | `LiveTracking.html` | Rebuilt with Brand Pack 01A header, phase stepper (`On the way` → `Arrived` → `Working` → `Done`), live ETA badge, tradie & vehicle card, and Mapbox GL live map (`#104B38` tradie marker, `#142D24` home marker). **Preserves 100% of ADR-0055 live polling (`GET /public/track/:token`), polyline decoding, stale-state handling, and error states.** |
| `/join` | `OnboardingJoin.html`, `OnboardingSetup.html`, `OnboardingMobile.html` | Rebuilt visual layout matching Stitch Phase A split-pane desktop & mobile stepper (Warm Ivory + Forest Green promo/progress rail, 48px inputs, Brand Pack 01A cards and chips). **Preserves 100% of ADR-0056 Core API wiring** (`coreFetch`, OTP verification, ABN check, document upload up to 20MB, Stripe onboarding return, resume state). |
| `/sign-in`, `/forgot-password`, `/reset-password`, `/pay`, `/welcome`, `/home`, `/offer`, `/guide`, `/design`, `/enterprise` | Brand Pack 01A token cascade | Inherit updated Warm Ivory / Forest Green / Manrope+Inter tokens via `globals.css` override and updated logo/header where applicable; existing auth & form behaviour stays intact. |

#### 2.3. Implementation Phases (inside Stage 3, after approval)
1. **Phase 1 — Foundation:** Fonts (`Manrope` + `Inter`), `globals.css` Brand Pack 01A tokens & `--tm-*` overrides, static images in `public/images/stitch/`, shared `StitchHeader`, `StitchFooter`, `StitchLogo`, `StitchIcon`, and `lib/stitch-mock-data.ts`.
2. **Phase 2 — Homepage (`/`):** Responsive Desktop + Mobile rebuild of all 13 sections.
3. **Phase 3 — Discovery & Acquisition (`/find`, `/match`, `/for-tradies`):** Interactive search/map, multi-step smart matching & comparison, and For Tradies landing.
4. **Phase 4 — Core Wired Flows (`/p/[slug]`, `/book`, `/track/[token]`, `/join`) + Secondary Route Polish:** Visual rebuild preserving 100% of live Core/Public API and Mapbox integrations, plus token/shell check on auth & customer utility pages.
5. **Phase 5 — Verification:** `npm run type-check`, `npm run lint`, `npm run build`, and Playwright Accessibility Tree (`browser_snapshot`) + keyboard/contrast/responsive verification across key routes.

- **Advantages:**
  - Delivers a unified, cohesive Brand Pack 01A experience across every web screen in Stitch.
  - Zero blast radius on `tradie-mate-api`, `tradie-mate-app`, `tradie-mate-business/panel`, or `packages/ui`.
  - Preserves every already-wired production integration (ADR-0055 tracking, ADR-0056 join wizard, public profiles, Core auth).
  - Inline SVGs avoid external Material Symbols icon font latency and screen-reader ligature noise.
- **Disadvantages / Trade-offs:**
  - Large surface area (~15+ routes) requires disciplined phased execution and thorough build/A11y verification.
  - `/find`, `/match`, and `/book` rely on mock data until future backend endpoints are explicitly scoped and approved.
  - Scoped `--tm-*` overrides in `tradie-mate-web/app/globals.css` will need to be consolidated into `packages/ui` once ADR-0075 is approved for Business Panel too.
- **Risks & mitigations:**
  - *Tailwind v4 class conflicts:* Keep Stitch colour names (`forest-green`, `warm-ivory`, `kite-gold`, `warm-sand`, `soft-sage`, `muted-green`, `deep-forest`) distinct from legacy `--color-base`/`--color-surface` utilities so no existing route breaks unexpectedly.
  - *Image payload size:* Copy the 8 JPEGs (~7.2 MB total raw) into `public/images/stitch/` and render with `next/image` (responsive sizes + lazy loading below the fold, `priority` only on above-the-fold hero).

### Option B (Alternative considered): Existing Routes Only (No `/find`, `/match`, `/for-tradies`)
- **Reason for not choosing it:** The owner explicitly selected rebuilding all existing routes plus the new Stitch web routes (`/find`, `/match`, `/for-tradies`) with interactive mock data so the complete customer & tradie web journey from Stitch can be experienced end-to-end.

### Option C (Alternative considered): Update `packages/ui` Tokens Globally Now
- **Reason for not choosing it:** `tradie-mate-business/panel` shares `@tradiemate/ui`; changing shared package tokens now would cause unapproved visual drift in the Business Panel before ADR-0075 is signed off.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- **Landmarks & native elements:** Every page exposes `<header>`, `<nav aria-label="...">`, `<main id="main">` (with a skip-to-content link as the first focusable element), `<section aria-labelledby="...">`, and `<footer>`. All interactive controls use native `<button type="button|submit">`, `<a href>`, `<input>`, `<select>`, and `<fieldset>/<legend>` — never clickable `<div>` or `<span>`.
- **Heading hierarchy:** Strictly one `<h1>` per page followed by sequential `<h2>` → `<h3>` headings without skipped levels (e.g., auditing Stitch's cards and footer headings so they use `<p>` or sequential heading levels instead of jumping to `<h4>`).
- **Accessible names & live regions:**
  - Linked brand logo has a single accessible name (`aria-label="TradieKite home"`) with decorative SVG mark set to `aria-hidden="true"`.
  - All inline SVG icons have `aria-hidden="true"`, and icon-only buttons (mobile menu toggle, modal close, map zoom/reset, compare remove) carry explicit `aria-label`s.
  - Dynamic state updates — search/filter result counts on `/find`, match wizard step transitions on `/match`, booking slot selection on `/book`, live ETA updates on `/track/[token]`, and form errors on `/join` — announce via `aria-live="polite"` (or `role="alert"` / `aria-live="assertive"` for validation/network errors).
  - Accordions (FAQ) use native `<details>/<summary>` or `button[aria-expanded][aria-controls]`; walkthrough tabs use WAI-ARIA `role="tablist"`, `role="tab"`, `aria-selected`, `role="tabpanel"`.

### 3.2. Keyboard & Navigation
- **Tab focus order & visible focus:** Natural DOM order matches visual layout on both desktop and mobile. Every interactive control displays a high-contrast 2px `:focus-visible` ring (`#104B38` on light surfaces, `#FFCB4B` on Forest Green / Deep Forest surfaces, with 2px offset).
- **Overlays, mega-menus, drawers & dialogs:**
  - Product mega-menu, Industries dropdown, mobile navigation drawer, and mobile map bottom sheet support `Escape` to close, close on outside click, manage `aria-expanded`, and return focus to their trigger button.
  - Modal dialogs (if any, e.g., quick sign-in/preview modals or mobile full-screen drawers) use `role="dialog"` + `aria-modal="true"`, trap Tab/Shift+Tab focus while open, close on `Escape`, and restore focus to the trigger.
- **Keyboard shortcuts:** No custom global single-key shortcuts that conflict with screen readers; arrow-key navigation supported inside tablists (walkthrough tabs, view toggles) per WAI-ARIA Authoring Practices.

### 3.3. Visual, Cognitive & Motor
- **Color contrast (WCAG AA verified):**
  - Ink `#142D24` on Warm Ivory `#FFFDF2` (14.3:1), Warm Sand `#F5F1E6` (12.8:1), Soft Sage `#E8F1E9` (12.6:1).
  - Forest Green `#104B38` on Warm Ivory `#FFFDF2` (9.87:1) and on Kite Gold `#FFCB4B` (6.65:1).
  - Muted Green `#52675E` on Warm Ivory `#FFFDF2` (5.92:1), Warm Sand `#F5F1E6` (5.28:1), Soft Sage `#E8F1E9` (5.21:1).
  - Warm Ivory `#FFFDF2` on Forest Green `#104B38` (9.87:1) and Deep Forest `#082E23` (14.7:1).
  - Error `#BA1A1A` on Warm Ivory `#FFFDF2` (6.34:1).
  - **Hard rule:** Never render white text on Kite Gold/Amber, and never render Kite Gold/Amber text on Warm Ivory/White/Warm Sand/Soft Sage.
- **Touch target size:** Minimum `44×44px` on all interactive controls (`min-h-[44px]`), with `48×48px` (`min-h-[48px]`) on primary CTAs, form inputs, booking slot buttons, and onboarding controls for field/gloved use.
- **Non-colour state signalling:** Every status badge (Verified Licence, Available Today, On the way, Arrived, Error, Selected slot, Coming soon) pairs colour with explicit text labels and/or icons (`aria-hidden="true"`). All currency, ABN, GST, ETA, and time figures use `tabular-nums`.
- **Reduced motion:** Global `@media (prefers-reduced-motion: reduce)` rule disables transitions, smooth scroll, and skeleton/map pulse animations across all Stitch and legacy components.
- **Zoom & reflow:** Layouts reflow cleanly from `390px` mobile to `1440px` desktop and remain operable at 200% browser zoom without horizontal overflow.

---

## 4. Verification Plan
- [x] Run `npm run type-check`, `npm run lint`, and `npm run build` in `tradie-mate-web` (0 TypeScript errors, 0 ESLint errors, clean 22-route Turbopack production build).
- [x] Verify existing wired flows remain intact: `/join` Core endpoints & form states, `/track/[token]` Mapbox + polling logic, `/p/[slug]` public profile query, `/sign-in` / `/forgot-password` / `/reset-password` auth flows.
- [x] Verify `tradie-mate-business/panel` and `packages/ui` are untouched (`git diff` scoped to `tradie-mate-web` and `docs/decisions`).
- [x] Start `tradie-mate-web` locally and verify HTTP 200, landmarks (`header`, `main#main`, `footer`, skip link), single `h1`, and zero error boundaries across `/`, `/find`, `/match`, `/for-tradies`, `/p/daves-plumbing-co`, `/book`, `/track/demo-tk-4821`, `/join`, and `/sign-in`. *(Note: Playwright MCP server is not connected in this session; manual browser/VoiceOver pass recommended before production deploy.)*

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Repository owner (chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Approved Option A with scoped `tradie-mate-web` Brand Pack 01A tokens, preserved Core API wiring, and frontend-only `/find`, `/match`, `/for-tradies` routes using mock data.
