# ADR-0080: Wire `/find` (Find a Tradie) & `/p/[slug]` End-to-End to Live Public Directory API

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Add a read-only public directory endpoint `GET /public/tradies` (also exposed under `/api/v1/public/tradies`) inside the existing `public` route group in `tradie-mate-api`, querying only opt-in, active, non-deleted `tradies` rows (`public_profile_enabled = true`, `is_active = true`, `deleted_at IS NULL`, `public_profile_slug IS NOT NULL`) with zero schema migrations and zero new tables.
- [x] Enforce strict public-field projection and privacy gating on `GET /public/tradies` and `GET /public/profiles/:slug`: never return PII (`phone`, `email`, `abn`, `authUserId`, `stripeConnectAccountId`, `fcmToken`, `twilioNumber`), and only return `hourlyRateCents` when `hourlyRatePublic = true` (otherwise `null` → UI displays `"Quote on request"`).
- [x] Keep `GET /public/tradies` 100% Postgres-backed with zero external geocoding calls on the unauthenticated hot path: support text matching against `serviceSuburbs`, `businessName`, and tradie name, plus optional `lat`/`lng` (within Australia bounds) Haversine distance calculation and radius filtering, with bounded pagination (`limit ≤ 50`) and route-scoped rate limiting (`60 req/min/IP`).
- [x] Enrich `GET /public/profiles/:slug` with non-PII columns already present on `tradies` (`businessName`, `avatarUrl`, `tradeSpecialties`, `calloutFeeCents`, `availableNow`, `emergencyCallouts`, `weekendWork`, `afterHoursWork`, `avgResponseTimeMin`, `serviceSuburbs`, `serviceAreaLat`, `serviceAreaLng`) so navigating from `/find` → `/p/[slug]` shows consistent live data.
- [x] Refactor `tradie-mate-web/app/find/FindClient.tsx` and `TradieMapbox.tsx` to replace static `DEMO_TRADIES` with a live TanStack Query hook calling `GET /public/tradies`, syncing filters with URL query params, showing accessible loading skeletons, retryable error states, honest empty states, and real availability badges (removing fabricated time-slot lists).
- [x] Seed 4–6 opt-in Brisbane demo tradies in `tradie-mate-api/src/db/seed.ts` (idempotent, local/dev seed only) with `publicProfileEnabled: true`, `publicProfileSlug`, `serviceAreaLat`/`Lng`, and `serviceSuburbs` so `/find` is immediately testable end-to-end against Postgres.
- [x] Keep public booking submission (`POST /public/bookings` for `/book`) and `/match` live wiring explicitly out of scope for this ADR (follow-up ADR once lead-capture consent & anti-spam controls are specified).

## Serious impacts
- [x] **Unintended PII or rate disclosure for tradies:** Exposing private contact details (`phone`, `email`, `abn`) or hidden hourly rates on an unauthenticated endpoint would violate tradie privacy and allow scraping. *Mitigation:* Use an explicit Drizzle column allowlist (never `select()`), require `publicProfileEnabled = true AND isActive = true AND deletedAt IS NULL AND publicProfileSlug IS NOT NULL`, gate `hourlyRateCents` behind `hourlyRatePublic`, and enforce `limit ≤ 50` plus per-IP rate limiting (`60 req/min`).
- [x] **Unauthenticated DoS or third-party API quota exhaustion:** Calling Mapbox Geocoding on every unauthenticated `/public/tradies?suburb=...` request could exhaust Mapbox quota or slow down Postgres. *Mitigation:* Keep search strictly inside Postgres (no external network call in `GET /public/tradies`), debounce client suburb input (`350ms`), validate all query parameters with Zod (bounding `limit`, `offset`, `radiusKm`, and AU coordinates), and leverage existing indexes (`tradies_trade_type_idx`, `tradies_location_idx`, `tradies_active_idx`).
- [x] **Broken map or misleading UI when live tradies lack coordinates or slots:** Real tradies in Postgres may have `serviceAreaLat`/`Lng = null`, `hourlyRatePublic = false`, `avatarUrl = null`, or no pre-baked calendar slots. *Mitigation:* Render tradies without coordinates in the results list while omitting them safely from Mapbox pins (with an explicit map notice if no pinned coordinates exist), display `"Quote on request"` when rate is hidden, fall back to static local trade photos when `avatarUrl` is empty or not on an allowed image host, and show real availability flags (`Available now`, `Emergency callouts`, `Typical response ~X min`) instead of fake appointment slots.

