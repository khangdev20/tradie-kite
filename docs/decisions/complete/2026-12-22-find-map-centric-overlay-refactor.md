# ADR-0077: Refactor `/find` to a Full-Bleed Mapbox Canvas with Floating Overlays

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Refactor `/find` (`tradie-mate-web/app/find/page.tsx` and `FindClient.tsx`) from a stacked split-column page into a **map-first full-viewport layout** (`h-[calc(100dvh-80px)]`) where the interactive Mapbox GL map fills the entire canvas (`inset-0`) and all search controls, filters, tradie list, and selected tradie preview float as overlays on top of the map.
- [x] On desktop (`≥1024px`), render a **floating top search & filter bar**, a **collapsible floating left results panel** (`~396px` wide, independently scrollable, with a hide/show toggle so users can inspect 100% of the map), and a **floating bottom-right selected-tradie spotlight card** synced to the active Mapbox pin.
- [x] On mobile (`<1024px`), keep the Mapbox canvas full-bleed underneath a compact floating search/filter header and an **accessible 3-state floating bottom sheet** (`Min` / `Half` / `Full` via explicit `44×44px` buttons, never gesture-only).
- [x] Extend `TradieMapbox.tsx` to accept dynamic Mapbox camera padding (`fitPadding`) and a `"Fit all pins"` / recenter action so pins and `fitBounds` always center inside the **unobstructed** map area (never hidden behind the floating left panel or top search bar), while preserving Mapbox attribution and zoom controls unobstructed.
- [x] Remove `<StitchFooter />` from the full-bleed `/find` app canvas (keeping header navigation links to all site routes) so the map occupies 100% of the viewport without dead vertical scroll below the map.

## Serious impacts
- [ ] **Pins or Mapbox controls obscured by floating overlays:** If Mapbox `fitBounds`/`easeTo` centers on the raw viewport center, pins can land underneath the floating left drawer or top search bar, or overlays can cover Mapbox's required attribution/logo. *Mitigation:* Pass dynamic `fitPadding` (`left: drawerOpen ? 428 : 56`, `top: 148`, `right: 56`, `bottom: 120`) to Mapbox `fitBounds`/`easeTo`, use `pointer-events-none` on overlay wrapper layers with `pointer-events-auto` only on interactive surfaces, and reserve clear margins around Mapbox attribution & zoom controls.
- [ ] **Keyboard and screen-reader trap inside floating overlays:** Floating scroll containers and map canvases can create confusing Tab orders or prevent keyboard users from reaching results. *Mitigation:* Keep natural DOM order (Search/Filter bar → Collapsible Results List → Selected Spotlight Card → Map Canvas), support `Escape` to dismiss the spotlight card or collapse the mobile sheet, and keep every pin and sheet state accessible via keyboard buttons.
- [ ] **Readability over busy map tiles:** Translucent glassmorphism blurs reduce text contrast over street labels and violates Brand Pack 01A's no-glassmorphism rule (`DESIGN.md`). *Mitigation:* Use opaque solid Brand Pack 01A surfaces (`#FFFDF2` Warm Ivory and `#FFFFFF` Elevated White) with `1px #DCE5DE` hairlines and restrained ambient forest-tinted shadows (`shadow-float`), maintaining WCAG AA `≥ 4.5:1` contrast regardless of underlying map tiles.

## Metadata
- **Date created:** 2026-12-22
- **Scope of impact:** `tradie-mate-web` only (`app/find/page.tsx`, `app/find/FindClient.tsx`, `components/stitch/TradieMapbox.tsx`). Zero changes to `tradie-mate-api`, `tradie-mate-app`, `tradie-mate-business`, or `packages/*`.
- **Related spec:** [ADR-0076 TradieKite Web Stitch Redesign](./2026-12-21-tradiekite-web-stitch-redesign.md), [ADR-0075 Brand Pack 01A](../2026-12-21-tradiekite-brand-pack-01a.md).

---

## 1. Context & Problem to Solve

Currently, `/find` renders a stacked Warm Sand search header above a 7/5 split grid (long scrolling list on the left, boxed `420px`-tall Mapbox card on the right) followed by the site footer. Because the list grows vertically, the map feels secondary and cramped in a small right-hand box rather than serving as the central spatial discovery canvas.

The owner requested refactoring `/find` so that **the Mapbox map is centralized and full-bleed**, with search, filters, results list, and selected tradie details overlaid cleanly on top of the map.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Full-Bleed Viewport Map Canvas + Floating Brand Pack 01A Overlays
- **Technical description:**
  - `app/find/page.tsx`: Render `<StitchHeader />` + `<main id="main" className="relative h-[calc(100dvh-80px)] min-h-[600px] overflow-hidden">` wrapping `<FindClient />` (no page footer beneath the map canvas).
  - `TradieMapbox.tsx`:
    - Accept `height?: number | string` (default `"100%"` when full-bleed) and `padding?: { top: number; bottom: number; left: number; right: number }` passed directly to `map.fitBounds` and `map.easeTo`.
    - Accept an optional `fitTrigger` counter prop so a floating `"Fit all pins"` button re-frames all matching tradies cleanly.
    - Keep `NavigationControl` positioned clear of floating cards (`top-right` below the top search dock on desktop, `right` above bottom sheet on mobile).
  - `FindClient.tsx`:
    - **Layer 0 (Base):** Full-bleed `<TradieMapbox />` occupying `absolute inset-0`.
    - **Layer 1 (Floating Top Search & Filter Dock):** Centered/top-aligned solid Warm Ivory floating bar (`max-w-[1240px]`, `rounded-2xl border border-border bg-warm-ivory shadow-elevated`) containing compact Trade select, Suburb input, Sort select, quick filter chips (`Available today`, `$0 call-out`, `Urgent`), `Clear`, and `Smart Match` link.
    - **Layer 2 (Desktop Floating Left List Panel):** `w-[392px]` collapsible floating panel (`rounded-[20px] border border-border bg-warm-ivory/98 shadow-float`) with header (`h1` heading + live result count + `Hide list` button), scrollable compact tradie cards (photo, verified licence, rating, hourly/call-out rate, quick slot pills, `Book now`, `Profile`), and empty-state reset. When collapsed, a compact `"Show list (N)"` floating pill stays pinned at top-left.
    - **Layer 3 (Desktop Floating Bottom-Right Selected Spotlight):** Compact solid white card for the active Mapbox pin (business name, suburb, licence, rating, next slot CTA, `Profile` link, and dismiss button) — stays clear of Mapbox attribution.
    - **Layer 4 (Mobile Accessible Bottom Sheet):** Floating `Min` (header + active tradie strip) / `Half` (~45% height) / `Full` (~78% height) sheet overlaid at the bottom of the map with explicit `44×44px` state toggle buttons.
