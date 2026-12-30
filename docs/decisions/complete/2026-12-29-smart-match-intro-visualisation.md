# ADR-0140 · Minh họa trực quan và phân tầng bề mặt cho màn hình mở đầu Smart Match (`/match`)

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Bổ sung khung minh họa giao diện thu nhỏ (schematic UI preview, tĩnh và gắn nhãn mẫu rõ ràng) bên trong 3 thẻ “How Smart Matching works” để khách thấy trước cách nhập yêu cầu, so sánh tối đa 3 thợ và trạng thái chờ thợ xác nhận.
- [x] Bổ sung biểu tượng ngành nghề (`StitchIcon`, bổ sung 2 icon SVG nội bộ cho Roofing và Air conditioning) trong ô Soft Sage kèm mũi tên định hướng cho 5 nút “Popular service categories” để thể hiện rõ tương tác chọn nhanh.
- [x] Áp dụng phân tầng bề mặt của Brand Pack 01A cho màn hình mở đầu `/match`: nền Warm Ivory với chi tiết nền nhẹ phía sau biểu mẫu, dải Warm Sand (`#F5F1E6`) cho mục “How Smart Matching works”, huy hiệu số bước Kite Gold (`#FFCB4B`) chữ Forest Green (`#104B38`), và cân lại khoảng đệm trước footer để bỏ khoảng trắng thừa.
- [x] Giữ nguyên toàn bộ luồng dữ liệu, hành vi và ranh giới đã duyệt ở ADR-0082 và ADR-0133: một nút bắt đầu “Start Smart Match”, một liên kết thứ cấp “Browse local tradies”, không thêm % khớp, ETA, số liệu chưa kiểm chứng hay hồ sơ mẫu gây nhầm với dữ liệu thật.

## Serious impacts

- [x] Khách có thể hiểu nhầm hình minh họa so sánh thợ là danh sách thợ thật đang sẵn sàng nhận việc. Gắn nhãn “Example” rõ ràng, chỉ dùng cấu trúc sơ đồ trung tính (không dùng tên doanh nghiệp/cá nhân thật, không đặt nút gửi việc giả bên trong) và đặt `aria-hidden="true"` cho phần sơ đồ trang trí vì nội dung đầy đủ đã nằm trong tiêu đề và đoạn văn bản của thẻ.
- [x] Nền Kite Gold hoặc họa tiết trang trí sau biểu mẫu có thể làm giảm độ tương phản chữ nhỏ hoặc gây nhiễu khi dùng chế độ màu bắt buộc. Chỉ đặt chữ Forest Green (`#104B38`, tỷ lệ tương phản 6,65:1) trên nền Kite Gold (`#FFCB4B`), tuyệt đối không dùng chữ trắng trên vàng, giữ vùng chữ và biểu mẫu trên nền sạch, và ẩn trang trí nền khi bật `forced-colors` hoặc in.
- [x] Việc bổ sung icon và mũi tên vào 5 nút ngành nghề có thể đổi tên trợ năng hoặc thu hẹp vùng chạm ở màn hình 320 px. Đặt `aria-hidden="true"` cho toàn bộ SVG để tên trợ năng vẫn bắt đầu bằng tên ngành nghề (tương thích trình đọc màn hình và bộ kiểm thử `check-web-ux.mjs`), giữ vùng chạm tối thiểu `48 × 48 px` và kiểm tra xuống dòng ở 320 px và thu phóng 200%.

## Metadata

- **Date created:** 2026-12-29
- **Scope of impact:** `tradie-kite-web` (`app/match/MatchClient.tsx`, `components/stitch/StitchIcon.tsx`, `app/globals.css` nếu cần quy tắc `forced-colors`/print). Không thay đổi `tradie-kite-api`, `tradie-kite-app`, `tradie-kite-business` hay `packages/*`.
- **Related spec:** [Thành phần giao diện](../../specs/2026-11-30-ui-component-system-greenfield.md), [Web Design System v2](../../web_design_system_v2_spec.md), [Hướng dẫn sản phẩm](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md).
- **Related decisions:** [ADR-0015 Scope Freeze](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0076 Brand Pack 01A](2026-12-21-tradiekite-web-stitch-redesign.md), [ADR-0082 Smart Match](../2026-12-25-smart-match-live-ranking-and-availability.md), [ADR-0133 Làm rõ Smart Match](../2026-12-29-web-directory-retry-match-and-payment-example.md), [ADR-0139 Nền minh họa trang chủ](../2026-12-29-web-hero-background.md).

---

## 1. Context & Problem to Solve

