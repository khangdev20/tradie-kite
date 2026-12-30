# ADR-0141 · Thiết kế lại màn hình mở đầu Smart Match (`/match`) theo ngôn ngữ biên tập của TradieKite

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Thay thế hoàn toàn bố cục dạng thẻ SaaS/wireframe của ADR-0140 trên màn hình mở đầu `/match` bằng ngôn ngữ biên tập đồng bộ với trang chủ TradieKite: Hero có nét cọ vàng `PenMark`, form nhập trực tiếp không đóng hộp trên nền chấm bi, kết hợp ảnh thợ Úc thật trên nền bản vẽ `elevation.svg` cùng một thẻ đối chiếu mẫu cỡ thật.
- [x] Bỏ 3 thẻ trắng chứa wireframe nhỏ; chuyển “How Smart Matching works” sang dải `bg-soft-sage` 3 cột không viền thẻ chỉ dùng đường kẻ mảnh phía trên (đồng bộ mục *From the call to the invoice* của trang chủ).
- [x] Bổ sung một khối xem trước so sánh tương tác cỡ lớn (“See what you compare before you ask”) với 3 tab ưu tiên (`Call-out fee`, `Availability`, `Verified licence`) sắp xếp lại bảng đối chiếu mẫu 3 thợ ẩn danh (`Tradie A / B / C`) theo đúng các trường thật của ADR-0082.
- [x] Thay 5 thẻ icon ngành nghề bằng bộ sưu tập 5 ảnh chụp thật phong cách Úc (tái sử dụng 3 ảnh sẵn có cho Plumbing, Electrical, Carpentry và tạo mới 2 ảnh đồng bộ tông ánh sáng tự nhiên cho Roofing và Air conditioning tại `tradie-kite-web/public/images/match/`).
- [x] Giới hạn phạm vi chỉnh sửa chặt trong phần việc `/match` (`tradie-kite-web/app/match/*`, `tradie-kite-web/public/images/match/*`, hoàn nguyên 2 icon chưa dùng ở `StitchIcon.tsx`); không chạm trang chủ, API, app hay các tệp khác trong workspace.

## Serious impacts

- [x] Khách có thể nhầm bảng so sánh tương tác mẫu hoặc thẻ chồng trên ảnh Hero là dữ liệu thợ thật đang hoạt động. Gắn nhãn `Sample match` / `Sample comparison` rõ ràng, chỉ dùng tên ẩn danh (`Tradie A / B / C`), không có nút gửi yêu cầu giả, không hiển thị % khớp hay ETA và ghi rõ bên dưới bảng rằng kết quả thật chỉ tải sau bước 4.
- [x] Hai ảnh mới tạo cho Roofing và Air conditioning có thể lệch tông ánh sáng, có chữ lỗi trên áo/xe hoặc nặng dung lượng làm chậm tải trang. Kiểm tra trực tiếp từng ảnh đã tạo (tông ánh sáng tự nhiên Úc, không chữ/logo lỗi), tối ưu nén JPEG nhẹ và dùng `next/image` với `sizes` chuẩn cùng `loading="lazy"` cho mục dưới màn hình đầu.
- [x] Bố cục tab tương tác và thẻ ảnh ngành nghề có thể gây rối thứ tự Tab hoặc thay đổi tên trợ năng trên trình đọc màn hình. Áp dụng mẫu WAI-ARIA `tablist`/`tab`/`tabpanel` (hỗ trợ phím mũi tên trái/phải, Home, End), đặt `alt=""` cho ảnh bên trong nút chọn ngành nghề để tên trợ năng vẫn bắt đầu bằng đúng tên ngành (`Plumbing`, `Electrical`, `Carpentry`, `Roofing`, `Air conditioning`).

## Metadata

