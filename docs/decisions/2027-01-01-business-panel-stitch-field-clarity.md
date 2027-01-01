# ADR-0182 · Chuẩn hóa toàn bộ Business Panel theo thiết kế Stitch (`TradieKite Field-Clarity`) và loại bỏ hoàn toàn dấu vết thiết kế cũ

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Áp dụng hệ thiết kế **TradieKite Field-Clarity** từ Stitch project `16908565270069993817` (`TradieKite Business Panel Redesign`) làm chuẩn hiển thị duy nhất cho Business Panel độc lập (`tradie-kite-business/panel`), thay thế bộ token màu monochrome Neutral của [ADR-0178](2027-01-01-business-panel-default-shadcn-ui.md) và thay thế hoàn toàn đề xuất chờ duyệt [ADR-0179 · Light Dashboard](archive/2027-01-01-business-panel-light-dashboard.md).
- [x] Chuẩn hóa khung ứng dụng theo **Shell thống nhất của 17 màn Stitch chính**: sidebar trái `240px` (`64px` thu gọn desktop, Sheet trên `< 768px`) có nhóm con gập/mở theo quyền `Owner` / `Manager`, thanh trên cố định `56px` nền trắng (không `backdrop-blur`, trái: Breadcrumbs; phải: tìm kiếm `⌘K` theo quyền, thông báo, tài khoản; **không đặt CTA chính trên topbar**). **Loại bỏ** biến thể trùng `Team & Licences (Airy SaaS)`.
- [x] Giữ nền tảng **shadcn/ui New York + Radix + Tailwind CSS v4 + `lucide-react`** (ánh xạ 1-1 từ icon Stitch, không nạp font Material Symbols) và giữ nguyên tích hợp **ChronoKit** ([ADR-0179 · ChronoKit](2027-01-01-business-panel-schedule-chronokit.md)), đồng bộ bảng màu ChronoKit sang `Field-Clarity`.
- [x] Xóa sạch mọi dấu vết thiết kế cũ trên toàn bộ 25 route của Business Panel độc lập (11 màn live, 5 route công khai/chuyển hướng và 9 màn `<SampleDataTag />`): 0 token Neutral `oklch(...)`, 0 `.dark` / `dark:`, 0 `backdrop-blur`, 0 `rounded-xl`/`rounded-2xl` cũ trên card/control, 0 class màu Tailwind cứng (`bg-amber-*`, `bg-emerald-*`, `bg-slate-*`…), 0 import `@tradiemate/ui` / `tm-*` / `legacy-website-ui` trong cây active Panel; kèm cổng kiểm chứng grep tự động.
- [x] Tách phạm vi đợt 1 gọn và an toàn: ADR này chỉ chuẩn hóa giao diện, khung điều hướng, tìm kiếm `⌘K` và bố cục Overview/Work/Money/Sample trong `tradie-kite-business/panel` (không đổi API/DB, giữ Web sign-in theo [ADR-0177](2027-01-01-business-panel-cloud-run-and-web-sign-in.md), giữ `packages/ui` và cô lập 11 route Website Add-on đang hoãn). Trang công khai `Public Accept Quote & Deposit` trên `tradie-kite-web/app/quote` và phần nối backend mới của [ADR-0174](2027-01-01-business-panel-money-and-accounting.md)–[ADR-0176](2027-01-01-business-panel-security-settings-and-calendar.md) triển khai ở đợt tiếp theo.

## Serious impacts