## Metadata
- **Date created:** 2026-12-23
- **Scope of impact:** `tradie-mate-api` (`src/routes/public/index.ts`, `src/db/seed.ts`, `src/__tests__/public-tradies.test.ts`), `tradie-mate-web` (`lib/public-tradies.ts`, `app/find/FindClient.tsx`, `components/stitch/TradieMapbox.tsx`, `screens/PublicProfilePage.tsx`).
- **Related spec:** [ADR-0015 Scope Freeze](./2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0076 TradieKite Web Stitch Redesign](./complete/2026-12-21-tradiekite-web-stitch-redesign.md), [ADR-0077 Refactor `/find` to Full-Bleed Mapbox Canvas](./complete/2026-12-22-find-map-centric-overlay-refactor.md).

---

## 1. Context & Problem to Solve

### Current State
- After [ADR-0077](./complete/2026-12-22-find-map-centric-overlay-refactor.md), `/find` has a production-ready full-bleed Mapbox canvas with floating Brand Pack 01A overlays on desktop and mobile.
- However, `tradie-mate-web/app/find/FindClient.tsx` still imports static `DEMO_TRADIES` from `lib/stitch-mock-data.ts` and filters/sorts purely in client memory:
  - Typing in the Suburb input does not filter results.
  - Real tradies who enable their public profile in `tradie-mate-app` (`publicProfileEnabled: true`) never appear on `/find`.
  - Clicking a card navigates to `/p/[slug]`, which calls `GET /public/profiles/:slug` (already wired in `PublicProfilePage.tsx`), creating a split experience where `/find` is fake data while `/p/[slug]` expects live data.
- Meanwhile, `tradie-mate-api/src/db/schema/tradies.ts` **already contains** the complete directory column set (`businessName`, `firstName`, `lastName`, `tradeType`, `tradeSpecialties`, `bio`, `avatarUrl`, `hourlyRateCents`, `hourlyRatePublic`, `calloutFeeCents`, `availableNow`, `emergencyCallouts`, `weekendWork`, `afterHoursWork`, `serviceRadiusKm`, `serviceAreaLat`, `serviceAreaLng`, `serviceSuburbs`, `avgRating`, `totalReviews`, `avgResponseTimeMin`, `licenceVerified`, `insuranceVerified`, `publicProfileSlug`, `publicProfileEnabled`, `isActive`, `deletedAt`) and composite indexes (`tradies_trade_type_idx`, `tradies_location_idx`, `tradies_active_idx`).

### ADR-0015 Scope Freeze Compliance
- **B1 (Workspaces/Packages):** Zero new workspaces or packages.
- **B2 (External providers):** Zero new external providers or SDKs (Mapbox is already approved in §2.3, and the backend search endpoint makes zero external API calls).
- **B3 (Route groups & DB tables):** Zero new route groups (extends existing `public` route group) and zero new logical DB tables or schema migrations (reads existing columns on `tradies`).
- **B7 (0% platform cut / no escrow):** Strictly directory discovery & direct tradie profile links — zero payment holding, escrow, or commission (preserves ADR-0003).

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Postgres-Backed `GET /public/tradies` + Enriched `GET /public/profiles/:slug` + TanStack Query on `/find`

#### 2.1. Backend API Contract (`tradie-mate-api/src/routes/public/index.ts`)

