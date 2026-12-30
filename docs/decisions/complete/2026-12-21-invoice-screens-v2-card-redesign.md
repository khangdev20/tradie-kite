# ADR-0071: Invoice Screens Design System v2.2 Redesign — 3-Tier Flat Invoice Cards, Bento Summary Strip, Hero Detail Card, and Builder Polish

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Redesign `InvoiceListScreen` from legacy flat `ListRow`s to 3-tier flat `surface` Invoice Cards (matching `JobListScreen` ADR-0064 & `DashboardScreen` ADR-0067)** — Wrap the 2-column `StatStrip` (`To collect` / `Paid this week`) inside a crisp `fill` Bento summary container, add a count `SectionLabel` above the list, and replace cramped `ListRow` rows with breathable 3-tier `surface` cards (`borderRadius: 16`, `1px hairline`, overdue `danger` left accent rail): Tier 1 (`invoiceNumber` + `StatusText`), Tier 2 (`customerName` + linked `jobTitle` + prominent tabular AUD total), Tier 3 (clean due/paid/created date + 1-tap contextual quick action `Collect` for unpaid invoices or chevron).
- [x] **Elevate `InvoiceDetailScreen` visual hierarchy to match `Today` / `JobDetail` v2.2** — Anchor the invoice number, `StatusText`, `HeroValue` total, and `Syncs to Xero when paid` status inside a crisp `fill` Hero summary card, and group Customer/Job context, Line items, and Summary inside clean `surface` cards with consistent hairlines and spacing.
- [x] **Polish `InvoiceScreen` (Create Invoice builder) to v2.2 parity** — Add `useScrollHeader()` + `NavHeader` (`divider="onScroll"`), render line items inside flat `surface` cards, display prices on preset quick-add chips (`Labour 1hr · $95`, `Call-out Fee · $65`, etc.), and anchor `AmountSummary` (`Subtotal`, `GST (10%)`, `Total`, `incl. GST`) in a crisp `fill` summary card.

## Serious impacts
- [x] **Preserving strict existing test contracts across 7 test files (`invoiceAndCustomerUpgrade.test.tsx`, `moneyResync.test.tsx`, `slice6Polish.test.tsx`, `designParity.test.tsx`, `headerOptimization.test.tsx`, `invoiceMarkPaid.test.tsx`, `migratedScreens.test.tsx`)** — Specifically:
  - `moneyResync.test.tsx:151-156` asserts `r.root.findByType(StatStrip)` has `order="labelFirst"` and exact `items` (`To collect`, `Paid this week`).
  - `slice6Polish.test.tsx:162-163` asserts `SegmentedControl` options have exact labels `['Unpaid', 'Paid', 'Drafts']`.
  - `designParity.test.tsx:197-202` presses the invoice card by `'INV-0002'` (`accessibilityLabel` containing `INV-0002`) and expects `navigation.navigate('InvoiceDetail', { invoice })`.
  - `moneyResync.test.tsx:203-213` asserts `InvoiceScreen` title `'Invoice'`, `'Total'`, `'incl. GST'`, `'GST (10%)'`, `'Create invoice'`, `'Add item'`.
  - Mitigation: keep every `StatStrip` prop, `SegmentedControl` label, `accessibilityLabel`, and action label 100% intact while upgrading the visual presentation to Design System v2.2 cards.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `tradie-mate-app` (`InvoiceListScreen.tsx`, `InvoiceDetailScreen.tsx`, `InvoiceScreen.tsx`, tests) — zero API, schema, or package changes.
- **Related spec:** [Product guide](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Native UI](../../specs/2026-12-02-ui-native-package.md), [Design rules](../../design/design-rules.json)
- **Prior decisions:** [ADR-0015 Scope freeze](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0063 Invoice & Customer upgrade](../2026-12-21-invoice-and-customer-management-upgrade.md), [ADR-0064 Jobs Card Redesign](./2026-12-21-jobs-list-card-redesign.md), [ADR-0067 Today Dashboard Upgrade](./2026-12-21-today-dashboard-comprehensive-upgrade.md)

