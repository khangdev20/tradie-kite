# Business Panel — Legal & Australian Government Compliance Design Spec

**Date:** 2027-01-01  
**Status:** DRAFT — Reference Design Spec (pending Australian legal counsel review prior to production launch)  
**Scope:** Mandatory legal, statutory, regulatory, and accessibility UI/UX requirements for **all** Business Panel screens (`tradie-kite-business/panel`), public customer links (`/request/[key]`, quote acceptance, payment/receipt, compliance profile, SMS opt-out), and PDF outputs.  
**Related ADRs:** `ADR-0008`, `ADR-0015`, `ADR-0054`, `ADR-0096`, `ADR-0097`, `ADR-0119`, `ADR-0122`, `ADR-0162`, `ADR-0167`, `ADR-0171`, `ADR-0172`, `ADR-0173`, `ADR-0174`, `ADR-0175`, `ADR-0176`, `ADR-0178`, `ADR-0179`, `ADR-0180`.

> **Design rule for Google Stitch & engineers:** Every screen listed in the matrix below has **non-negotiable legal/government UI elements** (notices, disclaimers, labels, disabled states, masking, consent checkboxes, and accessibility minimums). Visual redesigns may refine typography, spacing, layout, and colour tokens, but **MUST NEVER remove, hide, weaken, pre-check, or obscure** any mandatory element specified in this document.

---

## 1. Governing Australian Legal & Regulatory Frameworks

| Code | Authority / Statute | Applies To | Primary Repo ADRs |
|---|---|---|---|
| **GOV-ATO** | **ATO** — *A New Tax System (Goods and Services Tax) Act 1999 (Cth) s 29-70* (Tax Invoices, GST 10%, BAS, 5-year tax record retention) | Payments, Invoice Draft/Detail, Invoice PDF, Public Pay Page, Expenses, Reports, Insights, Monday Digest | `ADR-0119`, `ADR-0162`, `ADR-0171`, `ADR-0174` |
| **GOV-OAIC** | **OAIC** — *Privacy Act 1988 (Cth)* & Australian Privacy Principles (**APP 5** Collection Notice, **APP 8** Cross-Border Disclosure, **APP 11** Security) | Public `/request/[key]`, Photo/Receipt Uploads, Public Customer Links, CSV Export, Multi-org Busy Times, Calendar Sync | `ADR-0054`, `ADR-0096`, `ADR-0167`, `ADR-0172`, `ADR-0173`, `ADR-0175`, `ADR-0176` |
| **GOV-ACMA** | **ACMA** — *Spam Act 2003 (Cth)* & Telemarketing Standards (Consent, Sender Identification, Unsubscribe within 5 business days / 30-day validity) | Enquiries Missed-Call SMS, Quote Nudge, Repeat Work Batch SMS, Post-Payment Review SMS, Settings SMS & Automations, Public Opt-Out Page | `ADR-0173`, `ADR-0180` |
| **GOV-CORP** | **ASIC / ACCC** — *Corporations Act 2001 (Cth) s 156* (Unregistered `Pty Ltd`) & *Australian Consumer Law (ACL)* (No misleading claims) | Global Footer, Emails, Digest, Insights, Compliance Profile, Payments/Deposits | `ADR-0172`, `ADR-0173`, `ADR-0174` |
| **GOV-LIC** | **State Trade Licensing & WHS** (QBCC, NSW Fair Trading, VBA, White Card, Public Liability Insurance) | Schedule Dispatch, Team Directory, Public Verified Compliance Profile & A4 PDF | `ADR-0173`, `ADR-0175` |
| **GOV-DDA** | **DDA 1992 / WCAG 2.1 AA** & **OWASP MFA** (Accessibility, Contrast, Touch Targets, Mandatory 2FA & Step-up Re-auth, Immutable Audit Log) | Every Business Panel screen, Modals, 2FA Gate, Settings Security & Activity Log | `ADR-0176`, `ADR-0178`, `ADR-0179` |

---

## 2. Screen-by-Screen Legal & Government Compliance Matrix