- [x] **Rò rỉ dữ liệu tài chính sang vai trò `Manager` khi thêm KPI/biểu đồ trên Overview và tìm kiếm `⌘K`:** Nếu `Overview` gọi `useReports` cho `Manager` hoặc `⌘K` trả về trang/lệnh `Owner` sau khi đổi hồ sơ, dữ liệu doanh thu có thể bị lộ. **Giảm thiểu:** Chỉ gọi `useReports` khi `session.role === 'owner'`; xóa cache React Query ngay khi đổi hồ sơ/tổ chức; bộ chỉ mục `⌘K` lọc theo vai trò và quyền hồ sơ hiện tại, tuyệt đối không tìm PII khách hàng; kiểm thử riêng cho `Owner`, `Manager` và chuyển đổi hồ sơ.
- [x] **Mất bản nháp, gửi SMS hoặc thu tiền trùng khi chuẩn hóa lại các màn vận hành:** Thay đổi bố cục nút, dialog/sheet và bảng có thể làm hỏng `type="button"`, mất cảnh báo rời trang hoặc bỏ sót khóa chống lặp. **Giảm thiểu:** Giữ nguyên toàn bộ query key, URL deep-link, `X-Expected-Profile-Id`, `Idempotency-Key`, `ConfirmDialog` (`AlertDialog`), cảnh báo rời trang và khóa nút đang gửi; không thay đổi hợp đồng `/v1/*` và giữ đủ 29 bộ test UI + 13 bộ test server.
- [x] **Hiển thị nhầm chức năng chưa nối API như tính năng thật khi đưa cấu trúc menu mới vào:** Thiết kế Stitch có sẵn màn cho các mục thuộc ADR-0174–0176 (Stripe Payouts, Expenses, Team, Integrations, 2FA/Activity Log). **Giảm thiểu:** Các màn chưa nối backend tiếp tục gắn `<SampleDataTag />`, khóa mọi hành động ghi và tách khỏi luồng ghi vận hành thật cho tới khi API tương ứng được triển khai ở đợt tiếp theo; tuyệt đối không hiển thị số `0` giả thay cho dữ liệu lỗi hoặc chưa tải.
- [x] **Bỏ sót dấu vết thiết kế cũ hoặc ảnh hưởng chéo ngoài phạm vi Panel:** Còn 67 điểm class màu Tailwind hardcode ở 20 tệp active, 64 dòng `oklch`/`.dark` ở `globals.css`, 23 điểm `dark:`/`rounded-xl` ở UI primitives/pages và 11 route Website Add-on dùng CSS legacy. **Giảm thiểu:** Thiết lập cổng grep tự động (Zero-Remnant Gate) bắt buộc trả về 0 kết quả cho các mẫu cũ trên toàn bộ cây active Panel, không sửa `packages/ui`, `tradie-kite-web`, `tradie-kite-api`, `tradie-kite-app` hay bật Website Add-on.

## Metadata

- **Date created:** 2027-01-01
- **Stitch Reference:** Project `16908565270069993817` (`TradieKite Business Panel Redesign`), Design System `assets/canvas_node_node_8992197246709396990` (`TradieKite Field-Clarity`)
- **Design Contract:** [business-panel-stitch-field-clarity.md](../design/business-panel-stitch-field-clarity.md)
- **Scope of impact:** `tradie-kite-business/panel` (tokens, UI primitives, shell, `⌘K` search, 11 màn live, 5 route công khai/chuyển hướng, 9 màn sample, ChronoKit theme adapter) và tài liệu ADR (`docs/decisions/`). Không sửa `packages/ui`, `tradie-kite-api`, `tradie-kite-app`, `tradie-kite-web` hay 11 route Website Add-on đang hoãn.
- **Supersedes:** Phần màu sắc monochrome Neutral, bo góc và bố cục Overview của [ADR-0178](2027-01-01-business-panel-default-shadcn-ui.md); thay thế hoàn toàn [ADR-0179 · Light Dashboard](archive/2027-01-01-business-panel-light-dashboard.md) (đã chuyển sang `docs/decisions/archive/` với trạng thái `REJECTED` / superseded).
- **Related decisions:** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0156](2026-12-30-business-panel-operations.md), [ADR-0173](2027-01-01-business-panel-growth-and-dispatch-features.md), [ADR-0174](2027-01-01-business-panel-money-and-accounting.md), [ADR-0175](2027-01-01-business-panel-team-and-membership.md), [ADR-0176](2027-01-01-business-panel-security-settings-and-calendar.md), [ADR-0177](2027-01-01-business-panel-cloud-run-and-web-sign-in.md), [ADR-0178](2027-01-01-business-panel-default-shadcn-ui.md), [ADR-0179 · ChronoKit](2027-01-01-business-panel-schedule-chronokit.md), [ADR-0180](2027-01-01-business-panel-missed-call-sms-preferences.md).

