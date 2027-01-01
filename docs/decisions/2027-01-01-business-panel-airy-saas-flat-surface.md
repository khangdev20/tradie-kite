# ADR-0183: Business Panel Airy SaaS Flat Surface System & Shell Refinement (Superseding ADR-0182 Boxed-Card Surface)

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Invert the Business Panel surface hierarchy to match Stitch screen `Team & Licences (Airy SaaS)` (`node_9261198589402574340`): pure white `#FFFFFF` edge-to-edge main workspace canvas (`--background: #FFFFFF`) paired with a warm sunlit off-white `#FAFAF8` persistent sidebar (`--sidebar: #FAFAF8`, `252px` desktop / `64px` collapsed) separated by a `1px solid #E8E6E0` hairline.
- [x] Eliminate floating boxed white `<Card>` containers sitting on top of a tinted canvas across all active Business Panel pages (`Team & Licences`, `Settings & Activity`, `Insights & Digest`, `Overview`, `Enquiries`, `Customers`, `Schedule`, `Quotes`, `Payments`, `Reports`, `Reviews`, `Repeat Work`, `Compliance`, `SMS & Automations`), replacing them with flat `#FFFFFF` hairline-divided sections (`1px` horizontal borders `border-y` / `divide-y`), subtle `#FAFAF8`/`#F4F3EF` inline strips/header bands, and zero drop shadows on resting containers.
- [x] Adopt the Stitch Airy SaaS shell layout: move `Quick actions ⌘K` to the top of the `#FAFAF8` sidebar and pin the Workspace / Account switcher to the bottom of the sidebar, keeping the `56px` `#FFFFFF` top bar minimal (breadcrumb + org timezone indicator + optional page primary CTA).
- [x] Refine `Team & Licences` (`/dashboard/team`) 1-to-1 with Stitch `node_9261198589402574340`: inline title count badge, compact header `JOIN CODE` trigger (opening the Join Code dialog), `+ Invite member` primary CTA (opening the Invite dialog), 2-tier compact control bar (`Table` / `Pending invites` / `Roles` tabs + inline search + `Role` & `Compliance` filters + inline soft-red licence-block pill), icon-led full-bleed hairline table, and clean inline text actions (`Make Manager`, `Remove`) instead of bulky row buttons or permanent half-page form cards.
- [x] Build all remaining approved Business Panel modules (`ADR-0174` Expenses/Money, `ADR-0176` Stage 1 2FA) directly on this Airy SaaS flat surface system. Keep Website Add-on (11 routes) deferred & isolated, keep `packages/ui` untouched, and keep `lucide-react` + `@tradiemate/chronokit`.

## Serious impacts
- [x] **Reduced visual separation if hairlines or spacing are too weak.** Use crisp `1px solid #E8E6E0` dividers, `#FAFAF8` subtle table headers (`bg-surface-muted`), `>= 20px–24px` section rhythm, and high-contrast `#1A1A1A` typography so dense operational tables remain scannable outdoors in bright sunlight without needing card shadows.
- [x] **Undersized touch targets on flat inline text actions (`Make Manager`, `Remove`, `Edit`).** Enforce `min-h-11` (`44px`) hit areas with comfortable horizontal padding (`px-2.5`) on every inline text action, filter pill, and tab button so field managers on touch devices never mis-tap destructive actions.
- [x] **Shell test and keyboard focus regressions when moving `⌘K` and AccountMenu into the sidebar.** Update `shell.test.tsx` and `b0-defects.test.tsx` explicitly and verify mobile drawer access (`390px`), `Cmd/Ctrl+K` global shortcut, `Escape` focus return, and `0px` horizontal overflow across `320/390/768/1024/1440px`.

## Metadata
- **Date created:** 2027-01-01
- **Scope of impact:** `tradie-kite-business/panel` (`app/globals.css`, `components/ui/card.tsx`, `components/data-table.tsx`, `components/panel-page.tsx`, `components/shell/*`, `app/dashboard/DashboardShell.tsx`, and all active `app/dashboard/**` pages), plus `docs/design/business-panel-stitch-field-clarity.md`. No changes to `tradie-kite-api`, `tradie-kite-web`, `tradie-kite-app`, `packages/ui`, or deferred Website Add-on routes.
- **Related spec:** `docs/design/business-panel-stitch-field-clarity.md`, Stitch project `16908565270069993817` screen `Team & Licences (Airy SaaS)` (`node_9261198589402574340`), `docs/decisions/2027-01-01-business-panel-stitch-field-clarity.md` (ADR-0182).