Sau khi [ADR-0133](../2026-12-29-web-directory-retry-match-and-payment-example.md) hợp nhất nút bắt đầu trên `/match` về một nút xanh “Start Smart Match” và bỏ thẻ xanh/vàng trùng lặp, trang mở đầu Smart Match ([MatchClient.tsx](../../../tradie-kite-web/app/match/MatchClient.tsx)) trở nên phẳng và đơn điệu về thị giác:

1. **Thiếu visualization sản phẩm:** Cả 3 thẻ “How Smart Matching works” lẫn 5 thẻ “Popular service categories” chỉ là văn bản trên nền trắng viền mảnh, không có biểu tượng hay hình minh họa giao diện. Khách mới vào chưa hình dung trực quan được bảng so sánh thợ của Smart Match mang lại giá trị gì khác với tự duyệt danh bạ `/find`.
2. **Chưa khai thác phân tầng bề mặt của Brand Pack 01A:** Toàn bộ phần thân trang chỉ dùng một lớp Warm Ivory (`#FFFDF2`) với các thẻ trắng cùng sắc độ, kèm khoảng trống lớn phía dưới mục ngành nghề trước khi tới footer Deep Forest (`#082E23`).
3. **Thiếu tín hiệu tương tác ở 5 thẻ ngành nghề:** Bấm vào từng thẻ sẽ mở thẳng bước 1 của wizard với nghề đã chọn sẵn, nhưng giao diện hiện không có icon nhận diện ngành hay mũi tên định hướng nên dễ bị nhìn nhầm là khối thông tin tĩnh.
4. **Ràng buộc cần giữ nguyên:**
   - Theo **ADR-0015 B7** và **ADR-0082**: thanh toán trực tiếp cho thợ với 0% phí nền tảng, không có escrow, không phát việc hàng loạt, không hiển thị phần trăm khớp, giờ đến (ETA) hay số liệu chưa kiểm chứng.
   - Theo **ADR-0133**: giữ duy nhất một nút bắt đầu `Start Smart Match` (`aria-describedby="match-steps"`), một liên kết thứ cấp `Browse local tradies` tới `/find`, và giữ nguyên bộ chọn/hành vi kiểm thử trong [check-web-ux.mjs](../../../tradie-kite-web/scripts/check-web-ux.mjs).
   - Theo **ADR-0076**: giữ đúng bảng màu Brand Pack 01A (Warm Ivory, Warm Sand, Soft Sage, Forest Green, Deep Forest, Kite Gold), phông Manrope + Inter, không thêm thư viện ngoài hay tải ảnh nặng.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Minh họa Micro-UI thuần sản phẩm + phân tầng nền Brand Pack 01A

1. **Phần Hero (mở đầu `/match`):**
   - Giữ nguyên bố cục 2 cột trên desktop, 1 cột trên mobile, một `<h1>` (“Find the right local tradie.”), biểu mẫu `#intro-job` với một nút xanh `Start Smart Match` và liên kết `Browse local tradies` bên dưới.
   - Bổ sung 3 tín hiệu xác thực ngắn dạng hàng ngang gọn dưới dòng 0% phí nền tảng (`Compare up to 3 tradies`, `Verified licences shown`, `0% platform fee`) với icon `StitchIcon` (`sliders`, `verified`, `shield`) — bám đúng dữ kiện thật của ADR-0082.
   - Đặt một lớp nền trang trí tinh tế (lưới chấm nhẹ / mảng Soft Sage phía sau khung biểu mẫu, `aria-hidden="true"`, `pointer-events-none`, ẩn trong `forced-colors` và khi in) để tạo chiều sâu cho cột phải mà không ảnh hưởng chữ hay tiêu điểm.
   - Hiển thị lộ trình 4 bước thu gọn (`1. Job · 2. Suburb · 3. Timing · 4. Priority`) ngay trong chú thích dưới biểu mẫu (`#match-steps`) hoặc như thanh tóm tắt tĩnh không tương tác để làm rõ ý nghĩa câu “Four steps · No account needed”.