---

## 1. Context & Problem to Solve

Sau [ADR-0178](2027-01-01-business-panel-default-shadcn-ui.md) và [ADR-0179 · ChronoKit](2027-01-01-business-panel-schedule-chronokit.md), Business Panel đã tách hoàn toàn khỏi `@tradiemate/ui` trên toàn bộ route vận hành và chuẩn hóa sang shadcn/ui New York + Radix + Lucide. Tuy nhiên khảo sát mã nguồn tại mốc `176e0ae` cho thấy 3 vấn đề cần giải quyết đồng bộ theo thiết kế mới trên Stitch (`16908565270069993817`):

1. **Hệ hiển thị hiện tại quá đơn sắc và thiếu phân cấp vận hành:** `app/globals.css` đang dùng bảng màu Neutral đen/trắng (`oklch(0.205 0 0)`), bo góc `10px`, header có `backdrop-blur`, chưa có bộ token semantic chuẩn nên 20 tệp active vẫn còn **67 điểm màu Tailwind hardcode** (`bg-amber-*`, `bg-emerald-*`, `bg-red-*`, `bg-blue-*`, `bg-slate-*`…).
2. **Xung đột tài liệu thiết kế chưa chốt:** Đề xuất chờ duyệt [ADR-0179 · Light Dashboard](archive/2027-01-01-business-panel-light-dashboard.md) (bảng màu `#F6F8F9`/`#0F5142`, bo `14px`, lỗi tương phản `#9CA3AF` chỉ 2.54:1) xung đột trực tiếp với thiết kế Stitch mới (**TradieKite Field-Clarity**: nền ấm `#FAFAF8`, xanh rừng `#2E6B45`, chữ phụ `#5A5955` đạt ≥ 6.3:1 WCAG AA, bo `8px`/`6px`, 19 màn đầy đủ).
3. **Cần bảo đảm 0 dấu vết thiết kế cũ:** Khi chuyển sang Stitch, mọi màn active (gồm cả 9 màn `<SampleDataTag />`) phải dùng chung một ngôn ngữ hiển thị, không trộn lẫn token Neutral cũ, màu hardcode hay bố cục cũ.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed) · Chuẩn hóa toàn bộ Panel sang `TradieKite Field-Clarity` trên nền shadcn/ui + Lucide + ChronoKit, kèm Zero-Remnant Gate

#### 2.1. Design Tokens & Primitives (Phase 1)
- Thay toàn bộ bộ biến `:root` trong `tradie-kite-business/panel/app/globals.css` sang `Field-Clarity` (xem chi tiết token tại [business-panel-stitch-field-clarity.md](../design/business-panel-stitch-field-clarity.md)):
  - Surface & text: `--background: #FAFAF8`, `--card: #FFFFFF`, `--surface-container: #F4F3EF`, `--surface-container-muted: #F1EFE8`, `--border: #E8E6E0`, `--foreground: #1A1A1A`, `--muted-foreground: #5A5955`.
  - Brand & semantic: `--primary: #2E6B45`, `--primary-hover: #1F3D2B`, `--primary-container: #EAF3DE`, `--sage: #A7C7B2`, `--success`/`--warning`/`--error`/`--info` cùng cặp `-container` và `-foreground`.
  - Radius & elevation: `--radius-card: 8px`, `--radius-control: 6px`, `--radius-pill: 9999px`; shadow chuẩn `0 1px 3px rgba(0, 0, 0, 0.04)`, **không dùng `backdrop-blur` hay glassmorphism**.
  - Xóa bộ token Neutral `oklch(...)` và block `.dark` Neutral cũ trong `globals.css`.
