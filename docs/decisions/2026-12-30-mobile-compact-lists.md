# ADR-0148 · Tinh gọn danh sách Jobs, Invoices, Quotes, Customers và Expenses

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Áp dụng phương án A cho đúng năm danh sách trên iOS và Android. Giữ bố cục Option B của ADR-0145, bottom dock và lựa chọn Appearance hiện tại.
- [x] Chuyển ngày của nhóm chỉ có một hóa đơn hoặc khoản chi vào chính hàng đó. Giữ mốc lịch, yêu cầu cần phản hồi và cảnh báo. Chỉ cộng riêng tiền quá hạn khi có từ hai hóa đơn quá hạn trong kết quả.
- [x] Giữ mã hóa đơn cạnh thông tin hạn và tách Collect khỏi vùng mở chi tiết. Thu gọn lối thử AI Invoice trên Debug. Giữ nguyên quyền và các bước xác nhận.
- [x] Ưu tiên hạn hiệu lực của báo giá đang chờ, lược nguồn khách khi đã lọc đúng nguồn, tách nút biên lai khỏi nút xóa chi phí.

## Serious impacts

- [x] Thợ có thể thu nhầm hoặc bỏ sót khoản trễ hạn. Giữ nhận diện chứng từ, số tiền, ngày, cảnh báo từng hàng và khóa giao dịch. Phân biệt tổng toàn hồ sơ với tổng trong kết quả lọc.
- [x] Thợ có thể bỏ lỡ yêu cầu đặt lịch, mời nhầm khách trùng tên hoặc xóa nhầm chi phí. Giữ nhóm Needs response, thông tin liên hệ, thao tác độc lập và xác nhận đúng khoản chi.
- [x] Khi chữ lớn hoặc một tay đang bận, người dùng có thể chạm nhầm nút hoặc không thấy hàng cuối. Cho phép tăng chiều cao, giữ vùng chạm riêng và kiểm tra cả khi có dock, bàn phím hoặc nút cuối màn.

## Metadata

- **Date created** 2026-12-30 · Brisbane · TRAD-140
- **Scope of impact** `tradie-kite-app` · `JobList`, `InvoiceList`, `Quote` ở chế độ danh sách, `Customers` và `Expenses`.
- **Related spec** [Feature Guide, nhóm B–D và F–G](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md) · [UI native](../specs/2026-12-02-ui-native-package.md) · [Mobile](../specs/2026-12-25-mobile-construction-style.md) · [Chi phí và thuế](../specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md) · [AI](../specs/2026-12-28-ai-features-first-launch.md)
- **Xem trước** [Sáu hình minh họa](../design/2026-12-30-mobile-compact-lists/README.md) · [Ảnh app hiện tại](../design/2026-12-30-mobile-option-b/README.md)
- **Sau triển khai** [Ảnh cả năm màn và kết quả kiểm thử](../design/2026-12-30-mobile-compact-lists/verification.md) · TRAD-141

## 1. Context & Problem to Solve

Ảnh iPhone cho thấy ba hóa đơn dưới ba tiêu đề, mỗi tiêu đề đếm đúng một mục. Số tiền $281.05 xuất hiện ở cả tiêu đề quá hạn lẫn hàng đầu. Trước khi thấy tên khách, người dùng còn phải đọc hai tổng, một hàng thử AI và các bộ lọc. Khi đứng tại công trình, điều cần đối chiếu đầu tiên là **khách nào, việc gì, bao nhiêu tiền và đến hạn khi nào**.

Các màn khác cần ưu tiên khác nhau. Jobs cần giờ hẹn và ca tiếp theo. Quotes cần quyết định của khách. Customers cần phân biệt người trùng tên. Expenses cần số tiền, GST và biên lai. Việc thu gọn phải giảm phần lặp, giữ các dấu hiệu có thể thay đổi quyết định.

[ADR-0145 Option B](2026-12-30-mobile-option-b-app-wide.md) và [ADR-0143 mobile](2026-12-30-mobile-ux-audit-fixes.md) vẫn là nền tảng. Theo [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), giữ Free/Solo, quyền theo hồ sơ, API, dữ liệu, hàng đợi, thư viện và điều hướng. Ngoài phạm vi gồm Today, Calendar, các màn chi tiết và tạo mới, web, thanh toán, PDF, thay đổi màu mặc định và thiết kế dock.

## 2. Proposed Options & Trade-offs

