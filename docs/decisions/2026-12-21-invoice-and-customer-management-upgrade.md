# ADR-0063: Upgrade Invoice and Customer Management — rich context, lifecycle actions, customer quick actions, and cross-linking

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] **Enrich Invoice APIs with customer/job context, line items, and Send/Void lifecycle** — Left-join `customers` and `jobs` in `GET /invoices` (additive `customerName`, `customerPhone`, `jobTitle`), add org-scoped `GET /invoices/:id` (returning `items`, `customer`, `job`), `PATCH /invoices/:id/send` (`DRAFT` → `SENT` with default 7-day `dueAt`), and `PATCH /invoices/:id/void` (refusing `PAID` invoices).
- [x] **Upgrade Invoice List, Detail, and Builder screens** — Show customer name & job title on `InvoiceListScreen` with search and overdue callout; show line items, customer quick contact (Call/SMS/Share), linked Job shortcut, Send/Remind/Void actions, and descriptive payment method `ActionSheet` on `InvoiceDetailScreen`; add `KeyboardAvoidingView`, inline item validation, empty guidance, and running total CTA on `InvoiceScreen`.
- [x] **Enrich `GET /customers/:id` with customer invoices & outstanding balance** — Return recent org-scoped `invoices` and `outstandingCents` alongside `jobs` with zero schema changes.
- [x] **Upgrade Customer Detail & List into an actionable CRM workspace** — Replace raw `"Loading customer…"` text with skeletons, add quick **Call / Message / Navigate / New job** action bar (pre-filling `NewJobScreen` via route params), make Job History & Invoice History rows tappable with unified status dots, add client-side phone/email validation and pinned footer in `CustomerForm`, and declutter `CustomersScreen` rows with lifetime spend, `"Clear filters"`, and scroll-aware `NavHeader`.

## Serious impacts
- [x] **Voiding an already-paid or Stripe-settled invoice** — Voiding a paid invoice would corrupt ledger integrity (ADR-0040). Mitigation: `PATCH /invoices/:id/void` strictly rejects `PAID` (and already `VOID`) invoices with `409 INVOICE_CANNOT_VOID`, never deletes records, and requires an explicit destructive confirmation dialog on mobile.
- [x] **Cross-tenant data leakage in joined queries (`invoices` ↔ `customers` / `jobs`)** — New joins and `GET /invoices/:id` / `GET /customers/:id` invoice queries must remain strictly tenant-isolated. Mitigation: filter every primary and joined query by `orgId` from `requireTenant(request)` and cover cross-org `404` isolation in API tests.

## Metadata
- **Date created:** 2026-12-21
- **Scope of impact:** `tradie-mate-api`, `tradie-mate-app`
- **Related spec:** [Product guide](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Native UI](../specs/2026-12-02-ui-native-package.md), [Design rules](../design/design-rules.json)
- **Prior decisions:** [ADR-0015 Scope freeze](./2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0040 Payment integrity & tenant isolation](./2026-12-04-phase-1-payment-integrity-and-tenant-isolation.md), [ADR-0054 Private R2 & invoice PDF](./2026-12-11-r2-private-media-and-short-lived-invoice-pdf.md), [ADR-0058 Mobile data states](./2026-12-19-mobile-data-states-and-sign-in-accessibility.md), [ADR-0060 Mobile UX overhaul](./2026-12-21-mobile-ux-skeleton-copy-and-account-ia.md)

---

## 1. Context & Problem to Solve

An end-to-end audit of both `tradie-mate-api` and `tradie-mate-app` for **Invoices** and **Customers** (core launch priorities under ADR-0015 B8) identified major functional and UX gaps:

