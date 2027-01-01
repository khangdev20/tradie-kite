# ADR-0179 · Tích hợp ChronoKit (`chronokit-react`) cho màn hình Schedule của Business Panel

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Đưa bộ thư viện `src/calendar-lib` từ `/Users/lenhutkhangvo/Developer/chronokit` vào monorepo dưới dạng workspace nội bộ `packages/chronokit` (`@tradiemate/chronokit`), thay vì tham chiếu đường dẫn `file:` ngoài repo (vốn sẽ làm hỏng Cloud Build và CI).
- [x] Thay bảng lưới Schedule tự dựng hiện tại trong `tradie-kite-business/panel/app/dashboard/schedule/ScheduleBoard.tsx` bằng `<ChronoCalendar />` với các chế độ xem **Staff (theo thợ)**, **Week**, **Day** và **Agenda** (ưu tiên trên màn hẹp), phối màu hoàn toàn theo token **shadcn/ui New York Neutral** (ADR-0178).
- [x] Giữ nguyên hợp đồng API/DB hiện hành (`GET /v1/schedule`, `PUT /v1/jobs/:id/assignment`, `POST /v1/jobs`): tắt resize thời lượng (`enableResize={false}`), mọi thao tác kéo-thả đổi ngày/đổi thợ đều đi qua hộp thoại xác nhận `AlertDialog` + `Idempotency-Key`, và giữ bảng **Unassigned jobs** + luồng phân công hoàn toàn bằng bàn phím bên cạnh lịch.
- [x] Áp dụng lớp chuyển đổi múi giờ doanh nghiệp (`Australia/Brisbane`, `Australia/Sydney`… theo ADR-0042 D10) và bổ sung locale `en-AU` để lịch không lệch ngày khi trình duyệt ở múi giờ khác.

## Serious impacts

- [x] **Lệch ngày hoặc giờ công việc do múi giờ trình duyệt:** `dateUtils.ts` của ChronoKit dùng `Date` local (`getFullYear/getMonth/getDate/getHours`). Nếu truyền thẳng UTC ISO từ Core API, người quản lý ở múi giờ khác sẽ thấy và phân công sai ngày. **Giảm thiểu:** Dùng adapter chiếu UTC → wall-clock theo `session.timezone` khi hiển thị và chuyển ngược về chuỗi ngày `YYYY-MM-DD` theo múi giờ doanh nghiệp khi gửi `PUT /v1/jobs/:id/assignment`, kèm unit test cố định múi giờ lệch.
- [x] **Phân công nhầm cho thợ bị khóa giấy phép hoặc ghi trùng lệnh:** Kéo-thả trực tiếp dễ gây phân công không mong muốn hoặc gửi trùng request. **Giảm thiểu:** Khóa phân công cho thợ `licenceStatus === 'blocked'` cả ở tầng hiển thị (`blockedSlots` / `available: false`) lẫn handler drop; mọi drop chỉ mở `ConfirmDialog` (`AlertDialog`) có `Idempotency-Key` và thông báo xung đột `409` rõ ràng qua `role="alert"`.
- [x] **Thất bại truy cập bàn phím hoặc vùng chạm nhỏ trong lịch kéo-thả:** Giao diện lịch time-grid của bên thứ ba thường có nút toolbar nhỏ (`< 44px`) và sự kiện khó thao tác không cần chuột. **Giảm thiểu:** Dùng `slots.renderToolbar` để dựng thanh công cụ bằng component shadcn/ui `min-h-11` (`44×44px`), dùng `slots.renderEvent` để render nút sự kiện có `id="job-<id>"`, `aria-pressed` và đủ thông tin khách/địa chỉ, đồng thời giữ bảng **Unassigned jobs** + card **Assign job** hoàn toàn bằng bàn phím.
- [x] **Đóng gói và cô lập CSS:** `styles/reset.css` của ChronoKit chỉ dành cho bản phát hành độc lập; nạp chung với Tailwind v4 có thể gây xung đột reset. **Giảm thiểu:** Chỉ nạp `chronokit.css` (animation + scrollbar + `prefers-reduced-motion` giới hạn trong `.ck-root`) trong phạm vi Panel, không đụng `packages/ui`, `tradie-kite-web`, `tradie-kite-api`, `tradie-kite-app` hay Website Add-on.