2. **Mục “How Smart Matching works” trên dải Warm Sand (`#F5F1E6`):**
   - Bọc toàn bộ section trong băng nền Warm Sand (`bg-warm-sand border-y border-border`) để tạo nhịp phân tách thị giác rõ ràng với phần Hero (Warm Ivory) và mục ngành nghề bên dưới.
   - Mỗi thẻ (`bg-surface-elevated rounded-[20px] border border-border p-6 shadow-card`) gồm:
     - Huy hiệu số bước `01` / `02` / `03` nền Kite Gold (`#FFCB4B`) chữ Forest Green (`#104B38`, tỷ lệ tương phản 6,65:1).
     - **Khung minh họa giao diện thu nhỏ (`aria-hidden="true"`)** đặt phía trên tiêu đề `h3`, không chứa phần tử tương tác để giữ thứ tự Tab sạch:
       - **Bước 01 (*Tell us about the job*):** Khung nhỏ mô phỏng các thẻ chọn `Plumbing`, `Paddington`, `Today` cùng đường nhập mô tả ngắn.
       - **Bước 02 (*Compare suitable tradies*):** Bảng so sánh thu nhỏ gắn nhãn `Example` với 2–3 cột dữ kiện đúng chuẩn ADR-0082 (`Call-out $0` vs `$65`, `Available now`, `Licence verified`, xếp hạng sao mẫu dạng thanh/biểu tượng) — **không có % khớp, không có ETA**.
       - **Bước 03 (*Request a job*):** Thẻ biên nhận thu nhỏ thể hiện trạng thái `Request sent · Waiting for tradie` cùng huy hiệu `Pay directly · 0% fee`.
     - Giữ nguyên tiêu đề `h3` và nội dung mô tả hiện có ngay dưới khung minh họa.

3. **Mục “Popular service categories” với biểu tượng & tín hiệu chọn nhanh:**
   - Bổ sung 2 biểu tượng SVG tuyến tính đồng bộ phong cách (`strokeWidth={1.85}`) vào [StitchIcon.tsx](../../../tradie-kite-web/components/stitch/StitchIcon.tsx): `roof` (cho Roofing) và `snowflake` hoặc `air-conditioning` (cho Air conditioning), kết hợp với 3 icon sẵn có `wrench` (Plumbing), `bolt` (Electrical), `hammer` (Carpentry).
   - Mỗi nút ngành nghề hiển thị ô icon `40 × 40 px` nền Soft Sage (`bg-soft-sage text-forest-green`), tên ngành, mô tả ví dụ và mũi tên `arrow-right` nhỏ ở góc trên phải để khách nhận biết ngay có thể bấm bắt đầu wizard với nghề đã điền sẵn.
   - Cân lại cấu trúc chiều cao/khoảng đệm của màn hình mở đầu (bỏ khoảng trắng thừa bất thường trước footer trên desktop) để bố cục chắc chắn từ trên xuống dưới.

- **Advantages:**
  - Giải quyết trực tiếp cảm giác đơn điệu bằng visualization gắn chặt với đúng chức năng thực tế của Smart Match.
  - Không thêm phụ thuộc ngoài, không tăng kích thước ảnh tải trang (0 KB ảnh raster mới), tốc độ hiển thị (LCP/CLS) tối ưu.
  - Không làm thay đổi API, trạng thái wizard hay các bộ chọn kiểm thử hiện có.
- **Disadvantages / Trade-offs:**
  - Minh họa dạng schematic micro-UI thiên về phong cách sản phẩm/công cụ, ít yếu tố ảnh chụp đời thực hơn so với trang chủ `/`.
  - Tăng nhẹ số lượng mã JSX trong `MatchClient.tsx` (có thể tách thành component cục bộ `MatchIntroVisuals` trong thư mục `app/match/` để giữ file dễ đọc).
- **Risks & mitigations:**
  - *Rủi ro hiểu nhầm dữ liệu thật:* Gắn nhãn `Example` rõ ràng trong minh họa so sánh, tránh mọi tên người thật hoặc nút bấm giả.
  - *Rủi ro vỡ bố cục ở 320 px hoặc zoom 200%:* Toàn bộ khung micro-UI dùng flex/grid linh hoạt, không đặt chiều rộng cứng lớn hơn container, kiểm tra trực tiếp trên 320 px, 390 px và 1.440 px.

### Option B (Alternative considered): Thêm ảnh chụp ngành nghề (`public/images/stitch/trade_*.jpg`) + khối Interactive Sample Comparison riêng

