# ADR-0084 — Đồng bộ Invoice List và Create Invoice với Invoice Detail

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] **Invoice List** dùng thẻ tổng tiền có nét khung mái, giữ tìm kiếm và bộ lọc, tách vùng mở hóa đơn khỏi nút Collect.
- [x] **Create Invoice** đưa bốn mẫu có giá và bảng tổng tiền vào vùng cuộn. Chỉ ghim nút Create invoice kèm tổng tiền. Giữ nguyên cách nhập, tính tiền và chuyển sang ký.
- [x] Mở rộng ngôn ngữ thiết kế của ADR-0083 cho hai màn mobile này. Cho phép thay bố cục thống kê và tổng tiền của ADR-0071 ở hai màn, giữ quy tắc nghiệp vụ và giao diện của các màn còn lại.

## Serious impacts

- [x] Thợ có thể nhầm doanh thu từ các hóa đơn đã tải với toàn bộ công nợ. Khi nhận đủ 100 bản ghi, ghi rõ số liệu dựa trên 100 hóa đơn đã tải. Dữ liệu lỗi hoặc cũ vẫn được xử lý theo ADR-0058.
- [x] Bấm nhầm Collect có thể mở thu tiền cho sai khách. Dành hai vùng chạm độc lập, đọc kèm mã hóa đơn, kiểm thử đúng mã và số tiền.
- [x] Khi bàn phím mở, người dùng có thể bỏ sót lỗi nhập liệu hoặc tổng tiền. Cho cuộn tới trường lỗi, giữ số tiền đã gồm GST trên nút tạo, khóa gửi lặp khi đang xử lý.

## Metadata

- **Date created:** 2026-12-25
- **Scope of impact:** `tradie-mate-app/src/screens/invoices/InvoiceListScreen.tsx`, `InvoiceScreen.tsx`, thành phần trình bày cục bộ và kiểm thử liên quan.
- **Related spec:** [Product guide, Group C](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Native UI](../specs/2026-12-02-ui-native-package.md), [Design rules](../design/design-rules.json)
- **Prior decisions:** [ADR-0015](./2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0058](./2026-12-19-mobile-data-states-and-sign-in-accessibility.md), [ADR-0063](./2026-12-21-invoice-and-customer-management-upgrade.md), [ADR-0071](./complete/2026-12-21-invoice-screens-v2-card-redesign.md), [ADR-0075](./2026-12-21-tradiekite-brand-pack-01a.md), [ADR-0083](./2026-12-25-invoice-detail-construction-style.md)

## 1. Context & Problem to Solve

ADR-0083 được duyệt riêng cho Invoice Detail. Người dùng muốn mở rộng thiết kế sang hai màn còn lại. Danh sách hiện ghim cả thống kê trên bộ lọc. Màn tạo đặt các mẫu cuộn ngang và tổng tiền bên ngoài danh sách cuộn dọc. Trên màn nhỏ, khi mở bàn phím phần nhập hạng mục còn rất ít chỗ.

![Bản mẫu Invoice List bên trái và Create Invoice bên phải, dùng hai bộ dữ liệu minh họa riêng](../design/assets/adr-0084/invoice-list-and-create.png)

## 2. Proposed Options & Trade-offs

### Option A (Proposed) — Ưu tiên thông tin cần xem và thao tác đang làm

**Invoice List**

- Giữ tiêu đề Invoices và nút tìm theo mã, tên khách hoặc công việc. Thẻ xanh đậm ưu tiên To collect, bên dưới là Paid this week. Tách hình mái nhà của Invoice Detail thành thành phần dùng chung trong thư mục invoices, giữ nguyên giao diện màn chi tiết. Ẩn hình khi số tiền hoặc cỡ chữ cần chỗ.
- Cho thẻ thống kê cuộn khỏi màn hình, giữ bộ lọc Unpaid, Paid, Drafts dễ tiếp cận khi cuộn. Khi tìm kiếm, dành diện tích cho kết quả và bàn phím. Giữ kéo để tải lại, trạng thái tải, lỗi, thử lại, dữ liệu cũ, danh sách trống và tìm kiếm không có kết quả.
- Giữ `GET /invoices?limit=100`. To collect cộng SENT và OVERDUE, Paid this week tính theo paidAt từ thứ Hai. Hai chỉ số dùng tập dữ liệu đã tải trước khi lọc. Chỉ hiện cảnh báo quá hạn trong Unpaid khi không tìm kiếm.
- Mỗi thẻ có mã, trạng thái bằng chữ, khách, công việc nếu có, số tiền AUD và ngày tương ứng. Dùng vạch đỏ cho quá hạn. Chỉ SENT và OVERDUE có Collect. Chạm phần nội dung mở Invoice Detail. Không thêm đường tạo hóa đơn thiếu jobId.

**Create Invoice**

