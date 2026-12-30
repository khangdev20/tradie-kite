# ADR-0105 — Chi phí, hàng đợi đồng bộ và lịch sử khách hàng

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Expenses nhóm theo ngày chi trên toàn bộ các trang đã tải. Giữ số tiền và GST cùng cột, giảm độ nổi của nút xóa.
- [x] Offline & sync hiển thị một khối thông tin gồm kết nối và số thay đổi chờ gửi. Chỉ hiện danh sách và thao tác khi có thay đổi.
- [x] Customer details dùng hàng phẳng cho hóa đơn và công việc. Dùng mã hóa đơn, số tiền, ngày theo trạng thái và nhãn trạng thái việc như ở Jobs.

## Serious impacts

- [x] Người giữ sổ có thể nhầm khoản cùng tên. Giữ nút xóa riêng và xác nhận bằng tên, số tiền và ngày. Không hiển thị tổng tháng khi còn trang chưa tải.
- [x] Thợ mất mạng có thể hiểu nhầm hàng đợi trống là đã sao lưu. Chỉ mô tả trạng thái biết được, giữ cảnh báo lỗi và xác nhận hủy dữ liệu.
- [x] Khi chữ lớn, tên và số tiền có thể bị cắt. Cho phép xuống dòng, đọc cả trạng thái và ngày bằng trình đọc màn hình.

## Metadata

- **Date created** 2026-12-27
- **Scope** tradie-mate-app, ba mục 3–5 trong [báo cáo](../../design/2026-12-27-list-audit/README.md) sau ADR-0104.
- **Related** [Quy tắc mobile](../../specs/2026-12-25-mobile-construction-style.md), ADR-0015, ADR-0047, ADR-0063, ADR-0091, ADR-0100 và ADR-0101.

## 1. Context & Problem to Solve

Ngày chi lặp trên từng hàng, màn đồng bộ báo trống hai lần và lịch sử trong hồ sơ khách dùng kiểu hiển thị khác danh sách gốc. Cần giúp người dùng đọc nhanh trong khi vẫn nhận ra đúng giao dịch.

## 2. Proposed Options & Trade-offs

Dùng lại tiêu đề ngày của danh sách hoạt động, cách ghi ngày hóa đơn và nhãn trạng thái việc. Giữ riêng cách bố trí lịch sử vì đã biết khách và không cần nút thu tiền. Dùng đường phân cách mảnh, giữ toàn bộ hàng có thể chạm. Không thay API, quyền, cách tính tiền, hàng đợi, biểu mẫu, liên hệ hoặc điều hướng.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Ngày là tiêu đề. Nhãn hàng chứa thông tin định danh, ngày, số tiền hoặc trạng thái. Thông báo thay đổi kết nối và hàng đợi bằng chữ. Không đọc lặp biểu tượng.

### 3.2. Keyboard & Navigation

Giữ thứ tự đọc, chỉ báo focus, nút quay lại và hộp thoại xác nhận native có thể hủy. Không thêm cử chỉ bắt buộc.

### 3.3. Visual, Cognitive & Motor

Dùng token sáng và tối, mục tiêu tương phản chữ 4,5:1 và biểu tượng 3:1. Vùng chạm ít nhất 44, ưu tiên 48 pt/dp. Giữ Reduce Motion, không thêm hoạt ảnh.

## 4. Verification Plan

- [x] Kiểm tra nhóm ngày qua hai trang, GST, quyền và xóa.
- [x] Kiểm tra kết nối, hàng đợi trống và có dữ liệu, thử lại, lỗi và xác nhận hủy.
- [x] Kiểm tra lịch sử, nhãn và điều hướng. Đối chiếu giao diện sáng, tối và chữ lớn.
- [x] Chạy type-check, lint và Jest trên mobile.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Người dùng — “duyệt cả 3 đợt, triển khai đợt 1 trước giúp tôi nhé”, sau đó “triển khai tiếp đợt 2 giúp tôi nhé”
- **Date approved** 2026-12-27

## 6. Kết quả kiểm tra

Trên iPhone 14 Simulator, iOS 27.2, dữ liệu mẫu cục bộ. Ảnh chữ lớn dùng Accessibility Medium và giao diện tối.

| Màn | Sáng | Tối, chữ lớn |
| --- | --- | --- |
| Expenses | [Hai ngày chi](../../design/assets/adr-0105/expenses.png) | [Số tiền và GST](../../design/assets/adr-0105/expenses-large.png) |
| Offline & sync | [Hàng đợi trống](../../design/assets/adr-0105/sync.png) | [Hai thay đổi chờ gửi](../../design/assets/adr-0105/sync-large.png) |
| Customer details | [Hóa đơn và công việc](../../design/assets/adr-0105/customer.png) | [Tiền lớn và tên dài](../../design/assets/adr-0105/customer-large.png) |

Khi [mất kết nối](../../design/assets/adr-0105/offline.png), giữ các mục chờ và ngày giờ lưu. Nút đồng bộ giải thích yêu cầu kết nối. Trong lúc gửi thủ công, khóa cả hai thao tác. Nếu hồ sơ hiện tại đồng bộ được 0 thay đổi, không báo đã gửi xong.

Type-check đạt. Lint có 0 lỗi và 18 cảnh báo. Jest đạt 515/515 bài trong 56 bộ. Các bài kiểm tra bao gồm nhóm cùng ngày qua hai trang, xác nhận xóa, trạng thái mạng và gửi lại, ngày thanh toán bị thiếu, nhãn trợ năng và đích điều hướng. Chưa kiểm chứng với API thật, VoiceOver, bàn phím ngoài, máy thật hoặc Android.
