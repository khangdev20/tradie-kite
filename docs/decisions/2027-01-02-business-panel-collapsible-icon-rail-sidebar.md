# ADR-0188: Business Panel Collapsible Icon-Rail Sidebar & Top Utility Header

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Replace the current always-expanded `#FAFAF8` Airy SaaS sidebar (from ADR-0183) with a sleek, collapsible **white icon-rail sidebar** (`68px` collapsed default ↔ `240px` expanded, persisted in `sidebar_state` cookie and toggleable via button or `⌘B` / `Ctrl+B`), modeled on the owner's uploaded reference.
- [x] Adopt the reference sidebar anatomy: top circular dark brand emblem (`42×42px` `#141916` circle with white TradieKite kite mark), clean vertical outline icon stack (`lucide-react`) with a top-right Forest Green active indicator dot, instant tooltips + accessible flyout popovers for grouped routes (`Customers`, `Reports`) when collapsed, and a signature **green rounded-square `+` Quick-Create button** pinned at the bottom (`+ New job`, expanding into a labeled primary button when the rail is open).
- [x] Move the `Search ⌘K` (`CommandSearch`) pill trigger and the `AccountMenu` profile pill (`Avatar + Org name + Role + chevron`) from the sidebar back into the solid `#FFFFFF` `56px` top header bar (matching the uploaded reference layout) so the collapsed `68px` rail stays uncluttered.
- [x] Keep all existing Business Panel routes, Owner vs Manager role isolation, mobile `< 768px` drawer sheet, Website Add-on deferral (ADR-0173), and zero-remnant / no-`backdrop-blur` constraints intact without changing any backend or API contract.

## Serious impacts
- [x] **Discoverability of nested routes (`Customers → Directory / Reviews / Repeat work` and `Reports → BAS & GST / Insights & Digest / Monday Digest`) in collapsed icon-rail mode.** Provide an accessible click/keyboard popover menu for parent items with children when collapsed, plus keep all routes one keystroke away via `⌘K` search and visible inline when the rail is expanded.
- [x] **Small icon hit targets or ambiguous icon-only buttons for keyboard, touch, and screen-reader users.** Enforce minimum `44×44px` interactive hit targets on every rail icon, collapse toggle, and bottom `+` action; pair every icon-only control with an accessible name (`aria-label` / visible `sr-only` text), instant hover/focus Tooltip, and `aria-current="page"` so state is never communicated by the dot color alone.
- [x] **Shell test updates required because ADR-0183 tests assert `CommandSearch` and `AccountMenu` live inside `[data-slot="sidebar"]` and default desktop state is `expanded`.** Update `panel/components/shell/shell.test.tsx` explicitly to verify collapsed default, expand/collapse toggle, `⌘B` / `⌘K` input-guard behavior, popover sub-menus, topbar search/account placement, and mobile drawer access.

## Metadata
- **Date created:** 2027-01-02
- **Scope of impact:** `tradie-kite-business/panel` (`app/dashboard/DashboardShell.tsx`, `components/shell/PanelSidebar.tsx`, `components/shell/CommandSearch.tsx`, `components/shell/AccountMenu.tsx`, `components/ui/sidebar.tsx`, `components/shell/shell.test.tsx`, `app/globals.css`), plus `docs/decisions/README.md`. No changes to `tradie-kite-api`, `tradie-kite-web`, `tradie-kite-app`, `packages/ui`, or deferred Website Add-on routes.
- **Related spec:** Supersedes the shell/sidebar placement portion of `docs/decisions/2027-01-01-business-panel-airy-saas-flat-surface.md` (ADR-0183) while keeping its flat workspace canvas and `TradieKite Field-Clarity` semantic palette.

---

