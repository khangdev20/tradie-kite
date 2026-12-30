# ADR-0113 — Biểu mẫu mobile, đợt 2 của ADR-0112

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Thống nhất trọng lượng chữ nhập, gợi ý, khoảng cách, phản hồi tại trường và chuyển tiêu điểm cho New Job, Quick Job, Create Invoice, Add Expense, Register và ba bước onboarding.
- [x] Cho nhãn ngày, họ tên và trạng thái tài liệu đủ chỗ khi tăng cỡ chữ. Bố trí yêu cầu còn thiếu trong vùng cuộn. Giữ hành động chính và luồng quay về.

## Serious impacts
- [x] Sai tiền hoặc mất nội dung khi chuyển trường ảnh hưởng trực tiếp tới người dùng. Giữ cách tính GST, kiểm tra toàn bộ chuỗi giá trước khi thêm dòng, giữ dữ liệu khi gửi lỗi và giữ cơ chế chống gửi trùng.
- [x] Tránh che lỗi, nút và trường cuối khi bàn phím mở. Giữ luật xác minh ABN, đồng ý điều khoản, thứ tự bước và quyền máy ảnh.

## Metadata
- **Date created** 2026-12-28
- **Scope of impact** tradie-mate-app
- **Related spec** [ADR-0112](2026-12-28-mobile-profile-and-ui-polish.md), [Mobile](../../specs/2026-12-25-mobile-construction-style.md), [Audit](../../design/2026-12-28-react-native-audit/README.md), [ADR-0015](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), ADR-0066, ADR-0069, ADR-0084 và ADR-0111.

## 1. Context & Problem to Solve
Nhãn Date bị cắt, họ tên tranh chỗ và phần ghim bên dưới có thể chiếm nhiều diện tích khi mở bàn phím. Biểu mẫu có cách hiển thị ví dụ và lỗi chưa thống nhất.

## 2. Proposed Options & Trade-offs
### Option A (Proposed)
Dùng TextField và các thành phần có sẵn, đo vị trí trường đang nhập khi mở bàn phím. Giữ cách chọn lịch, thanh tổng tiền, ô nhập số tiền lớn và từng bước đăng ký. Cho phép cuộn thêm ở màn hẹp.
### Option B
Đổi ListRow và bàn phím cho toàn bộ app ảnh hưởng các màn ngoài đợt đã duyệt. Tránh thay đổi toàn cục này.

## 3. Pre-Decision Human Accessibility & UX Audit
### 3.1. Semantics & Screen Reader
- [x] Nhãn cố định, thông báo lỗi bằng chữ và gợi ý đọc được. Giữ trạng thái radio, checkbox và thứ tự VoiceOver, TalkBack.
### 3.2. Keyboard & Navigation
- [x] Next đến trường kế, Done kết thúc nhập. Giữ thao tác chạm thay thế với bàn phím số. Kiểm tra cuộn khi có lỗi và quay lại không mất dữ liệu.
### 3.3. Visual, Cognitive & Motor
- [x] Dùng token màu theo theme cho tương phản WCAG AA. Vùng bấm 44 pt trên iOS và 48 dp trên Android, ưu tiên 48 cho thao tác bố trí lại. Tôn trọng Reduce Motion, tránh cuộn tự động khi đã nhìn đủ trường.

## 4. Verification Plan
Type-check, lint, Jest, ảnh mặc định trên iPhone Plus và Android 412 dp. Thử thêm màn hẹp chữ lớn cùng lỗi nhập và bàn phím.

## 5. Human Sign-off
Người dùng đã duyệt ba đợt trong ADR-0112 và yêu cầu ngày 28/12/2026 “triển khai tiếp đợt 2 giúp tôi nhé”.

## 6. Kết quả ngày 28/12/2026

- [So sánh trước và sau](../../design/assets/adr-0113/index.html) có 32 ảnh mới cho 8 màn và 6 ảnh thử nhập liệu. Mặc định dùng iPhone 14 Plus 428 × 926 pt sáng và Android 412 × 915 dp tối. Có thêm iPhone Accessibility Medium và Android 320 dp với chữ 150%. Sáu màn thiếu ảnh cũ iOS chữ lớn chỉ hiện ảnh sau.
- Android 320 dp đã thử chọn ngày, nhập nhà cung cấp, chuyển từ họ dài sang email, báo lỗi email và sửa đơn giá. Giá sai [15.50.2](../../design/assets/adr-0113/invoice3.jpg) được giữ nguyên để sửa. Đổi về [15.50](../../design/assets/adr-0113/invoice2.jpg) rồi thêm một đơn vị cho tổng $17.05 gồm GST. Thử trên bản nháp, chưa gửi hóa đơn.
- Type-check đạt, lint 0 lỗi và 18 cảnh báo, Jest đạt 529 bài trong 56 bộ. Kiểm tra đủ 64 liên kết ảnh.
- Bộ ảnh dùng dữ liệu và điều hướng mô phỏng trên simulator và emulator. Bản sao iOS tạm điều chỉnh thông tin SDK để chạy trên simulator. Đã chụp riêng Register và ABN vì khi công cụ chuyển màn liên tục trên iOS, chữ gợi ý đôi lúc lệch dọc. Chưa xác nhận hiện tượng này trên máy thật. Chưa kiểm tra VoiceOver, TalkBack, SMS, xác minh ABN hay máy ảnh thật.