1. **`GET /public/tradies`** *(also mounted at `/api/v1/public/tradies` via existing `app.ts` registration)*
   - **Rate limit:** `config: { rateLimit: { max: 60, timeWindow: '1 minute' } }`.
   - **Query parameters (Zod-validated):**
     - `trade`: optional enum `'PLUMBER' | 'ELECTRICIAN' | 'CARPENTER' | 'HVAC' | 'PAINTER' | 'TILER' | 'ROOFER' | 'OTHER'`
     - `q` (alias `suburb`): optional trimmed string (`max 80 chars`), case-insensitive partial match against `service_suburbs` (`EXISTS (SELECT 1 FROM unnest(tradies.service_suburbs) s WHERE s ILIKE ...)`), `business_name`, or `first_name || ' ' || last_name`.
     - `lat` & `lng`: optional finite numbers (must be supplied together; validated within AU bounds `lat ∈ [-45, -9]`, `lng ∈ [110, 155]`).
     - `radiusKm`: optional number (`1..150`, default `50`, applied when `lat` & `lng` are provided — matches tradies with coordinates within `radiusKm` km).
     - `availableToday`: optional boolean (`'true' | '1'`) → filters `available_now = true`.
     - `freeCallout`: optional boolean (`'true' | '1'`) → filters `callout_fee_cents = 0`.
     - `emergency`: optional boolean (`'true' | '1'`) → filters `emergency_callouts = true`.
     - `sort`: optional `'recommended' | 'rating' | 'distance'` (default `'recommended'`; if `'distance'` is requested without `lat`/`lng`, gracefully falls back to `'recommended'`).
     - `limit`: optional integer (`1..50`, default `24`).
     - `offset`: optional integer (`0..500`, default `0`).
   - **Eligibility filter (always enforced):**
     ```sql
     public_profile_enabled = true
     AND public_profile_slug IS NOT NULL
     AND is_active = true
     AND deleted_at IS NULL
     ```
   - **Distance & sorting:**
     - When `lat` & `lng` are provided and a tradie has `serviceAreaLat`/`Lng`, compute Haversine distance in km (rounded to 1 decimal place); otherwise `distanceKm: null`.
     - `recommended`: `licence_verified DESC, available_now DESC, avg_rating DESC, total_reviews DESC` (plus `distanceKm ASC NULLS LAST` when coordinates are present).
     - `rating`: `avg_rating DESC, total_reviews DESC`.
     - `distance`: `distanceKm ASC NULLS LAST, avg_rating DESC`.
   - **Response shape:**
     ```json
     {
       "success": true,
       "data": {
         "items": [
           {
             "slug": "daves-plumbing-co",
             "businessName": "Dave's Plumbing Co.",
             "ownerName": "Dave Plumber",
             "tradeType": "PLUMBER",
             "tradeSpecialties": ["Hot water", "Blocked drains"],
             "bio": "Licensed Brisbane plumber...",
             "avatarUrl": null,
             "suburb": "Paddington",
             "serviceSuburbs": ["Paddington", "Bardon", "Red Hill"],
             "serviceRadiusKm": 25,
             "location": { "lat": -27.4596, "lng": 152.9998 },
             "distanceKm": 1.8,
             "avgRating": 4.9,
             "totalReviews": 128,
             "licenceVerified": true,
             "insuranceVerified": true,
             "hourlyRateCents": 9500,
             "calloutFeeCents": 0,
             "availableNow": true,
             "emergencyCallouts": true,
             "weekendWork": true,
             "afterHoursWork": false,
             "avgResponseTimeMin": 12
           }
         ],
         "total": 1,
         "limit": 24,
         "offset": 0,
         "hasMore": false
       }
     }
     ```
   - **Privacy rule:** `hourlyRateCents` is set to `tradie.hourlyRatePublic ? tradie.hourlyRateCents : null`. `phone`, `email`, `abn`, `authUserId`, `stripeConnectAccountId`, `fcmToken`, and `twilioNumber` are never queried or serialized.

