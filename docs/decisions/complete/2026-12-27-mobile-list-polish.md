# ADR-0106 — Hoàn thiện năm danh sách mobile sau đợt rà soát

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Earnings căn số tiền bên phải cho Recent và Payouts. Giữ tổng, biểu đồ, thiết lập và quyền xem.
- [x] Reviews bỏ vòng tròn trang trí, giữ điểm và giờ, thu gọn Reply. Customers đưa nguồn về cạnh thông tin phụ, giữ avatar và nút Invite độc lập.
- [x] Nearby Supplies ngăn các cửa hàng bằng đường kẻ mảnh. Deadlines ưu tiên tên việc trong Coming up, giữ ngày, trạng thái và cảnh báo dữ liệu mẫu.

## Serious impacts

- [x] Thợ có thể nhầm tiền dự kiến với tiền đã nhận. Giữ nhãn thời điểm, trạng thái bằng chữ và không suy diễn ngày nhận khi thiếu.
- [x] Thu gọn có thể gây chạm nhầm khách, trả lời sai đánh giá hoặc cắt chữ. Giữ định danh trong nhãn trợ năng, cho phép xuống dòng và tách mục tiêu chạm.
- [x] Người dùng có thể dựa vào dữ liệu minh họa. Giữ nguyên giới hạn bản đồ, giờ chưa biết và cảnh báo về hạn mẫu.

## Metadata

- **Date created** 2026-12-27
- **Scope** tradie-mate-app, năm màn cần chỉnh một phần trong [báo cáo rà danh sách](../../design/2026-12-27-list-audit/README.md), sau ADR-0104 và ADR-0105.
- **Related** [Quy tắc mobile](../../specs/2026-12-25-mobile-construction-style.md), ADR-0015, ADR-0063, ADR-0065, ADR-0070, ADR-0073, ADR-0085, ADR-0091 và ADR-0095.

## 1. Context & Problem to Solve

Hai nhóm ở Earnings đặt tiền ở hai đầu đối nhau. Các hàng đánh giá, khách và cửa hàng còn lặp biểu tượng, hàng phụ hoặc khung. Tên việc chưa nổi bật trong danh sách hạn.

## 2. Proposed Options & Trade-offs

Dùng cùng cách căn hàng tiền trong Earnings. Tùy chỉnh từng hàng ở bốn màn còn lại để giữ điều hướng, bộ lọc và các hành động riêng. Bố cục có thể cao hơn ở cỡ chữ lớn. Giữ nguyên mặc định thư viện UI, API, tính tiền, phân quyền và phạm vi dữ liệu.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Đọc rõ tiền, trạng thái, ngày và điểm. Phân biệt hóa đơn mở được với khoản trả chỉ đọc. Giữ tiêu đề, trạng thái bằng chữ, nhãn mời theo khách và nhãn trả lời theo đánh giá.

### 3.2. Keyboard & Navigation

Giữ thứ tự đọc và focus, chỉ báo focus trên hàng tương tác và thao tác đóng hộp thoại. Giữ chia sẻ và bản đồ native, không thêm cử chỉ bắt buộc.

### 3.3. Visual, Cognitive & Motor

Dùng màu theo theme với mục tiêu 4,5:1 cho chữ và 3:1 cho biểu tượng. Vùng chạm ít nhất 44, ưu tiên 48 pt/dp. Cho phép tên dài và tiền lớn xuống dòng. Không thêm chuyển động, giữ Reduce Motion.

## 4. Verification Plan

- [x] Kiểm tra số tiền, ngày, trạng thái, điều hướng hóa đơn và quyền payout.
- [x] Kiểm tra đánh giá, mở Reply, chọn khách và Invite riêng.
- [x] Kiểm tra giờ mở cửa, chỉ đường, hạn mẫu và thêm hạn cục bộ.
- [x] Chạy type-check, lint, Jest và đối chiếu giao diện trên Simulator.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Người dùng — “duyệt cả 3 đợt, triển khai đợt 1 trước giúp tôi nhé”, tiếp theo “triển khai tiếp đợt 3 giúp tôi nhé”
- **Date approved** 2026-12-27

## 6. Đối chiếu sau khi triển khai

Trên iPhone 14 Simulator, iOS 27.2, dùng dữ liệu mẫu cục bộ và vị trí mô phỏng. Ảnh giao diện tối dùng cỡ chữ Accessibility Medium. [Bản trước khi chỉnh](../../design/2026-12-27-list-audit/README.md) có thể khác vị trí cuộn và dữ liệu.

| Màn hình | Sáng | Tối, chữ lớn | Kết quả |
| --- | --- | --- | --- |
| Earnings | [Recent và Payouts](../../design/assets/adr-0106/earnings.png) | [Payouts](../../design/assets/adr-0106/earnings-large.png) | Hai danh sách căn cùng cột tiền. Khi chữ lớn, số tiền chuyển xuống dưới. Chỉ hóa đơn mở được chi tiết. |
| Reviews | [Điểm và Reply](../../design/assets/adr-0106/reviews.png) | [Điểm và giờ](../../design/assets/adr-0106/reviews-large.png) | Sao nhỏ cạnh điểm, hành động bằng chữ. Giữ bộ lọc, mở rộng nội dung và phản hồi đã gửi. |
| Customers | [Khách trùng tên](../../design/assets/adr-0106/customers.png) | [Tên và số tiền dài](../../design/assets/adr-0106/customers-large.png) | Nguồn nằm cùng nhóm với khu vực và số việc. [Invite](../../design/assets/adr-0106/invite-large.png) mở chia sẻ riêng. |
| Nearby Supplies | [Các cửa hàng](../../design/assets/adr-0106/supplies.png) | [Khoảng cách](../../design/assets/adr-0106/supplies-large.png) | Đường kẻ phân tách từng cửa hàng. Giữ chỉ đường, trạng thái mở, đóng và chưa biết giờ. |
| Deadlines | [Coming up](../../design/assets/adr-0106/deadlines.png) | [Danh sách hạn](../../design/assets/adr-0106/deadlines-large.png) | Tên việc đứng trước ngày, số ngày còn lại và cảnh báo mẫu vẫn hiển thị. |

Type-check và git diff --check đạt. Lint có 0 lỗi và 18 cảnh báo. Jest đạt 517/517 bài trong 56 bộ. Kiểm tra điều hướng, bộ lọc, gửi phản hồi, chia sẻ và bản đồ dùng mock. Chưa kiểm chứng trên Android, thiết bị thật, VoiceOver, bàn phím ngoài hoặc với API thật.
