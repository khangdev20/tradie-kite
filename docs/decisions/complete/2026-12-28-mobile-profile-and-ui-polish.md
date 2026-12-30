# ADR-0112 — Hoàn thiện giao diện mobile sau đợt rà soát ngày 28/12

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Đợt 1 đồng bộ sáu màn từ Profile. Account & Plan đặt gói, hạn mức và quản lý thanh toán cạnh nhau. Integrations phân cấp kết nối Xero. Team tách tên, vai trò và liên hệ. Settings nhóm theo chức năng và thu gọn chân trang. Appearance dùng mẫu xem trước và danh sách màu gọn. Your website hiển thị rõ trạng thái sắp ra mắt và giá.
- [x] Đợt 2 đồng bộ trường nhập, gợi ý, lỗi, khoảng cách và bàn phím cho New Job, Quick Job, Create Invoice, Add Expense, Register và onboarding.
- [x] Đợt 3 rà soát phản hồi khi nhấn, chuyển màn, cử chỉ bảng trượt, cuộn, trạng thái tải và rỗng, trợ năng và bố cục đáp ứng. Kiểm tra lại Today và Xero khi phóng to chữ.

## Serious impacts

- [x] Giữ hành vi thanh toán, quyền, xác nhận ngắt Xero, mời qua SMS và lưu theme. Không tự gán trạng thái kết nối khi tải lỗi. Mẫu website phải phân biệt được với website đang hoạt động.
- [x] Giữ đường quay về, dữ liệu khi nhập, thứ tự đọc và khả năng sử dụng khi tăng cỡ chữ. Mỗi đợt có kiểm tra riêng trước khi chuyển tiếp.

## Metadata

- **Date created** 2026-12-28
- **Scope of impact** tradie-mate-app. Đợt này chỉ triển khai sáu màn của đợt 1.
- **Related spec** [Audit](../../design/2026-12-28-react-native-audit/README.md), [Mobile](../../specs/2026-12-25-mobile-construction-style.md), [UI native](../../specs/2026-12-02-ui-native-package.md), [ADR-0015](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [Appearance](2026-12-21-vscode-style-theme-presets-and-appearance-settings.md), [Header](../2026-12-27-mobile-header-navigation-consistency.md).

## 1. Context & Problem to Solve

Người dùng cần xem nhanh gói, trạng thái và thao tác tiếp theo. Hạn mức hiện nằm sau danh sách công cụ. Trạng thái Xero tranh chỗ với tên dịch vụ. Số điện thoại nối sau nghề dễ gãy dòng. Nhãn thiết lập website dễ khiến người dùng hiểu rằng có thể đặt mua ngay.

## 2. Proposed Options & Trade-offs

### Option A (Proposed)

Tận dụng Screen, NavHeader, nhóm hàng, token màu và khoảng cách hiện có. Dành cả hàng cho nội dung dài, cho phép xuống dòng và giữ chi tiết phụ ở cấp thấp hơn. Đổi lại một số màn sẽ cần cuộn nhiều hơn ở cỡ chữ lớn. Không thay API, giá, dữ liệu, schema hay điều hướng.

### Option B

Thay cấu trúc hàng ở thư viện chung có thể giảm số kiểu trình bày cục bộ nhưng ảnh hưởng cả màn nằm ngoài đợt này. Giữ thay đổi trong phạm vi từng màn.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- [x] VoiceOver và TalkBack cần đọc tên, giá trị và trạng thái. Giữ nhóm radio và thông báo thay đổi giao diện. Ẩn hình trang trí, đặt tên cho bản mẫu.

### 3.2. Keyboard & Navigation

- [x] Giữ thứ tự tiêu điểm theo nội dung, Back, đóng hộp thoại và xác nhận trước thao tác nhạy cảm. Kiểm tra nhập số điện thoại và hủy lời mời.

### 3.3. Visual, Cognitive & Motor

- [x] Dùng màu ngữ nghĩa theo theme, kiểm tra WCAG AA, kèm nhãn chữ và dấu chọn. Giữ vùng chạm chung tối thiểu 44 × 44 pt trên iOS, hướng tới 48 × 48 cho điều khiển mới và Android. Tránh chiều cao chữ cố định. Giữ Reduce Motion và đường thao tác không cần cử chỉ.

## 4. Verification Plan

Chạy type-check, lint và Jest cho mobile. Đối chiếu sáng và tối trên iPhone Plus và Android 412 dp cỡ chữ mặc định. Kiểm tra thêm màn hẹp 320 dp ở 150%, lỗi tải Xero, liên hệ dài, theme, đường vào thanh toán và thông báo website. Tách bằng chứng mô phỏng khỏi kiểm thử dịch vụ thật.

## 5. Human Sign-off

Ngày 28/12/2026, người dùng duyệt cả ba đợt và giới hạn triển khai lần này ở đợt 1. “duyệt cả 3 đợt, triển khai đợt 1 trước giúp tôi nhé”

### Kết quả đợt 1 · 28/12/2026

- [So sánh trước và sau](../../design/assets/adr-0112/index.html) gồm 24 ảnh mới. Bộ mặc định là iPhone 14 Plus 428 × 926 pt sáng và Android 412 × 915 dp tối. Bộ bổ sung là iPhone 14 Plus Accessibility Medium và Android 320 dp 150%. Ba màn chưa có ảnh iOS chữ lớn trong audit cũ chỉ hiển thị ảnh mới.
- [Xero Android 150%](../../design/assets/adr-0112/android-Profile-Integrations.jpg) và [Xero iOS chữ lớn](../../design/assets/adr-0112/large-Profile-Integrations.jpg) hiển thị đủ tên và nút kết nối. Khi kiểm tra lỗi, màn chỉ cho thử lại. Màn Website trình bày thông báo sắp ra mắt trực tiếp, bỏ nút thiết lập vốn chỉ làm hiện thông báo.
- Type-check đạt. Lint 0 lỗi và 18 cảnh báo. Jest đạt 525 bài trong 56 bộ. Đã kiểm tra liên kết trong thư viện. Hình chụp dùng bundle QA với dữ liệu mẫu và điều hướng giả lập, bản sao ứng dụng iOS tạm đã điều chỉnh thông tin SDK cho simulator. Không thay đổi bản cài trên máy thật.
- Chưa chạy VoiceOver hoặc TalkBack trực tiếp, chưa giao dịch Stripe, kết nối Xero thật hay gửi SMS. Đợt 2 và 3 đã duyệt, chưa triển khai.

### Kết quả đợt 2 · 28/12/2026

Đã triển khai tám màn biểu mẫu theo [ADR-0113](2026-12-28-mobile-form-inputs.md). [Xem ảnh trước và sau cùng các trường hợp mở bàn phím](../../design/assets/adr-0113/index.html). Đợt 3 chưa triển khai.

### Kết quả đợt 3 · 28/12/2026

Đã triển khai đợt cuối theo [ADR-0114](2026-12-28-mobile-interaction-polish.md). [Mở 21 cặp ảnh](../../design/assets/adr-0114/index.html) hoặc [xem thao tác Today](../../design/assets/adr-0114/today.mp4).