2. **`GET /public/profiles/:slug` (Enrichment, backward-compatible)**
   - Keep all existing fields (`id`, `firstName`, `lastName`, `tradeType`, `bio`, `avgRating`, `totalReviews`, `licenceVerified`, `insuranceVerified`, `hourlyRateCents`, `hourlyRatePublic`, `reviews`) and append non-PII public columns already on `tradies`: `businessName`, `avatarUrl`, `tradeSpecialties`, `calloutFeeCents`, `availableNow`, `emergencyCallouts`, `weekendWork`, `afterHoursWork`, `avgResponseTimeMin`, `serviceSuburbs`, `serviceRadiusKm`, `location` (`{ lat, lng } | null`), while also enforcing `hourlyRateCents: tradie.hourlyRatePublic ? tradie.hourlyRateCents : null` and `isNull(tradies.deletedAt)`.

3. **Dev Seed (`tradie-mate-api/src/db/seed.ts`)**
   - Update existing Dave Plumber seed row to have `publicProfileEnabled: true`, `publicProfileSlug: 'dave-plumber'`, `businessName: "Dave's Plumbing Co."`, `serviceAreaLat: '-27.4596'`, `serviceAreaLng: '152.9998'`, `serviceSuburbs: ['Paddington', 'Bardon', 'Red Hill', 'Brisbane City']`, `hourlyRateCents: 9500`, `hourlyRatePublic: true`, `calloutFeeCents: 0`, `licenceVerified: true`, `insuranceVerified: true`, `avgRating: '4.90'`, `totalReviews: 18`, `avgResponseTimeMin: 12`.
   - Seed 3 additional idempotent public Brisbane tradies across other `tradeTypeEnum` values (`ELECTRICIAN`, `CARPENTER`, `HVAC`) so filtering by trade, free call-out, emergency, and suburb can be verified locally against real DB rows.

#### 2.2. Frontend Architecture (`tradie-mate-web`)
- **`lib/public-tradies.ts`:**
  - Define `PublicTradie` / `PublicTradiesResponse` interfaces and `fetchPublicTradies(params)` using `apiGet` (supports `AbortSignal` so stale requests cancel cleanly).
  - Map `tradeTypeEnum` (`PLUMBER`, `ELECTRICIAN`, `CARPENTER`, `HVAC`, `PAINTER`, `TILER`, `ROOFER`, `OTHER`) to human-readable AU labels (`Plumbing`, `Electrical`, `Carpentry`, `Air con & HVAC`, `Painting`, `Tiling`, `Roofing`, `General trade`) and local fallback trade images (`/images/stitch/trade_*.jpg`) so `next/image` never breaks on unconfigured remote avatar domains.
  - Keep `TRADE_OPTIONS` aligned 1:1 with backend `tradeTypeEnum` (removing non-enum `"Landscaping"` or mapping it cleanly so every dropdown option maps to real backend data).
- **`components/stitch/TradieMapbox.tsx`:**
  - Generalize `tradies` prop from `DemoTradie[]` to a minimal `MapTradiePin` interface (`slug`, `businessName`, `tradeLabel`, `suburb`, `hourlyRateCents`, `avgRating`, `location: { lat: number; lng: number } | null`).
  - Filter to tradies with valid finite `location` coordinates before placing markers; keep existing dynamic camera padding, active Kite Gold pin highlight, `fitTrigger`, and `prefers-reduced-motion` behavior.