- **Reason for not choosing it:** Bộ ảnh hiện có trong `tradie-kite-web/public/images/stitch/` chỉ phủ 4 nghề (`plumbing`, `electrical`, `carpentry`, `landscaping`), còn thiếu `roofing` và `air conditioning` (`HVAC`). Ngoài ra, chèn ảnh lớn và một khối so sánh tương tác giả ngay trên trang mở đầu dễ làm trang nặng, phân tán sự chú ý khỏi form “What needs doing?” và dễ gây nhầm lẫn giữa hồ sơ mẫu với tìm kiếm thật (ADR-0082).

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- **HTML & ARIA:** Giữ nguyên `<main>`, một `<h1>` duy nhất (“Find the right local tradie.”), cấu trúc đề mục nối tiếp `<h1>` → `<h2>` (“How Smart Matching works”, “Popular service categories”) → `<h3>` (3 bước).
- **Minh họa trang trí:** Toàn bộ sơ đồ micro-UI, họa tiết nền, icon ngành nghề và mũi tên đều mang `aria-hidden="true"` (và `focusable="false"` trên SVG) để trình đọc màn hình không đọc lặp các mảnh chữ minh họa hay biểu tượng trang trí.
- **Tên trợ năng ổn định:** Nút CTA giữ tên chính xác `Start Smart Match` với `aria-describedby="match-steps"`; 5 nút ngành nghề dùng `<button type="button">` với tên trợ năng vẫn bắt đầu bằng tên ngành (`Plumbing`, `Electrical`, `Carpentry`, `Roofing`, `Air conditioning`). Không tạo nút hoặc liên kết giả bên trong hình minh họa.

### 3.2. Keyboard & Navigation
- **Thứ tự Tab & focus:** Giữ nguyên thứ tự Tab tự nhiên: `#intro-job` → `Start Smart Match` → `Browse local tradies` → 5 nút ngành nghề. Mọi phần tử tương tác giữ vòng tiêu điểm `:focus-visible` rõ nét (`2px solid #104B38`, offset `2px`).
- **Tương tác bàn phím:** Nhấn `Enter` trong `#intro-job` mở bước 1 giữ nguyên nội dung đã nhập; bấm `Back` ở bước 1 trả tiêu điểm về nút `Start Smart Match` như hiện tại. Lớp trang trí nền đặt `pointer-events: none` và không chặn thao tác.
- **Phím tắt:** Không thêm phím tắt tùy chỉnh.

### 3.3. Visual, Cognitive & Motor
- **Tương phản màu (WCAG AA):**
  - Chữ chính Ink (`#142D24`) và Forest Green (`#104B38`) trên Warm Ivory (`#FFFDF2`), White (`#FFFFFF`), Warm Sand (`#F5F1E6`), Soft Sage (`#E8F1E9`): đều vượt 4,5:1 (từ ~8:1 đến >13:1).
  - Huy hiệu bước Kite Gold (`#FFCB4B`) dùng chữ Forest Green (`#104B38`): đạt **6,65:1** (vượt chuẩn AA 4,5:1).
  - Chữ phụ Muted Green (`#52675E`) trên Warm Ivory/White/Warm Sand: đạt ≥ 4,5:1.
- **Vùng chạm:** Nút `Start Smart Match` tối thiểu `48 px` chiều cao; liên kết `Browse local tradies` tối thiểu `44 px`; 5 nút ngành nghề tối thiểu `48 × 48 px` (thực tế thẻ cao ≥ `116 px`).
- **Chuyển động & chế độ đặc biệt:** Mọi hiệu ứng hover/transition tuân thủ `motion-reduce:transition-none` / `@media (prefers-reduced-motion: reduce)`. Không dùng animation tự động chạy lặp. Họa tiết nền ẩn khi bật `@media (forced-colors: active)` và khi in (`@media print`).

---

## 4. Verification Plan

- [x] Chạy `npm run type-check`, `npm run lint`, `npm run build` trong `tradie-kite-web` (0 lỗi).
- [x] Kiểm tra luồng tương tác `/match` tương đương `scripts/check-web-ux.mjs` trên bản production cục bộ (một nút `Start Smart Match`, nhập mô tả + mở bước 1, `Back` khôi phục tiêu điểm về nút bắt đầu, bấm nút `Plumbing` điền sẵn `PLUMBER` và giữ mô tả).
- [x] Kiểm tra trực quan và Accessibility Tree qua `orca browser snapshot --selector main` cùng ảnh chụp toàn trang ở các kích thước `320 × 640`, `390 × 844`, `768 × 1024`, `1440 × 900` (0 lỗi console, 0 tràn ngang, vùng chạm đạt chuẩn).
- [x] Đối chiếu ảnh chụp trước và sau khi chỉnh sửa để xác nhận trang cân đối, không tràn ngang và không còn khoảng trống thừa trước footer.

---

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ dự án (xác nhận `APPROVED` trong cuộc trò chuyện).
- **Date approved:** 2026-12-29
- **Notes / Attached conditions:** Duyệt phương án A theo ADR-0140.