### Phương án A · Chỉ giữ tiêu đề giúp so sánh hoặc định hướng (đề xuất)

**Cách đọc chung.** Đặt tên việc, khách hoặc nhà cung cấp bên trái, giờ hoặc tiền căn phải. Dòng kế tiếp cho biết việc, địa điểm, liên hệ hoặc trạng thái. Với dữ liệu ngắn và chữ mặc định, ưu tiên hai đến ba dòng. Thêm dòng khi cần giữ mã, hạn, cảnh báo hoặc nút riêng.

- Dùng lề 24 pt/dp, còn 16 dưới 360, chữ số cùng độ rộng và đường phân cách mảnh. Dùng nhãn phụ cho ngữ cảnh, giữ độ đậm cho tên và giá trị cần đối chiếu. Bỏ nền nhấn của cặp tổng trên các màn trong phạm vi. Hai cột xếp dọc khi không vừa. Không thêm thẻ, hiệu ứng cuộn hay thao tác bắt buộc phải vuốt.
- Xác định nhóm **sau** khi áp dụng bộ lọc và tìm kiếm hiện có. Với nhóm theo ngày, chỉ gộp khi cùng loại mốc và cùng ngày thực theo quy ước từng màn. Không so sánh chuỗi ngày đã dịch. Overdue và Needs response nhóm theo trạng thái, có thể chứa nhiều ngày. Ghi rõ mốc còn thiếu. Bỏ tiêu đề nhóm rỗng và số đếm của nhóm một mục. Giữ số kết quả khi tìm hoặc lọc, ghi rõ khi dữ liệu chưa đủ.
- Giữ thứ tự, tìm kiếm, chọn khoảng ngày, All filters, Apply, Clear all, kéo làm mới, trạng thái rỗng và thử lại ở những nơi đang có. Mục đang lọc phải nhận ra được khi cuộn. Không đưa bộ lọc của Invoices sang Jobs, Quotes hoặc Expenses.

#### [Invoices](../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx) · Thu đúng chứng từ

| [Một khoản quá hạn](../design/2026-12-30-mobile-compact-lists/invoices.png) | [Hai khoản quá hạn và hai khoản cùng hạn](../design/2026-12-30-mobile-compact-lists/release.png) |
| --- | --- |
| <img src="../design/2026-12-30-mobile-compact-lists/invoices.png" width="278" alt="Một khoản quá hạn chỉ hiện số tiền một lần. Dòng ghi rõ hạn gốc và số ngày trễ."> | <img src="../design/2026-12-30-mobile-compact-lists/release.png" width="278" alt="Hai khoản quá hạn có tổng nhóm 535,98 AUD. Hai khoản còn lại dùng chung một tiêu đề ngày."> |

Minh họa tĩnh với dữ liệu mẫu. Quy tắc nhóm giống nhau trên Debug và Release.

1. **Đầu danh sách.** Giữ Quotes cho owner/manager, Search, hai tổng To collect và Paid this week theo phạm vi hiện hành. Khi lọc, nêu rõ hai tổng vẫn tính trên toàn bộ dữ liệu của hồ sơ. Khi tìm kiếm, giữ hành vi ẩn tổng. Bộ lọc nhanh giữ trạng thái và mốc có nhãn Due date, Payment date hoặc Created date. Khi chưa chọn khoảng, dùng chữ và chevron cho mốc ngày. Khi đã chọn, hiện cả loại mốc và khoảng ngày.
2. **Debug.** Đặt AI Invoice thành nút chữ riêng ở cuối hàng lọc mặc định khi đủ chỗ, bên ngoài vùng cuộn ngang. Khi có bộ lọc dài, thiếu chỗ, rỗng hoặc lỗi, đặt riêng dưới tổng hoặc đầu nội dung. Giữ một lối vào duy nhất, ẩn khi mở tìm kiếm. Đọc đầy đủ “AI Invoice, Draft from notes”. Theo [ADR-0130](2026-12-29-mobile-ai-invoice-entry.md), giữ nguyên đích, điều kiện, bản mẫu và quyền gửi ghi chú. Release không hiện nút này hoặc chừa chỗ trống.
3. **Hàng.** Tên khách đối diện số tiền AUD, bên dưới là tên việc rồi mã và mốc ngày. Thiếu khách thì dùng tên việc hoặc mã một lần. Một hóa đơn trong ngày ghi mốc ở hàng. Từ hai hóa đơn cùng ngày, ghi mốc và số lượng ở tiêu đề. Kết quả tìm kiếm luôn có đủ mã, trạng thái và mốc tại hàng để đọc độc lập. Giữ tìm theo khách, tên việc hoặc mã.
4. **Quá hạn.** Giữ `OVERDUE` trước các khoản chưa thu khác. Một khoản chỉ hiện số tiền ở hàng đó. Từ hai khoản, thêm số lượng và tổng quá hạn **trong kết quả lọc**. Mỗi hàng quá hạn vẫn ghi hạn gốc và số ngày trễ khi xác định được. Ảnh có ngày 28/12 ở nhóm Due. Chỉ riêng ngày trên ảnh chưa đủ kết luận trạng thái sai. Không tự đổi `SENT` thành `OVERDUE` theo đồng hồ thiết bị.
5. **Hành động.** Mở hàng đi đến đúng chi tiết. Collect là nút riêng cho `SENT` và `OVERDUE` theo điều kiện hiện hành, chỉ mở Payment. Paid dùng ngày trả, Drafts và Voided dùng ngày tạo. Giữ Review cho nháp, đường tìm sang Voided và xóa lọc ngày. Chứng từ hủy chỉ đọc. Không đổi lối từ Outstanding, View completed jobs hay quy tắc chống thu lặp của [0119](2026-12-28-invoice-correctness-and-customer-ledger.md), [0122](2026-12-28-invoice-payment-links-and-receipts.md) và [0131](2026-12-29-tap-to-pay-recovery.md).

