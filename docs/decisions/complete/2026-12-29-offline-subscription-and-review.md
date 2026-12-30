# ADR-0127 · Đợt 8 · Khôi phục ngoại tuyến, thuê bao và duyệt hồ sơ

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Hoàn tất kiểm tra đợt 8 của ADR-0124 trên môi trường local tách biệt. Giữ hàng đợi theo tài khoản và hồ sơ, phân biệt đồng bộ hết với còn mục cần thử lại.
- [x] Đối chiếu thuê bao Free và Solo với khách hàng, giá và trạng thái từ Stripe. Cập nhật app sau khi quay về, kể cả khi hủy cuối kỳ. Cho người nộp hồ sơ biết giấy tờ cần sửa và thử lại khi chưa kiểm tra được trạng thái.

## Serious impacts

- [x] Mất hàng đợi hoặc gửi sai đơn vị có thể làm mất chứng từ. Chỉ xác nhận kết quả đúng hồ sơ, giữ thao tác chưa được xác nhận và bảo toàn khóa chống lặp.
- [x] Sự kiện đến muộn có thể cấp nhầm gói hoặc khiến thợ trả phí hai lần. Kiểm tra chủ tài khoản, tránh mở nhiều phiên thanh toán và chỉ lấy quyền từ Core.
- [x] Chỉ người vận hành qua công cụ nội bộ được xét duyệt. Trả về hướng dẫn sửa giấy tờ của chính người nộp, giữ kín danh tính người duyệt, mã hồ sơ, tệp và ghi chú nội bộ.

## Metadata

- **Date created** 2026-12-29
- **Scope of impact** Free và Solo · App, Core và kiểm thử tích hợp · TRAD-97. Loại trừ chuẩn bị TestFlight, phát hành, thay đổi dịch vụ thật và dữ liệu từ xa.
- **Related spec** [Phạm vi](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [xác thực](../../specs/2026-11-30-auth-flow.md), [mobile](../../specs/2026-12-25-mobile-construction-style.md), [kích hoạt Free](../2026-12-28-free-activation-and-job-start.md), [đồng bộ](../2026-12-28-calendar-offline-xero-and-release.md), [các đợt đã duyệt](../2026-12-28-accepted-quote-to-payment.md), [duyệt thủ công](../../qa/2026-12-28-onboarding-review.md).

## 1. Context & Problem to Solve

Hàng đợi có thể báo thành công khi một số mục đã dừng thử lại. App chưa nhận đúng đường dẫn trở về từ thuê bao trên Android. Trạng thái Free che mất gói cần xử lý thanh toán và hồ sơ bị từ chối chưa nêu lý do. Cần kiểm tra xuyên suốt sau khi mở lại ứng dụng, nhận callback và thay tài liệu.

## 2. Proposed Options & Trade-offs

### Option A · Hoàn thiện các luồng hiện có

Giữ MMKV, API đồng bộ, Stripe Checkout, cổng quản lý thuê bao và lệnh duyệt nội bộ. Đọc lại trạng thái theo phiên khi có kết nối. Chấp nhận phải chờ webhook trước khi có quyền Solo. Dùng tài khoản cơ sở dữ liệu giới hạn quyền và giả lập các dịch vụ bên ngoài. Giữ Free 30 việc mỗi tháng, Solo A$19 hoặc A$29, không mở thêm gói hay dùng thử.

### Option B · Tin trạng thái cục bộ ngay sau khi gửi

Phản hồi nhanh hơn nhưng không phát hiện thao tác bị từ chối hoặc thanh toán chưa được xác nhận.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Trạng thái đang chờ, lỗi và lý do nộp lại có chữ rõ ràng. Gắn nhãn thao tác với đúng tài liệu, thông báo thay đổi có chủ đích và tránh đọc lặp khi tải nền.

### 3.2. Keyboard & Navigation

Giữ thứ tự focus và Back, trở về app qua đường dẫn đã đăng ký. Đăng xuất vẫn tôn trọng lựa chọn giữ hay bỏ dữ liệu. Không điều hướng hoặc mở thanh toán tự động sau khi mở link.

### 3.3. Visual, Cognitive & Motor

Giữ tương phản AA, vùng chạm tối thiểu 44 × 44 và ưu tiên 48 × 48, cho phép chữ lớn xuống dòng. Không thêm hiệu ứng hoặc phụ thuộc màu để diễn đạt lỗi.

## 4. Verification Plan

- [x] Mất phản hồi, mở lại hàng đợi, đổi hồ sơ, thử lại và đối chiếu dữ liệu đã lưu.
- [x] Kiểm tra giá, checkout, cổng quản lý, webhook trùng và đến muộn, hủy cuối kỳ, hết quyền.
- [x] Từ chối, thay giấy tờ, kích hoạt đúng một lần, thử luồng tạo việc tới thu tiền bằng dữ liệu mẫu.
- [x] Type-check, lint, bộ test và [phạm vi kiểm thử thực tế](../../qa/2026-12-29-offline-subscription-review.md).

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Khang Vo
- **Date approved** 2026-12-29
- **Notes** Người dùng đã duyệt cả ba đợt 6–8 và yêu cầu triển khai đợt 8, chưa chuẩn bị TestFlight.