## Metadata

- **Date created:** 2027-01-01
- **Scope of impact:** `packages/chronokit` (workspace mới), `tradie-kite-business/panel` (`app/dashboard/schedule/*`, `package.json`), `package-lock.json`, `docs/deploy-business-gcp.md` (thêm workspace vào Dockerfile).
- **Supersedes (phạm vi Schedule):** Phần bố cục lưới lịch tự dựng trong [2026-11-30-business-panel-first-party-schedule-calendar.md](2026-11-30-business-panel-first-party-schedule-calendar.md) và ghi chú *"Chỉ dùng Calendar để chọn ngày"* cho Schedule trong [ADR-0178](2027-01-01-business-panel-default-shadcn-ui.md).
- **Related decisions:** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0042](2026-12-05-panel-api-gaps-v2.md), [ADR-0156](2026-12-30-business-panel-operations.md), [ADR-0173](2027-01-01-business-panel-growth-and-dispatch-features.md), [ADR-0178](2027-01-01-business-panel-default-shadcn-ui.md).

---

## 1. Context & Problem to Solve

Sau [ADR-0178](2027-01-01-business-panel-default-shadcn-ui.md), toàn bộ Business Panel đã chuyển sang shadcn/ui **New York + Neutral + Lucide**. Tuy nhiên màn hình `/dashboard/schedule` hiện mới chỉ là bảng lưới crew × ngày đơn giản không có trục giờ (time-grid), không có chế độ xem Staff theo cột giờ hay Agenda linh hoạt.

Chủ dự án yêu cầu sử dụng bộ thư viện nội bộ **ChronoKit** (`/Users/lenhutkhangvo/Developer/chronokit`, `chronokit-react` v0.1.0) cho màn hình Schedule. Khảo sát mã nguồn ChronoKit cho thấy:
- Stack tương thích 100% với Panel: **React 19, TypeScript, Tailwind CSS v4, `lucide-react`**.
- Có sẵn **Staff (`resource`)**, **Week**, **Day**, **Month**, **Agenda**, kéo-thả giữa cột thợ/ngày, kiểm tra xung đột (`preventAssigneeOverlap`, `blockedSlots`), animation vào lịch tôn trọng `prefers-reduced-motion`, và hỗ trợ tùy biến hoàn toàn qua `theme.colors` (nhận CSS variables của shadcn Neutral) + `slots.renderToolbar` / `slots.renderEvent`.
- Cần xử lý 4 điểm kỹ thuật khi đưa vào `tradie-mate`: đóng gói vào monorepo để Cloud Build/CI build được, chiếu múi giờ doanh nghiệp (`en-AU`, 12h), khóa các thao tác không có API backend (`enableResize={false}`, xác nhận `AlertDialog` trước khi ghi), và bảo đảm chuẩn trợ năng bàn phím/WCAG AA.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed) · Đưa ChronoKit vào `packages/chronokit` và tích hợp qua adapter múi giờ + shadcn slots