#### [Jobs](../../tradie-kite-app/src/screens/jobs/JobListScreen.tsx) · [Xem lịch mẫu](../design/2026-12-30-mobile-compact-lists/jobs.png)

- Giữ Upcoming, Done, All, tìm kiếm, thêm việc và bộ lọc Today có thể bỏ. Giữ tiêu đề ngày kể cả khi chỉ có một ca. Với nhiều ca, đưa số lượng về cuối hàng tiêu đề. Giữ số điểm đã tính trước khi lọc, tên việc đối diện giờ hẹn, khu vực và khách đối diện thời lượng nếu có.
- Trình bày trạng thái và Next trên cùng dòng khi đủ chỗ, bỏ nền nhấn lặp. Luôn ghi rõ In progress, Emergency và Waiting to sync khi áp dụng. Chỉ hiện Directions và Call độc lập ở ca đang làm hoặc ca kế tiếp đủ điều kiện như hiện tại.
- Giữ Needs response sau lịch hôm nay, trước lịch tương lai kể cả với một yêu cầu. Phân biệt Customer request với bản nháp và việc đã nhận chưa chốt lịch. Giữ nhóm thiếu ngày, không tự gán giờ. Duyệt hoặc từ chối vẫn ở chi tiết.

#### [Quotes](../../tradie-kite-app/src/screens/invoices/QuoteScreen.tsx) · [Xem báo giá mẫu](../design/2026-12-30-mobile-compact-lists/quotes.png)

- Chỉ thay `QuoteList`. Giữ hai tổng Awaiting reply và Accepted, danh sách phẳng theo thứ tự hiện tại và New quote. Tên khách đối diện tổng báo giá. Dòng thứ hai ghi trạng thái bằng chữ và **một ngày có nhãn**.
- Với `sent` có `validUntil`, ưu tiên Valid until. Các trường hợp khác ghi Created. Giữ ngày tạo trong nhãn trợ năng. Khi hai báo giá cùng tên khách, số tiền, trạng thái và hạn có thể nhầm nhau, hiện thêm ngày tạo nếu giúp phân biệt. Dùng đúng `quoteId` khi mở. Không tạo mã giả hay tính lại trạng thái từ ngày.
- Giữ đủ Draft, Awaiting reply, Accepted, Declined và Expired. Không hiểu Accepted là tiền đã thu. Giữ chia sẻ, quyết định của khách và chuyển sang hóa đơn theo [0120](2026-12-28-quotes-and-customer-decisions.md) và [0124](2026-12-28-accepted-quote-to-payment.md).

#### [Customers](../../tradie-kite-app/src/screens/customers/CustomersScreen.tsx) · [Xem hai khách trùng tên](../design/2026-12-30-mobile-compact-lists/customers.png)