## 1. Context & Problem to Solve
- Owner review of the current Business Panel shell (ADR-0183) noted that the wide `#FAFAF8` sidebar with stacked `Quick actions ⌘K` + search buttons and footer account card feels visually dated and overly heavy on desktop.
- The owner provided a reference layout featuring a clean white collapsible left icon-rail (`~68px` slim rail with a circular dark brand badge at top, spacious minimalist icons with an active corner dot in the middle, and a rounded green `+` quick-action button pinned at the bottom), paired with a `Search ⌘K` input on the top-left and user profile pill on the top-right of the header bar.
- We need to adopt this modern collapsible icon-rail shell across `tradie-kite-business/panel` while preserving WCAG AA accessibility, full keyboard operability, mobile sheet usability, and Owner/Manager role boundaries.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Collapsible White Icon-Rail (`68px` ↔ `240px`) + Reference-Matched Top Utility Header
- **Technical description:**
  1. **Sidebar (`PanelSidebar.tsx` + `components/ui/sidebar.tsx`):**
     - Set desktop `defaultOpen={false}` so the rail starts in the crisp `68px` (`4.25rem`) icon-rail state on first load, reading/persisting user preference in `sidebar_state` cookie (`true` = `240px` expanded, `false` = `68px` collapsed).
     - Background `--sidebar: #FFFFFF` with `1px solid #E8E6E0` right hairline border (`--sidebar-border`).
     - **Header:** Circular dark obsidian brand badge (`size-[42px] rounded-full bg-[#141916]`) containing an inline crisp white TradieKite kite mark SVG. In expanded mode, shows `TradieKite` wordmark beside the emblem.
     - **Navigation:**
       - Collapsed (`68px`): Centered `44×44px` rounded-xl icon buttons (`lucide-react`, `size-[18px]`, `strokeWidth={1.75}`), muted slate `#64635F` resting, `#141916` active/hover with a `6px` Forest Green (`#2E6B45`) status dot (ringed in white) at the top-right corner of the active icon + subtle `#F4F3EF` background pill. Hover/focus opens a right-aligned Tooltip. Items with `children` (`Customers`, `Reports`) open a lightweight right-side Radix `DropdownMenu` / popover listing their sub-routes (with active highlight) when clicked in collapsed mode.
       - Expanded (`240px`): Icon + label rows (`min-h-10`–`min-h-11`), subtle group labels (`Operations`, `Finance & Growth` / `Collections`, `Workspace`), inline collapsible chevron sub-lists, and subtle active indicator dot + soft tint.
     - **Footer Quick-Create (`+`):** Pinned to the bottom of the sidebar. In collapsed mode, renders a `44×44px` rounded-xl Forest Green (`bg-primary hover:bg-primary-hover text-primary-foreground`) `+` button (`aria-label="New job"`) with Tooltip `"New job"` that opens `NewJobForm`. In expanded mode, stretches cleanly into a full-width `+ New job` button alongside a subtle `← App` footer link.
  2. **Top Utility Header (`DashboardShell.tsx`, `CommandSearch.tsx`, `AccountMenu.tsx`):**
     - Solid `#FFFFFF`, `h-14` (`56px`), `1px` bottom border, **no `backdrop-blur`**.
     - **Left cluster:** Mobile drawer trigger (`md:hidden`) + Desktop rail expand/collapse toggle (`hidden md:inline-flex`, `PanelLeftOpen`/`PanelLeftClose`, `aria-expanded={open}`, `aria-label="Expand sidebar"` / `"Collapse sidebar"`) + `CommandSearch` (`variant="topbar"`, clean soft-neutral `#F4F3EF` search pill with `Search` placeholder + `⌘K` keycap, mirroring the reference) + compact route breadcrumb (`hidden lg:flex`).
     - **Right cluster:** Timezone label (`Australia/Brisbane`, `hidden xl:inline-flex`) + Notifications bell link (`/dashboard#attention`) + `AccountMenu` profile pill (`Avatar + Org Name + Role + ChevronDown`, `align="end"`, `side="bottom"`).
- **Advantages:**
  - Directly matches the owner's reference aesthetic: crisp, modern, spacious workspace with maximum horizontal room for tables/schedules/charts.
  - True collapsibility: users who prefer labels can expand the rail in one click or `⌘B` and their choice persists via cookie.
  - Preserves 100% of existing routes, role isolation, keyboard shortcuts, and mobile drawer behavior.
- **Disadvantages / Trade-offs:**
  - Moves `CommandSearch` and `AccountMenu` back to the top header, requiring updates to `shell.test.tsx` assertions that previously checked sidebar containment.
  - Introduces a collapsed-mode flyout menu for parent items with children (`Customers`, `Reports`), which must be keyboard-tested carefully.
- **Risks & mitigations:**
  - *Risk:* Hydrating cookie state on SSR could cause a flash between collapsed and expanded widths. *Mitigation:* Read `sidebar_state` cleanly in `SidebarProvider` or keep deterministic default `false` on SSR with smooth CSS width transition (`prefers-reduced-motion` guarded).
  - *Risk:* Small screens (`320–390px`) could crowd the top header if search + breadcrumb + account all render full-width. *Mitigation:* Collapse `CommandSearch` to an icon button on `< sm`, hide text in `AccountMenu` on `< sm`, and hide the secondary breadcrumb on `< lg` while keeping page `<h1>` always visible.

