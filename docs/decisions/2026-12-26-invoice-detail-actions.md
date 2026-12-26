# ADR-0089 — Đặt View PDF cạnh nội dung hóa đơn và thu gọn hàng thao tác

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Khi có thể thu tiền, chuyển View PDF lên cạnh tiêu đề Line items hoặc Summary trong Invoice Detail. Giữ số hạng mục cạnh tiêu đề.
- [x] Thay ba biểu tượng tròn bằng hai nút có biểu tượng bên trái nhãn. Giữ Get signature và Mark as paid trong phần cuộn, chỉ ghim một nút chính theo ADR-0083.
- [x] Riêng bản nháp, đặt Collect payment trên một hàng riêng sau các nút phụ và giữ Send invoice ở đáy.

## Serious impacts

- [x] Thợ có thể nhầm ghi nhận khoản đã nhận với thu tiền mới. Giữ hai nút riêng biệt, giữ bước chọn Cash hoặc Bank transfer, cảnh báo không thể hoàn tác và xác nhận số tiền trước khi ghi nhận.
- [x] Người dùng có thể ghi nhận hai lần khi tiền mặt đang chờ đồng bộ. Giữ điều kiện ẩn toàn bộ thao tác thu và ghi nhận, cùng thông báo hiện có.

## Metadata

- **Date created:** 2026-12-26
- **Scope of impact:** `tradie-mate-app/src/screens/invoices/InvoiceDetailScreen.tsx`, `InvoiceShortcuts.tsx` và kiểm thử liên quan
- **Related spec:** [Bố cục mobile §2.3](../specs/2026-12-25-mobile-construction-style.md) · [Native UI](../specs/2026-12-02-ui-native-package.md) · [Quy tắc thiết kế](../design/design-rules.json)
- **Prior decisions:** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) · [ADR-0063](2026-12-21-invoice-and-customer-management-upgrade.md) · [ADR-0083](2026-12-25-invoice-detail-construction-style.md)

## 1. Context & Problem to Solve

Trong [ảnh Invoice Detail](../design/2026-12-26-mobile-audit/shots/Invoices-InvoiceDetail.png), ba lối tắt giống nhau về màu và kích thước. Người dùng phải ghép từng biểu tượng với dòng chữ bên dưới. Get signature và Mark as paid đều liên quan đến việc hoàn tất hóa đơn, còn View PDF dùng để kiểm tra tài liệu.

![Bố cục đề xuất cho hóa đơn đã gửi, chưa ký](../design/assets/adr-0089/actions.png)

## 2. Proposed Options & Trade-offs

### Option A (Proposed) — Đặt View PDF trong khối hạng mục

Giữ đúng một lối mở PDF. Khi có thể thu tiền, đặt biểu tượng tài liệu và chữ View PDF ở đầu khối hạng mục. Giữ một vùng nhấn riêng và số lượng hạng mục cạnh tiêu đề khi có dữ liệu. Cho phép xuống hàng khi thiếu chỗ. Trên hóa đơn dài, người vừa cuộn đến cuối sẽ phải cuộn lên để xem PDF.

| Hóa đơn | Đầu khối hạng mục | Cuối phần cuộn | Nút ghim |
| --- | --- | --- | --- |
| Đã gửi hoặc quá hạn | View PDF | Get signature và Mark as paid | Collect payment |
| Nháp | View PDF | Get signature và Mark as paid, bên dưới là Collect payment | Send invoice |
| Đã thanh toán, đã hủy hoặc chờ đồng bộ tiền mặt | Không thêm nút | Không có lối tắt | View PDF |

Ẩn Get signature sau khi ký. Nếu chỉ còn Mark as paid trên hàng, nút chiếm trọn chiều ngang. Ưu tiên điều kiện chờ đồng bộ kể cả khi hóa đơn vẫn là bản nháp. Không đổi menu, thao tác ký, trạng thái mất mạng, xử lý tải hoặc lỗi, API, PDF hay kiểm tra quyền. Quyết định này độc lập với đề xuất cho danh sách ở ADR-0088.

### Option B — Giữ ba lối tắt trong một hàng

Đổi sang biểu tượng bên trái nhãn với cả ba nút sẽ thiếu chỗ trên màn hẹp. Đưa chúng vào menu làm tăng số lần chạm và khó tìm thao tác ghi nhận tiền mặt.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Tách nút View PDF khỏi tiêu đề và số hạng mục trong cây trợ năng. Đọc tên nút, gợi ý, trạng thái bận và vô hiệu hóa. Giữ mã hóa đơn trong nhãn Mark as paid. Ẩn biểu tượng trang trí. Giữ thông báo lỗi.

### 3.2. Keyboard & Navigation

Thứ tự đọc đi từ tiêu đề và PDF qua hạng mục, ngày, nút phụ rồi nút chính. Giữ tiêu điểm nhìn thấy được. Kiểm tra bàn phím ngoài, Back và Escape, giữ tiêu điểm trong bảng chọn phương thức và trả về Mark as paid khi đóng. Không thêm phím tắt.

### 3.3. Visual, Cognitive & Motor

Vùng nhấn tối thiểu 48 × 48 pt/dp, kể cả View PDF. Nút phụ nền xanh nhạt, chữ và biểu tượng cùng hàng. Chỉ nút chính dùng nền đậm trong nhóm này. Giữ token theo theme, chữ thường đạt 4,5:1 và biểu tượng thiết yếu đạt 3:1. Chuyển sang một cột khi chữ lớn hoặc màn hẹp. Không cắt nhãn, không thêm hoạt ảnh, tôn trọng Reduce Motion.

## 4. Verification Plan

- [x] Chạy type-check, lint và Jest với `--runInBand` ở app. Kiểm tra mỗi trạng thái chỉ có một nút PDF, ký đúng hóa đơn, không ghi nhận trước xác nhận và không nhấn lặp.
- [ ] So ảnh sáng và tối ở 320, 390 và 430 pt/dp, chữ 100% và 200%, hóa đơn dài, thiếu hạng mục, đã ký, đang tải, lỗi PDF, mất mạng và chờ đồng bộ. Kiểm tra vùng an toàn.
- [ ] Kiểm tra VoiceOver, TalkBack, bàn phím, vùng chạm và tiêu điểm khi hủy. Dùng dữ liệu mẫu, không ghi nhận khoản thật.

### Kết quả ngày 26/12/2026

Type-check đạt. Lint có 18 cảnh báo và 0 lỗi. Cả 488 bài kiểm thử trong 53 bộ đều đạt. Ảnh dưới đây dùng dữ liệu mẫu trên trình mô phỏng. Đã dùng Tab trên Android để kiểm tra thứ tự PDF, nội dung hóa đơn, ký và ghi nhận thanh toán. Đã mở bảng chọn phương thức và đóng bằng Back. Không thực hiện giao dịch. Chưa kiểm tra trực tiếp bằng VoiceOver hay TalkBack.

[iOS 390 pt](../design/assets/adr-0089/ios.png) · [iOS tối](../design/assets/adr-0089/ios-dark.png) · [Android 430 dp](../design/assets/adr-0089/android.png) · [Android 320 dp, chữ 200%](../design/assets/adr-0089/android-large.png)

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Người dùng
- **Date approved:** 2026-12-26
- **Notes / Attached conditions:** “duyệt cả hai, triển khai giúp tôi nhé” (ADR-0088 và ADR-0089).