- Giữ tiêu đề Invoice và liên kết công việc. Các dòng có tên, đơn giá, thành tiền, nút trừ, số lượng, nút cộng và nút xóa riêng. Giữ tối thiểu một đơn vị. Add item mở đúng hai trường Description và Price ($) với kiểm tra lỗi tại chỗ.
- Hiện Labour 1hr, Tap washer, Pipe fitting và Call-out Fee thành lưới hai cột có giá lấy từ cùng dữ liệu dùng khi thêm. Chuyển một cột khi thiếu chỗ. Giữ cách tăng số lượng khi thêm lại mẫu.
- Đặt các mẫu và khối Subtotal, GST (10%), Total, incl. GST trong phần cuối danh sách cuộn. Dùng vạch thước vàng trang trí nhỏ, căn phải số tiền. Ghim một nút tạo cao tối thiểu 48 pt/dp, kèm số tiền nếu có. Khi mở form, cuộn để trường nhập và lỗi nằm trên bàn phím.
- Giữ `calculateGST` trên số cent nguyên, `POST /invoices`, giá trị `Idempotency-Key` theo jobId, chặn tạo ngoại tuyến và điều hướng Signature bằng kết quả API. Không thay API, DB, PDF, tab bar hay theme dùng chung.

**Đánh đổi.** Người dùng phải cuộn để xem lại thống kê hoặc chọn mẫu khi có nhiều dòng. Nút tạo luôn cho biết tổng tiền. Hai mẫu bố cục mới có thể cần thay kiểm thử phụ thuộc trực tiếp vào `StatStrip` hoặc `AmountSummary` bằng kiểm thử nhãn, giá trị, thứ tự đọc và hành vi tương đương.

### Option B — Giữ nguyên các khối cố định và chỉ đổi màu

Ít thay đổi hơn nhưng vẫn chật khi nhập liệu, giữ thao tác cuộn ngang để tìm mẫu và chưa tách vùng bấm thu tiền khỏi thẻ.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ tiêu đề màn và tiêu đề nhóm theo thứ tự. Đọc nhãn trước số tiền, trạng thái đã chọn của bộ lọc, số kết quả và lỗi. Mỗi nút thu tiền đọc mã hóa đơn. Mỗi nút tăng, giảm, xóa đọc tên hạng mục. Đọc tên và giá của mẫu cùng nhau. Ẩn nét mái, vạch thước và icon trang trí khỏi VoiceOver và TalkBack.

### 3.2. Keyboard & Navigation

Kiểm tra Tab, Shift+Tab, Enter, Back và Escape. Mở tìm kiếm hoặc thêm dòng đưa tiêu điểm vào ô đầu tiên, đóng trả về nút gọi. Hỗ trợ cuộn tới lỗi khi bàn phím mở, giữ dữ liệu khi tạo thất bại. Giữ thứ tự đọc trực quan và không để nút ghim che trường nhập hay hành động cuối.

### 3.3. Visual, Cognitive & Motor

Tương phản WCAG AA tối thiểu 4,5:1 cho chữ thường và 3:1 cho chữ lớn hoặc biểu tượng chức năng. Vùng bấm tối thiểu 48 × 48 pt/dp, không chồng lấn. Cho phép xuống dòng với Dynamic Type và số tiền dài. Giữ nhãn chữ cạnh màu cảnh báo, hỗ trợ các preset sáng và tối, tôn trọng Reduce Motion.

## 4. Verification Plan

- [x] Chạy type-check, lint, toàn bộ Jest của app và kiểm tra tương phản. Đối chiếu Invoice Detail sau khi chia sẻ hình mái.
- [x] Thử tìm kiếm, ba bộ lọc, dữ liệu trống, lỗi mạng, dữ liệu cũ, 100 bản ghi, quá hạn, đúng hóa đơn khi bấm Collect và khi mở chi tiết.
- [x] Thử form rỗng, đơn giá lỗi, thêm lại mẫu, xóa, bàn phím, danh sách dài, ngoại tuyến, nhấn tạo lặp và bước ký. Hai giờ công 95 AUD và phí 65 AUD phải cho tạm tính 255 AUD, GST 25,50 AUD và tổng 280,50 AUD.
- [ ] Kiểm tra iOS và Android ở 320 và 390 pt/dp, chữ lớn, sáng và tối, VoiceOver, TalkBack, bàn phím và Reduce Motion.

### Kết quả ngày 25/12/2026

- Type-check đạt, lint có 18 cảnh báo và 0 lỗi. Cả 423 kiểm thử thuộc 50 bộ đều đạt. Kiểm tra tương phản đạt trên 12 bảng màu.
- Đã kiểm tra bằng dữ liệu mẫu trên iPhone 14 giả lập rộng 390 pt và Android giả lập, gồm màn 320 dp, chữ phóng lớn, bàn phím, sáng và tối. Danh sách 100 hóa đơn giữ bộ lọc khi cuộn. Mở chi tiết và Collect chuyển đúng mã hóa đơn. Màn tạo cho tổng 280,50 AUD và gọi điều hướng sang Signature với phản hồi mẫu. Không phát hành hóa đơn thật.
- Khi thêm mẫu, chỉ tăng số lượng của dòng cùng tên và đơn giá để tránh áp giá của dòng tùy chỉnh. Giá làm tròn về 0 cent bị từ chối. Đã kiểm tra TalkBack trả tiêu điểm sau khi đóng tìm kiếm và hủy thêm dòng, cùng giao diện khi tắt hoạt ảnh Android. Chưa thử VoiceOver trên iPhone thật. Ảnh kiểm tra được lưu ở TRAD-34.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Người dùng trong phiên làm việc này
- **Date approved:** 2026-12-25
- **Notes / Attached conditions:** “duyệt cả hai màn, triển khai giúp tôi nhé” — Invoice List và Create Invoice trên mobile.