- Giữ tìm theo tên, điện thoại hoặc khu vực, chờ 300 ms như hiện tại. Giữ Source, số kết quả, Add, thứ tự tên theo ngôn ngữ và nhóm chữ cái hoặc `#` khi có trên 10 kết quả. Từ 10 trở xuống dùng danh sách liền.
- Giữ chữ cái đại diện và tên đầy đủ. Đặt điện thoại hoặc email cùng khu vực khi vừa. Gộp số việc và số tiền Spent nếu dương vào dòng phụ. Tránh nhầm với công nợ. Khi xem All sources, ghi nguồn ở từng hàng. Khi đã lọc một nguồn, chỉ ghi ở bộ lọc và nhãn trợ năng.
- Hàng mở đúng `customerId`. Invite chỉ dành cho khách thêm thủ công như hiện tại, đứng riêng và mở bảng chia sẻ. Không tự gửi. Số liên lạc trong app giữ nguyên. Nếu danh sách trống, dùng Add ở đầu màn và giữ hướng dẫn. Không lặp thêm nút tạo trong phần trống. Khi lọc không khớp, giữ Clear filters.

#### [Expenses](../../tradie-kite-app/src/screens/expenses/ExpensesScreen.tsx) · [Xem các khoản chi mẫu](../design/2026-12-30-mobile-compact-lists/expenses.png)

- Đặt tổng tháng và GST hiện có cạnh nhau khi có GST dương và đủ chỗ. Chỉ hiện tổng khi dữ liệu trực tuyến đã tải đủ, có khoản chi, hết trang và không còn khoản chờ đồng bộ. Giữ thông báo chỉ đọc, ngoại tuyến, từng khoản đang chờ, Recent khi chưa đủ dữ liệu, Tax report theo quyền và ghi chú về GST. Khi đủ dữ liệu, đọc số lượng toàn danh sách trong nhãn trợ năng riêng, bỏ dòng đếm trên màn hình. Không gán số lượng toàn danh sách cho tháng hiện tại.
- Một khoản trong ngày ghi ngày chi cạnh loại chi phí. Nhiều khoản cùng ngày dùng tiêu đề chung qua các trang. Giữ nhà cung cấp đối diện số tiền, việc liên quan nếu có và GST dương dưới cột tiền.
- Đặt nút xem hoặc đính kèm biên lai ở đầu hàng, nút xóa ở cuối. Dùng biểu tượng biên lai hoặc tệp có dấu cộng với tên trợ năng tương ứng. Giữ quyền và điều kiện kết nối. Không thêm đích mở hàng. Xóa vẫn cần xác nhận đúng nhà cung cấp, ngày và tiền. Khi thiếu chỗ, cho các thao tác xuống dòng riêng.
- Giữ Load more, Add expense hoặc View Solo plan theo quyền. Với danh sách trống và được tạo, chỉ giữ Add expense ở chân màn cùng hướng dẫn phía trên. Bảo toàn [ADR-0121](2026-12-28-expense-tax-completion.md).

#### Phạm vi kỹ thuật và đánh đổi

Sau khi duyệt, A thay **riêng cách trình bày** tiêu đề, số đếm và nguồn ở [0091](2026-12-26-activity-lists.md), [0095](2026-12-26-activity-group-headings.md), [0100](2026-12-27-jobs-agenda.md), [0101](2026-12-27-invoices-ledger.md), [0105](complete/2026-12-27-expenses-sync-customer-history.md) và [0106](complete/2026-12-27-mobile-list-polish.md), cùng vị trí lối thử của ADR-0130. Các điều kiện dữ liệu và bảo vệ nghiệp vụ tiếp tục áp dụng.

- Dùng lại `FlatList`, `ScheduleCard`, `GroupHeading`, `ActivityFilters`, `MoneyPair` và token native. Giới hạn biến thể tại nơi dùng. Giữ mặc định cho Today, Calendar, Reviews và các màn khác. Không thay `AppTabBar`, dock native, `useDockLayout` hoặc khoảng cuộn cuối.
- Mỗi màn giữ truy vấn và điều hướng riêng. Đếm nhóm trong một lượt khi dữ liệu hoặc điều kiện đổi. Dùng khóa theo ID và khóa tiêu đề riêng. Tránh cập nhật theo từng điểm cuộn hay tải thêm dữ liệu trên mỗi hàng. Giữ vị trí khi trở lại từ chi tiết. Đổi hồ sơ phải xóa dữ liệu và lựa chọn thuộc hồ sơ trước.
- **Lợi ích** là đọc được nhiều mục hơn và thấy tình huống bất thường ngay trên hàng. **Chi phí** là tiêu đề có thể xuất hiện hoặc biến mất khi lọc và tải thêm. Giữ vị trí hàng đang đọc theo ID. Hạn hiệu lực có thể đẩy ngày tạo báo giá khỏi phần nhìn thấy. Nút biên lai đổi phía nên cần thử với người dùng quen bố cục cũ.

