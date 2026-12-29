# ADR-0098 — Invoice Detail với bố cục biên lai

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Ghép phần tổng tiền, khách hàng, công việc và chi tiết hóa đơn thành một khối liên tục. Giữ RoofFrame có đường mái vàng bên phải Total.
- [x] Căn thẳng cột tiền, dùng đường đứt nhẹ trước phần cộng tiền và mép răng cưa nhỏ ở chân hóa đơn. Giữ các nút thao tác bên ngoài.

## Serious impacts

- [x] Khách hoặc thợ có thể hiểu nhầm hóa đơn chưa trả là chứng từ thanh toán. Giữ tiêu đề Invoice, mã và trạng thái bằng chữ ở đầu. Không thêm dấu Paid hoặc đổi tên tài liệu.
- [x] Thợ có thể nhấn nhầm thao tác thanh toán. Giữ riêng Collect payment, Mark as paid, xác nhận và các điều kiện hiện có.

## Metadata

- **Date created** 2026-12-27
- **Scope** Invoice Detail trên iOS và Android. Không đổi Invoice List, Create, PDF, API hoặc dữ liệu thanh toán.
- **Related** [Thiết kế Invoice Detail](2026-12-25-invoice-detail-construction-style.md), [Thao tác](2026-12-26-invoice-detail-actions.md), [Mobile](../specs/2026-12-25-mobile-construction-style.md), [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md).

## 1. Context & Problem to Solve

Ba thẻ có viền và khoảng trống tách các nội dung của cùng hóa đơn. InvoiceTotalCard đã có RoofFrame nhưng ẩn khi thiếu chiều ngang. Người dùng muốn giữ hình này và gợi nhẹ cảm giác biên lai.

## 2. Proposed Options & Trade-offs

Giữ đầu xanh đậm ở chế độ sáng, nền than ở chế độ tối. Ghép sát phần thân cùng lề và chỉ bo góc ngoài. Đặt số tiền lớn bên trái, khung mái bên phải. Khi thiếu chỗ, thu nhỏ rồi chuyển hình sang dòng riêng nếu cần. Không ép nhỏ chữ số.

Giữ tên khách, gọi, nhắn tin và liên kết công việc dưới đầu hóa đơn. Dùng đường mảnh phân khu. Giữ View PDF cạnh Line items hoặc Summary theo điều kiện hiện hành. Căn phải giá dòng, Subtotal và GST bằng chữ số có độ rộng cố định. Kết phần tính tiền bằng Total đậm lấy từ cùng trường tổng tiền với phần đầu. Đặt ngày ở chân trước mép giấy. Giữ ghi chú Xero theo điều kiện. Không thêm nền vân giấy, mã vạch hay chữ trang trí.

Chỉ đổi viền từng thẻ sẽ giữ cảm giác nhiều khối tách rời. Một khối liên tục cần phân cấp bằng khoảng cách, độ đậm và căn cột. Nhắc lại Total giúp đối chiếu hóa đơn dài mà không cuộn về đầu.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ thứ tự đọc tự nhiên và nhãn trạng thái. Ẩn hình mái, đường kẻ và mép giấy khỏi VoiceOver và TalkBack. Mỗi dòng đọc tên, số lượng, đơn giá và thành tiền. Tránh đọc lặp số tiền trong cùng nhóm.

### 3.2. Keyboard & Navigation

Giữ thứ tự focus, chỉ báo focus, khả năng đóng sheet và trả focus. Không biến toàn bộ tờ hóa đơn thành vùng nhấn.

### 3.3. Visual, Cognitive & Motor

Tương phản chữ thường 4,5:1, chữ lớn và biểu tượng 3:1. Giữ vùng chạm 48 × 48, tối thiểu 44 × 44 pt trên iOS. Cho phép tên dài xuống dòng, xếp chồng giá và ngày khi tăng cỡ chữ. Không thêm chuyển động, giữ Reduce Motion.

## 4. Verification Plan

Kiểm tra sáng, tối, chữ lớn, số tiền dài, nhiều dòng và Summary. Đối chiếu Draft, Sent, Overdue, Paid, trạng thái offline và quyền thao tác. Thử trình đọc màn hình, bàn phím, kiểm tra tổng tiền hai vị trí và vùng cuộn cuối. Chạy type-check, lint và Jest --runInBand.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Người dùng — “duyệt nhé, triển khai giúp tôi nhé”
- **Date approved** 2026-12-27

## 6. Kết quả kiểm tra

- Ảnh từ iOS Simulator với dữ liệu mẫu, gồm [đầu hóa đơn sáng](../design/assets/adr-0098/light.png), [chân hóa đơn sáng](../design/assets/adr-0098/bottom.png), [đầu hóa đơn tối](../design/assets/adr-0098/dark.png), [chân hóa đơn tối](../design/assets/adr-0098/darkbottom.png) và [Paid không có hạng mục](../design/assets/adr-0098/paid.png).
- Đã thử cỡ chữ trợ năng và số tiền dài. 507 bài kiểm thử đạt, type-check đạt, lint 0 lỗi và 18 cảnh báo. Chưa kiểm tra trên thiết bị thật, Android, bàn phím hoặc trình đọc màn hình.