### Invoice Management gaps
1. **No customer or job identity on invoices:** `GET /invoices` only selects columns from `invoices`, so `InvoiceListScreen` shows bare numbers (`INV-0042`) without who owes the money or what job it was for.
2. **Missing invoice detail read & lifecycle actions:** There is no `GET /invoices/:id` endpoint returning `invoiceItems`, customer details, or job title; `InvoiceDetailScreen` cannot show line items, link back to the job, issue a `DRAFT` invoice (`DRAFT` → `SENT`), share a payment reminder, or void an erroneous unpaid invoice. Refreshing refetches the entire `/invoices` list.
3. **No invoice search or overdue callout:** Unlike Jobs and Customers, `InvoiceListScreen` has no search bar and no clear overdue summary cue.
4. **Invoice builder (`InvoiceScreen`) rough edges:** No `KeyboardAvoidingView`, silent rejection of invalid custom items (no inline error messages), no empty-list guidance, and a pre-existing `no-shadow` lint warning.

### Customer Management gaps
1. **Passive `CustomerDetailScreen`:** Still renders plain text `"Loading customer…"` instead of a skeleton; phone, email, and address are static non-interactive rows with no quick **Call / Message / Navigate / New job** actions; job history rows are not tappable and print raw underscored status strings (`"in progress"`).
2. **Missing invoice/balance view per customer:** `GET /customers/:id` returns only `jobs`, not `invoices` or `outstandingCents`, so tradies cannot see unpaid invoices when looking up a client.
3. **Disconnected job creation:** Creating a job from a customer requires re-typing their name, phone, and address because `NewJobScreen` does not accept optional pre-fill params.
4. **`CustomersScreen` list clutter:** Rows duplicate `value` and `trailing` props, hide `totalSpentCents` even though the API returns it, lack a `"Clear filters"` action on empty filtered searches, and use a bespoke header `"Add"` button instead of `NavHeader actionLabel="Add"`.

### Constraints
- Zero new workspaces, shared packages, external services, route groups, or database tables (ADR-0015 B1–B3).
- Preserve all ADR-0040 ledger immutability and tenant-isolation guarantees and ADR-0058 honest data-state rules.
- Full Light & Dark WCAG AA contrast parity using existing `@tradiemate/ui-native` tokens (`design-rules.json` v2.2).

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Additive API enrichments + full mobile Invoice & Customer UX upgrade

#### 2.1. Backend API (`tradie-mate-api`)
- **`GET /api/v1/invoices`:** Left-join `customers` (scoped by `orgId`) and `jobs` (scoped by `orgId`) to include optional `customerName`, `customerPhone`, and `jobTitle` alongside existing fields (100% backwards-compatible).
- **`GET /api/v1/invoices/:id`:** New org-scoped single-invoice read returning the invoice plus `items` (`invoiceItems` ordered by `sortOrder`), `customer` (`id`, `name`, `phone`, `email`), and `job` (`id`, `title`, `status`).
- **`PATCH /api/v1/invoices/:id/send`:** Transitions a `DRAFT` invoice to `SENT`, stamps `sentAt = now`, sets `dueAt` to `now + 7 days` when unset, and returns the updated status/timestamps. (Idempotent if already `SENT`; rejects `PAID`/`VOID` with `409`.)
- **`PATCH /api/v1/invoices/:id/void`:** Transitions `DRAFT` / `SENT` / `OVERDUE` to `VOID` (strictly rejecting `PAID` with `409 INVOICE_CANNOT_VOID` and idempotent if already `VOID`).
- **`GET /api/v1/customers/:id`:** Add org-scoped `invoices` (recent invoices for that customer, ordered newest first) and computed `outstandingCents` (`SENT` + `OVERDUE` total) alongside existing `jobs`.

#### 2.2. Mobile Invoice Screens (`tradie-mate-app`)
- **`InvoiceListScreen`:**
  - Add toggleable `SearchField` in `LargeTitle` right slot (matching `JobListScreen`, searching by invoice number, customer name, or job title) and `"Clear filters"` on empty filtered states.
  - Display `customerName` (falling back to `jobTitle`, then `invoiceNumber`) as the primary bold title, with `INV-0042 · Due 21 Dec` as subtitle.
  - Show a compact overdue warning `Banner` above the list when overdue invoices exist in the Unpaid tab, and clear tab counts in labels (`Unpaid (3)` when loaded).