---

## 1. Context & Problem to Solve

Although `InvoiceListScreen` and `InvoiceDetailScreen` received functional upgrades in ADR-0063 (search, overdue banner, line items, Send/Void actions), their **visual layout** was never upgraded to the newer **3-tier flat card + Bento summary** language introduced later in `JobListScreen` (ADR-0064), `DashboardScreen` (ADR-0067), and `ExpensesScreen` (ADR-0068):

1. **Cramped `ListRow`s on `InvoiceListScreen`:** Invoices still render as plain hairline-divided `ListRow`s where customer name, invoice number, created date, due date, amount, and status collide on 2 lines, and `jobTitle` is dropped whenever `customerName` is present.
2. **Unboxed Summary Strip:** `To collect` and `Paid this week` float borderless on the canvas with no Bento container, unlike `Today` and `Expenses`.
3. **No 1-tap `Collect` shortcut on unpaid invoice cards:** Tradies must open `InvoiceDetail` first just to jump to `Collect payment`.
4. **Unboxed Hero on `InvoiceDetailScreen` & `InvoiceScreen`:** `InvoiceDetailScreen` floats the total directly on `bg` without a hero summary card, and `InvoiceScreen` lacks `divider="onScroll"`, card-wrapped line items, price-labelled preset chips, and a framed `AmountSummary` card.

### Constraints
- Zero new packages, routes, API endpoints, or DB changes (ADR-0015).
- Strict `design-rules.json` v2.2 compliance: flat surfaces, crisp `1px` hairlines, zero drop shadows/gradients, WCAG AA Light & Dark contrast, `>= 44x44pt` touch targets.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Full v2.2 Card & Bento Redesign Across `InvoiceListScreen`, `InvoiceDetailScreen`, and `InvoiceScreen`
1. **`InvoiceListScreen.tsx`:**
   - Wrap `<StatStrip order="labelFirst" ... />` in a crisp `fill` Bento container (`borderRadius: 16`, `1px hairline`, symmetric padding) + `SkeletonStatStrip` in the same Bento shape when loading.
   - Keep `SegmentedControl` (`Unpaid`, `Paid`, `Drafts`) and add a clean `SectionLabel` above the cards showing the active tab and exact invoice count (e.g., `Unpaid`, `2 invoices`).
   - Replace `<ListRow>` with a 3-tier flat `surface` Invoice Card (`gap: 12` between cards):
     - **Overdue accent:** 3pt `dangerDot` left accent rail + subtle `danger` border tint on `OVERDUE` cards so overdue invoices stand out immediately.
     - **Tier 1:** Invoice number (`INV-0008`, tabular caption) + `StatusText` (`Overdue 8 days` / `Awaiting payment` / `Paid` / `Draft`).
     - **Tier 2:** Customer name (`bodyStrong`) + linked `jobTitle` (`caption` muted, 1 line, when present) on the left; prominent tabular AUD total (`subtitle` / `navTitle`) on the right.
     - **Tier 3 (hairline top divider):** Clear date string (`Due 13 Dec 2026` / `Paid 21 Dec 2026` / `Created 21 Dec 2026`) on the left + 1-tap `Collect` soft pill (`minHeight: 36` hitSlop `44pt`, navigates straight to `Payment`) for `SENT`/`OVERDUE` invoices, or subtle `View` / chevron cue for `PAID`/`DRAFT` invoices.
2. **`InvoiceDetailScreen.tsx`:**
   - Place the invoice number, `StatusText`, `HeroValue` total, and `Syncs to Xero when paid` status inside a crisp `Card tone="fill" padding="lg"` Hero card.
   - Render Customer/Job context, Line items, and Summary inside clean `Card tone="surface"` containers with consistent hairlines so the entire detail flow reads like `Today` and `JobDetail`.