- **Advantages:**
  - Map is truly centralized and full-bleed on both desktop and mobile.
  - Dynamic Mapbox camera padding ensures pins never hide behind the floating left panel or top search bar.
  - Collapsing the left panel gives 100% map exploration; solid Brand Pack 01A surfaces maintain outdoor glare legibility.
- **Disadvantages / Trade-offs:**
  - Removing the footer from `/find` means footer links are accessed from other pages (all core routes remain in `StitchHeader`).
  - Requires careful responsive spacing on short desktop viewports (`height < 720px`) so the top bar, left panel, and spotlight card never collide.
- **Risks & mitigations:**
  - *Short viewport collision:* On `<1280px` desktop or short viewports, hide the duplicate bottom-right spotlight card when the left drawer is open (since the selected card is already highlighted & scrolled into view inside the left panel), and show the bottom-right spotlight card prominently whenever the left drawer is collapsed or on wide (`xl:`) viewports!

### Option B (Alternative considered): Fixed 50/50 Side-by-Side Split Pane (Airbnb Classic)
- **Reason for not choosing it:** The owner explicitly requested a centralized full-bleed map with other info overlaid on top of the map, rather than a boxed side-by-side split.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- **Landmarks:** `<header>` (`StitchHeader`), `<main id="main">` containing `<section aria-label="Search and filter tradies">`, `<aside aria-label="Matching tradies list">` (with single `<h1>` heading), and the Mapbox canvas (`aria-label` describing visible pins).
- **Heading hierarchy:** One `<h1>` (`Verified tradies near {suburb}`), `<h2>` for each tradie card title and empty state, `<h3>` for the floating spotlight card (no skipped levels).
- **Live announcements:** Result count and filter changes announce via `aria-live="polite"`; selecting a pin updates `aria-pressed="true"` on the active Mapbox marker button and scrolls the matching card into view.

### 3.2. Keyboard & Navigation
- **Tab focus order:** Skip link → Header → Top Search & Filter bar → Collapse/Expand List toggle → Results List cards → Selected Spotlight Card → Mapbox `"Fit all pins"` & zoom controls & interactive marker buttons.
- **Overlay dismissal & focus:** `Escape` dismisses the floating spotlight card (returning focus to the selected pin/list) or collapses the mobile bottom sheet from `Full` to `Half`. All overlay containers use `pointer-events-none` on empty gutters so map drag/zoom works everywhere outside the solid panels.
- **Keyboard shortcuts:** No custom single-key shortcuts; native Mapbox `+`/`-`/arrow navigation works when the map canvas is focused.

### 3.3. Visual, Cognitive & Motor
- **Color contrast (WCAG AA):** Solid `#FFFDF2` (Warm Ivory) and `#FFFFFF` floating cards over map tiles guarantee `14.3:1` Ink (`#142D24`) and `9.87:1` Forest Green (`#104B38`) contrast regardless of map tile colour. Active map pin uses Kite Gold `#FFCB4B` on Forest Green `#104B38` (`6.65:1`). No translucent glassmorphism.
- **Touch targets:** Every input, select, filter chip, Mapbox pin button, sheet state button (`Min`/`Half`/`Full`), collapse button, and booking slot button meets `≥ 44×44px` (`48px` for primary CTAs).
- **Reduced motion:** Mapbox `fitBounds` and `easeTo` animations drop to `duration: 0` when `@media (prefers-reduced-motion: reduce)` is active, and panel transitions are disabled.

---

## 4. Verification Plan
- [x] Run `npm run type-check`, `npm run lint`, and `npm run build` in `tradie-mate-web` (0 TS errors, 0 ESLint errors, all 22 routes built).
- [x] Verify `/find` and `/p/daves-plumbing-co` live SSR on `http://localhost:3001` (HTTP 200, `<main id="main">`, `Skip to main content`, single active `<h1>` across breakpoints, zero Next.js error boundaries). *(Note: Playwright MCP is not attached in this session, so live browser Accessibility Tree snapshot `browser_snapshot` and interactive viewport testing at `1440×900`, `1280×720`, and `390×844` should be visually confirmed directly in the browser.)*
- [ ] Run Playwright `browser_snapshot` / interactive keyboard & `prefers-reduced-motion` check when Playwright MCP is connected.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Repository owner (chat)
- **Date approved:** `2026-12-22`
- **Notes / Attached conditions:** Approved Option A full-bleed Mapbox canvas with floating Brand Pack 01A overlays on `/find`.