### Option B (Alternative considered): Keep `Quick actions ⌘K` and `AccountMenu` inside the sidebar and only shrink the sidebar to `64px`
- **Reason for not choosing it:** Cramming a search trigger, nav icons, account avatar popover, and a bottom `+` CTA into a `64px` rail creates vertical crowding, breaks visual parity with the uploaded reference (which places Search and Account cleanly in the top header), and leaves the top header looking bare and disconnected.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Preserve single `<main>` (`id="panel-main"`), `<header>`, `<nav aria-label="Control panel">`, and `<nav aria-label="Breadcrumb">`.
- Every icon-only control in the collapsed rail (`Overview`, `Enquiries`, `Customers`, `Schedule`, `Quotes`, `Compliance`, `Payments`/`Receivables`, `Reports`, `Team & Licences`, `SMS & Automations`, `Settings`, `+ New job`, and `Expand/Collapse sidebar`) exposes an explicit accessible name (`aria-label` or visible label text).
- Active links carry `aria-current="page"`; expandable rail toggle carries `aria-expanded` and `aria-controls`; collapsed parent flyouts use proper menu semantics (`role="menu"` / `role="menuitem"`, `aria-haspopup="menu"`, `aria-expanded`).
- Brand link in the rail has `aria-label="TradieKite Business overview"` and decorative SVG uses `aria-hidden="true"`.

### 3.2. Keyboard & Navigation
- Natural Tab order: Skip link (`Skip to main content`) → Sidebar brand link → Sidebar nav items (and flyout menus when opened with `Enter`/`Space`) → Bottom `+ New job` button → Top header Collapse/Expand toggle → `Search ⌘K` button → Notifications → `AccountMenu` → Main page content.
- `⌘B` / `Ctrl+B` toggles sidebar expanded/collapsed state; `⌘K` / `Ctrl+K` opens `CommandSearch`. Both remain strictly ignored when focus is inside `<input>`, `<textarea>`, `<select>`, or `contentEditable`.
- Clear `2px`/`3px` `:focus-visible` Forest Green ring (`--ring: #2E6B45`) on every rail icon, toggle, and topbar pill.
- Flyouts, `AccountMenu`, `CommandSearch`, `NewJobForm`, and mobile `Sheet` all close on `Escape` and return focus cleanly to their trigger.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):**
  - White kite mark on `#141916` circular badge: `> 17:1`.
  - Active icon `#141916` on `#FFFFFF` / `#F4F3EF`: `> 15:1`; resting icon `#5A5955` on `#FFFFFF`: `7.0:1`.
  - White `+` icon on `#2E6B45` primary green quick-create button: `6.1:1` (hover `#1F3D2B`: `11.8:1`).
  - Active indicator uses icon weight/color contrast + subtle container tint + corner dot + `aria-current="page"` (never color alone).
- **Touch targets:** All rail links, bottom `+` CTA, sidebar toggle, search button, notifications bell, and account menu maintain `>= 44×44px` (`min-h-11 min-w-11`).
- **Reduced motion:** Width collapse/expand transition and tooltip/popover fades respect `@media (prefers-reduced-motion: reduce)`.

---

## 4. Verification Plan
- [x] `tradie-kite-business/panel`: `npm run type-check`, `npm run lint` (0 errors), `npm test`, `npm run test:server`, and production `npm run build` all pass.
- [x] Update and pass `components/shell/shell.test.tsx` covering: default collapsed rail, expand/collapse toggle, `⌘B` / `⌘K` input guard, collapsed flyout menu for `Customers`/`Reports`, bottom `+` button opening `NewJobForm`, Owner vs Manager role isolation, and mobile `390px` drawer sheet.
- [x] Visually verify real rendered screenshots in Chrome across Desktop `1440px` (collapsed rail default + expanded rail state + collapsed flyout open) and Mobile `390px` (closed + open drawer) with `0px` horizontal overflow.
- [x] Create and locally verify HTML QA screenshot report at `docs/qa/2027-01-02-business-panel-icon-rail-sidebar/index.html`.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (direct chat confirmation: "approve")
- **Date approved:** `2027-01-02`
- **Notes / Attached conditions:** Implement the collapsible white icon-rail sidebar (`68px` collapsed default ↔ `240px` expanded) and companion top utility header across `tradie-kite-business/panel`.