- **`InvoiceDetailScreen`:**
  - Load rich detail via `GET /invoices/:id` (showing `SkeletonList` for line items while loading, keeping instant header/hero display from `route.params.invoice`).
  - Render **Customer & Job card** (customer name + quick **Call** / **SMS** / **View customer**, plus tappable **View job** row when `jobId` is linked).
  - Render **Line items card** (`description`, `qty × unitPrice`, `lineTotal`) above the Subtotal / GST / Total breakdown.
  - Add **Send invoice** action for `DRAFT` invoices (calls `PATCH /invoices/:id/send` + optional native `Share` summary), **Send reminder / Share** for `SENT`/`OVERDUE`, and **Void invoice** inside an overflow/more `ActionSheet` (guarded by confirmation dialog, disabled for `PAID`/`VOID` and offline).
  - Upgrade `"How was it paid?"` `ActionSheet` with icons & clear descriptions (`Cash`, `Bank transfer`) and add `divider="onScroll"` on `NavHeader`.
- **`InvoiceScreen` (Builder):**
  - Wrap form in `KeyboardAvoidingView`, add empty-state guidance card when `items.length === 0`, add inline error validation for custom Description & Price (`> 0`), show running total on primary CTA (`"Create invoice · $339.90"` when `> 0`), and fix the `no-shadow` lint warning.

#### 2.3. Mobile Customer Screens & Job Pre-fill (`tradie-mate-app`)
- **`CustomersScreen`:**
  - Use `NavHeader` with `actionLabel="Add"`, `divider="onScroll"`, and `useScrollHeader()`.
  - Declutter rows: show `Avatar` (`44`, `strong`), `name`, subtitle combining `suburb`, job count, and formatted lifetime spend (`totalSpentCents > 0`), plus clean status (`On the app` dot or compact `Invite` button without duplicate `"Not invited"` text + button).
  - Add `"Clear filters"` CTA on empty filtered states.
- **`CustomerDetailScreen`:**
  - Replace `<EmptyState title="Loading customer…" />` with `SkeletonCard` + `SkeletonList`.
  - Add **Quick Action Bar** right under the customer hero (`Call`, `Message`, `Navigate` when address present, and primary `New job` button navigating to `Jobs → NewJob` with pre-filled `customer` details).
  - Frame contact & notes inside a clean `Card tone="fill"` (with tappable phone/email/address rows).
  - Add **Summary strip** (`Total paid`, `Outstanding` highlighted when `> 0`, `Jobs`).
  - Make **Job history** rows tappable (navigating to `Jobs → JobDetail`) with unified `jobStatusDisplay()` status dots + chevrons.
  - Add **Invoices** section showing customer's invoices (tappable to open `Invoices → InvoiceDetail`, with `invoiceStatusDisplay()` status).
  - Improve `CustomerForm`: inline validation for phone/email, pinned `ScreenFooter` with Save/Cancel.
- **`NewJobScreen` + `navigation/types.ts`:**
  - Accept optional `NewJob: { customer?: { id?: string; name?: string; phone?: string; address?: string } } | undefined` route params to pre-fill customer name, phone, and address when launched from `CustomerDetailScreen`.

- **Advantages:** Turns Invoices and Customers from disconnected read-only screens into a cohesive, practical field CRM & billing workflow with zero schema migrations or external dependencies.
- **Disadvantages / Trade-offs:** Touches both `tradie-mate-api` and `tradie-mate-app`, requiring coordinated API + mobile test coverage.

