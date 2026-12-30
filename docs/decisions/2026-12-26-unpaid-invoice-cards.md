# ADR-0088 — Làm rõ số tiền và hạn thu trên thẻ hóa đơn chưa thanh toán

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Chỉ đổi thẻ trong Unpaid của Invoice List. Căn tên khách và số tiền AUD cùng hàng, dành dòng tiếp theo cho tên việc. Giữ thứ tự danh sách và thông báo tổng quá hạn.
- [x] Gộp hạn thu, mã hóa đơn và tình trạng quá hạn ở bên trái nút Collect. Bỏ đường phân cách và vạch đỏ dọc của ADR-0071 và ADR-0084 trên các thẻ này. Chỉ nhấn đỏ cụm quá hạn.
- [x] Lược nhãn Awaiting payment khi tiêu đề nhóm đã nêu trạng thái và có ngày đến hạn. Khi tìm kiếm hoặc thiếu hạn thu, hiện lại nhãn. Luôn đọc trạng thái với trình đọc màn hình.

## Serious impacts

- [x] Thợ có thể mở thu nhầm hóa đơn nếu một khách có nhiều việc. Luôn hiện mã và số tiền đầy đủ, tách vùng chạm mở chi tiết khỏi Collect và kiểm tra đúng mã, số tiền khi chuyển sang Payment.
- [x] Thợ có thể bỏ sót khoản quá hạn khi lược màu. Giữ chữ Overdue, số ngày khi có, ngày đến hạn và cảnh báo tổng hiện hữu. Chỉ dùng trạng thái từ dữ liệu hiện có.

## Metadata

- **Date created:** 2026-12-26
- **Scope of impact:** `tradie-mate-app/src/screens/invoices/InvoiceListScreen.tsx` và kiểm thử liên quan.
- **Related spec:** [Thiết kế mobile](../specs/2026-12-25-mobile-construction-style.md) · [Quy tắc thiết kế](../design/design-rules.json)
- **Prior decisions:** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) · [ADR-0058](2026-12-19-mobile-data-states-and-sign-in-accessibility.md) · [ADR-0071](complete/2026-12-21-invoice-screens-v2-card-redesign.md) · [ADR-0084](2026-12-25-invoice-list-and-create-construction-style.md) · [ADR-0085](2026-12-25-mobile-construction-style-rollout.md)

## 1. Context & Problem to Solve

Trong ảnh người dùng gửi, số tiền nằm giữa khối tên khách và tên việc. Khi tên việc xuống dòng, số tiền cũng dịch xuống. Hạn thu nằm dưới đường kẻ, tách khỏi trạng thái ở góc trên. Với INV-0008, thợ phải đọc ở hai nơi để biết hóa đơn đã trễ bao lâu và đến hạn ngày nào.

![Bản mẫu phần danh sách với hai hóa đơn trong ảnh người dùng](../design/assets/adr-0088/unpaid.png)

## 2. Proposed Options & Trade-offs

### Option A (Proposed) — Tên khách và số tiền cùng hàng

- Tên khách 17, tiền 22 đậm, chữ số có độ rộng đều và căn phải. Tên việc 14 bên dưới dùng hết chiều ngang thẻ. Giữ cách chọn tên thay thế hiện có khi thiếu khách hoặc việc. Tránh lặp mã khi mã là tiêu đề.
- Góc dưới trái dùng biểu tượng lịch kèm hạn thu hoặc đồng hồ kèm nhãn Overdue. Dòng phụ hiện mã hóa đơn và ngày nếu chưa có ở dòng trên. Khi thiếu hạn thu, dùng Created như hiện tại. Giữ số ngày từ `invoiceStatusDisplay`, kể cả dạng chỉ có Overdue. Khi tìm kiếm, SENT hiện Awaiting payment và đưa hạn thu xuống cùng mã.
- Nút Collect nền xanh nhạt, biểu tượng thẻ và chữ. Giữ hai nút độc lập trong cây trợ năng. Có thể dùng một vùng mở chi tiết bao quanh nội dung và chừa chỗ cho nút Collect cùng cấp. Chuyển sang bố cục dọc nếu thiếu chiều rộng. Khi tăng cỡ chữ, thẻ có thể cao hơn.
- Giữ token theme, họa tiết mái trên thẻ tổng, bộ lọc, tìm kiếm, trạng thái mạng, làm mới và điều hướng. Paid, Drafts, Invoice Detail, Payment, API và cách tính tiền giữ nguyên. Bản mẫu chỉ minh họa phần danh sách trong ảnh.