- **`app/find/FindClient.tsx`:**
  - Remove `DEMO_TRADIES` import entirely.
  - Debounce `suburb` input (`350ms`) and query `['public-tradies', { trade, suburb: debouncedSuburb, onlyToday, onlyFreeCallout, onlyEmergency, sortBy, coords }]` via `useQuery` with `placeholderData: keepPreviousData` (avoids jarring flash while refining filters).
  - Add an optional `"Near me"` geolocation button (explicit user click only — never auto-prompts on load) to populate `lat`/`lng` and unlock `"Nearest first"` distance sorting; if denied or unavailable, show a non-blocking inline notice.
  - Replace hardcoded `tradie.slots` pills with honest live badges (`Available now`, `Emergency 24/7`, `Weekend work`, `~12 min reply`) and primary actions (`View profile` → `/p/${tradie.slug}` and `Book` → `/book?tradie=${tradie.slug}`).
  - Add proper UI states:
    - **Initial loading:** Skeleton cards matching exact card height in the left drawer / mobile sheet + subtle status indicator.
    - **Refetching (filter change):** Keep previous list visible with subtle `aria-busy="true"` indicator so map/list don't blink.
    - **Error:** Clear error card with icon, human-readable message, and `Try again` (`refetch`) button.
    - **Empty:** Honest empty state (`No verified tradies match those filters`) with `Reset filters` button.
- **`screens/PublicProfilePage.tsx`:**
  - Consume the newly enriched live fields from `GET /public/profiles/:slug` (`businessName`, `serviceSuburbs`, `location`, `calloutFeeCents`, `availableNow`, `emergencyCallouts`, `avgResponseTimeMin`) so every tradie discovered on `/find` opens a complete live profile page with its real Mapbox location and rates.

#### 2.3. Advantages
- End-to-end live data from Postgres → Fastify → Next.js `/find` → `/p/[slug]` with zero mock illusions.
- Zero DB migrations, zero new tables, zero new external service costs (strictly within ADR-0015).
- Strict privacy boundary and rate-limited unauthenticated surface.

#### 2.4. Disadvantages / Trade-offs
- Without server-side geocoding of arbitrary suburb text, typing a suburb name matches tradies whose `serviceSuburbs` array contains that text (or matching business name) rather than computing polygon proximity for unlisted neighbouring suburbs. Users who want proximity distance can click `"Near me"` (browser geolocation → `lat`/`lng` Haversine).
- `tradies` schema does not yet store bookable calendar time slots, so `/find` cards show real availability/response badges rather than clickable `"1:30 pm"` slots until a dedicated availability/booking ADR is designed.
- `/book` and `/match` remain on demo/follow-up scope for this ADR so this change stays focused and shippable without conflating read-only discovery with unauthenticated write/spam flows.

#### 2.5. Risks & Mitigations
- *Empty production database:* If few tradies have enabled `publicProfileEnabled = true`, `/find` may return 0 results for narrow filters. Mitigation: clear empty state suggesting broadening filters or clearing suburb text, plus seed data for local/dev QA.
- *CORS on `/public/tradies`:* Verified in `tradie-mate-api/src/utils/cors-policy.ts` that `/public/*` already falls under `public` CORS (`origin: '*'`), matching existing `/public/profiles/:slug`.

### Option B (Alternative considered): Server-Side Mapbox Geocoding on Every Suburb Search + New `availability_slots` & `public_bookings` Tables
- **Reason for not choosing it:** Violates ADR-0015 B3 (new logical tables without dedicated scope approval), exposes Mapbox Geocoding quota to unauthenticated traffic abuse unless backed by a new caching/rate-limit layer, and mixes read-only directory discovery with unauthenticated booking write/anti-spam concerns. Better handled incrementally after live directory search is verified.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- **Landmarks & elements:** Preserve existing `<header>` (`StitchHeader`), `<main id="main">`, `<section aria-label="Search and filter tradies">`, `<aside aria-label="Matching tradies list">`, and semantic `<button>`/`<a href>`/`<select>`/`<input>` controls.
- **Heading order:** Single active `<h1>` (`sr-only` summary `"Verified tradies near …"`), `<h2>` for panel header / card titles / empty & error states, `<h3>` for selected spotlight card — no skipped levels.
- **Live regions & async states:**
  - Result count updates (`"6 verified tradies found"` / `"Loading tradies…"` / `"No verified tradies match"`) announce via `role="status" aria-live="polite"`.
  - API failure banners and geolocation permission errors announce via `role="alert"` (assertive only for explicit user-triggered failure, never spamming on initial load).
  - Loading skeletons use `aria-busy="true"` on the results container and `aria-hidden="true"` on visual placeholder blocks, paired with an accessible status label `"Loading verified tradies"`.
  - `"Near me"` button announces active state with `aria-pressed={Boolean(userCoords)}` and descriptive `aria-label`.

