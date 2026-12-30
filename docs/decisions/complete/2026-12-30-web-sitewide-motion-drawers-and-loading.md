# ADR-0144 · Hệ thống chuyển động toàn diện cho `tradie-kite-web` (Drawer, Dropdown, Accordion, Loading & Reveal)

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Thống nhất đường cong chuyển động đặc trưng của TradieKite (`--tk-ease: cubic-bezier(0.22, 1, 0.36, 1)`) trong `globals.css` để mọi chuyển động trên toàn web cùng một nhịp tự nhiên, không thêm thư viện ngoài.
- [x] Bổ sung chuyển động mở/đóng mượt cho toàn bộ drawer, menu và khối đóng mở: ngăn kéo mobile `<dialog id="mobile-nav-drawer">` (trượt từ phải + nền mờ qua `@starting-style` và `allow-discrete`), dropdown `Product`/`Industries` trên header, ngăn kéo danh sách và bottom sheet `min`/`half`/`full` ở `/find`, `<details>` FAQ/Disclosure, và tiến trình/bước chuyển trong wizard `/match`.
- [x] Nâng cấp đồng bộ trạng thái loading toàn web: tinh chỉnh shimmer `.tm-skeleton`, thêm biểu tượng quay mượt `.tm-spinner` (tự dừng khi giảm chuyển động), dùng khung skeleton nhiều thẻ trên `/find` và `/match` khi đang tìm kiếm, kèm spinner nội tuyến cho nút “Show matches”, “Load more tradies” và “Refresh status” ở `/track/[token]`.
- [x] Mở rộng hiệu ứng mở màn và hiện dần một lần khi cuộn (cùng cơ chế an toàn của ADR-0137/0138 qua component dùng chung `WebMotion.tsx`) sang `/match` và `/for-tradies`, giữ nguyên hành vi và thông số đã kiểm chứng của trang chủ `/`.

## Serious impacts

- [x] Người nhạy cảm với chuyển động có thể khó chịu với shimmer lặp, spinner hoặc hiệu ứng trượt drawer/cuộn. Tắt toàn bộ hiệu ứng vào/ra, dừng shimmer/spinner và hiển thị tức thì trạng thái cuối khi bật `prefers-reduced-motion: reduce` hoặc `forced-colors: active`.
- [x] Hiệu ứng đóng `<dialog>` bằng `allow-discrete` hoặc `opacity: 0` khi chờ cuộn có thể làm kẹt tương tác, che phần tử hoặc làm hỏng kiểm thử tự động kiểm tra trạng thái ẩn/hiện tức thì. Giữ HTML ban đầu luôn hiển thị đủ khi thiếu JS hoặc bật giảm chuyển động, hủy hiệu ứng cuộn ngay khi có thao tác bàn phím/chạm, và đảm bảo `<dialog>` không giữ lớp chặn khi đóng.
- [x] Chuyển động trên nút/danh sách có thể làm dịch chuyển vùng bấm (CLS) hoặc che tiêu điểm. Chỉ dùng `transform` và `opacity` trên lớp hiển thị (riêng bottom sheet `/find` chuyển `height` có chủ đích theo nút `min`/`half`/`full`), không đẩy vị trí nút và giữ nguyên thứ tự Tab.

## Metadata

- **Date created:** 2026-12-30
- **Scope of impact:** `tradie-kite-web` (`app/globals.css`, `components/stitch/StitchHeader.tsx`, `components/stitch/WebMotion.tsx`, `components/stitch/HomepageInteractive.tsx`, `app/find/FindClient.tsx`, `app/match/MatchClient.tsx`, `app/match/MatchSampleCompare.tsx`, `app/match/match-intro.css`, `app/for-tradies/page.tsx`, `screens/TrackPage.tsx`). Giữ nguyên `app/(landing)/HomeMotion.tsx`, `packages/*`, API và app di động.
- **Related decisions:** [ADR-0076 Brand Pack 01A](2026-12-21-tradiekite-web-stitch-redesign.md), [ADR-0137 Chuyển động trang chủ](../2026-12-29-web-home-motion.md), [ADR-0138 Hiện dần khi cuộn](../2026-12-29-web-home-scroll-reveal.md), [ADR-0141 `/match`](2026-12-29-smart-match-editorial-redesign.md), [ADR-0142 Floating Header](2026-12-30-unify-floating-stitch-header.md).

---

## 1. Context & Problem to Solve