### Option B — Giữ ba tầng của ADR-0084 và chỉ tăng cỡ tiền

Ít thay đổi hơn, nhưng tên việc dài vẫn phải chia chiều ngang với số tiền và hạn thu vẫn cách xa trạng thái.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ tiêu đề nhóm có vai trò header. VoiceOver và TalkBack đọc nút chi tiết gồm khách, việc, mã, số tiền, trạng thái và ngày một lần. Nút Collect đọc rõ mã, khách và tiền. Ẩn biểu tượng trang trí. Giữ thông báo số kết quả khi tìm kiếm.

### 3.2. Keyboard & Navigation

Thứ tự đi từ chi tiết đến Collect rồi thẻ kế tiếp. Hiển thị viền khi có tiêu điểm. Kiểm tra kích hoạt bằng bàn phím ngoài và quay lại đúng thẻ từ Detail và Payment. Không thêm hộp thoại hoặc phím tắt.

### 3.3. Visual, Cognitive & Motor

Mỗi nút có vùng chạm tối thiểu 48 × 48 pt/dp, không chồng nhau. Chữ thường đạt 4,5:1, chữ lớn và biểu tượng cần thiết đạt 3:1. Dùng biểu tượng và chữ cho quá hạn. Cho phép xuống dòng ở màn hẹp, giữ đủ số tiền và mã. Không thêm chuyển động, tôn trọng Reduce Motion.

## 4. Verification Plan

- [x] Chạy type-check, lint và Jest với `--runInBand` trong app. Kiểm tra đường mở chi tiết và Collect đúng hóa đơn, không tạo giao dịch thật.
- [ ] So ảnh iOS và Android ở 320, 390 và 430 pt/dp, sáng và tối, chữ thường và 200%. Thử tên dài, số tiền lớn, thiếu ngày, tìm kiếm, dữ liệu cũ, Paid và Drafts.
- [ ] Thử VoiceOver, TalkBack, bàn phím, chạm cạnh nút và quay lại tab khi đang tải dữ liệu.

### Kết quả ngày 26/12/2026

Type-check đạt. Lint có 18 cảnh báo và 0 lỗi. Cả 488 bài kiểm thử trong 53 bộ đều đạt. Ảnh dưới đây dùng dữ liệu mẫu trên trình mô phỏng. Trên Android 320 dp với chữ 200%, thẻ hiện đủ mã, hạn thu và số tiền. Nhãn Invoices trên thanh tab chung bị tách dòng. Thanh tab nằm ngoài phạm vi quyết định này. Chưa kiểm tra trực tiếp bằng VoiceOver hay TalkBack.

[iOS 390 pt](../design/assets/adr-0088/ios.png) · [iOS tối](../design/assets/adr-0088/ios-dark.png) · [Android 430 dp](../design/assets/adr-0088/android.png) · [Android 320 dp, chữ 200%](../design/assets/adr-0088/android-large.png)

**Kiểm tra lại TRAD-48.** Sau khi sửa thanh tab dùng chung, cả bốn nhãn đều hiện đủ trên một dòng ở [Android 320 dp với chữ 200%](../design/assets/adr-0088/android-tab-fit.png). Vùng chạm và tên tab cho trình đọc màn hình vẫn giữ nguyên.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Người dùng
- **Date approved:** 2026-12-26
- **Notes / Attached conditions:** “duyệt cả hai, triển khai giúp tôi nhé” (ADR-0088 và ADR-0089).