### 3.2. Keyboard & Navigation
- **Tab focus order:** Skip link → Header → Top Search & Filter bar (Trade → Suburb → `"Near me"` → Sort → Filter chips → Clear) → Collapsible List Toggle → Results List Cards (each card selectable via button, with `View profile` & `Book` links) → Selected Spotlight Card → Mapbox controls & markers.
- **Overlay & focus handling:** Preserve ADR-0077 `Escape` behavior (closes spotlight card on desktop or collapses mobile sheet from `Full` to `Half`). When clicking `Try again` on error or `Reset filters` on empty state, focus stays predictably on the results region/controls without jumping to `<body>`.
- **Keyboard shortcuts:** No custom single-key shortcuts; native Mapbox `+`/`-`/arrow keys remain intact when map is focused.

### 3.3. Visual, Cognitive & Motor
- **Color contrast (WCAG AA):** Solid Brand Pack 01A surfaces (`#FFFDF2` Warm Ivory, `#FFFFFF` Elevated White) with `#142D24` Ink (`14.3:1`), `#104B38` Forest Green (`9.87:1`), and `#4B6358` Muted Green (`≥ 5.9:1`); error states use `bg-tm-danger-tint` + `text-tm-danger-text` (`≥ 4.5:1`). No translucent glassmorphism over map tiles.
- **Touch targets:** All search controls, `"Near me"` button, filter chips, retry/reset buttons, map pins, and sheet toggles are `≥ 44×44px` (`48px` height on primary CTAs).
- **Clear error & missing-data states:** Never convey loading, error, verified status, or availability by color alone — always pair icons with explicit labels (`Verified licence`, `Available now`, `$0 call-out`, `Quote on request`, or explicit error text + `Try again` button).
- **Reduced motion:** Respect `@media (prefers-reduced-motion: reduce)` for skeleton pulse animations (`motion-reduce:animate-none`) and Mapbox `easeTo`/`fitBounds` (`duration: 0`).

---

## 4. Verification Plan
- [ ] `tradie-mate-api`: Run `npm run type-check` and `npm test` (including new `src/__tests__/public-tradies.test.ts` testing filtering, sorting, Haversine distance, `hourlyRatePublic` gating, disabled/deleted exclusion, zero PII leakage, and invalid query validation).
- [ ] `tradie-mate-api`: Run `npm run db:seed` (when local Postgres is available) and verify `GET /public/tradies` and `GET /public/profiles/dave-plumber` return live rows with zero PII.
- [ ] `tradie-mate-web`: Run `npm run type-check`, `npm run lint`, and `npm run build` (0 TypeScript errors, 0 ESLint errors, clean production build).
- [ ] Verify `/find` interactive states (filter by trade, debounced suburb search, `"Near me"`, loading skeleton, API error retry, empty state, and `/find` → `/p/[slug]` navigation) plus keyboard navigation and `prefers-reduced-motion`.
- [ ] *(If Playwright MCP is connected)* Capture Accessibility Tree via `browser_snapshot` on `/find` and `/p/[slug]` to verify ARIA landmarks, live regions, heading hierarchy, and focus order.

---

## 5. Human Sign-off

- Decision: APPROVED on 2026-12-23 by the project owner in this conversation.
- Both phases approved. Implement phase 1 first. Live directory and profile actions end at profile viewing until phase 2 ships.
