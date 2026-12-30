# ADR-0161 · Khung iPhone cho ảnh ứng dụng trên trang chủ
**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Dùng chung khung iPhone màu graphite cho hóa đơn ở đầu trang và năm ảnh trong “One job. From start to paid.”.
- [x] Chọn A, thêm Dynamic Island vào khoảng trống giữa giờ và pin. Đây là ngoại lệ duy nhất đối với quy định về phần khuyết màn hình trong ADR-0135. Phương án B giữ nguyên vùng này.
- [x] Giữ nguyên năm ảnh PNG, liên kết “View full size”, kích thước chữ trong ảnh và cách chuyển bước.

## Serious impacts
- [x] Người xem có thể mất thông tin nếu viền hoặc camera che nội dung. Đặt viền ngoài màn hình và kiểm tra cả năm thanh trạng thái. Ẩn phần trang trí khi không đủ chỗ.
- [x] Người dùng bàn phím hoặc cảm ứng có thể bị cản trở nếu khung chồng lên vùng bấm. Giữ khung ngoài thứ tự Tab, không bắt sự kiện và đo lại các vùng bấm ở màn hình hẹp.

## Metadata
- **Date created** 30/12/2026 · TRAD-190
- **Scope of impact** Trang chủ `tradie-kite-web`, phần mở đầu và ví dụ công việc A$485. Giữ nguyên app, API, trạng thái giao dịch mẫu và nội dung trang.
- **Related spec** [Giao diện](../../specs/2026-11-30-ui-component-system-greenfield.md), [Design System v2](../../web_design_system_v2_spec.md), [Sản phẩm](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md).
- **Related decisions** [ADR-0015](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0135](../2026-12-29-web-home-cta-and-app-screens.md), [ADR-0136](../2026-12-29-web-landing-page-design.md), [ADR-0137](../2026-12-29-web-home-motion.md), [ADR-0139](../2026-12-29-web-hero-background.md).

## 1. Context & Problem to Solve

Chủ dự án muốn đặt khung iPhone quanh hai ảnh đã chỉ ra. [Bản hiện tại](../../qa/2026-12-30-web-walkthrough-blue/index.html) dùng cùng ảnh INV-0148 ở đầu trang và bước 4. Mỗi bước còn lại có một ảnh iOS khác. Ảnh chụp trên iPhone 17 Simulator có tỷ lệ 1206 × 2622 và chừa khoảng trắng ở giữa thanh trạng thái. ADR-0135 yêu cầu giữ ảnh gốc và không thêm tai thỏ.

## 2. Proposed Options & Trade-offs

### A · Viền graphite và Dynamic Island

[Xem bản minh họa tĩnh cho Job và Invoice](../../design/2026-12-30-web-iphone-frame/option-a.png)

Đặt viền graphite mảnh bao quanh kính đen, bo góc theo chiều rộng màn hình, có phím cạnh và bóng đổ nhẹ. Dynamic Island là một hình thuôn nhỏ màu đen ở chính giữa khoảng trống của thanh trạng thái. Theo yêu cầu bổ sung, thêm thanh vuốt Home màu đen nằm giữa vùng trống dưới cùng, bên dưới mọi nút của app. Giữ nguyên đồng hồ và pin. Hình người thợ và bố cục trang giữ nguyên.

Dùng lớp trang trí CSS dùng chung, không thêm thư viện, JavaScript hay yêu cầu tải ảnh khung. Khung đi cùng hóa đơn trong chuyển động đầu trang và đứng yên khi đổi bước. Giữ vùng hiển thị ảnh, tỷ lệ và cách tải hiện tại. Trên màn hình hẹp, ưu tiên giữ khoảng cách với liên kết và giảm độ dày của viền. Nếu ảnh lỗi, giữ thông báo và ẩn chi tiết camera.

Ưu điểm là người xem nhận ra iPhone ngay cả khi hình thu nhỏ. Cần kiểm tra lại vùng camera mỗi khi đổi bộ ảnh hoặc tỷ lệ màn hình.

### B · Chỉ bao viền ngoài

[Xem cùng hai ảnh với thanh trạng thái nguyên bản](../../design/2026-12-30-web-iphone-frame/option-b.png)

Giữ cùng khung và phím cạnh, bỏ Dynamic Island. B phù hợp nếu ưu tiên thanh trạng thái hoàn toàn nguyên bản theo ADR-0135. Dáng máy ít đặc trưng hơn khi thu nhỏ.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Chỉ ảnh thật có văn bản thay thế. Khung và phím cạnh thuần trang trí, không có vai trò điều khiển. Giữ nguyên cấp tiêu đề, chú thích công việc mẫu, thông báo số tiền và tên liên kết xem ảnh gốc.

### 3.2. Keyboard & Navigation

Giữ Tab, Shift+Tab, các phím mũi tên, Home, End, Enter và Space. Không thêm đích lấy tiêu điểm hoặc lớp bắt thao tác. Kiểm tra viền tiêu điểm khi đổi bước, mở ảnh và quay lại.

### 3.3. Visual, Cognitive & Motor

Giữ tương phản WCAG AA tối thiểu 4,5:1 cho chữ thường và 3:1 cho chữ lớn, thành phần tương tác và viền tiêu điểm. Vùng chạm tối thiểu 44 × 44 px, ưu tiên 48 × 48 px. Kiểm tra zoom 200%, không cuộn ngang, không che giờ, sóng, pin hoặc nút. Ẩn trang trí khi in và ở chế độ màu bắt buộc. Không thêm chuyển động. Tiếp tục tôn trọng `prefers-reduced-motion`.

## 4. Verification Plan

- [x] Sau khi duyệt, chạy type-check, lint, build và bộ hồi quy web trên Chromium và WebKit.
- [x] Kiểm tra ảnh đầu trang và cả năm bước ở 320, 390, 768, 1024 và 1440 px. Đối chiếu ảnh gốc mở riêng, trạng thái tải chậm và ảnh lỗi.
- [x] Xem cây trợ năng bằng Playwright, kiểm tra bàn phím, cảm ứng, giảm chuyển động, màu bắt buộc và phóng to. Ghi rõ kết quả và giới hạn của thử nghiệm trên thiết bị thật.

[Kết quả TRAD-190 và ảnh chụp](../../qa/2026-12-30-web-iphone-frame/index.html) · Bản web `c9a4ad7`. Đã xác minh khung có thanh Home trên Chromium và WebKit, mỗi trình duyệt đạt 54/54. Chưa thử VoiceOver hay chạm trên thiết bị thật. Khi ép riêng cỡ chữ lên 200%, thanh điều hướng và mục Industries có thể tràn ở một số chiều rộng. Hai khu vực có khung máy vẫn vừa màn hình.

## 5. Human Sign-off
- **Decision** `APPROVED`
- **Approver** Chủ dự án xác nhận trong cuộc trò chuyện
- **Date approved** 30/12/2026
- **Notes / Attached conditions** “Duyệt A · Viền graphite và Dynamic Island”. Áp dụng ở đầu trang và cả năm bước. Chủ dự án yêu cầu thêm thanh vuốt ở đáy màn hình trong ảnh phản hồi tiếp theo.