- Chuẩn hóa `components/ui/*` và `components/*` (`status-badge.tsx`, `summary-metrics.tsx`, `data-table.tsx`, `panel-page.tsx`, `states.tsx`): thay toàn bộ màu hardcode sang biến semantic, áp dụng `tabular-nums` cho mọi số tiền/ngày/giờ, nút tối thiểu `min-h-11` (`44px`).
- Đồng bộ `SCHEDULE_CHRONO_THEME` trong `app/dashboard/schedule/chronokit-adapter.ts` sang biến `Field-Clarity` (giữ nguyên toàn bộ hành vi ADR-0179 ChronoKit).

#### 2.2. App Shell, Navigation IA & `⌘K` Search (Phase 2)
- Áp dụng **Shell chuẩn của 17 màn Stitch** (loại bỏ biến thể `Team & Licences (Airy SaaS)`):
  - **Sidebar (`240px` mở / `64px` thu gọn / Sheet `< 768px`):** nền `#FFFFFF`, viền phải `1px #E8E6E0`, mục đang chọn nền `#EAF3DE` chữ/icon `#2E6B45` bo pill/rounded, hỗ trợ nhóm con gập/mở:
    - **Owner:**
      - `OPERATIONS`: `Overview`, `Enquiries` (kèm badge số lượng mới), `Customers` (`Directory`, `CSV Import`, `Reviews`), `Schedule`, `Quotes` (`All Quotes`, `Price Book & Drafts`), `Repeat work`, `Compliance`.
      - `FINANCE & GROWTH`: `Payments` (`Invoices & Cash`), `Reports & BAS`.
      - `WORKSPACE`: `Settings` (`SMS & Automations`). *(Các mục chưa nối API thật như Stripe Payouts, Expenses, Insights Digest, Team & Licences, Integrations, General & Security 2FA giữ tách khỏi menu ghi vận hành và chỉ mở khi backend ADR-0174–0176 sẵn sàng ở đợt sau; truy cập trực tiếp URL vẫn hiển thị đúng giao diện Stitch kèm `<SampleDataTag />`.)*
    - **Manager:** Đúng cấu trúc `Manager Receivables View` của Stitch — `OPERATIONS` (không lộ số tiền), `COLLECTIONS` (`Receivables` trỏ tới `/dashboard/payments` chế độ Manager), `WORKSPACE` (`SMS & Automations` chỉ đọc), ẩn `Reports & BAS` và mọi mục Owner-only.
    - **Website Add-on:** Tiếp tục ẩn hoàn toàn khi `websiteAddonEnabled !== true || hasWebsitePlan !== true`.
  - **Sticky Topbar (`56px`, nền `#FFFFFF`, viền dưới `1px #E8E6E0`, không `backdrop-blur`):**
    - Trái: `SidebarTrigger` (`44×44px`) + Breadcrumbs (`Group / Page`).
    - Phải: Ô/nút tìm kiếm `⌘K` (`Search pages and actions…`), nút thông báo trạng thái, `AccountMenu` (tên doanh nghiệp, vai trò, đăng xuất). **Không đặt nút CTA chính trên topbar.**
  - **Tìm kiếm `⌘K`:** Mở bằng click hoặc `⌘K`/`Ctrl+K` (bỏ qua khi đang nhập trong `input`/`textarea`/`contenteditable`). Chỉ tìm trong danh sách trang & hành động hợp lệ của vai trò/hồ sơ hiện tại (ví dụ: chuyển trang, mở dialog `+ New job` khi được phép); chọn hành động chỉ mở dialog xác nhận, không tự gửi API. Không tìm PII, không lộ trang Owner cho Manager.