Hiện tại chỉ riêng trang chủ `/` có hệ thống chuyển động chỉn chu (ADR-0137 & ADR-0138). Toàn bộ các tương tác mở/đóng và trạng thái tải trên phần còn lại của website đang chuyển trạng thái đột ngột:
- Ngăn kéo điều hướng mobile (`<dialog id="mobile-nav-drawer">`), dropdown `Product`/`Industries` trên header, ngăn kéo danh sách `/find` và thanh kéo `min`/`half`/`full` ở bottom sheet bật/tắt ngay lập tức không có phản hồi vật lý.
- Các khối `<details>` (FAQ, bảng so sánh gói, `Disclosure`), accordion mobile và chuyển bước wizard `/match` chưa có chuyển động mở/đóng mượt.
- Các trạng thái tải (`Checking your matches…` ở `/match`, tải thêm danh sách ở `/find`, `Refreshing…` ở `/track/[token]`) chủ yếu chỉ là chữ tĩnh hoặc 1 khung skeleton đơn điệu.
- Hai trang nội dung chính `/match` và `/for-tradies` vẫn hoàn toàn tĩnh khi cuộn, tạo cảm giác hụt hẫng khi đi từ trang chủ `/` sang.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Hệ thống chuyển động CSS thuần + `WebMotion` dùng chung (0 thư viện ngoài)

1. **Token & tiện ích chuyển động dùng chung (`app/globals.css`):**
   - Khai báo `--tk-ease: cubic-bezier(0.22, 1, 0.36, 1)` và các class tiện ích gọn:
     - `.tm-drawer-dialog`: chuyển động mượt cho native `<dialog>` (trượt từ mép phải `translateX(100%) → 0` + `::backdrop` mờ dần trong `260ms` bằng `@starting-style` và `transition-behavior: allow-discrete`, đóng mở đều êm).
     - `.tm-popover-enter`: mở dropdown/mega-menu (`opacity 0→1`, `translateY(-6px) scale(0.985) → none` trong `180ms`).
     - `.tm-panel-enter`: chuyển bước wizard, đổi tab bảng so sánh, hiện ngăn kéo danh sách `/find` (`opacity 0→1`, `translateY(8px) → 0` trong `220ms`).
     - Native `<details>` mượt: sử dụng `interpolate-size: allow-keywords` + `::details-content` transition (`260ms`) có fallback mờ-trượt nhẹ trên trình duyệt chưa hỗ trợ `::details-content`, đồng bộ xoay chevron `220ms`.
     - `.tm-skeleton`: tinh chỉnh dải shimmer ấm dịu trên `#FAFAF7`/`#F3F2ED` (`1.8s ease-in-out infinite`), dừng chuyển động khi `prefers-reduced-motion: reduce`.
     - `.tm-spinner`: vòng xoay SVG/CSS gọn (`16px`, `currentColor`, `750ms linear infinite`) dùng thống nhất cho nút đang tải và màn hình chờ.

2. **Drawer, Dropdown & Bottom Sheet:**
   - **[StitchHeader.tsx](../../../tradie-kite-web/components/stitch/StitchHeader.tsx):** Gắn `.tm-drawer-dialog` cho `<dialog id="mobile-nav-drawer">` và `.tm-popover-enter` cho `#mega-menu-product` & `#dropdown-industries`.
   - **[FindClient.tsx](../../../tradie-kite-web/app/find/FindClient.tsx):** Thêm `transition-[height] duration-300 ease-(--tk-ease)` cho bottom sheet `min`/`half`/`full` trên mobile, `.tm-panel-enter` khi mở/ẩn danh sách bên trái trên desktop, và hiệu ứng chuyển mượt trạng thái chọn thẻ kết quả.
   - **[HomepageInteractive.tsx](../../../tradie-kite-web/components/stitch/HomepageInteractive.tsx):** Thêm `transition-transform duration-200` cho chevron accordion mobile và `.tm-panel-enter` cho nội dung bước khi bung ra.

3. **Trạng thái Loading & Wizard:**
   - **[FindClient.tsx](../../../tradie-kite-web/app/find/FindClient.tsx):** Khi đang tải lần đầu/đổi bộ lọc, hiển thị 3 thẻ skeleton có cấu trúc (avatar tròn + 2 dòng tiêu đề + thanh nút) thay vì 1 khối trống; nút “Load more tradies” hiện `.tm-spinner` khi `isFetchingNextPage`.
   - **[MatchClient.tsx](../../../tradie-kite-web/app/match/MatchClient.tsx):**
     - Thanh tiến trình wizard chuyển độ rộng mượt (`transition-[width] duration-300 ease-(--tk-ease)`).
     - Mỗi bước 1–4 gắn `key={wizardStep}` với `.tm-panel-enter` để chuyển bước mượt mà.
     - Nút “Show matches” hiện `.tm-spinner` + “Finding matches…” khi `busy`; trạng thái `refreshing` hiển thị khung thẻ skeleton gọn kèm spinner thay vì một dòng chữ trơ.
   - **[MatchSampleCompare.tsx](../../../tradie-kite-web/app/match/MatchSampleCompare.tsx):** Khi đổi tab ưu tiên, phần bảng/danh sách gắn `key={active}` với `.tm-panel-enter` nhẹ (`180ms`) để người dùng thấy rõ thứ tự vừa cập nhật.
   - **[TrackPage.tsx](../../../tradie-kite-web/screens/TrackPage.tsx):** Xoay mượt icon `sync` trên nút “Refreshing…” khi `isFetching`.