| Screen / Route | Frameworks | Mandatory Visible UI Elements | Strictly Prohibited in Any Redesign |
|---|---|---|---|
| **Global Shell, Footer & Emails** (`/dashboard/*`, Digest, Public pages) | `GOV-CORP`, `GOV-DDA` | `© TradieKite · tradiekite.com.au`; links to `Terms & Conditions`, `Privacy Policy`, `Community Standards` on public pages; `Skip to main content` link; `≥ 4.5:1` text contrast & `≥ 44×44px` hit areas | **NEVER** display `Pty Ltd` before ASIC company registration; **NEVER** use low-contrast grey text like `#9CA3AF` on white (`2.54:1` fails AA); **NEVER** show Website Add-on upsells while deferred |
| **Public Request Form** (`/request/[key]`) | `GOV-OAIC`, `GOV-CORP`, `GOV-DDA` | **APP 5 Privacy Collection Notice** displayed *above* the form fields (what is collected, purpose, business recipient name); `Privacy Policy` & `Terms & Conditions` links opening in a **new tab** (`target="_blank"`) without clearing form inputs; **unchecked-by-default** explicit consent checkbox (`min-h-11`); phone limit `<= 20 chars`; text-only submission fallback if photo uploads unavailable | **NEVER** pre-tick the privacy checkbox; **NEVER** open legal links in the same tab (causes form data loss); **NEVER** allow reading existing enquiries or org IDs from the public link |
| **Enquiries & Missed Calls** (`/dashboard/enquiries`, `MissedCalls`, `IntakeLinkDialog`) | `GOV-OAIC`, `GOV-ACMA` | Clear banner in Missed Calls: `"Automatic SMS replies are off. No texts are sent when you open a message."`; **Duplicate Phone Conflict modal (`F01`)** requiring explicit choice between existing customer vs new customer; **Share Request Link** modal with `Rotate link` & `Disable link` confirmations; site photo preview via short-lived authenticated URLs | **NEVER** auto-merge different names on the same phone without confirmation; **NEVER** expose raw R2 storage keys; **NEVER** treat a missed call as marketing consent |
| **Quotes, Price Book & Deposits** (`/dashboard/quotes`, Quote Composer, Customer Accept Quote) | `GOV-ATO`, `GOV-ACMA`, `GOV-CORP` | Currency `AUD` and explicit `Incl. GST` / `Ex GST` labels; interactive option selection (**Good / Better / Best**) dynamically recalculates `totalCents`, `gstCents`, and `depositCents`; Deposit notice: `"Direct to [Business Name] via Stripe · 0% platform fee"`; **Selective Nudge confirmation** listing exact Quote #, job title, amount, SMS text, segment count, and uncheckable recipients; **"Fast replies win"** hidden/flagged when `< 5` samples | **NEVER** show `"Opened X times"` view counts to the customer; **NEVER** send blind batch nudges without per-quote selection and preview; **NEVER** allow online deposit quotes if Stripe Connect is not active |
| **Schedule Dispatch** (`/dashboard/schedule`) | `GOV-LIC`, `GOV-OAIC`, `GOV-ACMA`, `GOV-DDA` | Business timezone label (`Australia/Brisbane · GMT+10`); **Waiting to schedule** queue separated from timed jobs (never auto-assigning `09:00`); **Expired/missing licence block** shown with **icon + explicit text (`Licence expired`) + hatched column + disabled assign button**; **Multi-org busy slot** shows ONLY `"Busy · Another organisation"`; **Reschedule confirmation modal** asks before sending SMS with live preview; full **keyboard Assign fallback** | **NEVER** rely on red/amber colour alone for licence blocks; **NEVER** allow assigning blocked crew via drag OR keyboard; **NEVER** leak another organisation's name, address, customer, or job title in busy blocks; **NEVER** auto-SMS customers silently on drag-and-drop |
| **Payments, Invoices & Tax Invoice PDF** (`/dashboard/payments`, Invoice Draft/Detail, `/public/invoice`, PDF) | `GOV-ATO`, `GOV-OAIC`, `GOV-CORP`, `GOV-DDA` | Title **`TAX INVOICE`** (when GST registered) vs **`INVOICE`** (when not); 8 mandatory ATO items on PDF (`TAX INVOICE`, seller name, seller ABN, issue date, `Bill to: <buyerName>`, itemized Description + Qty + **Unit price** + Amount, GST 10% total, **`Total price includes GST`** or per-line `(GST)`/`(GST-free)`); **inline block on Invoice Draft when `gstRegistered && total >= $1,000` and customer is missing (`INVOICE_BUYER_REQUIRED`)**; public pay page (`>= $1,000`) shows note *"Invoices of $1,000 or more require buyer details for GST records. Ask your tradie for the PDF tax invoice."* and *"Paid directly to [Business Name], not TradieKite."*; **Refund requires Owner 2FA step-up re-authentication**; **Stripe Payouts** clearly labelled *"Not counted as revenue a second time"* | **NEVER** expose `buyerName` or customer PII on unauthenticated `/public/invoice` links; **NEVER** omit `AUD` or `Incl. GST`; **NEVER** allow Manager role to see total revenue, Stripe Payouts, or BAS; **NEVER** auto-guess or mutate issued Tax Invoice snapshots (`abn_at_issue`, `issuer_name_at_issue`, `buyer_name_at_issue`) |
| **Expenses & Receipts** (`/dashboard/expenses`) | `GOV-ATO`, `GOV-OAIC` | Clear status separation: **`Draft` / `Pending Approval` / `Returned` / `Posted`** with notice *"Only approved & posted expenses count toward BAS GST credits and Xero"*; **Receipt Photo Privacy Notice (`ADR-0167`)**: warn users to keep card numbers/signatures out of photos and state clearly that **no automatic AI/OCR scanning is sent to third parties** | **NEVER** include Draft or Returned expenses in BAS or Xero totals; **NEVER** claim or trigger third-party AI OCR scanning without explicit future ADR approval & per-image consent |
| **Reports, Insights & Monday Digest** (`/dashboard/reports`, `/dashboard/insights/*`, `/dashboard/digest`) | `GOV-ATO`, `GOV-CORP`, `GOV-OAIC`, `GOV-ACMA` | Explicit period dates, `AUD`, `Ex GST` (Revenue) vs `Incl. GST` (Sales in BAS); **BAS Estimate Card** MUST display **"Guide only, not tax advice. Monthly lodgers not covered."** + data cutoff timestamp; **Insights Profitability** MUST display `"Incomplete cost/time data"` badge when costs/hours are missing; **Exports (CSV/PDF)** Owner-only with 10-min expiring private links, masked bank details, and CSV formula sanitization; **Monday Digest** includes 1-tap unsubscribe footer | **NEVER** present BAS as a lodged ATO return or tax advice; **NEVER** display `0` or `$0` for missing/errored data; **NEVER** expose raw R2 paths, tokens, or full bank account numbers in exports; **NEVER** let Managers query Reports or Profitability |
| **Reviews & Repeat Work** (`/dashboard/reviews`, `/dashboard/insights/repeat`) | `GOV-ACMA`, `GOV-CORP` | Public reply preview + confirm dialog warning *"Your reply will appear publicly"*; **Repeat Work batch SMS** MUST display message preview, SMS segment count, recipient count, individual checkboxes, and visibly disabled rows for org-wide **`STOP` opt-outs**; auto-ask Google Review defaults **OFF** with 90-day per-customer cap | **NEVER** allow sending batch SMS without preview + confirmation; **NEVER** allow re-enabling a `STOP`-opted-out number via CSV import or batch select |
| **Team Directory & Compliance Profile** (`/dashboard/team`, Public `/compliance/[token]`, A4 PDF) | `GOV-LIC`, `GOV-OAIC`, `GOV-CORP`, `GOV-DDA` | **On-site 6-char Join Code** clearly marked *"Requests require Owner approval · Expires in 24h · Never used for sign-in"*; **Remove Member safety dialog** lists open/in-progress jobs returning to Unassigned / Waiting / Urgent handover and prevents removing the last Owner; **Public Compliance Profile** shows ONLY `VERIFIED` & unexpired documents, masks sensitive personal IDs, shows date checked + disclaimer *"Supplied by business · Checked on date shown · Not a recommendation"*, and offers instant **Revoke link** | **NEVER** display expired or unverified licences on Public Compliance Profile; **NEVER** expose raw R2 licence document files to external viewers; **NEVER** allow a 6-char join code to grant immediate access without Owner approval |
| **Settings: 2FA, Activity Log & SMS STOP** (`/dashboard/settings`, `PanelSessionGate`) | `GOV-DDA`, `GOV-OAIC`, `GOV-ACMA` | **Mandatory 2FA (TOTP)** for Owner & Manager with **manual text key fallback** beside QR (never QR-only), one-time recovery codes, and own-session management (`Sign out everywhere`); **Step-up re-auth** prompt for refunds, role changes, exports, and payout bank changes; **Immutable 12-month Activity Log** (Owner-only, read-only, sensitive payloads masked); **SMS & Automations tab** shows **Missed-call text-back OFF by default**, local quiet-hours **`08:00–19:00`**, frequency caps (`1/24h`, `2 nudges`, `1/90d`), and ACMA `STOP` compliance | **NEVER** show real TOTP secrets, recovery codes, or QR codes in QA screenshots or logs; **NEVER** allow Owners to browse or terminate another member's private personal sessions across other orgs; **NEVER** provide edit/delete buttons on Activity Log rows; **NEVER** enable automated SMS by default |
| **Integrations: Xero & 2-Way Calendar** (`/dashboard/integrations`) | `GOV-OAIC`, `GOV-ATO` | **2-Way Calendar Privacy Notice** explicitly stating: *"Exports ONLY confirmed job time window & suburb to a dedicated TradieKite calendar. Customer names, phones, addresses, notes, and prices are never exported. External edits require confirmation inside TradieKite."*; **Apple Calendar** managed on iOS via EventKit (never asks for iCloud password); **Xero** shows real last sync timestamp, failed items retry queue, and disconnect impact confirm | **NEVER** ask for iCloud/Apple passwords; **NEVER** auto-cancel a job or auto-SMS a customer when an external calendar event is moved or deleted; **NEVER** show fake "Connected" toggles for unimplemented QuickBooks/MYOB/Reckon |
| **Public One-Tap SMS Opt-Out (`STOP`) Page** (`/opt-out/[token]`) | `GOV-ACMA`, `GOV-OAIC`, `GOV-DDA` | Accessible **without login**, valid **≥ 30 days**, uses opaque token (**no phone number in URL**), single clear confirmation button (`48px` height), immediate `role="status"` confirmation that org-wide automated texts are permanently stopped | **NEVER** put the recipient's phone number in the URL query/path; **NEVER** require signing in or multi-step dark patterns to opt out |

