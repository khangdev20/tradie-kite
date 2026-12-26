# ADR-0091 — Danh sách hoạt động cho Invoices, Customers và Reviews

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Áp dụng bố cục hàng phẳng, bộ lọc nhanh và tiêu đề nhóm cho ba màn mobile. Thay phần thẻ rời của Invoice List trong ADR-0071, 0084 và 0088. Giữ thứ bậc thông tin và các thao tác đã duyệt.
- [x] Nhóm hóa đơn theo hạn thu, ngày trả hoặc ngày tạo tùy trạng thái. Nhóm khách theo tên A–Z. Nhóm đánh giá theo ngày nhận.
- [x] Hiển thị đúng nguồn tạo khách theo API. Dùng bộ lọc số sao và phản hồi cho đánh giá, giữ tìm kiếm hóa đơn và khách hàng.

## Serious impacts

- [x] Thợ có thể bỏ sót tiền quá hạn khi lọc. Mở mặc định ở Unpaid, ưu tiên quá hạn, ghi rõ phạm vi tổng tiền, luôn thấy lựa chọn đang áp dụng.
- [x] Thợ có thể nhấn nhầm Collect hoặc Invite. Tách nút khỏi vùng mở chi tiết, giữ xác nhận và điều kiện hiện hành.
- [x] Nguồn tạo hồ sơ không xác nhận đã cài app hay nhận lời mời. Đổi nhãn bộ lọc và thông tin trên hàng, giữ nguyên giá trị gửi API. Không suy luận trạng thái mới.

## Metadata

- **Date created:** 2026-12-26
- **Scope of impact:** InvoiceListScreen, CustomersScreen, ReviewsScreen trong tradie-mate-app. Giữ API, hợp đồng dữ liệu, điều hướng, quyền, đồng bộ và dock. Không đổi Jobs, màn chi tiết hay web.
- **Related spec:** [Mobile construction](../specs/2026-12-25-mobile-construction-style.md), [UI native](../specs/2026-12-02-ui-native-package.md), [design rules](../design/design-rules.json).
- **Prior decisions:** ADR-0015, 0057, 0071, 0084, 0085, 0088, [0090](2026-12-26-floating-tab-dock.md).

## 1. Context & Problem to Solve

Ảnh Earnings Activity do người dùng gửi cho thấy ba điểm hữu ích khi tra cứu nhanh ngoài công trường. Bộ lọc đang chọn dễ thấy, mỗi nhóm có mốc rõ, mắt có thể quét cùng một cột để so sánh số tiền hay thời gian. Hóa đơn hiện dành nhiều chỗ cho tổng và từng thẻ. Khách hàng có tìm kiếm và lọc phía máy chủ. Reviews có thống kê sao và trả lời, chưa có bộ lọc. Cả ba cần giữ được tác vụ chính khi tăng mật độ thông tin.

## 2. Proposed Options & Trade-offs

### Option A — Dùng chung bố cục, chọn cách nhóm theo tác vụ (đề xuất)

Giữ header và Back theo cấp màn. Đặt tổng quan gọn trong phần cuộn, ví dụ To collect và Paid this week, số khách hoặc điểm trung bình và phân bố sao. Ghi rõ tổng quan toàn bộ khi lọc. Ghim một hàng chip ngang dưới header, hiện phần đầu chip kế tiếp nếu tràn. Chip đang chọn có nền tương phản, tên giá trị và chevron. Chạm mở bảng chọn phía dưới. Nút bộ lọc trên header mở tất cả tùy chọn, có Apply và Clear all. Ẩn Clear all khi mặc định. Clear all xóa cả từ khóa và trả về mặc định từng màn. Đóng bảng không áp dụng giữ lựa chọn cũ.

Tiêu đề nhóm nền nhẹ chạy ngang, số mục bên phải. Mỗi hàng có biểu tượng hoặc avatar 36–40 dp, tiêu đề nổi bật, thông tin phụ tối đa hai dòng ở cỡ chữ thường và đường phân cách mảnh. Không thêm bản đồ, hình trang trí lặp lại hoặc khung bo riêng cho từng hàng. Dùng token sáng/tối, xanh Forest cho lựa chọn, vàng cho chú ý, đỏ kèm chữ cho quá hạn.

| Màn | Lọc và thứ tự | Thông tin và thao tác |
| --- | --- | --- |
| Invoices | Chip trạng thái Unpaid, Paid, Drafts thay thanh phân đoạn. Giữ tìm theo mã, khách và việc. Chip thời gian ghi rõ Due, Paid hoặc Created, mặc định mọi ngày. Đổi trạng thái xóa lọc ngày vì ý nghĩa thay đổi. | Unpaid nhóm Overdue trước, sau đó theo ngày đến hạn tăng dần, thiếu hạn ở No due date. Paid theo paidAt và Drafts theo createdAt mới nhất trước. Thiếu ngày trả ghi rõ chưa có ngày. Số tiền AUD đậm, khách cùng hàng, việc và mã phía dưới. Ghi hạn hoặc số ngày trễ trên từng hàng. Collect tách riêng khi đủ điều kiện. |
| Customers | Tìm kiếm giữ debounce 300 ms và hủy yêu cầu cũ. Source gồm All, Added manually và Other sources tương ứng all, not_invited và on_app theo truy vấn hiện hành. Sắp tên theo locale, nhóm chữ cái, tên trống hoặc ký tự khác vào #. | Avatar, tên đậm, số điện thoại hoặc email, suburb và số việc. Tổng chi tiêu bên phải khi có. Giữ Customer Detail và Invite theo điều kiện cũ. |
| Reviews | Mới nhất trước theo createdAt. Chip Rating, Reply và Date. Tách Needs reply và Replied theo dữ liệu trả lời. | Điểm dạng 4/5, loại việc nếu có, giờ bên phải, nội dung dài có Show more. Giữ phản hồi hiện có và luồng Reply. Khi trả lời thành công trong Needs reply, thông báo rồi chuyển tiêu điểm hợp lý nếu hàng biến mất. |

