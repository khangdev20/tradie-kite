# ADR-0111 — Vị trí tiêu đề và nút quay lại trên mobile

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Bốn tab gốc giữ tiêu đề hoặc danh tính bên trái, không thêm Back. Giữ hành vi riêng của lời chào Today và tên người dùng trên Profile.
- [x] Màn con trong stack dùng mũi tên trái. Giữ tiêu đề giữa màn hình khi đủ chỗ, kể cả khi có nút bên phải. Chỉ chuyển bố cục nếu tiêu đề hoặc nút sẽ bị cắt.
- [x] Dùng × khi đóng lớp phủ hoặc thoát chế độ chỉnh sửa tại chỗ. Giữ nguyên hành vi hủy, lưu, xác nhận và nơi quay về.
- [x] Thống nhất vị trí nút quay lại trong đăng nhập và thiết lập khi có bước trước hợp lệ. Không tạo đường lùi qua bước xác thực đã hoàn tất.

## Serious impacts

- [x] Người dùng có thể mất dữ liệu hoặc thoát sai màn nếu đổi cả biểu tượng lẫn hành vi. Giữ handler hiện tại và kiểm tra đường vào từ nhiều tab, thao tác vuốt, Back Android và biểu mẫu đang lưu.
- [x] Tiêu đề dài, chữ lớn và nút bên phải có thể chồng nhau. Ưu tiên hiển thị đủ thông tin và giữ vùng chạm.

## Metadata

- **Date created** 2026-12-27
- **Scope of impact** tradie-mate-app và packages/ui-native.
- **Related spec** [Mobile](../specs/2026-12-25-mobile-construction-style.md), [UI native](../specs/2026-12-02-ui-native-package.md), [ADR-0059](2026-12-21-mobile-header-and-ux-optimization.md), [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md).

## 1. Context & Problem to Solve

[Bảng đối chiếu có liên kết từng màn](../design/2026-12-27-header-audit/index.html) · [Ảnh tổng hợp](../design/2026-12-27-header-audit/headers.png)

Rà mã hiện tại và ảnh kiểm thử có sẵn ngày 26–27/12. Có 52 lượt đăng ký ngoài chế độ phát triển, gồm 43 trong bốn tab và 9 trong Auth. Ảnh có thêm 7 trạng thái. Đây là kiểm tra tĩnh, chưa kiểm thử từng đường điều hướng trên thiết bị.