---

## 3. Mandatory Exact Copy & Disclaimer Library (Australian English `en-AU`)

Designers (including Google Stitch prompts) and engineers should reuse these vetted phrases verbatim rather than inventing weaker paraphrases:

| Context | Required Copy (`en-AU`) |
|---|---|
| **Copyright / Entity (`GOV-CORP`)** | `© TradieKite · tradiekite.com.au` *(No `Pty Ltd` until ASIC registration)* |
| **APP 5 Collection Notice (`GOV-OAIC`)** | `Your contact details, location, job description and any photos you choose to share are collected on behalf of {Business Name} so they can respond with a quote or booking. Opening our policies in a new tab keeps everything you type here.` |
| **Receipt / Document Upload Privacy (`GOV-OAIC`)** | `Keep unnecessary personal details, card numbers, or signatures out of uploaded photos. Files are stored securely for manual review and are not sent for automatic AI scanning.` |
| **ATO Tax Invoice ≥ A$1,000 Web Note (`GOV-ATO`)** | `Invoices of $1,000 or more require buyer details for GST records. Ask your tradie for the PDF tax invoice.` |
| **ATO Tax Invoice GST Statement (`GOV-ATO`)** | `Total price includes GST` *(only when all lines are taxable; otherwise label each line `(GST)` or `(GST-free)`)* |
| **Direct Payment Disclaimer (`GOV-CORP`)** | `Paid directly to {Business Name} (0% platform fee), not TradieKite.` |
| **BAS Guide Disclaimer (`GOV-ATO`)** | `Based on paid invoices and posted expenses in AUD for the current quarter. Guide only, not tax advice. Monthly lodgers are not covered.` |
| **Incomplete Insights Warning (`GOV-CORP`)** | `Incomplete cost/time data — jobs missing receipts or app timers are separated from margin totals.` |
| **ACMA Quiet Hours & Opt-Out (`GOV-ACMA`)** | `Automated texts only send between 08:00 and 19:00 local business time. Org-wide STOP opt-outs are honoured permanently and override CSV imports.` |
| **One-Way Alphanumeric SMS Footer (`GOV-ACMA`)** | `Replies not supported. Opt out any time: {30-day no-login link}` |
| **Compliance Profile Disclaimer (`GOV-LIC`, `GOV-CORP`)** | `Supplied by {Business Name} and checked on the date shown. Expired documents are hidden automatically. This is not a recommendation.` |
| **2-Way Calendar Privacy Scope (`GOV-OAIC`)** | `Only confirmed time windows and suburb are synced to a dedicated TradieKite calendar. Customer details and prices are never exported. External changes require your confirmation in TradieKite.` |

