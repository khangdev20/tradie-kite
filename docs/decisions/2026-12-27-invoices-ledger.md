# ADR-0101 — Invoices theo dạng sổ thu tiền

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Dùng hàng phẳng như Jobs. Căn tên khách, tên việc và mã hóa đơn bên trái. Căn tiền và thao tác Collect bên phải. Bỏ vòng tròn biểu tượng đầu hàng.
- [x] Gộp cảnh báo quá hạn vào tiêu đề nhóm, giữ số hóa đơn và tổng tiền quá hạn theo bộ lọc. Bỏ dòng đếm tổng khi đang xem Unpaid mặc định.
- [x] Ưu tiên To collect ở đầu màn, giữ Paid this week nhỏ hơn. Giữ bộ lọc và hành vi tìm kiếm.

## Serious impacts

- [x] Thợ có thể nhầm tổng toàn bộ với tổng đang lọc. Giữ thông báo phạm vi của hai số ở đầu màn khi lọc. Tổng quá hạn chỉ nằm trong nhóm kết quả tương ứng.
- [x] Thợ có thể bỏ sót hạn hoặc thu nhầm hóa đơn. Giữ nhóm Overdue đầu tiên, số ngày trễ và hạn cụ thể từng dòng. Nút Collect độc lập với vùng mở chi tiết, có nhãn gồm khách, mã và số tiền.

## Metadata

- **Date created** 2026-12-27
- **Scope** InvoiceListScreen trên mobile, gồm Unpaid, Paid và Drafts. Giữ nguyên Invoice Detail, Create Invoice, dock, Customers, Reviews, API và nghiệp vụ thanh toán.
- **Related** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0088](2026-12-26-unpaid-invoice-cards.md), [ADR-0091](2026-12-26-activity-lists.md), [ADR-0095](2026-12-26-activity-group-headings.md), [ADR-0100](2026-12-27-jobs-agenda.md), [Mobile](../specs/2026-12-25-mobile-construction-style.md).

## 1. Context & Problem to Solve

Trong ảnh, trước tên David Patel đã có cảnh báo, số kết quả và tiêu đề Overdue. Ngày 28 Dec lại xuất hiện ở cả tiêu đề nhóm và hàng Sarah Jenkins. Thợ cần thấy nhanh ai còn nợ, bao nhiêu và trễ bao lâu.

## 2. Proposed Options & Trade-offs

Cột giờ bên trái có ích cho Jobs. Với Invoices, dùng cột tiền canh phải với chữ số cùng độ rộng để so sánh các khoản. Giữ lề trái cho tên dài. Bỏ nền cảnh báo giúp danh sách gọn hơn, vì vậy nhấn nhãn Overdue và thời gian trễ bằng màu cảnh báo kèm chữ.

Ví dụ bố cục Unpaid theo ảnh, các nút được minh họa bằng chữ.

```text
To collect                   Paid this week
$535.98                             $269.50

Unpaid ▾   Due date ▾

Overdue · 1                 $281.05 past due
David Patel                         $281.05
Roof Gutter Downpipe Re-seal & Strapping
14 days overdue                     Collect
INV-0008 · Due 13 Dec 2026
───────────────────────────────────────────
Due Mon, 28 Dec 2026 · 1
Sarah Jenkins                       $254.93
Kitchen Mixer & Pipe Leak Repair
INV-0009                            Collect
```

- Giữ ngày trên mỗi hàng quá hạn. Chỉ lược ngày lặp khi tiêu đề nhóm đã nêu rõ ngày và ý nghĩa. Khi tìm kiếm, hiện lại trạng thái và ngày của từng hóa đơn. Giữ nhãn khi thiếu ngày, tên hoặc việc. Giữ số kết quả khi tìm kiếm hoặc lọc.
- Paid và Drafts dùng cùng trục tên và tiền, giữ trạng thái bằng chữ, nhóm theo ngày trả hoặc ngày tạo, giữ Review cho bản nháp. Chỉ SENT và OVERDUE có Collect.
- Giữ cách tính, sắp xếp, tìm kiếm, làm mới, trạng thái lỗi, rỗng và ngoại tuyến. Giới hạn thay đổi trong Invoices, tránh đổi mặc định của thành phần dùng chung.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Mỗi nhóm là một heading, đọc cả số lượng và tổng quá hạn nếu có. Nút chi tiết đọc tên, việc, mã, tiền, trạng thái và ngày đầy đủ kể cả khi lược ngày trên màn hình. Tránh đọc lặp. Giữ thông báo thay đổi kết quả và lỗi.

### 3.2. Keyboard & Navigation

Giữ thứ tự focus từ tìm kiếm, bộ lọc đến chi tiết từng hàng rồi Collect nếu có. Hiện rõ focus và phản hồi nhấn. Giữ hành vi đóng bộ lọc bằng Escape và trả focus về nút mở. Không thêm phím tắt.

### 3.3. Visual, Cognitive & Motor

Dùng token của theme sáng và tối, tương phản chữ thường tối thiểu 4,5:1, chữ lớn và thành phần giao diện 3:1. Mục tiêu chạm 48 × 48 pt hoặc dp, tối thiểu 44 × 44 pt trên iOS. Chuyển sang xếp dọc khi màn hẹp, chữ lớn hoặc số tiền dài. Không cắt tiền hay mã. Giữ nhãn chữ cùng màu cảnh báo. Không thêm chuyển động, tôn trọng Reduce Motion.

## 4. Verification Plan

- [ ] Kiểm tra sáng, tối, 320–430 pt, Dynamic Type, khoản tiền lớn, tên dài, thiếu ngày và nhiều hóa đơn cùng hạn.
- [ ] So sánh tổng trước và sau lọc, tìm kiếm, thử ba trạng thái, mở chi tiết, Review và Collect. Kiểm tra vùng chạm, thứ tự focus, VoiceOver và TalkBack.
- [x] Chạy type-check, lint và Jest --runInBand của app.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Người dùng — “duyệt nhé, triển khai giúp tôi nhé”
- **Date approved** 2026-12-27

## 6. Verification

- iPhone 14 simulator, dữ liệu mẫu và màn hình độc lập. Đã xem [sáng](../design/assets/adr-0101/light.png), [tối](../design/assets/adr-0101/dark.png), [chữ lớn](../design/assets/adr-0101/large.png) và khung 320 pt với tên dài và khoản thu trên 12 triệu AUD.
- Maestro đã chọn [Paid](../design/assets/adr-0101/paid.png) rồi [Drafts](../design/assets/adr-0101/drafts.png) bằng bộ lọc và kiểm tra mã hóa đơn. Clear all ở cuối thanh cuộn ngang, có thể cần vuốt để thấy đủ.
- Type-check đạt, lint 0 lỗi và 18 cảnh báo. Jest đạt 509/509, gồm tổng theo bộ lọc, ngày thiếu, tìm kiếm, mở chi tiết bản nháp và chuyển đến Payment.
- Chưa thử máy thật, Android, 430 pt, bàn phím ngoài, VoiceOver hay TalkBack. Không thực hiện giao dịch.