---

## 1. Context & Problem to Solve
- During ADR-0182 implementation, the Business Panel used a `#FAFAF8` tinted main canvas with elevated `#FFFFFF` bordered `<Card>` blocks (`shadow-card`) wrapping every table, summary grid, and form (including `Team & Licences`, `Settings & Activity`, and `Insights & Digest`).
- Owner review against Stitch screen `Team & Licences (Airy SaaS)` (`node_9261198589402574340`) explicitly requested removing floating boxed blocks with lighter backgrounds sitting over a darker/tinted main canvas, adopting Stitch's flat, airy pure-white `#FFFFFF` workspace canvas paired with the `#FAFAF8` sidebar and hairline-divided full-bleed tables and controls.
- Keeping the existing `TradieKite Field-Clarity` palette (`#2E6B45` Forest Green primary, `#EAF3DE` soft mint active pill, `#E8E6E0` warm stone hairline, `#1A1A1A` charcoal ink, `#5A5955` muted slate, semantic status tokens) while switching the surface architecture preserves 100% of our color accessibility and zero-remnant guarantees.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Full Business Panel Airy SaaS Flat Surface + Sidebar Utility Shell
- **Technical description:**
  1. **Theme tokens (`app/globals.css`):**
     - Main canvas `--background: #FFFFFF`, `--card: #FFFFFF`, `--popover: #FFFFFF`
     - Sidebar `--sidebar: #FAFAF8`, `--sidebar-border: #E8E6E0`, `--sidebar-accent: #EAF3DE`, `--sidebar-accent-foreground: #2E6B45`
     - Subtle surface fills `--surface-subtle: #FAFAF8` (table headers, row hover, inline chips), `--surface-container: #F4F3EF` (active tab pill, filter inputs), `--border: #E8E6E0` (`1px` hairline dividers)
     - Set `--shadow-card: none` (flat hairline hierarchy; only floating popovers/dialogs keep subtle `0 4px 12px rgba(0, 0, 0, 0.06)`).
  2. **Flat primitives (`components/ui/card.tsx`, `components/data-table.tsx`, `components/summary-metrics.tsx`, `components/panel-page.tsx`):**
     - Remove boxed card shadows; use flat hairline-divided KPI strips (`border-y` / `divide-x border-border`), full-bleed `border-y border-border` tables with `bg-sidebar/70` headers and `divide-y divide-border` rows, and hairline-separated page sections.
  3. **Airy SaaS Shell (`DashboardShell.tsx`, `PanelSidebar.tsx`):**
     - `252px` `#FAFAF8` persistent sidebar with Brand header + collapse toggle, `Quick actions ⌘K` + search button near top of sidebar, nav groups (`Operations`, `Finance & Growth` / `Collections`, `Workspace`), and `AccountMenu` pinned to the sidebar footer.
     - Minimal `56px` `#FFFFFF` top bar with `Workspace / Page` breadcrumb on the left and org timezone (`Australia/Brisbane · AEST`) + page-level primary CTA slot on the right (on mobile `< 768px`, menu drawer trigger + compact breadcrumb + primary CTA).
  4. **Page Rollout:**
     - **Pass 1 (Core tokens, Shell, & Team/Settings/Insights):** Update `globals.css`, shell, `Team & Licences` (1-to-1 with Stitch `node_9261198589402574340` — inline `JOIN CODE` dialog trigger, `+ Invite member` dialog, 2-tier search/filter/tabs bar, inline red licence-block pill, icon-led flat table, inline text actions), `Settings & Activity`, and `Insights & Monday Digest`.
     - **Pass 2 (All remaining active Panel screens):** Remove remaining floating card wrappers on `Overview`, `Enquiries`, `Customers`, `Schedule`, `Quotes`, `Payments` / `Receivables`, `Reports & BAS`, `Reviews`, `Repeat Work`, `Compliance`, and `SMS & Automations` so every screen shares the identical flat Airy SaaS visual language.