- **Date created:** 2026-12-29
- **Supersedes:** [ADR-0140](2026-12-29-smart-match-intro-visualisation.md) (chuyển hướng từ micro-UI trong thẻ sang ngôn ngữ biên tập + ảnh thật + khối so sánh tương tác cỡ lớn theo phản hồi trực tiếp của chủ dự án).
- **Scope of impact:** Chỉ trong `tradie-kite-web/app/match/` (`MatchClient.tsx`, `MatchSampleCompare.tsx`, `match-intro.css`), `tradie-kite-web/public/images/match/` (`trade_roofing.jpg`, `trade_hvac.jpg`), và hoàn nguyên 2 icon thừa ở `tradie-kite-web/components/stitch/StitchIcon.tsx`. Không chạm bất kỳ tệp nào khác.
- **Related decisions:** [ADR-0015](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0076](2026-12-21-tradiekite-web-stitch-redesign.md), [ADR-0082](../2026-12-25-smart-match-live-ranking-and-availability.md), [ADR-0133](../2026-12-29-web-directory-retry-match-and-payment-example.md), [ADR-0139](../2026-12-29-web-hero-background.md).

---

## 1. Context & Problem to Solve

Sau khi kiểm tra thực tế bản triển khai của [ADR-0140](2026-12-29-smart-match-intro-visualisation.md) trên `http://127.0.0.1:4319/match`, chủ dự án nhận xét kết quả vẫn sơ sài và mang cảm giác AI slop:
- Hero có pill `✨`, 3 bullet icon và hộp nền chấm bi kèm góc ngoặc vuông — mẫu giao diện SaaS đại trà, lệch tông với phong cách biên tập ấm áp của trang chủ `/`.
- 3 thẻ trắng giống nhau chứa 3 khung wireframe 11px chật hẹp thay vì visualization rõ ràng ở kích thước thật.
- 5 thẻ ngành nghề chỉ là ô icon vuông + mũi tên góc, thiếu hẳn chất ảnh chụp thợ Úc thật như [IndustriesGallery.tsx](../../../tradie-kite-web/app/(landing)/IndustriesGallery.tsx).

Mục tiêu của ADR này là đưa `/match` lên cùng đẳng cấp hình ảnh và nhịp biên tập của trang chủ TradieKite, trong khi giữ nguyên 100% quy tắc sản phẩm của ADR-0082/0133 và không chạm ra ngoài phạm vi `/match`.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Thiết kế biên tập đồng bộ trang chủ + 1 khối so sánh tương tác cỡ lớn + 5 ảnh ngành nghề thật

#### Hệ thống thiết kế cục bộ (đồng bộ Brand Pack 01A)
- **Bảng màu:** Warm Ivory (`#FFFDF2`), Forest Green (`#104B38`), Deep Forest (`#082E23`), Soft Sage (`#E8F1E9`), Warm Sand (`#F5F1E6`), Kite Gold (`#FFCB4B`), Ink (`#142D24`), Muted Green (`#52675E`).
- **Kiểu chữ:** `Manrope` (heading display/section với tracking âm `-0.044em`) + `Inter` (UI/body với `tabular-nums`). Bỏ hoàn toàn nhãn ALL-CAPS, pill `✨` và danh sách icon bullet trang trí.
- **Nguyên tắc bố cục:** Tập trung độ nổi bật vào **2 điểm nhấn thị giác lớn** (cụm Hero ảnh + thẻ mẫu; khối So sánh tương tác cỡ thật) và giữ phần các bước hướng dẫn nhẹ nhàng, không khung card rườm rà.

#### Cấu trúc 4 phần của màn hình mở đầu `/match`

1. **Hero biên tập (`bg-warm-ivory`, có lớp nền `/images/hero/elevation.svg` phía sau cụm ảnh bên phải, ẩn khi `forced-colors` / in):**
   - **Cột trái:** Nhãn chữ thường `Smart Match for homeowners` → `<h1>` `Find the right local tradie.` (nét cọ vàng `PenMark` dưới chữ `tradie.`) → mô tả ngắn → **form nhập liệu liền mạch** (`What needs doing?`, input `#intro-job` + nút xanh `Start Smart Match` đặt cùng dải ngang trên desktop, xếp dọc trên mobile) → chú thích `#match-steps` (`Four steps · No account needed. Pay your tradie directly with 0% platform fees.`) + liên kết `Browse local tradies` tới `/find`.
   - **Cột phải:** Ảnh chụp thợ Úc thật (`/images/stitch/day_in_life_story.jpg`, `rounded-3xl`) chồng gọn ở góc phải với **một thẻ đối chiếu mẫu cỡ thật** (`Sample match · Paddington`, chữ 14–16px dễ đọc: `$0 call-out`, `Licence verified`, `Marked available now`, `Pay directly · 0% fee`), kèm chú thích nhỏ bên dưới ảnh.