Ngày dùng lịch địa phương theo quy ước hiện có của app. Chọn All dates, This week hoặc khoảng tùy chọn, tính từ đầu ngày đầu đến trước ngày sau ngày cuối. Không gán ngày giả. Ghi rõ nếu dữ liệu chỉ là một phần, không tính tổng toàn bộ từ một trang. Trước khi bật lọc cục bộ, kiểm tra giới hạn từng endpoint. Nếu thiếu dữ liệu, hoãn riêng bộ lọc liên quan và báo lại phạm vi API.

Tái sử dụng các thành phần hiện có cho hàng, bộ lọc và bảng chọn. Dùng danh sách ảo hóa với khóa ID ổn định. Nhóm lại khi dữ liệu hoặc bộ lọc đổi. Không cập nhật state theo mỗi pixel cuộn. Đổi điều kiện đưa danh sách về đầu, quay lại từ chi tiết giữ bộ lọc và vị trí. Giữ kéo làm mới, trạng thái tải, lỗi có Retry, rỗng và không khớp có Clear all. Chỉ Invoices dùng khoảng đệm dock tại tab gốc.

### Option B — Giữ thẻ hiện tại và thêm chip

Ít thay đổi các bài kiểm thử và thứ tự danh sách, nhưng mỗi thẻ vẫn chiếm nhiều chiều cao. Phương án A giúp so sánh nhanh hơn, đổi lại cần kiểm tra lại thứ tự hóa đơn, thao tác lọc và khả năng nhận ra hàng có thể nhấn.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Đánh dấu tiêu đề nhóm là heading. Đọc tên, giá trị và trạng thái chọn của chip. Tách vùng mở chi tiết và nút hành động thành hai điểm đọc có tên cụ thể. Đọc tiền, ngày, số sao và trạng thái bằng lời. Ẩn icon trang trí. Thông báo số kết quả sau khi tìm kiếm ổn định.

### 3.2. Keyboard & Navigation

Thứ tự header, chip, nhóm, hàng, thao tác. Có chỉ báo focus, Enter/Space, Back/Escape đóng bảng, giới hạn focus trong bảng và trả về nút mở. Cho phép tiếp cận mọi bộ lọc qua nút tổng. Không yêu cầu vuốt để thực hiện tác vụ.

### 3.3. Visual, Cognitive & Motor

Vùng chạm ít nhất 48 × 48 dp/pt kể cả chip. WCAG AA 4,5:1 cho chữ thường và 3:1 cho icon, trạng thái, chữ lớn. Dùng chữ kèm màu. Ở 320 dp hoặc chữ 200%, chuyển cột phải xuống hàng, cho phép tăng chiều cao. Giữ nguyên số tiền và hành động. Tôn trọng Reduce Motion, không thêm chuyển động theo cuộn.

## 4. Verification Plan

- [ ] Kiểm tra thời điểm giao ngày, ngày thiếu, tên trùng, nhóm rỗng, lọc kết hợp, kết quả tìm cũ về muộn, Clear all, trả lời và đổi tab. Đối chiếu tổng, thứ tự, điều kiện Collect và Invite.
- [ ] Kiểm tra trên iOS và Android với dữ liệu mẫu, sáng/tối, chữ lớn, VoiceOver, TalkBack và bàn phím. Chụp từng màn trước và sau khi lọc. Kiểm tra cuộn dài, kéo làm mới, quay lại, vị trí cuối và dock.
- [x] Chạy npm run type-check, npm run lint và npm test -- --runInBand trong app. Kiểm tra ui-native nếu sửa thành phần dùng chung.

### Kết quả kiểm tra ngày 26/12/2026

| Màn | iOS sáng | Android tối | Android sau khi lọc |
| --- | --- | --- | --- |
| Invoices | [Unpaid](../design/assets/adr-0091/Invoices.png) | [Unpaid](../design/assets/adr-0091/aInvoiceList.png) | [Paid](../design/assets/adr-0091/aPaid.png) |
| Customers | [A–Z](../design/assets/adr-0091/Customers.png) | [A–Z](../design/assets/adr-0091/aCustomers.png) | [Added manually](../design/assets/adr-0091/aManual.png) |
| Reviews | [Tất cả](../design/assets/adr-0091/Reviews.png) | [Tất cả](../design/assets/adr-0091/aReviews.png) | [Khoảng ngày](../design/assets/adr-0091/aRange.png) |

- Dùng dữ liệu mẫu trên Simulator và Emulator. Maestro xác nhận lọc 4 sao trên iOS. Android đã thử chuyển trạng thái, lọc nguồn và chọn ngày bằng lịch hệ thống. Avatar khách dùng kích thước 44 hiện có của bộ UI.
- Type-check đạt, lint 0 lỗi và 18 cảnh báo, Jest đạt 496 bài. Đã kiểm tra phân trang với dữ liệu giả lập, trùng ID, giao ngày, ngày thiếu, hủy chọn và đổi trạng thái khi có bộ lọc ngày.
- Chưa xác minh đầy đủ với máy thật, API từ xa, chữ lớn, VoiceOver, TalkBack, bàn phím ngoài hoặc gửi phản hồi thực tế. Cần theo dõi thời gian tải khi doanh nghiệp có nhiều trang dữ liệu.

## 5. Human Sign-off

- **Decision:** APPROVED
- **Approver:** Người dùng
- **Date approved:** 2026-12-26
- **Notes / Attached conditions:** “duyệt cả 3 màn, triển khai giúp tôi nhé”
