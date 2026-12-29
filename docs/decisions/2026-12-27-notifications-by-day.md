# ADR-0103 — Notifications theo ngày

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Trên Notifications, bỏ nền thẻ lớn, nhóm theo ngày địa phương thay cho Earlier. Dùng Today, Yesterday hoặc Mon, 21 Dec, thêm năm nếu khác năm hiện tại. Đặt giờ gửi bên phải tiêu đề.
- [x] Dành một lề cố định cho chấm chưa đọc. Dùng tiêu đề đậm hơn cho tin mới và nhãn tổng “2 unread” ở đầu nhóm nếu có. Thay nhãn Unread lặp trên từng hàng của spec mobile, vẫn đọc rõ trạng thái từng tin qua VoiceOver và TalkBack.
- [x] Giữ toàn văn tin, các thao tác hiện có và Mark all read. Đặt hành động của từng tin sát dưới nội dung và thẳng lề với tiêu đề.

## Serious impacts

- [x] Thợ có thể bỏ sót tin chưa đọc hoặc nhầm với cảnh báo. Dùng cả hình chấm, độ đậm và nhãn nhóm. Không đổi thứ tự hay dịch chuyển tiêu đề khi đánh dấu đã đọc.
- [x] Giờ gửi và giờ hẹn có thể khác nhau. Giờ gửi dùng chữ nhỏ, màu phụ, đọc kèm ngày gửi. Giờ hẹn trong tiêu đề giữ nguyên. Không suy luận giờ hẹn, số tiền hoặc hạn giấy tờ từ văn bản.

## Metadata

- **Date created** 2026-12-27
- **Scope** NotificationsScreen trên mobile. Giữ API, nội dung thông báo, thông báo đẩy, điều hướng theo tổ chức, thao tác chấp nhận yêu cầu, trạng thái đang tải và xử lý lỗi.
- **Related** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [Mobile](../specs/2026-12-25-mobile-construction-style.md), [Header](2026-12-21-mobile-header-and-ux-optimization.md), [ADR-0095](2026-12-26-activity-group-headings.md), [Jobs](2026-12-27-jobs-agenda.md), [Invoices](2026-12-27-invoices-ledger.md).

## 1. Context & Problem to Solve

Trong ảnh, Mon xuất hiện ba lần. Khi mất nhãn Unread, ngày chuyển từ phải sang trái. Nền thẻ và đệm trong thu hẹp chiều rộng cho nội dung dài. Earlier không cho biết ngày cụ thể.

## 2. Proposed Options & Trade-offs

Chỉ giảm cỡ chữ vẫn giữ dòng metadata lặp. Bố cục đề xuất hiển thị ngày một lần, giờ gửi ở cùng vị trí trên từng hàng, ngăn các tin cùng ngày bằng đường mảnh. Nhóm ngày nhiều hơn sẽ chiếm thêm chỗ khi mỗi ngày chỉ có một tin.

Dùng createdAt theo lịch địa phương, ưu tiên ngày mới nhất, giữ thứ tự tin trong ngày. Nếu thời gian không hợp lệ, đưa vào nhóm Earlier và bỏ giờ. Khi số chưa đọc về 0, chỉ bỏ nhãn tổng. Giữ hàng tin đã đọc không có đích đến dưới dạng văn bản. Giữ nguyên các điều kiện hiển thị Renew now, View details và thao tác yêu cầu. Không thêm bộ lọc hay thao tác vuốt.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Mỗi ngày là một heading kèm số chưa đọc nếu có. Đọc trạng thái, tiêu đề, nội dung, ngày và giờ gửi một lần cho từng tin. Ẩn chấm trang trí. Giữ nhãn theo ngữ cảnh cho từng nút và thông báo lỗi khi cập nhật thất bại.

### 3.2. Keyboard & Navigation

Thứ tự focus từ thanh đầu màn đến từng tin có thể thao tác rồi các nút liên quan. Giữ chỉ báo focus, ngăn thao tác trùng trong lúc gửi, giữ focus khi tin đổi trạng thái. Không thêm lớp phủ hoặc phím tắt.

### 3.3. Visual, Cognitive & Motor

Tiêu đề 16 pt, nội dung 14–15 pt, giờ 13 pt. Không cắt nội dung, cho giờ xuống dòng khi chữ lớn hoặc màn hẹp. Giữ vùng chạm 48 × 48 dp trên Android và tối thiểu 44 × 44 pt trên iOS. Tương phản chữ thường 4,5:1 và biểu tượng 3:1 ở cả hai theme. Không dùng riêng màu để phân biệt trạng thái. Không thêm hiệu ứng chuyển động, tôn trọng Reduce Motion.

## 4. Verification Plan

- [x] Kiểm tra sáng, tối, màn hẹp, chữ lớn, tiêu đề dài, qua nửa đêm, khác năm và ngày thiếu.
- [ ] Kiểm tra đánh dấu từng tin và tất cả, lỗi cập nhật, kéo làm mới, mở việc, giấy tờ, yêu cầu đúng tổ chức và tin chỉ đọc. Kiểm tra thứ tự focus, VoiceOver, TalkBack.
- [x] Chạy type-check, lint và Jest --runInBand trong app.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Người dùng — “duyệt nhé, triển khai giúp tôi nhé”
- **Date approved** 2026-12-27

## 6. Verification

- iPhone 14 simulator, màn độc lập với dữ liệu mẫu. Đã xem [sáng](../design/assets/adr-0103/light.png), [tối](../design/assets/adr-0103/dark.png), [chữ lớn](../design/assets/adr-0103/large.png) và khung 320 pt. Khi thiếu chỗ, giờ gửi xuống dưới tiêu đề.
- Maestro kiểm tra [đọc một tin](../design/assets/adr-0103/read.png) và [Mark all read](../design/assets/adr-0103/all.png). Số tin chưa đọc thay đổi từ 2 xuống 1 rồi biến mất, thời gian giữ nguyên vị trí ở chiều rộng mặc định.
- Type-check đạt, lint 0 lỗi và 18 cảnh báo. Jest đạt 511/511, gồm nhóm ngày theo giờ địa phương, khác năm, thiếu ngày, thứ tự tin và trạng thái đã đọc.
- Chưa kiểm tra trên thiết bị thật, Android, bàn phím ngoài, VoiceOver, TalkBack hoặc với API thật.
