# ADR-0075: Complete the TradieKite rebrand with Brand Pack 01A

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Adopt **TradieKite 01A (Lift)** across all first-party product surfaces. Replace the visual exception in [ADR-0074](./2026-12-21-tradiekite-brand-rename.md) while retaining its display name and compatibility decisions.
- [x] Use the approved logo artwork, launcher icons, favicons, social previews and palette on mobile, the official web app and the Business Panel. Keep existing UI typography, layouts and interactions.
- [x] Finish the copy and asset audit across the API, messages, documents, business sites, shared packages and current documentation. Preserve each merchant's identity.
- [x] Retain installed app identities, internal names and live addresses. Require a separate migration decision before switching domains or provider configuration.

## Serious impacts
- [ ] Existing customers could lose updates, sessions or access to payment and reset links if identifiers change. Compare identifiers before release and test an upgrade over the previous build.
- [ ] Customers could mistake TradieKite for the payee. Preserve business logos, legal names, ABNs, issuer details and payment descriptors. Check a branded merchant and one without a logo.
- [ ] Low-vision users could lose labels or focus indicators. Restrict yellow accents, test contrast in every state and repeat large-text sign-in checks.
- [ ] Shared previews could send prospects to an inactive domain. Use a logo-only preview until the address printed on the supplied artwork is verified live.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `branding`, `tradie-mate-app`, `tradie-mate-web`, `tradie-mate-business`, `tradie-mate-api`, shared UI, fixtures and active documentation.
- **Related specs:** [Design System v2](../web_design_system_v2_spec.md), [UI components](../specs/2026-11-30-ui-component-system-greenfield.md), [Native UI](../specs/2026-12-02-ui-native-package.md), [Authentication](../specs/2026-11-30-auth-flow.md), [Business sites and Panel](../specs/2026-11-28-business-website-and-panel.md).
- **Related decisions:** [Scope freeze](./2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [App design](./complete/2026-12-14-app-design-resync.md), [Sign-in accessibility](./2026-12-19-mobile-data-states-and-sign-in-accessibility.md), [Onboarding](./complete/2026-12-21-onboarding-and-auth-upgrade.md), [Display rename](./2026-12-21-tradiekite-brand-rename.md).

---

## 1. Context & Problem to Solve

ADR-0074 established the product name and explicitly retained existing visuals. The owner has since selected 01A. A name change alone leaves customers seeing different identities between the launcher, sign-in, browser tab and shared links. The repository also contains older TradieFlow artwork in `branding/`. Check which assets ship and which are historical references.

The release is limited to branding. Existing business workflows, navigation, customer data and deployment boundaries remain in place.

---

## 2. Proposed Options & Trade-offs

### Option A (proposed) — Apply 01A across the product in one coordinated release

After approval, version the selected masters, palette and an export inventory under `branding/tradiekite/01a/`. Record source, destination, dimensions and usage per asset. Use the supplied outlined wordmark without installing a new UI font. Keep old generators from overwriting new exports. Ship only the files each target consumes.

Source archive `TradieKite-01A-Brand-Pack.zip` has SHA-256 `58968880a09170ee90178999b24b85e60c61145f88ed8ac2255b35714d77da70`.

| Surface | Implementation and acceptance criteria |
| --- | --- |
| Shared visual system | Map Forest `#104B38` to product branding and primary actions, Ivory `#FFFDF2` to branded light surfaces, Gold `#FFCB4B` to decorative detail on dark surfaces and Amber `#EFAE22` to decorative detail on light surfaces. Separate brand roles from success, warning, error and tenant colours. Update design references alongside tokens. |
| App | Use the horizontal lockup on sign-in and onboarding, the mark in compact spaces and the matching light/dark variants on existing backgrounds. Review launch screens, settings, permission copy and localisations. Install the iOS AppIcon set in the existing target. Merge Android legacy, round, adaptive and monochrome resources with current manifest references. Check launcher masks and keep store exports separate. |
| Web and Panel | Audit public, authenticated and error pages, navigation, footers, metadata, titles, install prompts and sharing. Use the supplied SVGs, replace the Next.js favicon and reconcile touch, regular and maskable icons. Merge manifest fields without changing app identity, start URL or scope. Check for duplicate metadata and stale cached assets. |
| Business sites and communications | Update existing platform attribution, API documentation, first-party email, SMS, push, invoice and quote templates, PDF footers and payment pages wherever they identify the software. Preserve tenant themes, third-party badges, legal disclosures and historical documents. Keep text alternatives when email images are blocked. |
| Repository | Search case and spacing variants of TradieMate and legacy TradieFlow across copy, translations, test expectations, screenshots, onboarding guides and active documentation. Review images visually. Classify remaining references by compatibility, history or ownership and record exceptions in the export inventory. Preserve historical ADRs and working file links. |

**Compatibility boundary.** Keep `com.tradiemate`, native targets, signing, app registration, `tradiemate://`, associated domains, package names such as `@tradiemate/*`, workspace paths, storage keys, cookie names, environment keys, database records and API contracts. Keep support addresses, sender identities, OAuth callbacks, webhooks, payment URLs and deployment settings. Domain ownership alone does not establish readiness for `tradiekite.com.au`. This decision authorises no DNS changes, production deployment or store publication.

**Trade-off.** A single artwork source reduces drift. Native and browser exports still require separate checks, and developers will continue to see legacy identifiers. Limit this cost with the inventory and explicit compatibility tests.

**Rollback.** Revert 01A assets, token mappings and their references together to the ADR-0074 display-name baseline. Restore previous web asset versions and issue a corrective mobile build using the same application IDs. No data migration is required.

### Option B — Keep the display rename only

This avoids asset integration work but leaves the old launcher and browser identity visible after the rename.

### Option C — Rename every identifier and move domains simultaneously

This would align internal naming faster but couples the visual release to store continuity, provider changes and link migration. Those changes need separate ownership, validation and rollback plans.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Give standalone logos one accessible name, “TradieKite”. Name a linked home logo “TradieKite home”. Hide decorative duplicates with empty alt text or native accessibility exclusions.
- Preserve semantic landmarks, sequential headings, native roles, control states, hints and live announcements. Keep all instructions and form labels as scalable text.

### 3.2. Keyboard & Navigation

- Preserve reading and tab order, visible focus and keyboard activation. Static artwork adds no tab stop or shortcut.
- Retain focus containment, Escape dismissal and focus return for existing dialogs and drawers. Check that the header logo cannot intercept input.

### 3.3. Visual, Cognitive & Motor

- Forest on Ivory measures 9.87:1. Gold and Amber on Ivory measure 1.48:1 and 1.92:1 respectively. Use neither as meaningful foreground or sole focus indication on Ivory. Require 4.5:1 for normal text and 3:1 for large text and meaningful UI boundaries.
- Preserve at least 44×44 CSS px or equivalent native touch units, preferably 48×48. Check narrow screens, 200% zoom and maximum native text sizes for clipping, especially sign-in and the +61 prefix.
- Pair status colours with text or icons. Use static artwork and respect web and native reduced-motion settings.

---

## 4. Verification Plan

- [x] Compare `branding/tradiekite/INVENTORY.md` against source assets in `branding/tradiekite/01a/` and rendered targets (iOS 18-icon AppIcon set + LaunchScreen, Android legacy/round/adaptive v26/monochrome v33, Web & Panel favicons/manifest/SVGs, logo-only `og-image.png` visually verified).
- [ ] Test iOS and Android fresh installs and upgrades with an existing session on physical/simulator devices (simulator/emulator not exercised in this session; `com.tradiemate`, `tradiemate://`, `merchant.com.tradiemate`, and `.well-known` association files verified unchanged).
- [x] Inspect email, SMS, push, PDF (`pdf.service.ts` merchant-only issuer), and Business Sites/Panel attribution: confirmed no unintended legacy product names remain in visible output and merchant identities are preserved.
- [x] Run workspace checks: `packages/ui-native` (`check:contrast` 12/12 palettes, `type-check`, 45/45 suites / 432 tests), `tradie-mate-app` (`type-check`, `lint` 0 errors, 48/48 suites / 403 tests), `tradie-mate-web` (`type-check`, `lint` 0 errors, `next build` 22/22 routes), `tradie-mate-business/panel` (`type-check`, `lint` 0 errors, 19/19 suites / 110 tests, `next build` 35/35 routes), and `tradie-mate-api` (`type-check`, 48 passed / 13 skipped files, 266 passed / 61 skipped tests).
- [ ] Run manual VoiceOver, TalkBack, NVDA, 200% zoom, and Playwright MCP `browser_snapshot` verification (Playwright MCP is not connected in this session; contrast gate passed 12/12 palettes and HTTP/HTML landmark + metadata checks passed on live `localhost:3001`).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Repository owner (chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Approved to execute `branding/tradiekite/APPLY-01A.md` using `branding/tradiekite/01a/` as the single source of truth across all product surfaces while preserving existing functionality and technical identifiers.
