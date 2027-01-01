---
name: "TradieKite Field-Clarity"
description: "Warm sunlit, high-contrast light-mode design system for TradieKite Business Panel, synthesized from Stitch project 16908565270069993817."
stitchProjectId: "16908565270069993817"
stitchDesignSystemAsset: "assets/canvas_node_node_8992197246709396990"
---

# TradieKite Field-Clarity — Business Panel Design System

Canonical design system for the standalone **TradieKite Business Panel** (`tradie-kite-business/panel`), synthesized from Stitch project `TradieKite Business Panel Redesign` (`projects/16908565270069993817`).

## 1. Visual Direction & Principles

- **Airy SaaS pure-white canvas + warm stone sidebar (ADR-0183):** Main workspace canvas is Pure White (`#FFFFFF`) edge-to-edge — no floating boxed white cards sitting on a tinted background. The persistent `252px` sidebar uses Warm Sunlight Off-White (`#FAFAF8`) separated by a crisp `1px` hairline (`#E8E6E0`). Tables, KPI strips, and page sections sit directly on `#FFFFFF`, structured by `1px` horizontal hairlines and subtle `#FAFAF8` header strips.
- **No old design remnants:** No monochrome ADR-0178 `oklch(...)` Neutral tokens, no `backdrop-blur` / glassmorphism, no card drop shadows, no OS window chrome, no `@tradiemate/ui` / `tm-*` / `--tm-*` classes, and no hardcoded Tailwind color utilities (`bg-amber-*`, `bg-emerald-*`, `bg-slate-*`, etc.) in active Panel routes.
- **Operational precision:** Strict `tabular-nums` alignment for AUD currency, percentages, dates, and schedule times. Sentence case everywhere except compact uppercase group labels.

## 2. Color Tokens (WCAG AA Verified)

| Semantic Token | Hex | On-Color / Role | Contrast & Usage |
| --- | --- | --- | --- |
| `--background` | `#FAFAF8` | `#1A1A1A` | Page canvas (Warm Sunlight Off-White) |
| `--surface` / `--card` | `#FFFFFF` | `#1A1A1A` | Elevated cards, modals, table shells, sticky topbar, sidebar |
| `--surface-container` | `#F4F3EF` | `#1A1A1A` | Warm Sand subtle containers, search input resting bg, hover row tint |
| `--surface-container-muted` | `#F1EFE8` | `#5A5955` | Disabled button fill, muted chips |
| `--outline` / `--border` | `#E8E6E0` | — | `1px` Warm Stone hairline borders & dividers |
| `--foreground` / `--on-surface` | `#1A1A1A` | — | Primary text (Deep Charcoal, ≥ 16:1 on white) |
| `--muted-foreground` / `--on-surface-variant` | `#5A5955` | — | Secondary text (Warm Slate, ≥ 6.6:1 on white, ≥ 6.3:1 on `#FAFAF8`) |
| `--primary` | `#2E6B45` | `#FFFFFF` | TradieKite Forest Green — primary CTA (`+ New job`), active nav text/icon, primary chart stroke (≥ 6.1:1 with white) |
| `--primary-hover` | `#1F3D2B` | `#FFFFFF` | Deep Forest — hover state for primary interactive buttons |
| `--primary-container` | `#EAF3DE` | `#2E6B45` | Soft Mint — active nav pill background, positive trend pills, selected row tint |
| `--sage` | `#A7C7B2` | `#1A1A1A` | Secondary chart accents & soft highlights |
| `--success` / `--success-container` | `#2E6B45` / `#EAF3DE` | `#FFFFFF` / `#2E6B45` | Confirmed, paid, verified licence |
| `--warning` / `--warning-container` | `#8A5203` / `#FAEEDA` | `#FFFFFF` / `#8A5203` | Unassigned, expiring soon, pending review |
| `--error` / `--error-container` | `#C53030` / `#FCEBEB` | `#FFFFFF` / `#C53030` | Overdue, blocked licence, destructive action |
| `--info` / `--info-container` | `#1D63A8` / `#E6F1FB` | `#FFFFFF` / `#1D63A8` | In progress, scheduled, informational callout |

Functional status colors are never used decoratively and always pair with an icon or explicit text label.

## 3. Typography (`Inter` + `tabular-nums`)

