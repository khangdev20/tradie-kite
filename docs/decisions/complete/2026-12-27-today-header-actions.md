# ADR-0110 — Tinh gọn hàng ngày và thao tác trên Today

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Giữ ngày bên trái. Bỏ nền của Online, dùng chấm xanh và chữ 13 pt. Giữ cảnh báo rõ khi mất mạng hoặc còn dữ liệu chờ đồng bộ.
- [x] Dùng biểu tượng lịch và chuông nét mảnh 20 pt trên nền trong suốt ở cả đầu trang và thanh thu gọn. Đặt chấm chưa đọc màu hổ phách sát góc chuông.

## Serious impacts

- [x] Người dùng có thể khó nhận biết nút đồng bộ sau khi bỏ nền. Giữ chữ, phản hồi khi nhấn, vai trò nút và vùng chạm riêng.

## Metadata

- **Date created** 2026-12-27
- **Scope of impact** DashboardScreen trên mobile, riêng hàng ngày và thao tác dùng chung với thanh Today thu gọn.
- **Related spec** [Today](../../specs/2026-12-25-mobile-construction-style.md), [ADR-0067](2026-12-21-today-dashboard-comprehensive-upgrade.md), [ADR-0015](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md).

## 1. Context & Problem to Solve

Ba mảng nền cạnh nhau làm trạng thái kết nối nổi ngang với hai thao tác. Chấm xanh trên chuông dễ bị nhầm với trạng thái Online.

## 2. Proposed Options & Trade-offs

Dùng kiểu plain sẵn có của IconButton và giữ phản hồi nhấn. Giữ ngày đầy đủ nếu đủ chỗ và cho phép xếp dòng khi tăng chữ. Chỉ giảm kích thước vòng tròn vẫn để lại ba nền liền nhau. Giữ nguyên lời chào, nút tạo việc, nội dung đồng bộ và điều hướng.

## 3. Pre-Decision Human Accessibility & UX Audit

- **Semantics & Screen Reader** Giữ nhãn trạng thái, Calendar, Notifications và số chưa đọc. Chấm là phần trang trí. Giữ tiêu đề và thứ tự đọc.
- **Keyboard & Navigation** Giữ chỉ báo focus, đích bấm, cuộn về đầu trang và chỉ cho phép truy cập thanh đang hiển thị.
- **Visual, Cognitive & Motor** Đảm bảo chữ tương phản 4,5:1 và biểu tượng 3:1. Giữ vùng chạm riêng tối thiểu 44 pt trên iOS và 48 dp trên Android. Không thêm chuyển động.

## 4. Verification Plan

- [x] Kiểm tra ngày dài, cỡ chữ lớn, hai chế độ sáng tối, Online, Offline, chờ đồng bộ, có và không có thông báo chưa đọc, trước và sau cuộn.
- [x] Chạy type-check, lint và Jest cho mobile.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Người dùng xác nhận “duyệt nhé, triển khai giúp tôi nhé” cho ADR-0110.
- **Date approved** 2026-12-27

## 6. Kết quả

- Hai nút dùng DashboardButton để giữ vùng chạm 48 × 48 và chỉ báo focus khi biểu tượng giảm còn 20 pt. LargeTitle có thêm tùy chọn wrapEyebrow chỉ bật trên Today. Khi thiếu chỗ, nhóm thao tác tự xuống dòng trước khi ngày bị ngắt giữa từ.
- Kiểm tra với dữ liệu mẫu trên iPhone 14 Simulator, iOS 27.2. Dùng bản sao tạm khai báo SDK 26.0 như ADR-0109. Không thay đổi cấu hình build. Ảnh [Online có thông báo](../../design/assets/adr-0110/today.png), [đã đọc hết ở chế độ tối](../../design/assets/adr-0110/dark.png), [chờ đồng bộ](../../design/assets/adr-0110/queue.png), [ngoại tuyến với chữ lớn](../../design/assets/adr-0110/offline.png) và [sau khi cuộn](../../design/assets/adr-0110/compact.png).
- Type-check đạt ở app và ui-native. Jest đạt 519/519 kiểm thử app và 436/436 kiểm thử ui-native. Kiểm tra tương phản đạt ở 12 bảng màu. Lint app báo 18 cảnh báo, 0 lỗi.
