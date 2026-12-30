# ADR-0094: Keep sample customer invoices and payment confirmations out of public web flows

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Return a genuine 404 for direct production visits to /pay, /home, /guide and /welcome until a real customer flow is approved and verified. Keep prototypes available in local development only.
- [x] Remove public navigation and discovery links to those prototypes, including the footer. Preserve live tracking, job requests, sign-in and existing Core payment processing.

## Serious impacts
- [x] Customers could assume an invoice is settled while the tradie remains unpaid. A local button click must never confirm a real payment.
- [x] Bookmarks and any previously distributed URLs would stop working. Check outbound links, emails and SMS before rollout. Hold rollout if a live workflow depends on these paths.

## Metadata
- **Date created:** 2026-12-26
- **Scope of impact:** `tradie-mate-web` only
- **Related spec:** [Feature Guide](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0076](complete/2026-12-21-tradiekite-web-stitch-redesign.md), [customer payment design](../design/CustomerPay.dc.html)

## 1. Context & Problem to Solve
StitchFooter links directly to /pay and /guide. Both /welcome and /guide lead toward /home, which displays a fixed $286 invoice. PayScreen calls setPaid(true) without a Core response. The production build includes all four routes.

## 2. Proposed Options & Trade-offs
**A. Isolate the prototypes.** Use server-side production route checks and omit links at render time. No public preview override. This removes the misleading success path quickly but leaves online invoice payment unavailable on these pages. Preserve the local samples for design work. Reopen only after a separate decision covers invoice ownership, protected links, provider confirmation and failure recovery.

**B. Hide navigation alone.** Smaller change, but direct URLs still display a fake receipt. Building a complete checkout now would also require separate Core and payment decisions.

## 3. Pre-Decision Human Accessibility & UX Audit
### 3.1. Semantics & Screen Reader
Use a descriptive page title, one main landmark and an h1 explaining that the page is unavailable. Provide a named link back to the public homepage. No false status announcements or sample customer data.
### 3.2. Keyboard & Navigation
Remove hidden destinations from the tab order. Keep visible focus, logical footer order and normal Back navigation. No modal, focus trap or shortcuts.
### 3.3. Visual, Cognitive & Motor
Use existing web tokens with WCAG AA contrast (4.5:1 body, 3:1 large text and controls). Explain the state in words. Use 44×44 px minimum targets, prefer 48×48. Check 200% zoom and reduced motion. No animation required.

## 4. Verification Plan
- [x] Run web type-check, lint and build. Test direct production requests with and without query strings, 404 status and absence of sample data. Check local previews.
- [ ] Crawl public links and check outgoing notifications. Verify /find → /book, /track with a test token and /sign-in still work.
- [ ] Check keyboard, screen reader, touch targets, zoom and reduced motion. Capture the accessibility tree with browser_snapshot when Playwright MCP is available.

### Local verification · TRAD-57
Web type-check, lint and production build passed. With the production server on loopback port 3000, run `node --test scripts/check-customer-prototypes.mjs` from tradie-mate-web. All 11 tests passed. Local development retains four previews. Chrome accessibility tree, Tab focus, reduced motion and 200% text at 320 px checked with Playwright locally. No links to the four routes found in Core or app source. External templates, real device screen readers, staging job requests and live tracking remain unverified.

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Khang Vo (explicit approval in chat)
- **Date approved:** 2026-12-26
- **Notes / Attached conditions:** Approved for implementation. Verify outbound URLs before rollout.