| Nhóm | Quan sát | Đề xuất |
| --- | --- | --- |
| Today, Jobs, Invoices, Profile | Bốn tab gốc không có màn cha trong stack. Today và Profile có thanh thu gọn khi cuộn. ProfileMain và Account dùng chung [AccountScreen](../../tradie-mate-app/src/screens/profile/AccountScreen.tsx#L268), chỉ Account hiện Back. | Giữ phân biệt theo đường vào. |
| Customers, Supplies, Expenses, Notifications, Calendar | [NavHeader](../../packages/ui-native/src/components/ds/NavHeader.tsx#L98) chuyển sang trái khi tỷ lệ chữ từ 1,4 hoặc vùng giữa còn dưới 120 pt. Kết quả thấy rõ ở nhóm 03 của bảng ảnh. | Giữ giữa nếu đủ chỗ. Đưa hành động dài như Mark all read xuống dòng riêng khi cần, cho phép tiêu đề dài xuống dòng. |
| New job, Quick Job, Add expense, Snap a docket | Cả bốn dùng × với goBack trong stack. Add customer và tạo Invoice cùng kiểu mở nhưng dùng mũi tên. | Chuẩn hóa theo cách mở. Dùng mũi tên khi quay về màn trước. |
| Edit customer | [Nút trái](../../tradie-mate-app/src/screens/customers/CustomerDetailScreen.tsx#L276) đọc Cancel editing nhưng hiện mũi tên. Nhấn để thoát chỉnh sửa và ở lại hồ sơ. | Đổi thành × khi đang sửa. Giữ Back ở chế độ xem. |
| Account & Plan | [BillingPlan](../../tradie-mate-app/src/screens/profile/ProfileScreen.tsx#L245) ẩn Back và hiện Sign Out khi canGoBack() trả về false. Ảnh kiểm thử có Back. | Kiểm tra đường vào trực tiếp trước khi đổi. Không hiển thị Back vô hiệu. |
| Auth và onboarding | Register và Forgot password dùng mũi tên có nền. OTP dùng thanh trống với mũi tên, ABN căn giữa. TradeType, VerifyMobile và DocumentUpload có thể là bước bắt đầu khi khôi phục phiên qua [AuthNavigator](../../tradie-mate-app/src/app/navigation/AuthNavigator.tsx#L17). | Đồng bộ nút trên bước có thể quay lại. Giữ lối đăng xuất hoặc trở lại đăng nhập khi không có lịch sử. |

## 2. Proposed Options & Trade-offs

Ưu tiên sửa NavHeader và các màn con trong bốn tab trước, kiểm tra Auth riêng theo từng bước. Giữ cấu trúc navigator và các hàm điều hướng. Căn trái toàn bộ sẽ bỏ phân cấp giữa tab và màn con. Ép căn giữa mọi trường hợp có thể cắt chữ lớn.

## 3. Pre-Decision Human Accessibility & UX Audit

- **Semantics & Screen Reader** Một tiêu đề chính có nghĩa. Nhãn Back, Close và Cancel editing phải mô tả đúng kết quả. Ẩn thanh đã cuộn khỏi trình đọc khi có thanh thay thế.
- **Keyboard & Navigation** Giữ thứ tự focus, nút Back hệ thống, vuốt quay lại, trả focus khi đóng lớp phủ và bảo vệ dữ liệu chưa lưu.
- **Visual, Cognitive & Motor** Kiểm tra chữ đến 200%, vùng chạm tối thiểu 44 pt iOS và 48 dp Android, tương phản chữ 4,5:1 và biểu tượng 3:1. Giữ Reduce Motion.

## 4. Verification Plan

- [x] Kiểm tra màn hẹp, chữ lớn, giao diện sáng tối, có và không có hành động phải. So sánh ảnh cùng màn theo trạng thái.
- [ ] Kiểm tra chuyển đổi header trước và sau cuộn trên thiết bị thật.
- [ ] Kiểm tra đường mở từ tab, thông báo, liên kết, khôi phục phiên, biểu mẫu có thay đổi, VoiceOver và TalkBack.
- [x] Chạy type-check, lint, Jest trên app và kiểm thử thư viện UI sau khi triển khai.

### Kết quả ngày 27/12/2026

[Ảnh đối chiếu sau thay đổi](../design/assets/adr-0111/headers.png) gồm 18 trạng thái trên iPhone 14 Simulator và Pixel 6 Emulator. Các màn dùng dữ liệu mẫu và điều hướng mô phỏng. Bản sao ứng dụng dành riêng cho Simulator dùng metadata SDK 26 để tương thích với vòng đời UIScene. Cấu hình build của dự án được giữ nguyên.

- Trên iOS, mở Edit từ Customer details rồi nhấn × để trở về chế độ xem cùng khách hàng.
- Khi tăng cỡ chữ, Customers vẫn căn giữa với Add bên phải. Trên Android 320 dp ở mức 200%, Mark all read nằm bên phải trên hàng riêng.
- App đạt type-check và 523 kiểm thử. Lint có 18 cảnh báo, 0 lỗi. UI native đạt type-check, 438 kiểm thử và kiểm tra tương phản 12 bảng màu.
- Chưa xác minh toàn bộ đường điều hướng thật, vuốt quay lại, Back Android và trình đọc màn hình trên thiết bị.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Người dùng xác nhận “duyệt nhé, triển khai giúp tôi nhé” cho ADR-0111.
- **Date approved** 2026-12-27