#### 2.3. Lộ trình chuẩn hóa từng màn (Phase 3 → Phase 5a)
- **Phase 3 (Wave 1 — Core Operations, Live API):**
  1. `Overview` (`/dashboard`): Với **Owner**, lưới 12 cột (`max-width: 1440px`) gồm 4 KPI card theo kỳ (`This month` / `This quarter` / `Financial year` từ `useReports(period)` gồm `Revenue Ex GST`, `Jobs completed`, `Avg. job value`, `Repeat rate` với pastel icon badge + trend pill, xử lý trung thực khi `previous === 0` hoặc lỗi Reports không chặn lịch) → Biểu đồ vùng SVG `Weekly revenue (Ex GST)` (8 cột, đường cong đơn điệu, có `<details>` bảng dữ liệu thay thế, tắt animation khi `prefers-reduced-motion`) + `Needs attention` (4 cột) → `Today's schedule`. Trên `< 768px`, ưu tiên `Needs attention` và `Today's schedule` lên trước KPI/chart. Với **Manager**, không gọi `useReports`, ưu tiên `Needs attention` và `Today's schedule`.
  2. `Enquiries & Missed Calls` (`/dashboard/enquiries`): Chuẩn hóa 2 cột inbox, badge số mới, bộ lọc, khu ảnh hiện trường, panel missed calls và intake link.
  3. `Schedule` (`/dashboard/schedule`): Chuẩn hóa header, toolbar shadcn + ChronoKit (`Crew | Week | Day | Agenda`), badge giấy phép, chip thời gian di chuyển, bảng `Unassigned / Waiting` và gán việc bằng bàn phím.
  4. `Quotes, Composer & Price Book` (`/dashboard/quotes`): Chuẩn hóa danh sách (`Awaiting response` / `Decisions & expiries` / `Won this month`) và màn soạn thảo (`Included work`, `Optional upgrades`, `Price Book & Kits`, `Deposit & follow-up`, nhãn `Prices incl. GST (10%)`).
  5. `Customers & CSV Import` (`/dashboard/customers`): Chuẩn hóa master-detail (lịch sử job/invoice, ghi chú nội bộ, ẩn tiền với Manager) và `CSV Import Dry-Run Preview` (chuẩn hóa SĐT Úc, cột xử lý trùng).
- **Phase 4 (Wave 2 — Money, Growth, Compliance & Public Panel Forms, Live API):**
  1. `Payments & Invoices` + `Manager Receivables` (`/dashboard/payments`): Tách rõ giao diện Owner (`Payments & Invoices`) và Manager (`Field Receivables`).
  2. `Reports & BAS` (`/dashboard/reports`): Chuẩn hóa KPI Ex GST, biểu đồ `Quarterly Profit & GST Breakdown` (có bảng thay thế), khối ước tính BAS và cảnh báo thiếu dữ liệu.
  3. `Reviews & Repeat Work` (`/dashboard/reviews`, `/dashboard/insights/repeat`): Đồng bộ thẻ đánh giá, SMS automation guardrails (mặc định tắt) và danh sách khách đến hạn.
  4. `Compliance` (`/dashboard/compliance`), `SMS Settings` (`/dashboard/settings/sms`), và biểu mẫu công khai `/request/[key]`, `/sms/unsubscribe` (không sidebar quản trị).
- **Phase 5a (UI Standardization cho 9 màn Sample):**
  - Đồng bộ hoàn toàn 9 route `<SampleDataTag />` (`team`, `settings`, `integrations`, `digest`, `insights`, `insights/crew`, `insights/leads`, `plan`, `sms`) sang `Field-Clarity`, giữ `<SampleDataTag />` và không bật thao tác ghi giả.

#### 2.4. Hàng rào Zero Old-Design Remnants
Mọi tệp trong cây active Panel (`app/dashboard/*` trừ 7 thư mục Website Add-on, `app/request/*`, `app/sms/*`, `app/globals.css`, `components/*` trừ `legacy-website-ui` và `site-editor`) phải đạt **0 kết quả** cho kiểm tra tự động:
- `backdrop-blur`
- `oklch(` và `.dark` / `dark:` (token Neutral cũ trong `globals.css` / component active)
- `rounded-xl`, `rounded-2xl` trên card/control trong cây active Panel (chuẩn hóa về `8px` card / `6px` control / `9999px` pill)
- `@tradiemate/ui`, `legacy-website-ui`, `tm-`, `--tm-`
- Class màu Tailwind hardcode (`(bg|text|border)-(amber|emerald|green|red|blue|slate|zinc|gray|neutral)-`)