- **Advantages:** Matches the Stitch Airy SaaS screenshot pixel-for-pixel in spirit and hierarchy; increases usable horizontal space for data tables; eliminates "card-inside-card" visual clutter; zero backend or API contract changes required.
- **Disadvantages / Trade-offs:** Touches shell layout tests (`shell.test.tsx`, `b0-defects.test.tsx`) and requires re-capturing QA screenshots for the updated visual system.
- **Risks & mitigations:** Keep all Role/Owner isolation, `Idempotency-Key`, and Zero-Remnant grep rules strictly enforced; keep every modal (`Invite member`, `Join code`, `Remove member`, `CommandSearch`) fully focus-trapped with `Escape` handling.

### Option B (Alternative considered): Only flatten `Team & Licences`, leaving other pages boxed on `#FAFAF8`
- **Reason for not choosing it:** Creates an inconsistent two-theme split across adjacent sidebar screens (`Team` on pure white flat vs `Settings` / `Customers` / `Payments` boxed on off-white), violating the single-system standardisation goal.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Keep exactly one `<main>`, one `<h1>`, sequential `<h2>`/`<h3>`, `<nav aria-label="Breadcrumb">`, and `<nav aria-label="Control panel">`.
- Use proper `role="tablist"` / `role="tab"` / `aria-selected` for the 2-tier view switcher (`Table`, `Pending invites`, `Roles & access`) and `<table aria-label="...">` with `<th scope="col">` for all flat tables.
- Every inline text action includes member/entity context in `aria-label` (e.g., `aria-label="Remove Minh Tran from team"`). All status changes announce via `aria-live="polite"`.

### 3.2. Keyboard & Navigation
- Natural Tab order: Skip link → Sidebar toggle → `Quick actions ⌘K` → Nav links → Account menu → Topbar CTA → Page tabs/filters → Table actions.
- Clear `:focus-visible` `2px`/`3px` Forest Green ring (`--ring: #2E6B45`) on all flat links, tabs, and filter pills.
- Modals (`Invite member`, `24-hour Join Code`, `Remove member`, `CommandSearch`) trap focus, close on `Escape`, and restore focus to their triggering button.
- `Cmd/Ctrl+K` and `Cmd/Ctrl+B` stay ignored when focus is inside `<input>`, `<textarea>`, or `contentEditable`.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** `#1A1A1A` on `#FFFFFF` (`17.4:1`), `#5A5955` on `#FFFFFF` (`7.0:1`), `#5A5955` on `#FAFAF8` (`6.7:1`), `#FFFFFF` on `#2E6B45` (`6.1:1`), `#C53030` on `#FCEBEB` (`5.4:1`), `#8A5203` on `#FAEEDA` (`5.5:1`).
- **Touch targets:** Minimum `44×44px` (`min-h-11`) on every interactive tab, filter pill, `JOIN CODE` trigger, inline row action, and sidebar link.
- **No color-only states:** Status pills always pair an icon + explicit text (`Valid`, `Expiring`, `Dispatch Blocked`).
- **Reduced motion:** Respect `@media (prefers-reduced-motion: reduce)` across all hover/tab/dialog transitions (`120ms` state-change).

---

## 4. Verification Plan
- [ ] Zero-Remnant Gate returns `0` matches across active Panel files.
- [ ] `tradie-kite-business/panel`: `npm run type-check`, `npm run lint` (0 errors), `npm test`, `npm run test:server`, and production `next build` all PASS.
- [ ] Capture and visually verify real production Chrome screenshots across `Team & Licences`, `Overview`, `Settings & Activity`, `Insights & Digest`, and mobile `390px` with `0px` horizontal overflow across `320/390/768/1024/1440px`.
- [ ] Verify keyboard-only navigation (`Tab`, `Cmd/Ctrl+K`, `Escape`), single `<main>` / `<h1>`, and Manager role isolation.
- [ ] Produce and locally verify HTML QA screenshot report at `docs/qa/2027-01-01-business-panel-airy-saas/index.html`.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Chủ dự án (xác nhận trực tiếp trong cuộc trò chuyện: "approve")
- **Date approved:** `2027-01-01`
- **Notes / Attached conditions:** Áp dụng hệ nền phẳng Airy SaaS (`#FFFFFF` main canvas, `#FAFAF8` sidebar, không còn các block đóng khung sáng hơn nền chính) đồng bộ toàn Business Panel theo Stitch `node_9261198589402574340`.