---

## 4. Non-Negotiable Accessibility & Visual Guardrails (`GOV-DDA` / WCAG 2.1 AA)

Every Google Stitch mockup and every implemented component MUST satisfy:

1. **Contrast Ratios (WCAG 2.1 AA):**
   - Normal body text (`< 18pt` / `< 14pt bold`): **≥ 4.5:1** (`#1A1A1A` on `#FFFFFF`/`#FAFAF8` = `16.5:1`; `#5A5955` on `#FFFFFF` = `6.7:1`).
   - Large text, icons, input borders, and focus rings: **≥ 3.0:1**.
   - **Prohibited token:** `#9CA3AF` on `#FFFFFF` (`2.54:1`) — must be darkened to `#5A5955` or `#605E58` (`≥ 5.8:1`).
2. **Never Colour-Alone Status Encoding:**
   - Every warning, error, overdue balance, licence expiry/block, and opt-out state MUST combine **icon + explicit text label** (never just a red dot or red border).
3. **Touch Targets & Reflow:**
   - Minimum **`44×44px`** interactive hit area on desktop & mobile web; **`48×48px`** minimum on primary mobile actions and public customer forms (`/request/[key]`, Accept Quote, Pay Invoice, Opt-Out).
   - **0px horizontal overflow** from `320px` to `1440px` and at **200% browser text zoom** (wide financial tables scroll horizontally inside an accessible named scroll region, never overflowing the document).