### Phương án B · Chỉ chỉnh kiểu chữ và khoảng cách

Giữ mọi tiêu đề, số đếm, vị trí nút và hàng AI Invoice như hiện tại. Ít rủi ro thay đổi vị trí cuộn và thói quen thao tác. Ba hóa đơn khác hạn trong ảnh vẫn tạo ba tiêu đề và lặp tiền quá hạn. Đề xuất A vì giải quyết trực tiếp phần nội dung thừa.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Dùng `accessibilityRole="header"` cho tên màn và tiêu đề nhóm còn hiển thị. Bỏ hẳn tiêu đề thừa khỏi cây trợ năng. Hàng có đích đến là nút. Nội dung tĩnh của Expenses không nhận vai trò nút. Biểu tượng trang trí không nhận tiêu điểm.
- VoiceOver và TalkBack đọc một lần tên, mốc đầy đủ, tiền, mã, trạng thái và cảnh báo liên quan kể cả khi ngày nằm ở tiêu đề. Collect đọc khách, mã và tiền. Invite phân biệt khách trùng tên. Nút biên lai và xóa đọc đúng khoản. Tách các nút khỏi vùng mở chi tiết.
- Dùng `accessibilityLabel`, `accessibilityHint` và `accessibilityState` đúng ngữ cảnh cho tên, đích, chọn, bận và vô hiệu hóa. Thông báo một lần khi kết quả, lỗi hoặc trạng thái đồng bộ thay đổi. Chuỗi mới và nhãn trợ năng hỗ trợ `en-AU` và `zh-Hans`.

### 3.2. Keyboard & Navigation

Theo thứ tự hiển thị từ tiêu đề, tìm kiếm, phần tổng, bộ lọc đến từng hàng và nút riêng. Hỗ trợ Tab, Shift+Tab, Enter và Space theo nền tảng, có chỉ báo tiêu điểm. Giữ All filters cho người không vuốt ngang. Không thêm phím tắt. Bảng lọc và hộp xác nhận giữ tiêu điểm bên trong. Back, Escape hoặc thao tác thoát trợ năng đóng lớp trên cùng mà không áp dụng lựa chọn đang sửa. Trả tiêu điểm về nút mở, hoặc hàng kế tiếp hay tiêu đề kết quả nếu mục đã mất.

### 3.3. Visual, Cognitive & Motor

Dùng theme đang chọn, tương phản WCAG AA tối thiểu 4,5:1 cho chữ thường và 3:1 cho chữ lớn, thành phần cần nhận diện. Luôn có chữ cho cảnh báo, lỗi, trạng thái và cách xử lý. Vùng chạm mới hoặc bố trí lại tối thiểu 48 × 48 pt/dp, thành phần giữ nguyên tối thiểu 44 × 44 pt iOS và 48 × 48 dp Android. Không chồng vùng chạm. Khi thiếu chỗ, cho xuống dòng hoặc xếp một cột. Không ép nhỏ hoặc cắt tên, liên hệ, mã, tiền, ngày và CTA. Tôn trọng Reduce Motion và thiết lập giảm hoạt ảnh hệ thống, tương đương `prefers-reduced-motion`.

## 4. Verification Plan

Đây là kế hoạch kiểm tra đầy đủ. Các mục gồm nhiều tình huống chỉ được đánh dấu khi đã xác nhận toàn bộ. Xem [kết quả theo từng màn](../design/2026-12-30-mobile-compact-lists/verification.md) cho phần đã chạy bằng dữ liệu mẫu.

