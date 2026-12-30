# ADR-0114 — Tương tác và trợ năng mobile, đợt 3 của ADR-0112

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Tách hàng ngày và thao tác của Today khi cần thêm chỗ. Kiểm tra lại Xero với tên dài, cỡ chữ lớn và trạng thái lỗi.
- [x] Dùng lại chuyển màn native, giảm chuyển động theo hệ thống, phản hồi nhấn, cuộn, kéo bảng và phản hồi tải, trống.
- [x] Hủy thao tác vuốt công việc nếu cử chỉ hoặc hiệu ứng bị ngắt.

## Serious impacts
- [x] Vô tình xác nhận có thể thay đổi trạng thái công việc. Giữ ngưỡng vuốt, thao tác kích hoạt bằng trình đọc màn hình và kiểm tra khi hủy.
- [x] Kéo nhầm làm mất lựa chọn chưa áp dụng. Giới hạn vùng kéo khi có danh sách cuộn, giữ nút đóng và không áp dụng khi hủy.

## Metadata
- **Date created** 2026-12-28
- **Scope of impact** tradie-mate-app, packages/ui-native
- **Related spec** [ADR-0112](2026-12-28-mobile-profile-and-ui-polish.md), [ADR-0110](2026-12-27-today-header-actions.md), [ADR-0015](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [Mobile](../../specs/2026-12-25-mobile-construction-style.md), [UI native](../../specs/2026-12-02-ui-native-package.md), [Audit](../../design/2026-12-28-react-native-audit/README.md).

## 1. Context & Problem to Solve
Today bị che khi phóng to chữ. Bảng thao tác và bộ lọc có cách đóng khác nhau. Cần bảo đảm chuyển trạng thái, tải dữ liệu và cuộn không làm mất hướng thao tác.

## 2. Proposed Options & Trade-offs
### Option A
Tận dụng Animated, PanResponder và native stack. Dùng chung xử lý di chuyển theo trục, ngắt cử chỉ và giảm chuyển động. Tăng chiều cao khi thiếu chỗ, chấp nhận cần cuộn thêm.
### Option B
Thay thư viện cử chỉ toàn app sẽ cần kiểm tra lại tất cả luồng native. Chưa có số liệu chứng minh cần thay. Giữ nguyên API, cấu trúc điều hướng và dock.

## 3. Pre-Decision Human Accessibility & UX Audit
### 3.1. Semantics & Screen Reader
- [x] Giữ nhãn, trạng thái bận, tiêu đề, thao tác thay thế và ẩn phần trang trí.
### 3.2. Keyboard & Navigation
- [x] Giữ Back, Escape, nút đóng và tiêu điểm khi quay về. Không bắt buộc vuốt để đóng.
### 3.3. Visual, Cognitive & Motor
- [x] Dùng token tương phản WCAG AA, vùng chạm tối thiểu 44 pt iOS và 48 dp Android cho điều khiển điều chỉnh. Giữ phản hồi tĩnh khi giảm chuyển động.

## 4. Verification Plan
Chạy type-check và Jest ở mobile cùng ui-native, lint mobile, kiểm tra tương phản. So sánh màn lớn mặc định với chữ lớn, kiểm tra cử chỉ hủy, trạng thái trống và lỗi.

## 5. Human Sign-off
Người dùng đã duyệt cả ba đợt trong ADR-0112 và yêu cầu “triển khai tiếp đợt 3 giúp tôi nhé” ngày 28/12/2026.

## 6. Kết quả ngày 28/12/2026

- [Thư viện](../../design/assets/adr-0114/index.html) gồm 21 cặp ảnh với 29 ảnh mới. Đã kiểm tra 42 đường dẫn ảnh và [video Today](../../design/assets/adr-0114/today.mp4). Bộ mặc định dùng iPhone 14 Plus 428 × 926 pt và Android 412 × 915 dp.
- Trên Android 320 dp chữ 150%, đã nhấn nút tạo việc, vuốt ngắn để bảng trở lại, vuốt dài để đóng, cuộn đến cuối rồi nhấn Today để về đầu. Đã kiểm tra tên dài, ngoại tuyến và hàng đợi. Vuốt ngang xem được Due date. Đổi Unpaid thành Paid rồi đóng bộ lọc bằng cử chỉ giữ nguyên Unpaid. Đã thử nút đóng riêng.
- Trên Android 412 dp, kéo xuống đóng lịch Quick Job. Vuốt một phần thanh bắt đầu di chuyển ở Job Detail giữ nguyên Confirmed. Vuốt qua ngưỡng chuyển sang On the way với API mẫu. Kiểm thử tự động bao phủ ngắt hiệu ứng, hủy thao tác, chống kích hoạt lặp và tùy chọn giảm chuyển động.
- Kiểm tra lại Xero ở trạng thái đã kết nối với tên dài, chưa kết nối, đang tải và lỗi. Today ngày trống chỉ hiện một lời nhắc tạo việc. Khi Xero chưa xác định được trạng thái, giao diện cho thử lại và không hiện thao tác kết nối.
- Type-check đạt ở cả hai workspace. Jest mobile đạt 530 bài trong 57 bộ, ui-native đạt 440 bài trong 45 bộ. Lint mobile có 0 lỗi và 18 cảnh báo. Kiểm tra tương phản đạt 32 cặp trên mỗi bảng trong 12 bảng màu.
- Bộ thử dùng điều hướng, dịch vụ và dữ liệu mô phỏng. Đã chỉnh riêng bộ thử để ổn định tham chiếu hàng đợi và bổ sung sự kiện tab khi quay video. Bản sao ứng dụng iOS tạm dùng thông tin SDK 26 để chạy trên Simulator. Chưa xác minh chuyển màn trên máy thật, VoiceOver, TalkBack, tốc độ khung hình, kết nối Xero, GPS hay SMS thật.