### Option B (Alternative considered): Mobile-only UI polish without API additions
- **Reason for not choosing it:** Without `GET /invoices` joins, `GET /invoices/:id` line items, `send`/`void` endpoints, and `GET /customers/:id` invoices, the app would still show anonymous `INV-0042` rows, hide line items on invoice detail, leave drafts un-sendable, and hide unpaid balances on customers.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Invoice list rows speak customer/job name, invoice number, amount, status, and dates together in one coherent `accessibilityLabel`.
- Customer quick actions (`Call`, `Message`, `Navigate`, `New job`) are distinct `accessibilityRole="button"` controls with contextual labels (e.g. `"Call Sarah Kelly"`, `"Create new job for Sarah Kelly"`), and disabled states are announced when phone/address is missing.
- Loading regions (`CustomerDetailScreen`, `InvoiceDetailScreen` line items) use single-region `Skeleton` presets with `accessibilityState={{ busy: true }}`.
- Error messages on `InvoiceScreen` and `CustomerForm` use `accessibilityRole="alert"` / `accessibilityLiveRegion="polite"` and are paired with visible text (never colour alone).

### 3.2. Keyboard & Navigation
- Cross-tab links (`CustomerDetail → JobDetail`, `CustomerDetail → NewJob`, `CustomerDetail → InvoiceDetail`, `InvoiceDetail → JobDetail`, `InvoiceDetail → CustomerDetail`) preserve stack back navigation cleanly.
- `InvoiceScreen` and `CustomerForm` wrap inputs in `KeyboardAvoidingView` with `keyboardShouldPersistTaps="handled"` so Save/Add buttons remain reachable above the keyboard.
- All `ActionSheet` modals use fade backdrops, `accessibilityViewIsModal`, Android back support, and explicit `Cancel`.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG AA):** All cards, overdue banners (`dangerTint`/`dangerText` 6.21:1), outstanding highlights, and status dots + text meet WCAG AA in Light and Dark themes.
- **Touch targets:** All quick-action buttons, search/clear buttons, list rows (`minHeight: 60–72`), and `NavHeader` actions meet ≥44 pt iOS / ≥48 dp Android minimums.
- **Reduced motion:** Skeletons, `ActionSheet`, and scroll headers honour `useReducedMotion()`.

---

## 4. Verification Plan
- [x] `tradie-mate-api`: `npm run type-check`, `npm test` (including new unit tests for `GET /invoices` joined fields, `GET /invoices/:id`, `PATCH /invoices/:id/send`, `PATCH /invoices/:id/void` guarding `PAID`, cross-org `404` isolation, and `GET /customers/:id` returning `invoices` + `outstandingCents`).
- [x] `tradie-mate-app`: `npm run type-check`, `npm run lint` (0 errors), `npm test -- --runInBand` (updating & adding tests for `InvoiceListScreen` search/customer names/overdue banner, `InvoiceDetailScreen` line items/send/void/job link, `InvoiceScreen` validation, `CustomersScreen` spend & clear filters, `CustomerDetailScreen` skeleton/quick actions/tappable job & invoice history/pre-filled `NewJob`).
- [ ] Manual/simulator walkthrough in Light & Dark mode across Invoice & Customer flows (requires local iOS/Android simulator).

### Verification results · 2026-12-21
- `tradie-mate-api`:
  - `npm run type-check` — PASS
  - `npm test` — PASS (`45 passed | 13 skipped (58)`, `257 passed | 61 skipped (318)`, including 5 new tests in `tests/unit/invoices-and-customers.routes.test.ts`).
- `tradie-mate-app`:
  - `npm run type-check` — PASS
  - `npm run lint` — PASS (`0 errors`, 21 pre-existing warnings; removed 1 pre-existing `no-shadow` warning in `InvoiceScreen.tsx`)
  - `npm test -- --runInBand` — PASS (`39/39` suites, `367/367` tests, including 6 new tests in `__tests__/screens/invoiceAndCustomerUpgrade.test.tsx`).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Project owner (explicit approval in chat)
- **Date approved:** `2026-12-21`
- **Notes / Attached conditions:** Option A approved ("duyệt luôn nhé") for Invoice and Customer Management API + Mobile upgrade.