| Token | Size | Weight | Line Height | Tracking | Usage |
| --- | --- | --- | --- | --- | --- |
| `display-lg` | `28px` | `700` | `34px` | `-0.02em` | KPI metric values (`tabular-nums`) |
| `headline-lg` | `24px` | `600` | `32px` | `-0.02em` | Page `h1` titles |
| `headline-md` | `20px` | `600` | `28px` | `-0.015em` | Major section headings |
| `headline-sm` | `16px` | `600` | `24px` | `-0.01em` | Card titles (`h2` / `h3`) |
| `title-md` | `14px` | `600` | `20px` | `-0.005em` | List item primary title, table headers |
| `body-md` | `14px` | `400` | `20px` | `0` | Default body copy |
| `body-sm` | `13px` | `400` | `18px` | `0` | Secondary metadata, helper copy |
| `label-lg` | `14px` | `500` | `20px` | `0` | Button labels, prominent nav items |
| `label-md` | `12px` | `500` | `16px` | `0.01em` | Status pills, trend badges, captions |
| `label-sm` | `12px` | `500` | `14px` | `0.04em` | Numeric badges, compact uppercase group labels (`11px`–`12px`) |

## 4. Layout, Elevation, Shapes & Motion

- **App Shell (Canonical 17-screen pattern; `Airy SaaS` variant excluded):**
  - Left sidebar: persistent `240px` desktop (`64px` collapsed), Sheet drawer on `< 768px`.
  - Sticky top utility bar: `56px` height, solid `#FFFFFF` background, `1px solid #E8E6E0` bottom border, **no `backdrop-blur`**. Left: sidebar toggle + Breadcrumbs. Right: `⌘K` Global Search (`Search pages and actions…`), Notifications, Account menu. **No primary CTAs in the topbar** (page CTAs live next to the page `<h1>`).
  - Main canvas: `#FAFAF8`, 12-column fluid CSS Grid, `max-width: 1440px`, `24px` page padding, `24px` section gap, `16px`–`20px` card gutters.
- **Shapes:**
  - Cards, modals, table containers: `8px` (`rounded-card` / `--radius-card`)
  - Buttons, inputs, selects, dropdowns: `6px` (`--radius-control`)
  - Badges, status pills, active nav pills: `9999px` (`rounded-full`)
- **Elevation:** `1px solid #E8E6E0` hairline border + `0 1px 3px rgba(0, 0, 0, 0.04)` on `#FFFFFF` cards. Popovers/dropdowns: `0 4px 12px rgba(0, 0, 0, 0.06)`.
- **Touch targets:** Minimum `44×44px` (`min-h-11`, `w-11 h-11` for icon buttons); prefer `48×48px` on touch breakpoints.
- **Motion:** `120ms ease-out` for state changes, `200ms cubic-bezier(0.2, 0, 0, 1)` for surface enter; animate only `transform`, `opacity`, and color; respect `@media (prefers-reduced-motion: reduce)`.

## 5. Icon Mapping (`lucide-react`, 1-to-1 from Stitch)

Keep `lucide-react` across Panel and `@tradiemate/chronokit` (do not load Material Symbols font):

| Stitch Icon | Lucide Equivalent | Usage |
| --- | --- | --- |
| `dashboard` | `LayoutDashboard` | Overview |
| `inbox` | `Inbox` | Enquiries & Missed Calls |
| `group` | `Users` | Customers Directory |
| `calendar_today` | `Calendar` | Schedule (ChronoKit) |
| `request_quote` | `FileText` | Quotes & Price Book |
| `star` | `Star` | Reviews & Repeat Work |
| `verified_user` / `shield` | `ShieldCheck` | Compliance |
| `payments` | `CreditCard` / `Receipt` | Payments & Receivables |
| `receipt_long` | `ReceiptText` | Expenses |
| `bar_chart` | `BarChart3` | Reports & BAS |
| `insights` | `TrendingUp` | Insights & Digest |
| `badge` | `UserCheck` | Team & Licences |
| `sync` | `RefreshCw` | Integrations |
| `settings` | `Settings` | Settings & Security |
| `dock_to_right` | `PanelLeft` | Sidebar toggle |
| `search` | `Search` | Global `⌘K` search |
| `notifications` | `Bell` | Notifications |
| `add` | `Plus` | Primary `+ New job` CTA |
| `chevron_right` / `expand_more` | `ChevronRight` / `ChevronDown` | Collapsible nav & row affordances |

## 6. Voice & Locale Conventions (Australian Trade)

- Plain-spoken, practical Australian English (`licence`, `organisation`, `enquiries`, `suburb`).
- Always label monetary amounts in `AUD`, distinguish `Ex GST` vs `Incl. GST (10%)`, and disclose incomplete records honestly instead of showing misleading zeroes.
- Australian dates and business timezones (`Friday, 1 January 2027`, `08:30`, `Australia/Brisbane · AEST`).