- **Kiến trúc & đóng gói:**
  1. Tạo workspace nội bộ `packages/chronokit` (`@tradiemate/chronokit`) chứa `src/calendar-lib` từ `/Users/lenhutkhangvo/Developer/chronokit` (bao gồm `calendarCore.test.ts`), hỗ trợ locale `en-AU`, xuất `ChronoCalendar` + `chronokit.css` (không nạp `reset.css`).
  2. Thêm `@tradiemate/chronokit` vào `tradie-kite-business/panel/package.json` và danh sách workspace đóng gói của Cloud Build trong `docs/deploy-business-gcp.md`.
  3. Tạo `tradie-kite-business/panel/app/dashboard/schedule/chronokit-adapter.ts`:
     - Chiếu `ScheduleResponse` (UTC ISO + `timezone`) → `CalendarEvent[]` và `CalendarAssignee[]` (đánh dấu `available: false` + thông tin giấy phép cho thợ `blocked`).
     - Hỗ trợ đồng bộ `from`/`to` cho `useSchedule(from, to)` khi người dùng chuyển ngày/tuần/chế độ xem (`onVisibleRangeChange`).
     - Chuyển `EventDropPayload` (đổi ngày hoặc đổi thợ trong `Staff` / `Week`) thành yêu cầu xác nhận `ConfirmDialog` (`AlertDialog`) gọi `PUT /v1/jobs/:id/assignment` với `Idempotency-Key`.
  4. Cấu hình `<ChronoCalendar />` trong `ScheduleBoard.tsx`:
     - `theme`: light Neutral dùng trực tiếp biến CSS shadcn (`--background`, `--card`, `--muted`, `--border`, `--foreground`, `--muted-foreground`, `--primary`), `timeFormat: '12h'`, `locale: 'en-AU'`, `weekStartsOn: 1`.
     - `modules`: `{ sidebar: false, views: ['resource', 'week', 'day', 'agenda'], toolbar: true }`. Trên màn hẹp (`< 768px`) mặc định chọn `agenda` hoặc `day` để đọc rõ không tràn ngang.
     - `slots.renderToolbar`: thanh công cụ shadcn/ui (`Previous`, `Next`, `Today`, `Pick date` popover Calendar, `SegmentedControl` chọn `Crew | Week | Day | Agenda`).
     - `slots.renderEvent`: thẻ công việc đầy đủ thông tin (giờ, tên công việc, khu vực, tên khách, SĐT, ghi chú, người phụ trách), giữ `id="job-<id>"` và `aria-pressed` cho điều hướng deep-link `#job-<id>` và chọn bằng bàn phím.
     - `enableResize={false}`, `enableDragAndDrop={true}`, `enableSlotSelection={true}` (chọn khung giờ trống để mở `NewJobButton` đã điền sẵn ngày/giờ), `preventAssigneeOverlap={false}` (để server/Core quyết định quy tắc trùng lịch, còn chặn giấy phép kiểm tra ngay phía client + server).
  5. Giữ nguyên cột bên **Unassigned jobs** (gồm cả việc chưa có giờ `"No time yet"`) và card **Assign job** (chọn ngày + nút chọn thợ) để thao tác 100% bằng bàn phím không cần kéo-thả.
- **Ưu điểm:** Build ổn định trên Cloud Build/CI; giao diện đồng nhất 100% với shadcn/ui New York Neutral (ADR-0178); có đầy đủ chế độ xem theo thợ (Resource/Staff), tuần theo trục giờ, ngày và danh sách di động; không sửa API/DB.
- **Nhược điểm / Đánh đổi:** Thêm ~9K dòng mã thư viện nội bộ trong `packages/chronokit` (đồng bộ thủ công nếu repo gốc `/Users/lenhutkhangvo/Developer/chronokit` cập nhật sau này). Không cho phép kéo đổi thời lượng/giờ ngay trên API hiện tại vì `PUT /v1/jobs/:id/assignment` chỉ nhận `{ profileId, day }`.
- **Rủi ro & giảm thiểu:** Lệch múi giờ → test riêng adapter với `Australia/Brisbane` và `Australia/Sydney`; khác biệt CSS Tailwind → dùng `@source "../../../packages/chronokit/src"` trong `globals.css` và kiểm tra trực quan bằng Playwright.

### Option B (Alternative considered) · Tham chiếu trực tiếp `"chronokit-react": "file:../../../chronokit"`

- **Lý do không chọn:** `git archive HEAD` khi build Cloud Run và môi trường CI không chứa thư mục ngoài repo `/Users/lenhutkhangvo/Developer/chronokit`, gây lỗi build chắc chắn và không thể tùy biến locale `en-AU` hay sửa lỗi trợ năng trong cùng commit.

### Option C (Alternative considered) · Giữ nguyên bảng crew × ngày tự dựng hiện tại

- **Lý do không chọn:** Không đáp ứng yêu cầu trực tiếp của chủ dự án là dùng ChronoKit để có lịch time-grid, chế độ xem Staff/Week/Day/Agenda và trải nghiệm điều phối phong phú hơn.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Giữ đúng **một `<main>`** và **một `<h1>` (`Schedule`)** trên trang; `ChronoCalendar` dùng `<section>` với tiêu đề vùng thời gian `aria-live="polite"`.
- Mỗi thẻ công việc render qua `slots.renderEvent` là `<button type="button">` mang tên truy cập đầy đủ (giờ, tên việc, khu vực, khách hàng, thợ phụ trách, trạng thái) — không chỉ là `<div>` bấm được và không chỉ dựa vào màu sắc.
- Trạng thái giấy phép (`ok`, `expiring`, `blocked`) luôn có cả chữ lẫn dấu chấm chỉ báo; thợ `blocked` ghi rõ lý do bị chặn.
- Thông báo sau khi tạo việc, phân công hoặc xung đột dùng `role="status"` và `role="alert"`. Hộp thoại xác nhận dùng `AlertDialog` (`role="alertdialog"`).