3. **`InvoiceScreen.tsx`:**
   - Add `useScrollHeader()` + `NavHeader` (`divider="onScroll"`).
   - Wrap each line item in a clean `surface` card, show prices on preset chips (`Labour 1hr · $95`, `Tap washer · $8`, `Pipe fitting · $22`, `Call-out Fee · $65`), and wrap `AmountSummary` (`Subtotal`, `GST (10%)`, `Total`, `incl. GST`) in a `Card tone="fill"` summary panel.

- **Pros:** Brings the Invoices tab 100% visually in line with `Today`, `Jobs`, and `Profile`; exposes `jobTitle` on list cards; gives 1-tap `Collect` on unpaid invoices; zero API changes.
- **Cons:** Touches 3 high-coverage invoice screens, requiring careful alignment with 7 existing test files.

### Option B (Alternative considered): Only restyle `InvoiceListScreen`
- **Reason for not choosing it:** Opening a freshly redesigned `InvoiceListScreen` into an unboxed `InvoiceDetailScreen` or `InvoiceScreen` would feel visually inconsistent across the same Invoices tab.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Each Invoice Card on `InvoiceListScreen` uses `accessibilityRole="button"` with a complete spoken summary (`"${primaryTitle}, ${item.invoiceNumber}, ${amount}, ${status.label}, ${dateSummary}"`) so pressing by invoice number or customer name works seamlessly.
- The nested `Collect` quick action on unpaid cards uses its own `accessibilityRole="button"` and `accessibilityLabel="Collect payment for ${item.invoiceNumber}"` with `e.stopPropagation()` so it never accidentally double-triggers card navigation.
- `InvoiceDetailScreen` and `InvoiceScreen` preserve every existing heading, summary label (`Subtotal`, `GST (10%)`, `Total`, `incl. GST`), and `accessibilityHint`.

### 3.2. Keyboard & Navigation
- `InvoiceScreen` preserves `KeyboardAvoidingView` + `keyboardShouldPersistTaps="handled"` + pinned `ScreenFooter`.
- `InvoiceListScreen` preserves `useTabScrollToTop`, `keyboardDismissMode="on-drag"`, and expandable `SearchField`.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** All `surface` cards (`colors.surface` + `colors.hairline`), `fill` Bento summaries (`colors.fill`), `dangerText`/`dangerDot` overdue cues, and `ctaTint`/`ctaTintText` `Collect` pills pass WCAG AA in Light & Dark modes.
- **Touch targets:** Invoice cards (`>= 104pt` tall), `Collect` pill (`minHeight: 36` + `hitSlop: 8` → `>= 44pt`), search toggle (`44x44pt`), and quantity stepper buttons (`44x44pt`) all meet WCAG AA motor guidelines.
- **Large font scaling:** When `fontScale > 1.25`, Tier 2 stacks the AUD amount cleanly below the customer/job title so amounts never truncate or collide.

---

## 4. Verification Plan
- [x] `tradie-mate-app`: `npm run type-check`
- [x] `tradie-mate-app`: `npm run lint` (`0 errors`)
- [x] `tradie-mate-app`: `npm test -- --runInBand` (all 46 existing suites pass — including `invoiceAndCustomerUpgrade`, `moneyResync`, `slice6Polish`, `designParity`, `headerOptimization`, `invoiceMarkPaid`, `migratedScreens` — plus new assertions verifying 3-tier Invoice Cards, `jobTitle` display, and 1-tap `Collect` shortcut in Light & Dark modes).

### Verification results · 2026-12-21
- `tradie-mate-app`: `npm run type-check` PASS
- `tradie-mate-app`: `npm run lint` PASS (`0 errors`, `18 warnings` — zero warnings in `src/screens/`)
- `tradie-mate-app`: `npm test -- --runInBand` PASS (`46/46` suites, `395/395` tests)

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("duyệt") for Invoice screens Design System v2.2 redesign.