2. **How Smart Matching works (dải `bg-soft-sage`, 3 cột biên tập không viền thẻ):**
   - Dùng đúng nhịp *From the call to the invoice* của trang chủ: `<ol>` 3 cột có đường kẻ trên `border-t border-forest-green/25 pt-5`, số thứ tự `01 / 02 / 03` tinh gọn, tiêu đề `h3` và mô tả ngắn.

3. **Khối xem trước so sánh tương tác cỡ lớn (`MatchSampleCompare.tsx`):**
   - Tiêu đề `See what you compare before you ask` trên nền Warm Ivory / Warm Sand.
   - Bên trái (hoặc thanh tab trên mobile): 3 tab WAI-ARIA (`Call-out fee`, `Availability`, `Verified licence`) giải thích tiêu chí xếp hạng công khai theo ADR-0082.
   - Bên phải (`role="tabpanel"`): Bảng đối chiếu cỡ thật 3 hồ sơ mẫu (`Tradie A`, `Tradie B`, `Tradie C`) gắn nhãn `Sample comparison · Plumbing in Paddington`. Khi người dùng chuyển tab, thứ tự cột và hàng dữ kiện tương ứng được làm nổi bật tức thì (không giật layout, tôn trọng `prefers-reduced-motion`). Không có nút gửi việc giả, % khớp hay ETA.

4. **Popular service categories — Bộ sưu tập 5 ảnh chụp thật:**
   - Bố cục lưới biên tập thoáng (`lg:grid-cols-6`: hàng trên 3 thẻ `lg:col-span-2` tỷ lệ `4/3` cho **Plumbing**, **Electrical**, **Carpentry**; hàng dưới 2 thẻ `lg:col-span-3` tỷ lệ `16/9` cho **Roofing**, **Air conditioning**; trên mobile hiển thị thẻ ngang có ảnh thumbnail vuông lớn gọn gàng).
   - Dùng 3 ảnh sẵn có (`/images/stitch/trade_plumbing.jpg`, `trade_electrical.jpg`, `trade_carpentry.jpg`) + 2 ảnh chụp mới tạo đồng bộ ánh sáng tự nhiên Úc (`/images/match/trade_roofing.jpg`, `trade_hvac.jpg`).
   - Toàn bộ thẻ là một `<button type="button">` lớn chọn thẳng nghề vào bước 1 wizard, giữ nguyên tên trợ năng bắt đầu bằng tên ngành nghề.

- **Advantages:** Đồng nhất 100% chất lượng thẩm mỹ với trang chủ TradieKite, loại bỏ hoàn toàn cảm giác AI slop, trực quan hóa đúng giá trị cốt lõi của Smart Match qua tương tác thật.
- **Disadvantages / Trade-offs:** Thêm 2 tệp ảnh JPEG mới (~150–300 KB mỗi ảnh sau nén) trong `public/images/match/` và một component client nhỏ `MatchSampleCompare.tsx`.
- **Risks & mitigations:** Kiểm tra kỹ chất lượng hình ảnh tạo mới (không biến dạng tay/dụng cụ, không chữ rác); đảm bảo `next/image` nén tự động và lazy-load các ảnh phía dưới màn hình đầu.