4. **Hiệu ứng mở màn & hiện dần khi cuộn cho `/match` và `/for-tradies` (`components/stitch/WebMotion.tsx`):**
   - Tách logic `IntersectionObserver` an toàn (chỉ chạy một lần, bỏ qua khi Back/hash/focus/reduced-motion/forced-colors, hủy ngay khi người dùng chạm hoặc Tab) thành wrapper `<WebMotion>` dùng chung cho `/match` và `/for-tradies`:
     - **`/match`:** Nét cọ vàng `PenMark` vẽ lướt `480ms`, ảnh thợ thu nhẹ `1.04 → 1`, thẻ `Sample match` trượt lên nhẹ `480ms`; các phần bên dưới (`How Smart Matching works`, `MatchSampleCompare`, 5 thẻ ảnh ngành nghề theo từng hàng) hiện dần một lần khi cuộn tới.
     - **`/for-tradies`:** Ảnh Hero thu nhẹ, các thẻ tính năng và khối nội dung bên dưới hiện dần gọn khi cuộn tới.

- **Advantages:** Toàn bộ website có cảm giác nhất quán, có hồn và phản hồi rõ mọi thao tác mở/đóng/tải; 0 KB thư viện JS mới; kế thừa đầy đủ cơ chế an toàn của ADR-0137/0138.
- **Disadvantages / Trade-offs:** CSS `::details-content` và `@starting-style` có mức hỗ trợ khác nhau giữa trình duyệt cũ (sẽ thoái lui mượt về trạng thái mở/đóng ngay lập tức, không gây lỗi chức năng).
- **Risks & mitigations:** Không để trạng thái `ready` (`opacity: 0`) xuất hiện nếu JS lỗi hoặc bật giảm chuyển động; kiểm thử trực tiếp với `prefers-reduced-motion: reduce` và tương tác đóng/mở nhanh liên tục.

### Option B (Alternative considered): Cài `framer-motion` / `motion` cho toàn web
- **Reason for not choosing it:** Tăng dung lượng bundle client đáng kể, vi phạm tinh thần nhẹ gọn của ADR-0015 / ADR-0137, và không cần thiết vì CSS hiện đại + `IntersectionObserver` đáp ứng đủ và mượt hơn trên thiết bị di động.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Mọi trạng thái đang tải giữ `role="status"` hoặc `aria-busy="true"`; `.tm-spinner` mang `aria-hidden="true"` đi kèm nhãn văn bản rõ ràng (“Finding matches…”, “Loading more tradies…”, “Refreshing…”).
- `<dialog>`, `aria-expanded`, `aria-controls`, `role="tablist"` và `<details>` giữ nguyên ngữ nghĩa chuẩn, không nhân đôi nội dung trong cây trợ năng.

### 3.2. Keyboard & Navigation
- Mở/đóng drawer mobile (`Escape`, click ngoài, trả focus về nút menu), dropdown header (`Escape` trả focus về trigger), tab so sánh (mũi tên/Home/End) và wizard (`/match`) không bị chặn bởi hiệu ứng; thao tác mới luôn được xử lý ngay.
- Khi nhảy neo hoặc Tab vào phần tử chưa cuộn tới, `WebMotion` hiện ngay toàn bộ section đích (không để phần tử có focus ở trạng thái `opacity: 0`).

### 3.3. Visual, Cognitive & Motor
- Khi `@media (prefers-reduced-motion: reduce)` hoặc `(forced-colors: active)`: tắt toàn bộ `animation`, `transition`, shimmer và spinner chuyển động (hiển thị trạng thái cuối ngay lập tức, văn bản trạng thái tải vẫn đọc đủ).
- Không dùng chuyển động lặp gây mất tập trung ngoài các trạng thái đang tải thực sự (`aria-busy` / skeleton / spinner).

---

## 4. Verification Plan

- [x] Chạy `npm run type-check`, `npm run lint`, `npx next build` trong `tradie-kite-web` (0 lỗi).
- [x] Kiểm tra trực tiếp trên `http://127.0.0.1:4319`: dropdown `Product` mở kèm `.tm-popover-enter` và đóng bằng `Escape`; mobile drawer `<dialog id="mobile-nav-drawer">` mở/đóng kèm `.tm-drawer-dialog`; scroll reveal trên `/match` (12 nhóm, `stuckInvisible: 0`) và `/for-tradies` (8 nhóm, `stuckInvisible: 0`); `/find` panel và skeleton; 0 lỗi console.
- [x] Xác minh Accessibility Tree (`orca browser snapshot --selector header`) và tương tác bàn phím (`Escape`, Tab, mũi tên), bảo đảm `prefers-reduced-motion: reduce` tắt toàn bộ animation/shimmer/spinner.

---

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ dự án (xác nhận `duyệt` trong cuộc trò chuyện).
- **Date approved:** 2026-12-30
- **Notes / Attached conditions:** Duyệt phương án A theo ADR-0144.
