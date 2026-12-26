# ADR-0074: Rename the product to TradieKite

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Adopt **TradieKite** as the product's display name on the mobile app, official web and Business Panel.
- [x] Use the new name in first-party customer-facing messages and document branding where the text names the software. Keep merchant and legal-entity names intact.
- [x] Keep the existing addresses and technical identifiers for this source change.

## Serious impacts
- [ ] Changing application identifiers or callback domains prematurely can interrupt sign-in, password resets, installed-app upgrades, and customer links. Limit the first release to display branding.
- [ ] Replacing merchant or legal names in invoices or payment communications can misidentify who the customer is paying. Change only product references in those surfaces.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `tradie-mate-app`, `tradie-mate-web`, Business Panel, first-party communication templates and user-facing API documentation.
- **Related specs:** [Web Design System v2](../web_design_system_v2_spec.md), [Native UI package](../specs/2026-12-02-ui-native-package.md), [Authentication](../specs/2026-11-30-auth-flow.md), [Business websites and Panel](../specs/2026-11-28-business-website-and-panel.md).
- **Related decisions:** [Launch scope freeze](./2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [Session profiles](./2026-11-30-auth-step-2-session-profiles.md), [Core deployment boundaries](./2026-12-11-cloudflare-web-and-core-vps.md).

## 1. Context & Problem to Solve

The owner selected TradieKite as the product's new name because TradieMate is already in use. The repository currently uses the old name for the iOS display name, Android application label, sign-in wordmark and accessible label, web page titles, and other visible copy.

The existing deployments and installed clients also use the old name in technical identifiers. Those include `com.tradiemate`, `tradiemate://`, the current web domains, Apple and Android link association files, and workspace package names. A display rename can ship on the current infrastructure. Moving networks or published app identifiers requires an explicit migration and verification against the providers.

## 2. Proposed Options & Trade-offs

### Option A (Proposed) — Update the display brand first

- Update app labels on iOS and Android, sign-in and other first-party app copy, accessibility names, and permission descriptions that name the product. Reuse the existing icon, typography, colours and layout.
- Update the official web and Panel wordmarks, titles, social metadata and first-party copy. Preserve the customer business's own branding on hosted sites. Update the wordmark text in first-party communications and document templates where it names the product.
- Update the name in the reference documentation served by the app and APIs.
- Use existing bundle and package identifiers, API contracts, domains, auth providers and sender addresses.

Users get a consistent name while installed apps and existing links continue to work. The old domain can still be visible in the browser and as a link destination during the transition.

### Option B — Rename the display brand and cut over infrastructure together

This can deliver a consistent name and domain on the same day. It requires confirmed domain control, access to the deployment and identity providers, and verified redirect and fallback behavior for existing installations and shared links.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Use TradieKite in accessible brand names, document titles and app labels. A linked wordmark should expose one name, with decorative artwork hidden from assistive technology.
- Preserve existing heading levels and landmark roles. Check the landing header, Panel header and mobile sign-in screen so the new name is announced once in the relevant context.

### 3.2. Keyboard & Navigation

- Keep existing link destinations, tab order, visible focus indicators and navigation gestures.
- Verify that branded Home links are reachable and operable by keyboard. Confirm that keyboard and screen-reader navigation through mobile sign-in and the Panel header still work.

### 3.3. Visual, Cognitive & Motor

- Use the approved components and tokens for WCAG AA contrast. Check the new wordmark at narrow web widths, 200% zoom and large mobile text sizes in light and dark modes.
- Verify at least 44 × 44 px targets for affected web controls and the corresponding 44 pt iOS and 48 dp Android targets.
- Reuse the current motion behavior. Verify that any existing brand transition respects `prefers-reduced-motion` or native Reduce Motion.

## 4. Verification Plan

- [x] Verify the source labels, wordmarks, metadata and first-party communication templates use TradieKite. Business and issuer names are outside the substitutions.
- [x] Run the repository's type-check, lint, build and test checks for the affected workspaces. The mobile suite passed 400 tests, Core passed 266 (61 skipped), Panel passed 110, and the shared native branding suite passed 6. Web and Panel production builds passed. Mobile and Panel lint reported warnings only.
- [ ] Check keyboard navigation, screen-reader names, zoom and large text on representative web and mobile screens. Capture the web accessibility tree with Playwright MCP's `browser_snapshot` when available.
- [ ] Smoke-test an existing app installation upgrade and the current email sign-in, password-reset and existing link flows against the current environment.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Repository requester (chat)
- **Date approved:** 2026-12-21
- **Notes / Attached conditions:** The owner confirmed registration of `tradiekite.com.au` and clarified that this change is limited to the product name in source.