- [ ] **Invoices.** Ở 390 × 844 pt, chữ mặc định, mẫu ba hóa đơn phải thấy cả ba tên, tiền, hạn, mã và nút Collect phía trên dock. Không có tiêu đề ngày đơn lẻ hay tổng $281.05 lặp lại. Mẫu bốn hóa đơn có tổng quá hạn $535.98 và hai hóa đơn chung hạn. Lọc còn một khoản phải bỏ tổng nhóm và giữ tổng hồ sơ. Thử tìm mã, thiếu ngày, `SENT` có ngày đã qua, Paid, Drafts, Voided, mở từ Today, Debug có AI và Release không có.
- [ ] **Jobs.** Trộn ba ca hôm nay, một yêu cầu, việc tương lai và nháp. Kiểm tra thứ tự, số điểm trước và sau lọc, Next, mất mạng, thiếu địa chỉ, Done, mở từ Today hoặc Invoices và từng nút riêng. Đối chiếu Today, Calendar và dock trước/sau.
- [ ] **Quotes.** Thử đủ năm trạng thái, cùng khách và số tiền, có hoặc thiếu hạn. Đối chiếu hai tổng, nhãn Created và Valid until, đúng ID, New quote và đường quay về.
- [ ] **Customers.** Thử 10 và 11 kết quả, tên trùng, email thay điện thoại, ba lựa chọn nguồn, tìm nhanh, Clear all, không khớp, danh sách trống, dữ liệu lưu cũ. Kiểm tra Invite và mở đúng khách.
- [ ] **Expenses.** Thử khoản thứ 25 và 26 cùng ngày theo [ADR-0116](complete/2026-12-28-mobile-list-performance.md), vị trí cuộn, tải lại khi đang phân trang, GST bằng 0, ngoại tuyến, chờ đồng bộ, chỉ đọc, quyền báo cáo, đính kèm, xem và hủy xóa. Danh sách trống chỉ có một Add expense nếu được phép.
- [ ] **Chung.** Đối chiếu ID, thứ tự, tổng tiền và quyền trước/sau. Kiểm tra tải, lỗi, thử lại, đổi hồ sơ và quay về từ chi tiết. Chụp ảnh đối chiếu iOS và Android ở 320–430 pt/dp, chữ 100–200%, hai ngôn ngữ, sáng/tối và bảy chủ đề. Đo vùng chạm, cuộn danh sách dài đến cuối, thử VoiceOver, TalkBack, bàn phím ngoài và Reduce Motion.
- [x] **Tự động.** Bổ sung hồi quy theo từng màn. Trong `tradie-kite-app` chạy `npm run type-check`, `npm run lint` với 0 lỗi và `npm test -- --runInBand`. Kiểm tra các màn khác dùng chung thành phần. Không có thay đổi web.

**Hoàn tác.** Có thể trả riêng từng danh sách về cách trình bày của ADR-0145. Giữ các lớp kiểm tra quyền, lọc, đồng bộ và xác nhận. Không có dữ liệu cần chuyển đổi.

## 5. Human Sign-off

- **Decision** `APPROVED` · Phương án A cho cả năm màn
- **Approver** Chủ dự án, xác nhận trực tiếp trong cuộc trò chuyện
- **Date approved** 2026-12-30
- **Notes / Attached conditions** “Duyệt ADR-0148 phương án A, triển khai cả 5 màn luôn nhé.” · TRAD-141

## 6. Kết quả triển khai · 30/12/2026

- [x] Đã áp dụng A cho năm danh sách, giữ dock và các tùy chọn Appearance. [Ảnh iOS và Android](../design/2026-12-30-mobile-compact-lists/verification.md) dùng dữ liệu thử.
- [x] Đã kiểm tra trường hợp [một khoản quá hạn](../design/2026-12-30-mobile-compact-lists/after/ios-invoice.webp), [hai khoản quá hạn](../design/2026-12-30-mobile-compact-lists/after/ios-duo.webp) và [tìm theo mã](../design/2026-12-30-mobile-compact-lists/after/and-searched.webp). Cả ba hóa đơn trong mẫu đầu hiện đủ ở 390 × 844 pt.
- [x] 726 bài kiểm thử đạt. TypeScript đạt, lint có 0 lỗi và 11 cảnh báo ngoài phạm vi sửa. Tương phản đạt trên 14 bảng màu. Đã thử cỡ chữ lớn trên iOS, Android 320 dp ở 200% và tiêu điểm TalkBack cho Invoices trên Android.
- [ ] Xác nhận trực tiếp VoiceOver, giọng đọc TalkBack, bàn phím vật lý và bản Release trên máy thật. Dùng Tab với TalkBack trên trình giả lập Android đi qua dock sau Search, trước hai tổng. Hàng hóa đơn và nút Collect nhận tiêu điểm liên tiếp và độc lập.