### Option B (Alternative considered): Chỉ giữ 3 ảnh có sẵn + thanh chữ cho Roofing & Air conditioning
- **Reason for not choosing it:** Chủ dự án đã chọn trực tiếp phương án tạo thêm 2 ảnh đồng bộ để cả 5 ngành nghề trên `/match` đều có ảnh chụp thật nhất quán và thêm khối so sánh tương tác cỡ lớn.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Giữ một `<main>`, một `<h1>` duy nhất, thứ tự heading nối tiếp `h1` → `h2` (“How Smart Matching works”, “See what you compare before you ask”, “Popular service categories”) → `h3`.
- Khối so sánh tương tác dùng đúng WAI-ARIA Tabs: `role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls`, `role="tabpanel"`, `aria-labelledby`, và bảng so sánh dùng `<table>` ngữ nghĩa (`<caption>`, `<th scope="col">`, `<th scope="row">`) để trình đọc màn hình đọc rõ từng tiêu chí gắn với từng thợ mẫu.
- Nút chọn ngành nghề đặt `alt=""` cho ảnh trang trí bên trong `<button>` để tên trợ năng đọc sạch gọn (`Plumbing Leaking kitchen mixer tap or blocked drain`), không đọc lặp mô tả ảnh.
- Nét cọ `PenMark`, nền `elevation.svg` và icon mũi tên mang `aria-hidden="true"`.

### 3.2. Keyboard & Navigation
- Thứ tự Tab tự nhiên: `#intro-job` → `Start Smart Match` → `Browse local tradies` → tablist khối so sánh (một điểm dừng Tab vào tab đang chọn, phím mũi tên trái/phải hoặc lên/xuống, `Home`, `End` để chuyển tab) → 5 nút ngành nghề.
- Vòng tiêu điểm `:focus-visible` tối thiểu `2px solid #104B38` (offset `2–4px`), không bị cắt bởi `overflow: hidden`.
- Không thêm hộp thoại hay bẫy tiêu điểm.

### 3.3. Visual, Cognitive & Motor
- Tương phản chữ đạt chuẩn WCAG AA (`>= 4.5:1` cho chữ thường, `>= 3:1` cho chữ lớn và viền điều khiển). Nét cọ Kite Gold nằm dưới chữ, không làm nền cho chữ trắng.
- Vùng chạm tối thiểu `48 × 48 px` cho `Start Smart Match`, các tab so sánh và 5 nút ngành nghề; tối thiểu `44 × 44 px` cho liên kết `Browse local tradies`.
- Tôn trọng `prefers-reduced-motion` (tắt mọi chuyển động/chuyển cảnh không cần thiết) và `forced-colors: active` (ẩn lớp nền trang trí `elevation.svg`).

---

## 4. Verification Plan

- [x] Chạy `npm run type-check`, `npm run lint`, `npm run build` trong `tradie-kite-web` (0 lỗi).
- [x] Kiểm tra ảnh chụp mới (`trade_roofing.jpg`, `trade_hvac.jpg`) trực tiếp bằng mắt trước khi đưa vào trang.
- [x] Khởi động lại server cục bộ tại `http://127.0.0.1:4319` với bản build mới, chụp ảnh toàn trang ở `1440 × 900`, `390 × 844`, kiểm tra tràn ngang ở `320 × 640` và kiểm tra Accessibility Tree (`orca browser snapshot --selector main`).
- [x] Xác nhận luồng tương tác: chuyển 3 tab so sánh cập nhật thứ tự `Tradie A → Tradie B → Tradie C`; nhập mô tả + mở bước 1; bấm `Back` khôi phục tiêu điểm về `Start Smart Match`; bấm `Plumbing` mở bước 1 với `PLUMBER` đã chọn; 0 lỗi console, 0 tràn ngang.
- [x] Kiểm tra `git diff --stat` xác nhận chỉ thay đổi các tệp thuộc phạm vi `/match` và ADR (`StitchIcon.tsx` đã hoàn nguyên sạch).

---

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ dự án (xác nhận `approve` trong cuộc trò chuyện).
- **Date approved:** 2026-12-30
- **Notes / Attached conditions:** Duyệt phương án A theo ADR-0141; chỉ chỉnh sửa trong phạm vi phần việc `/match`.
