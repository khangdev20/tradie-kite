# Architecture & Accessibility Decision Records (`docs/decisions/`)

This directory stores records of architecture decisions, technical design, and user accessibility audits (**ADR + Human Accessibility Audit**).

Start with the [Free and Solo launch baseline](../first-launch.md). See the [decision queue](./PRIORITIES.md) for unresolved choices and the [ADR inventory](./LAUNCH-AUDIT.md) for implementation evidence by filename. The dated lists below are historical selections.

## Business Panel

Build the Panel independently of the Website Add-on. [The repository priority](../../AGENTS.md#business-panel-and-mobile-app-first) defers the add-on until both the Panel and mobile app are complete. This order applies now. The approved UI rebuild in ADR-0178 keeps existing permissions, Web sign-in and the Website Add-on deferral.

| Proposal | Status | Review scope |
| --- | --- | --- |
| [ADR-0173](./2027-01-01-business-panel-growth-and-dispatch-features.md) | `APPROVED` | Independent Panel, Inbox, quotes, deposits, dispatch, receivables, compliance and growth |
| [ADR-0174](./2027-01-01-business-panel-money-and-accounting.md) | `APPROVED` | Payouts, fees, cash, refunds, expenses, exports and accounting |
| [ADR-0175](./2027-01-01-business-panel-team-and-membership.md) | `APPROVED` | Crew invitations, membership, licence checks and removal |
| [ADR-0176](./2027-01-01-business-panel-security-settings-and-calendar.md) | `APPROVED` | Two-factor authentication, activity history, payment terms and calendar sync |
| [ADR-0177](./2027-01-01-business-panel-cloud-run-and-web-sign-in.md) | `APPROVED` | Deploy the Panel to GCP Dev, verify the service, then attach the domain through a Cloudflare Worker. Retain Web sign-in. |
| [ADR-0178](./2027-01-01-business-panel-default-shadcn-ui.md) | `APPROVED` | Rebuild the standalone Panel UI with shadcn/ui New York and Neutral, preserving business behaviour (visual tokens & Overview superseded by ADR-0182). |
| [ADR-0179](./2027-01-01-business-panel-schedule-chronokit.md) | `APPROVED` | Integrate ChronoKit (`packages/chronokit`) into the Business Panel Schedule screen with timezone adapter and keyboard fallback (theme synced to Field-Clarity by ADR-0182). |
| [ADR-0179 (Light Dashboard)](./archive/2027-01-01-business-panel-light-dashboard.md) | `REJECTED` | Archived — superseded by ADR-0182 (Stitch `TradieKite Field-Clarity`). |
| [ADR-0180](./2027-01-01-business-panel-missed-call-sms-preferences.md) | `APPROVED` | Persist STOP across profiles and gate missed-call SMS in Core. Automation remains off. |
| [ADR-0182](./2027-01-01-business-panel-stitch-field-clarity.md) | `APPROVED` | Field-Clarity, ⌘K search, Lucide icons and ChronoKit theme. ADR-0183 updates the shell and surfaces. |
| [ADR-0183](./2027-01-01-business-panel-airy-saas-flat-surface.md) | `APPROVED` | Flat workspace canvas (sidebar & header superseded by ADR-0188). [Implementation evidence](../qa/2027-01-01-business-panel-airy-saas/index.html). |
| [ADR-0188](./2027-01-02-business-panel-collapsible-icon-rail-sidebar.md) | `APPROVED` | Collapsible white icon-rail sidebar (`68px` ↔ `240px`), bottom green `+` action, and top utility header (`Search ⌘K` + `AccountMenu`). [Implementation evidence](../qa/2027-01-02-business-panel-icon-rail-sidebar/index.html). |

## Purpose
- Apply the **Pre-Decision Gate**: Prevent an agent or developer from writing code hastily before there is agreement on the architecture, trade-offs, and accessibility (A11y) experience.
- Preserve the decision history so that later work sessions stay consistent with the system context.

## Naming Conventions
- Standard template: [`0000-template.md`](./0000-template.md)
- Decision files:
  ```text
  YYYY-MM-DD-<decision-name>.md
  ```
  Example: `2026-11-24-accessible-job-filter-drawer.md`

## Review format
Place the status under the title of each new ADR. Before metadata, include two short sections in this order.

1. **Decisions for review** — List one checkbox per proposed decision, most consequential first.
2. **Serious impacts** — List one checkbox per serious risk, who it affects and the mitigation. If none apply, write “None identified.”

Keep routine trade-offs, implementation details, accessibility analysis and verification in the usual sections below. Checkboxes track review only. Approval still requires explicit human sign-off.

## Status Lifecycle (`STATUS`)
- `STATUS: PENDING_HUMAN_APPROVAL` — A newly created proposal; **you must stop and wait for human approval**, and absolutely no implementation code may be written yet.
- `STATUS: APPROVED` — Confirmed and approved by the user; only then may the agent implement code and verify it.
- `STATUS: REJECTED` — The option was rejected or superseded by another decision (kept for historical reference).

## Where to find a decision

| Location | Contents |
| --- | --- |
| [This folder](./) | Proposals awaiting approval, work with open implementation or verification tasks, and standing rules such as [ADR-0015](./2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md). |
| [Completed work](./complete/README.md) | Approved decisions with evidence that the agreed work and its required checks are complete. Consult these records when reviewing later changes. |
| [Archive](./archive/) | Rejected or superseded decisions kept for historical reference only. |

Approval authorizes implementation. Move an ADR to `complete/` once its results or linked follow-up records establish completion. Keep the original filename, status and human sign-off. Update relative links in both directions and add the record to the completed index. Use the filename to distinguish records that share an ADR number.

## Index — decisions added 2026-12-01 / 2026-12-02
- [ADR-0031 · Complete missing mobile app screens from approved boards (mock data)](./2026-12-01-app-screen-completion-mock.md)
- [ADR-0020 · Complete the mobile sign-in flow](./2026-12-01-mobile-sign-in-flow-completion.md)
- [ADR-0032 · Sync mobile bottom tab bar to the design system](./2026-12-01-mobile-tab-bar-design-parity.md)
- [ADR-0019 · Wire the 12 design template packs into the Puck editor](./2026-12-01-puck-editor-template-packs.md)
- [ADR-0018 · Import the 12 website template packs as site-schema presets](./2026-12-01-site-template-presets-import.md)
- [ADR-0019 · Rebuild the web sign-in page on the shared design system](./2026-12-01-web-sign-in-design-system.md)
- [ADR-0035 · Business Panel API — facade gateway and Native launch routes](./complete/2026-12-02-business-panel-api.md)
- [ADR-0036 · Internal API v2 — scoped reads and writes for the Business Panel](./2026-12-02-internal-api-v2.md)
- [ADR-0037 · Panel Facade routes in scope (phases 2 and 3)](./2026-12-02-panel-facade-routes-in-scope.md)
- [ADR-0033 · Sync the business panel prototype to the OS-style Site* boards](./2026-12-02-panel-os-design-board-sync.md)
- [ADR-0034 · Extract the mobile design system into `packages/ui-native` (Phases 1–2)](./2026-12-02-ui-native-package-extraction.md)
- [ADR-0038 · Migrate tradie-mate-app to `@tradiemate/ui-native` directly (Phase 4a–4c)](./2026-12-02-ui-native-phase-4-screen-migration.md)

## Index — decisions added 2026-12-04 / 2026-12-05
- [ADR-0040 · Enforce tenant isolation and activate the payment ledger](./2026-12-04-phase-1-payment-integrity-and-tenant-isolation.md)
- [ADR-0041 · Complete organisation tenancy and harden storefront synchronisation](./2026-12-04-phase-2-organisation-tenancy-and-storefront-sync.md)
- [ADR-0042 · Close the Business Panel API gaps and fix the wired screens](./2026-12-05-panel-api-gaps-v2.md)
- [ADR-0043 · Wire the Business Panel editor to the sites API](./2026-12-05-panel-editor-wiring.md)
- [ADR-0044 · Pricing SSoT, REST contract unification, and partner foundation](./complete/2026-12-05-phase-3-pricing-contracts-partner-foundation.md)
- [ADR-0046 · CI database safety guards (migrate, immutability, loopback, fixtures)](./2026-12-05-ci-database-safety-guards.md)
- [ADR-0047 · B8 launch Slices 1–2 — trust fixes, expenses, and tax report](./2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md)

## Index — decisions added 2026-12-13
- [ADR-0055 · Complete customer live tracking (commute → public track page)](./complete/2026-12-13-customer-live-tracking-completion.md)
- [ADR-0056 · Wire the web tradie sign-up wizard (`/join`) to Core](./complete/2026-12-13-web-tradie-join-wiring.md)

Superseded: [FullCalendar schedule (Option A)](./archive/2026-11-30-business-panel-schedule-fullcalendar.md) → replaced by [first-party schedule calendar](./2026-11-30-business-panel-first-party-schedule-calendar.md).
