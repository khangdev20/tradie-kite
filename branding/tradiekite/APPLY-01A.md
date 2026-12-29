# Apply TradieKite 01A across the project

Use this prompt from the repository root. The [preview](01a/Preview.png) and [asset guide](01a/README.md) accompany it.

---

Implement the TradieKite 01A (Lift) rebrand across every first-party product surface in this monorepo. Work directly in the existing project, preserve unrelated changes and deliver a tested implementation.

## Before editing

Read AGENTS.md, ADR-0074 and docs/decisions/2026-12-21-tradiekite-brand-pack-01a.md (ADR-0075). Follow the project's review process. If ADR-0075 is pending, present a short impact and accessibility summary and request explicit human approval before implementation. This prompt alone does not grant approval. If approval was explicitly given, record the sign-off per AGENTS.md and proceed.

Inspect branding/tradiekite/01a/Preview.png, README.md and 07-Brand/colours.json inside the pack. Use this directory as the canonical source. Keep the originals unchanged. Audit actual rendered assets and text, including TradieMate, Tradie Mate, TradieFlow and existing TradieKite references. Check generated icons, embedded SVGs, metadata and translations. Record source, destination, dimensions where relevant, usage and intentional exceptions in branding/tradiekite/INVENTORY.md.

## Visual rules

- Use the exact supplied 01-Logos artwork. Prefer horizontal SVG on web and matching resolution PNGs or supported vectors on native. Choose on-light or on-dark for the surface. Use the kite mark below 120px of available width. Keep half a capital T of clear space, the original aspect ratio and outlined lettering.
- Use Forest #104B38 and Ivory #FFFDF2 for branded surfaces and primary actions. Reserve Gold #FFCB4B on dark and Amber #EFAE22 on light for decorative accents. Use Forest text on gold. Keep success, warning, error, focus and merchant colours independent.
- Map colours through existing shared tokens and platform themes. Preserve typography, layout, navigation and workflows. Keep unrelated artwork, customer content and third-party logos intact.

## Apply to every relevant surface

1. Mobile — update launch, sign-in, onboarding, headers, settings, permission text and accessibility labels in tradie-kite-app. Use 02-App-Icon as master, merge 03-iOS into the current AppIcon catalog and 04-Android into existing launcher resources. Verify legacy, round, adaptive and monochrome variants. Keep target names and manifest references working.
2. Web — audit tradie-kite-web marketing, auth, customer links, booking, payment, tracking, error pages, titles and social metadata. Merge 05-Web icons and manifest settings with existing Next.js metadata. Preserve install identity, scope and start URL. Avoid duplicate favicons. Use 06-Social only when any address printed in the image is confirmed live, otherwise use a logo-only preview.
3. Business — update the Business Panel and first-party attribution in tradie-kite-business. Preserve tenant logos, colours, domains and business names, including fallback states.
4. API and communications — check user-facing API docs, email, SMS, push notifications, quote and invoice PDFs, receipts and payment copy. Replace only references to the software. Preserve payee identity, legal entities, ABNs, banking details, transaction data and previously issued documents.
5. Shared packages and docs — align current design references, fixtures, tests, screenshots and guides. Keep historical ADRs intact. Check asset generation scripts for stale defaults. Package only files each target consumes.

## Compatibility and verification

Keep app IDs, signing, native module names, package names, routes, deep links, OAuth callbacks, session and storage keys, databases, environment variables, payment configuration, DNS and sender addresses unchanged. Do not deploy, publish, send messages or add new marketplace features.

Give each logo one accessible name and hide decorative duplicates. Check keyboard focus, screen readers, reduced motion, 200% zoom, native text scaling, light and dark surfaces, 44px minimum targets (prefer 48px), 4.5:1 body text contrast and 3:1 large text and meaningful UI contrast.

Run the checks required by AGENTS.md and ADR-0075 for each affected workspace. Inspect mobile launcher masks, web icons and rendered pages. Capture the web accessibility tree with Playwright MCP browser_snapshot when available. Test existing sessions, deep links and merchant-branded documents with safe fixtures. Review the final diff for accidental identifier changes.

Report changed surfaces, intentional legacy references, verification results, screenshots where available, remaining device checks and rollback steps. Clearly distinguish checks that passed from those that were unavailable.