### 3.2. Keyboard & Navigation
- Toàn bộ nút thanh công cụ (`Previous`, `Next`, `Today`, `Pick date`, chuyển chế độ xem `Crew | Week | Day | Agenda`) đi được bằng `Tab` / `Shift+Tab` / phím mũi tên với `:focus-visible` rõ.
- **Thay thế hoàn toàn cho kéo-thả:** Mọi công việc (đã giao hoặc chưa giao trong **Unassigned jobs**) có thể chọn bằng `Enter`/`Space` → focus tự động chuyển sang chọn `Day` và nút tên thợ trong card **Assign job** → mở `AlertDialog` xác nhận.
- Khi đóng `AlertDialog`, `FormDialog` hoặc `Popover` Calendar bằng `Escape`, focus quay lại đúng nút mở. Không xung đột phím tắt hệ thống hay nhập liệu.

### 3.3. Visual, Cognitive & Motor
- **Tương phản WCAG AA:** Toàn bộ token màu trong ChronoKit nối thẳng vào bộ biến Neutral của ADR-0178 (`>= 4.5:1` cho chữ thường, `>= 3:1` cho viền/điều khiển).
- **Vùng chạm tối thiểu `44×44 px`:** Mọi nút trên thanh công cụ tùy biến, nút sự kiện, nút chuyển chế độ xem và nút phân công đều đạt `min-h-11` (`44px`).
- **Màn hình hẹp & phóng to:** Trên di động (`320px`, `390px`) chuyển sang chế độ **Agenda** / **Day** gọn, giữ `0px` tràn ngang toàn trang; vùng lưới nhiều cột cuộn ngang cục bộ.
- **Giảm chuyển động:** `chronokit.css` và `globals.css` đều tôn trọng `@media (prefers-reduced-motion: reduce)` (tắt animation join halo / spring).

---

## 4. Verification Plan

- [ ] Chạy unit test gốc của ChronoKit (`packages/chronokit`: `calendarCore.test.ts`) + unit test mới cho `chronokit-adapter.ts` (chiếu múi giờ `Australia/Brisbane`/`Australia/Sydney`, thợ `blocked`, việc chưa có giờ).
- [ ] Chạy `npm run type-check`, `npm run lint`, `npm test`, `npm run test:server` và `next build` của `@tradiemate/business-panel`.
- [ ] Xác minh các ca hành vi Schedule: tạo việc (`New job`), chọn khung giờ trống, kéo-thả đổi ngày/đổi thợ qua `AlertDialog` + `Idempotency-Key`, xử lý xung đột `409`, chặn thợ `blocked`, và phân công hoàn toàn bằng bàn phím.
- [ ] Kiểm tra bằng Playwright Chromium ở `320px`, `390px`, `768px`, `1024px`, `1440px` trên các chế độ xem **Crew (Staff)**, **Week**, **Day**, **Agenda**; chụp `ariaSnapshot` và lập báo cáo QA HTML kèm ảnh chụp.
- [ ] Xác nhận không ảnh hưởng `packages/ui`, `tradie-kite-web`, `tradie-kite-api`, `tradie-kite-app` hay Website Add-on.

---

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ dự án (đã xác nhận `approve` trực tiếp ngày 2027-01-01).
- **Date approved:** 2027-01-01
- **Notes / Attached conditions:** Triển khai Option A — đưa ChronoKit vào `packages/chronokit` (`@tradiemate/chronokit`), tích hợp vào `/dashboard/schedule` đồng bộ giao diện ADR-0178, giữ nguyên API/DB, múi giờ doanh nghiệp, xác nhận `AlertDialog` và luồng phân công bằng bàn phím.
