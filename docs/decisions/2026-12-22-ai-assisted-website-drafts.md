# ADR-0078: Offer AI-assisted first drafts in the tradie website editor

**Status:** `STATUS: PENDING_HUMAN_APPROVAL`

## Decisions for review

- [ ] Defer this website add-on proposal until the product owner reopens it after the platform app and website take priority. It is outside the core launch scope.
- [ ] Offer an AI-generated first draft from the tradie's public business profile. Let the owner edit individual fields and reorder supported sections before publishing.
- [ ] Use the existing site document, editor and publishing path. Keep drag-and-drop optional wherever section reordering is supported.
- [ ] Evaluate AI within one website add-on. Treat AUD 15 and AUD 19 per month including GST as candidate pilot prices.

## Serious impacts

- [ ] Inaccurate prices, licences or service claims could mislead customers. Copy factual claims from confirmed business data, omit missing facts and require owner review before publication.
- [ ] Customer details or private job photos could be exposed. Limit generation inputs to public profile fields and media explicitly selected by the owner for publication.
- [ ] Regeneration could overwrite an owner's edits. Preview the proposed changes separately and require confirmation before replacing draft content.

## Metadata

- **Date created:** 2026-12-22
- **Scope:** Future website add-on in `tradie-mate-business`
- **Related specification:** [Business website and panel](../specs/2026-11-28-business-website-and-panel.md)
- **Related decisions:** [Website service architecture](2026-11-28-business-website-service-architecture.md), [launch scope freeze](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [editor and publishable site documents](2026-12-05-panel-editor-wiring.md)

## 1. Context & Problem to Solve

A solo tradie may already have provided their business details and service area. Starting from an empty template asks them to repeat that work. Later edits have a different shape: changing a phone number or replacing a photo should take a direct action on a phone. The product owner's immediate priority is completing the platform app and website. Implementation and pricing review are deferred.

## 2. Proposed Options & Trade-offs

**A. Generate a draft, then edit it directly (proposed).** Let the owner confirm the services to feature. Generate structured content using supported fields and section types, validate it against the publishable schema and show it in the existing preview. Keep manual editing available when generation fails. The owner controls publication.

ADR-0043 documents a gap between the sample Puck canvas and the publishable v2 document. At review time, confirm which fields round-trip through save, preview and publish. Limit the pilot to those fields. A single document model reduces maintenance, but also limits the layouts AI can offer.

**B. Replace the editor with AI.** This simplifies the initial interaction but makes a precise correction depend on another generation and review cycle.

**C. Retain template-led creation alone.** This avoids generation costs and produces predictable layouts, but the owner still writes and arranges the first draft.

## 3. Pre-Decision Human Accessibility & UX Audit

- **Semantics and screen readers.** Use labelled form controls and sequential headings in the editor and generated preview. Announce generation progress, completion and errors in text. Provide an editable text alternative for meaningful images.
- **Keyboard and navigation.** Support the complete edit and publish flow by keyboard with visible focus. Offer Move up and Move down alongside drag gestures and announce the new position. Return focus to the initiating control when a preview dialog closes.
- **Visual, cognitive and motor access.** Use Design System v2 contrast targets of 4.5:1 for body text and 3:1 for large text and controls. Use touch targets of at least 44 × 44 px, preferably 48 × 48 px on phones. Label draft and published states in text. Respect reduced-motion preferences.

## 4. Verification Plan

When the proposal is reopened:

- [ ] Observe tradies creating a publishable draft on a phone, then changing one service and one photo where supported. Record time, completion and corrections.
- [ ] Verify schema validation, save/reload and preview-to-published parity. Exercise missing profile data, generation failure and regeneration after a manual edit.
- [ ] Test keyboard-only editing, screen reader announcements, touch targets and reduced motion.
- [ ] Compare paid conversion and retention at the candidate prices against generation and support costs before choosing a price.

## 5. Human Sign-off

- **Decision:** Pending human approval. Parked at the product owner's request.
- **Approver and approval date:** Pending.