- **Ưu điểm:** Khớp 100% hệ thiết kế Stitch `Field-Clarity`; độ tương phản chữ/nền vượt chuẩn WCAG AA; tái sử dụng toàn bộ component Radix/shadcn/Lucide/ChronoKit và 42 bộ test sẵn có; không tăng phạm vi API/DB theo ADR-0015.
- **Nhược điểm / Đánh đổi:** Overview của Owner thêm 1 truy vấn đọc `useReports(period)` (đã có cache theo kỳ và cô lập lỗi khỏi lịch); 11 route Website Add-on vẫn giữ lớp legacy cô lập cho tới khi gỡ hoãn sau khi hoàn tất Panel + Mobile App.

### Option B (Alternative considered) · Chỉ đổi màu trong `globals.css` và giữ nguyên bố cục ADR-0178
- **Lý do không chọn:** Không giải quyết được 67 điểm màu Tailwind hardcode, thiếu `⌘K` search, thiếu cấu trúc điều hướng phân tầng, thiếu Overview KPI/biểu đồ doanh thu tuần và vẫn để lại dấu vết thiết kế cũ trên hàng loạt màn.

### Option C (Alternative considered) · Gộp cả `tradie-kite-web/app/quote` và nối backend ADR-0174–0176 vào chung một đợt
- **Lý do không chọn:** Phạm vi quá rộng, pha trộn thay đổi giao diện với thay đổi schema/API/2FA/Stripe Payouts, làm tăng rủi ro hồi quy và kéo dài thời gian nghiệm thu. Chủ dự án đã chốt tách thành đợt riêng.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Giữ đúng **một `<main>`** và **một `<h1>`** trên mỗi trang, tự động focus `<h1>` khi chuyển tuyến để trình đọc màn hình thông báo đúng ngữ cảnh.
- Dùng phần tử ngữ nghĩa `<aside>`, `<nav aria-label="...">`, `<header>`, `<button type="button">`, `<section>`, `<table>`/`<th scope="col">`; mục menu đang chọn đặt `aria-current="page"`, mục gập/mở đặt `aria-expanded` và `aria-controls`.
- Ô tìm kiếm `⌘K` dùng mẫu combobox/dialog đúng chuẩn (`role="combobox"` hoặc `Dialog` có `aria-label`, `role="listbox"`, `role="option"`, `aria-activedescendant`, thông báo số kết quả qua `aria-live="polite"`).
- Biểu đồ `Weekly revenue (Ex GST)` và `Quarterly Profit & GST Breakdown` có `aria-label` tóm tắt + bảng `<details>` chứa đầy đủ số liệu từng tuần theo AUD; không bao giờ chỉ dùng màu sắc để biểu thị trạng thái hoặc xu hướng (luôn kèm mũi tên + nhãn chữ).
- Thông báo trạng thái và lỗi dùng `role="status"` / `role="alert"`.

### 3.2. Keyboard & Navigation
- Giữ liên kết `Skip to main content` (`#panel-main`) ở đầu trang.
- Toàn bộ sidebar gập/mở, topbar, `⌘K` search, dropdown, Dialog/Sheet/AlertDialog hỗ trợ `Tab`, `Shift+Tab`, `↑/↓`, `Enter`, `Space`, `Escape`; giữ focus trap khi overlay mở và trả focus về nút kích hoạt khi đóng.
- Phím tắt `⌘K` / `Ctrl+K` không kích hoạt khi người dùng đang gõ trong trường nhập liệu (`input`, `textarea`, `select`, `contenteditable`).
- Giữ nguyên luồng gán việc **100% bằng bàn phím** trên Schedule (ChronoKit) không phụ thuộc kéo-thả, và giữ cảnh báo xác nhận bỏ bản nháp khi đóng dialog có dữ liệu chưa lưu.