4. **Keyboard & Screen Reader Parity:**
   - Every drag-and-drop workflow (Schedule) MUST have a first-class keyboard alternative (`Day` select + crew buttons).
   - Every QR setup flow (2FA TOTP) MUST have a copyable plain-text secret fallback.
   - Every chart (Weekly Revenue, Cash Flow) MUST expose an accessible tabular fallback (`<details>` table or `<ol>`).
   - Every destructive or customer-visible action (Send SMS, Assign job, Refund, Remove member, Revoke link, Post public reply) MUST pass through a focus-trapped confirmation dialog naming the exact impact, returning focus cleanly on close.
5. **Reduced Motion:**
   - All transitions, skeleton shimmers, and chart animations MUST honour `@media (prefers-reduced-motion: reduce)`.

---

## 5. Stitch Prompt Compliance Block (Paste into Legal-Sensitive Screens)

When generating or editing any screen in Google Stitch that touches **Tax/Money, Privacy/Forms, SMS/Automations, Licences/Compliance, or Security/2FA**, append this guardrail block verbatim to the Stitch prompt:

```markdown
**MANDATORY AUSTRALIAN LEGAL & GOV COMPLIANCE RULES (DO NOT OMIT):**
- Brand Entity: Use "© TradieKite · tradiekite.com.au" only — NEVER include "Pty Ltd".
- Currency & Tax (ATO): Label all money as "AUD" with explicit "Incl. GST" or "Ex GST". Tax Invoices >= $1,000 require buyer identity ("Bill to") on PDF; BAS cards MUST display "Guide only, not tax advice".
- Privacy (OAIC APP 5): Public forms MUST show the Privacy Collection Notice above input fields, open Privacy/Terms links in a new tab without losing input, and keep consent checkboxes unchecked by default. Never expose customer PII on public payment/compliance links or leak other org details in busy slots.
- SMS (ACMA Spam Act 2003): Automated SMS toggles default OFF, state 08:00–19:00 local quiet hours and frequency caps, require recipient preview before batch sends, honour permanent org-wide STOP opt-outs, and include a no-login 30-day opt-out link on one-way Sender IDs.
- Trade Licences: Expired/missing licences MUST be visibly blocked using icon + text ("Licence expired") + disabled action, never colour alone.
- Accessibility (WCAG 2.1 AA): All text >= 4.5:1 contrast (no pale #9CA3AF text on white), min 44px touch targets (48px on public mobile forms), keyboard fallback for drag-and-drop, and tabular fallback for charts.
```

---

## 6. Verification Checklist Before Coding Any Redesigned Screen

- [ ] Every applicable row in Section 2's matrix is visually present in the approved Stitch screen.
- [ ] No prohibited anti-pattern from Section 2 (column 4) appears anywhere in the mockup.
- [ ] Exact `en-AU` copy from Section 3 is preserved (no weakened legal disclaimers).
- [ ] Contrast checked (`>= 4.5:1` normal text, `>= 3:1` controls/borders) and `44px`/`48px` target sizes verified.
- [ ] Role boundaries verified (`Owner` vs `Manager` vs `Public` unauthenticated) with zero cross-tenant or financial leakage.
- [ ] Stage 2 ADR opened & approved in `docs/decisions/` before modifying any source code in `tradie-kite-business/panel`.
