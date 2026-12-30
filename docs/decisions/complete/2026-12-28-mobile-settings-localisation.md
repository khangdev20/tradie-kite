# ADR-0115 — Thiết lập và ngôn ngữ trên mobile, đợt 4

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Đợt 4 mở được trợ giúp, quyền riêng tư và điều khoản từ Settings. Hiện phiên bản của bản cài đặt.
- [x] Phân biệt lựa chọn theo hệ thống với lựa chọn thủ công. Đổi ngôn ngữ trên dock iOS và Android, Today, Jobs, Invoices, Profile và Settings.
- [x] Giữ đợt 5 về hiệu năng danh sách và đợt 6 về kiểm tra trợ năng riêng.

## Serious impacts
- [x] Tài liệu tiếng Anh ở docs/legal là bản nháp. Giữ nguyên nội dung, tên pháp lý, cảnh báo và phiên bản. Không đổi cơ chế chấp thuận hay phát hành tài liệu công khai.
- [x] Giữ mã trạng thái, tên tuyến, dữ liệu khách hàng, đơn vị AUD, thời điểm và tham số API độc lập với ngôn ngữ.

## Metadata
- **Date created** 2026-12-28
- **Scope of impact** tradie-mate-app và các nhãn dùng chung trong ui-native nếu cần.
- **Related spec** [ADR-0112](2026-12-28-mobile-profile-and-ui-polish.md), [ADR-0114](2026-12-28-mobile-interaction-polish.md), [Phạm vi ra mắt](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [Tài liệu](../2026-11-29-legal-documents-terms-privacy-community.md), [Mobile](../../specs/2026-12-25-mobile-construction-style.md), [Audit](../../design/2026-12-28-react-native-audit/README.md).

## 1. Context & Problem to Solve
Settings hiển thị ba liên kết dưới dạng chữ tĩnh và ghi cố định phiên bản. Hai địa chỉ công khai mặc định trả về HTTP 404. Lựa chọn ngôn ngữ chưa bao phủ bốn tab chính và không thể nhận biết đang theo ngôn ngữ hệ thống.

## 2. Proposed Options & Trade-offs
### Option A
Dùng điều hướng hiện có để đọc trợ giúp và tài liệu ngoại tuyến, giữ nguồn Markdown duy nhất. Nội dung đi theo từng bản phát hành. Lấy phiên bản qua module native đã cài, ẩn khi không xác định được. Dùng i18next và kho tùy chọn hiện có để đổi nhãn, bộ lọc, ngày giờ và mô tả trợ năng. Không dịch tên riêng hay nội dung do người dùng nhập.
### Option B
Mở liên kết ngoài giúp cập nhật nhanh hơn nhưng hiện không có trang đích hoạt động. Thêm thư viện phiên bản mới sẽ cần thay bản native khi đã có dữ liệu tương đương.

## 3. Pre-Decision Human Accessibility & UX Audit
### 3.1. Semantics & Screen Reader
- [x] Đặt vai trò và nhãn cho liên kết, đề mục, lựa chọn đơn và trạng thái đã chọn. Giữ tên bản ngữ để có thể chuyển lại.
### 3.2. Keyboard & Navigation
- [x] Dùng điều hướng native và nút quay lại. Giữ thứ tự đọc, thao tác bằng bàn phím và nút Back hệ thống, không phụ thuộc cử chỉ.
### 3.3. Visual, Cognitive & Motor
- [x] Dùng màu WCAG AA, cho phép xuống dòng khi chữ lớn, vùng nhấn tối thiểu 44 pt iOS và 48 dp Android. Tôn trọng giảm chuyển động của hệ thống.

## 4. Verification Plan
Kiểm tra thay đổi ngôn ngữ khi màn hình đang mở, khôi phục lựa chọn, hai dock, lọc theo ngày và trạng thái, phiên bản, tài liệu. Chạy type-check, lint, Jest và đối chiếu màn hình điện thoại cỡ lớn.

## 5. Human Sign-off
Người dùng xác nhận ngày 28/12/2026 “duyệt cả 3 đợt, triển khai đợt 4 trước giúp tôi nhé”. Chỉ triển khai đợt 4 trong thay đổi này.

## 6. Kết quả ngày 28/12/2026

- [Thư viện 40 ảnh gốc](../../design/assets/adr-0115/index.html) gồm 13 cặp màn hình tiếng Trung giản thể, sáu màn tiếng Anh trên iOS, sáu màn chữ 150% trên Android và hai ảnh đối chiếu thiết lập. Đã kiểm tra liên kết và kích thước 1284 × 2778 px trên iPhone 14 Plus và 1236 × 2745 px trên Android.
- Đã nhấn Language từ Settings, đổi English sang 简体中文 rồi chọn 跟随系统 trên Android. Dấu chọn chuyển về System default, giao diện trở về tiếng Anh. Đã mở Privacy từ Settings. Cả hai thiết bị thử đều hiển thị phiên bản cài đặt 1.0. Đã điều chỉnh cột thời lượng ở Today và Jobs sau khi thấy chữ cuối xuống dòng.
- Kiểm thử tự động bao phủ đọc phiên bản khi có và thiếu dữ liệu native, chọn ngôn ngữ và khôi phục theo hệ thống, hai dock, số tiền, lịch làm việc, bộ lọc hóa đơn, hồ sơ, màn trợ giúp và ba tài liệu. Đã tạo gói JavaScript production từ index.js cho iOS và Android. Cả hai đều chứa đủ ba tài liệu.
- Type-check đạt cho cả hai workspace. Mobile đạt 544 kiểm thử trong 59 bộ, lint có 0 lỗi và 18 cảnh báo. UI native đạt 440 kiểm thử trong 45 bộ và 32 cặp tương phản trên mỗi bảng trong 12 bảng màu.
- Bộ chụp dùng dữ liệu, điều hướng và dịch vụ mô phỏng. Bản sao ứng dụng trên iOS Simulator dùng thông tin SDK 26 trong bộ thử. Chưa cài lên điện thoại thật, gửi email, kiểm tra VoiceOver hoặc TalkBack. Chưa dịch toàn bộ các màn chi tiết.
- Help dùng địa chỉ hỗ trợ hiện có ở chân trang web. Do /privacy và /terms trên tên miền mặc định trả về 404 khi kiểm tra, Settings mở tài liệu nội bộ từ docs/legal. Đây là các bản nháp tiếng Anh còn tên TradieMate và thông tin liên hệ chờ hoàn thiện. Cần duyệt nội dung trước khi phát hành. Không thay đường dẫn ở đăng nhập và đăng ký, không thay luồng xác nhận điều khoản.