### 3.3. Visual, Cognitive & Motor
- **Tương phản màu WCAG AA:**
  - `#1A1A1A` trên `#FFFFFF` (17.4:1) và `#FAFAF8` (16.7:1).
  - `#5A5955` trên `#FFFFFF` (6.9:1) và `#FAFAF8` (6.6:1) — vượt xa ngưỡng 4.5:1 (khắc phục triệt để lỗi `#9CA3AF` 2.54:1 của ADR-0179 Light Dashboard).
  - `#FFFFFF` trên `#2E6B45` (6.2:1) và `#1F3D2B` (11.8:1); `#2E6B45` trên `#EAF3DE` (5.4:1); `#8A5203` trên `#FAEEDA` (5.6:1); `#C53030` trên `#FCEBEB` (4.9:1); `#1D63A8` trên `#E6F1FB` (5.5:1).
- **Vùng chạm (Touch Target):** Mọi nút, nút icon (`SidebarTrigger`, search, notifications, đóng modal, toolbar ChronoKit), mục menu và điều khiển tương tác đạt tối thiểu `44×44px` (`min-h-11`), ưu tiên `48×48px` trên màn cảm ứng.
- **Đáp ứng & Phóng to:** Đọc và thao tác đầy đủ từ `320px`, `390px`, `768px`, `1024px` đến `1440px` và mức zoom `200%` không tràn ngang toàn trang.
- **Giảm chuyển động:** Tôn trọng `@media (prefers-reduced-motion: reduce)` trong `globals.css` và `chronokit.css` (tắt toàn bộ chuyển động vẽ biểu đồ, chuyển đổi thanh điều hướng và halo lịch).

---

## 4. Verification Plan

- [ ] Chạy đủ lệnh kiểm tra kỹ thuật: `npm run type-check`, `npm run lint`, `npm test`, `npm run test:server`, `npm run build` trong `tradie-kite-business/panel` và `npm test` trong `packages/chronokit`.
- [ ] Chạy **Zero-Remnant Gate** (grep tự động) xác nhận **0 kết quả** cho `backdrop-blur`, `oklch(`, `@tradiemate/ui`, `legacy-website-ui`, `tm-`, `--tm-` và class màu Tailwind hardcode trong toàn bộ cây active Panel.
- [ ] Kiểm thử hành vi cho **Owner**, **Manager**, tài khoản bị từ chối và chuyển đổi hồ sơ (xác minh `Manager` không phát sinh request `useReports` và `⌘K` không lộ lệnh Owner).
- [ ] Kiểm thử bằng **Playwright MCP** trên đủ các độ rộng `320px`, `390px`, `768px`, `1024px`, `1440px`: chụp ảnh trước/sau cho toàn bộ route active + lấy `browser_snapshot` (Accessibility Tree) kiểm tra ARIA, heading hierarchy, bàn phím, vùng chạm và `prefers-reduced-motion`.
- [ ] Lập báo cáo QA HTML kèm ảnh chụp tại `docs/qa/YYYY-MM-DD-<task>/index.html`, xác nhận không ảnh hưởng `packages/ui`, `tradie-kite-web`, `tradie-kite-api`, `tradie-kite-app` và 11 route Website Add-on bị hoãn.

---

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ dự án (đã xác nhận `approve nhé` trong phiên làm việc ngày 2027-01-01 sau khi kiểm tra lại mã nguồn tại `96f5331`).
- **Date approved:** 2027-01-01
- **Notes / Attached conditions:** Triển khai toàn bộ Phase 1–6 trên `tradie-kite-business/panel` theo Stitch `TradieKite Field-Clarity` (`16908565270069993817`), dùng Shell chuẩn 17 màn (bỏ `Airy SaaS`), giữ `lucide-react`, giữ ChronoKit + Web sign-in + cô lập Website Add-on, và bảo đảm Zero-Remnant Gate = 0 (gồm cả `oklch(`, `dark:`, `backdrop-blur`, `rounded-xl`/`rounded-2xl`, màu Tailwind hardcode và lớp legacy). Đã chuyển `ADR-0179 · Light Dashboard` sang `docs/decisions/archive/`.
