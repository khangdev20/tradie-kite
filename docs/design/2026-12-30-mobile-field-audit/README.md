# TradieKite · Một ngày đi làm của thợ

30/12/2026 · TRAD-153 · [Xem 16 tình huống và các mẫu đề xuất](index.html) · [Chạy lại đánh giá](checks.md)

**Ưu tiên giữ đúng người, đúng giờ và đúng số tiền.** Khi thợ đứng trước mặt khách, dòng vật tư gõ xong phải được tính vào hóa đơn hoặc có lời nhắc. Khi khách gọi đổi hẹn, công trình và người liên hệ phải đi cùng lịch đã chọn. Sau khi nhận tiền, mọi màn hình phải cho cùng một câu trả lời.

## Nên làm theo thứ tự nào?

1. **Tránh sai ngay lúc lưu hoặc thu tiền · 01–04.** Dòng vật tư chưa thêm, hồ sơ khách cũ, mất ngày hẹn, tiền mặt đang chờ đồng bộ. Nếu chỉ triển khai một đợt, chọn bốn mục này.
2. **Giữ quyền quyết định và nội dung đã nhập · 05–08.** Biết trước khi gửi liên kết vị trí, giữ ghi chú và báo giá đang soạn, phân biệt phát hành hóa đơn với chia sẻ cho khách.
3. **Bớt phải dò lại · 09–16.** Chia theo nhóm lịch (09–11), hóa đơn và chi phí (12–13), đồng bộ và lối tắt (14–16). Việc thống nhất múi giờ cần đối chiếu cả API và báo cáo.

## Kiểm chứng

Đã chạy 16 ca kiểm tra hiện trạng trong 7 nhóm bằng Jest và React Test Renderer, một tiến trình, múi giờ Brisbane. Mỗi ca xác nhận một hành vi đang có, chưa kiểm tra bản sửa. Mẫu đầu vào tái sử dụng thiết lập của các bộ kiểm thử trong app. Các thao tác ghi, chia sẻ, điều hướng và dữ liệu từ máy chủ được mô phỏng. Đã đọc thêm các nhánh xử lý thực tế của API. Không ghi tiền, tạo việc, gửi SMS hoặc sửa dữ liệu trên máy thật. [Các ca thử và lệnh chạy](checks.md) tách riêng khỏi bộ kiểm thử của ứng dụng.

Đây là đánh giá chuyên môn theo tình huống. Chưa đo tần suất trên người dùng thực tế, chưa thử vuốt hoặc đọc màn hình trên thiết bị trong lượt này. Thứ tự ưu tiên dựa vào hậu quả nếu thao tác sai và khả năng khôi phục. Các ví dụ trong HTML minh họa nội dung và thứ tự hiển thị. Tên, ngày và giá trong ví dụ là dữ liệu mẫu.

## Những điểm nên giữ

- Bốn tab và bottom dock hiện tại. Giữ giao diện gọn của Option B, màu theo Appearance, không thêm một bảng điều khiển mới.
- Một ca ưu tiên trên Today, số điểm dừng gắn với lịch và nút thu tiền tách khỏi vùng mở chi tiết. Giữ đồng hồ báo quá hạn cạnh tên khách.
- Bảo toàn trạng thái khi bấm Back. Tách nút chuyển tab thông thường khỏi lối tắt có mục đích cụ thể. Nội dung quan trọng phải đọc được bằng chữ, có nhãn cho trình đọc màn hình và nút không bị bàn phím che.
- Trước khi đưa bản sửa vào app, thử màn nhỏ, chữ lớn, một tay, mất mạng rồi kết nối lại và đổi hồ sơ. Kiểm tra VoiceOver, TalkBack và vùng chạm tối thiểu 44 pt trên iOS, 48 dp trên Android.

## Đối chiếu giao diện

Ảnh kiểm thử đã có trong dự án dùng để xem bố cục, không phải ảnh tái hiện lỗi. Một số chi tiết đã được tinh chỉnh sau khi chụp.

[Schedule](../2026-12-30-mobile-option-b/ios-calendar.webp) · [New job](../2026-12-30-mobile-option-b/ios-newjob.webp) · [Job](../2026-12-30-mobile-option-b/ios-job.webp) · [Thu tiền](../2026-12-30-mobile-option-b/ios-payment.webp) · [Customers](../2026-12-30-mobile-compact-lists/after/ios-customers.webp) · [Quotes](../2026-12-30-mobile-compact-lists/after/ios-quotes.webp) · [Expenses](../2026-12-30-mobile-compact-lists/after/ios-expenses.webp)

Đã đối chiếu [phạm vi ra mắt](../../decisions/2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [lần rà soát trước](../../decisions/2026-12-30-mobile-ux-audit-fixes.md), [Option B](../../decisions/2026-12-30-mobile-option-b-app-wide.md) và [năm danh sách](../../decisions/2026-12-30-mobile-compact-lists.md). Đây là báo cáo khảo sát, chưa phải quyết định triển khai.

## Danh sách đối chiếu

- [01 · Hóa đơn bỏ sót vật tư đang nhập](#case-01)
- [02 · Sửa liên hệ nhưng việc vẫn gắn với khách cũ](#case-02)
- [03 · Ngày chọn trong lịch bị mất khi thêm việc](#case-03)
- [04 · Đã nhận tiền mặt vẫn thấy Collect](#case-04)
- [05 · Vuốt khởi hành có thể gửi SMS mà thợ chưa biết](#case-05)
- [06 · Ghi chú có thể mất sau lần lưu lỗi](#case-06)
- [07 · Quay lại khi đổi khách có thể mất báo giá](#case-07)
- [08 · Hủy chia sẻ nhưng hóa đơn vẫn hiện Sent](#case-08)
- [09 · Bấm In 1 hr lúc 08:01 lại ra 09:30](#case-09)
- [10 · Ca đã xác nhận thiếu cách dời giờ](#case-10)
- [11 · Cùng một ca có thể thuộc hai ngày khác nhau](#case-11)
- [12 · Khách vắng mặt, khó quay lại hóa đơn vừa tạo](#case-12)
- [13 · Hai công trình giống hệt nhau khi gắn chi phí](#case-13)
- [14 · Khó biết thay đổi nào đang kẹt đồng bộ](#case-14)
- [15 · Thông báo đã nhận tiền không mở hóa đơn](#case-15)
- [16 · Review invoices có thể mở nhầm danh sách](#case-16)

<a id="case-01"></a>

### 01 · Hóa đơn bỏ sót vật tư đang nhập

**Invoice → Add item → Create invoice**

Đã có $95 tiền công. Nhập thêm Copper elbows giá $15.50, chưa bấm Add, rồi bấm Create invoice. Ca thử không tính GST.

Nút tạo đổi màu nhưng vẫn bấm được. Yêu cầu gửi đi chỉ có $95 và app mở màn ký. Thợ dễ bỏ sót một khoản khi đang vội.

**Đề xuất**

Khi còn dòng nhập dở, cho thợ thêm dòng đó hoặc hủy trước khi tạo. Đặt tổng sau khi thêm ngay cạnh nút. Nếu nhập thiếu, đưa con trỏ đến ô cần sửa và giữ dữ liệu.

**Kiểm tra lại**

Thêm vật tư rồi tạo phải lưu đúng hai dòng, tổng $110.50. Hủy dòng mới giữ $95. Thử cả khi mất mạng và khi tạo từ báo giá đã duyệt.

**Bằng chứng**

Tiền công $95, vật tư $15.50. Yêu cầu tạo chỉ có một dòng $95. App chuyển đến Signature.

[InvoiceScreen.tsx dòng 237](../../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L237) · [InvoiceScreen.tsx dòng 334](../../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L334) · [InvoiceScreen.tsx dòng 389](../../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L389) · [InvoiceScreen.tsx dòng 417](../../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L417) · [InvoiceScreen.tsx dòng 452](../../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L452) · [InvoiceScreen.tsx dòng 653](../../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L653)

[Mở so sánh](index.html#case-01) · [Về danh sách](#danh-sách-đối-chiếu)

<a id="case-02"></a>

### 02 · Sửa liên hệ nhưng việc vẫn gắn với khách cũ

**Profile → Customers → New job for customer**

Mở hồ sơ A, điền tên và điện thoại của B ngay trong New job rồi lưu.

Biểu mẫu gửi tên và số của B cùng ID của A. Khi tạo online, API ưu tiên hồ sơ A. Nếu sau đó dùng theo dõi hành trình, hệ thống có thể gửi liên kết tới số của A.

**Đề xuất**

Hiện một hàng khách đã liên kết với nút Change. Tìm theo tên hoặc số ngay trong New job. Chọn khách khác, tạo khách mới và sửa hồ sơ là ba thao tác riêng. Địa chỉ công trình vẫn sửa độc lập.

**Kiểm tra lại**

Đổi sang B thì cả ID và liên hệ thuộc B. Nếu chỉ đổi địa chỉ thi công, liên hệ của A không đổi. Kiểm tra cả hai khách trùng tên và quay lại giữa chừng.

**Bằng chứng**

Khi đổi cả tên và số, app gửi ID của A cùng tên và số của B. Đã đối chiếu quy tắc ưu tiên ID ở API, không gửi tin nhắn thật.

[CustomerDetailScreen.tsx dòng 311](../../../tradie-kite-app/src/screens/customers/CustomerDetailScreen.tsx#L311) · [NewJobScreen.tsx dòng 136](../../../tradie-kite-app/src/screens/jobs/NewJobScreen.tsx#L136) · [NewJobScreen.tsx dòng 238](../../../tradie-kite-app/src/screens/jobs/NewJobScreen.tsx#L238) · [job.service.ts dòng 61](../../../tradie-kite-api/src/services/job.service.ts#L61) · [job.service.ts dòng 115](../../../tradie-kite-api/src/services/job.service.ts#L115) · [job.service.ts dòng 163](../../../tradie-kite-api/src/services/job.service.ts#L163) · [index.ts dòng 301](../../../tradie-kite-api/src/routes/jobs/index.ts#L301)

[Mở so sánh](index.html#case-02) · [Về danh sách](#danh-sách-đối-chiếu)

<a id="case-03"></a>

### 03 · Ngày chọn trong lịch bị mất khi thêm việc

**Today → Schedule → Ngày trống → Add job**

Chọn một ngày trống tuần tới. Chạm Add job và kiểm tra ngày trong mục When trước khi lưu.

Lịch hứa thêm việc vào ngày đã chọn nhưng không truyền ngày sang New job. Form lấy mốc nửa giờ tiếp theo tính từ hiện tại. Khi nút Save job cố định, ngày bị đặt lại dễ lọt khỏi tầm nhìn.

**Đề xuất**

Giữ ngày đã chọn, cho chọn giờ trên chính ngày đó và hiện ngày giờ ngắn gọn gần Save job. Nếu thêm từ Jobs như thường lệ, giữ mặc định hiện có.

**Kiểm tra lại**

Chọn ngày 10/01/2030 rồi lưu. Kiểm tra ngày địa phương của scheduledAt và ngày có việc khi quay lại lịch. Thử qua ranh giới tháng và năm.

**Bằng chứng**

Ngày được chọn là 10/01/2030. Thao tác chuyển màn chỉ truyền NewJob và initial=false, thiếu ngày.

[CalendarScreen.tsx dòng 251](../../../tradie-kite-app/src/screens/calendar/CalendarScreen.tsx#L251) · [CalendarScreen.tsx dòng 275](../../../tradie-kite-app/src/screens/calendar/CalendarScreen.tsx#L275) · [NewJobScreen.tsx dòng 52](../../../tradie-kite-app/src/screens/jobs/NewJobScreen.tsx#L52) · [NewJobScreen.tsx dòng 136](../../../tradie-kite-app/src/screens/jobs/NewJobScreen.tsx#L136) · [main.json dòng 173](../../../tradie-kite-app/src/i18n/locales/en-AU/main.json#L173)

[Mở so sánh](index.html#case-03) · [Về danh sách](#danh-sách-đối-chiếu)

<a id="case-04"></a>

### 04 · Đã nhận tiền mặt vẫn thấy Collect

**Invoices → Unpaid → Collect → Cash**

Ghi nhận tiền mặt cho hóa đơn đã phát hành khi ngoại tuyến. Trở về Unpaid trước khi đồng bộ. Mở chi tiết và menu More.

Danh sách vẫn mời thu. Chi tiết ẩn Collect nhưng còn Share payment reminder. Màn thanh toán có khóa chống ghi lặp. Rủi ro đã thấy là nhắc nhầm khách và khiến thợ nghi ngờ kết quả.

**Đề xuất**

Dùng chung trạng thái chờ đồng bộ ở danh sách, chi tiết và menu. Thay Collect bằng trạng thái tiền mặt, cho xem hàng đợi và tạm ẩn nhắc nợ. Giữ số liệu kế toán theo máy chủ đến khi xác nhận.

**Kiểm tra lại**

Chỉ cùng hóa đơn trong đúng hồ sơ bị khóa, kể cả khi ID tạm chuyển thành ID thật. Đồng bộ thành công chuyển sang Paid. Nếu lỗi, chỉ rõ bước xử lý tiếp.

**Bằng chứng**

Cùng một hóa đơn SENT trong hàng đợi. Danh sách có Collect, chi tiết không có Collect, mở More vẫn có Share payment reminder.

[InvoiceListScreen.tsx dòng 80](../../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L80) · [InvoiceListScreen.tsx dòng 180](../../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L180) · [InvoiceListScreen.tsx dòng 244](../../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L244) · [InvoiceDetailScreen.tsx dòng 379](../../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx#L379) · [InvoiceDetailScreen.tsx dòng 498](../../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx#L498) · [InvoiceDetailScreen.tsx dòng 654](../../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx#L654) · [PaymentScreen.tsx dòng 111](../../../tradie-kite-app/src/screens/invoices/PaymentScreen.tsx#L111)

[Mở so sánh](index.html#case-04) · [Về danh sách](#danh-sách-đối-chiếu)

<a id="case-05"></a>

### 05 · Vuốt khởi hành có thể gửi SMS mà thợ chưa biết

**Jobs → Confirmed → Slide to start commute**

Dùng ca đã đặt, có quyền theo dõi và đang online. Xem hai lựa chọn dưới cùng trước khi vuốt.

Nút trượt chỉ nói khởi hành. API cố gửi SMS kèm liên kết theo dõi nếu có số. Nút Start without tracking lại bắt đầu công việc ngay. Hai hành động khác nhau về cả trạng thái lẫn thông báo cho khách.

**Đề xuất**

Trước khi vuốt, nêu rõ người nhận và việc chia sẻ vị trí. Phân biệt khởi hành với bắt đầu làm tại chỗ. Giữ cử chỉ xác nhận và hiển thị kết quả gửi thực tế.

**Kiểm tra lại**

Thiếu số thì không hứa gửi. Khi có số, cho kiểm tra tên và số rút gọn. Chọn bắt đầu tại chỗ không gửi SMS. Không dùng SMS thật để thử.

**Bằng chứng**

Với quyền theo dõi, nút ghi Slide to start commute. Màn hình chưa có nội dung nói về SMS hay tracking link. Kiểm tra đường gửi trong API, không kích hoạt dịch vụ.

[JobDetailScreen.tsx dòng 176](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L176) · [JobDetailScreen.tsx dòng 292](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L292) · [JobDetailScreen.tsx dòng 336](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L336) · [JobDetailScreen.tsx dòng 466](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L466) · [JobDetailScreen.tsx dòng 572](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L572) · [index.ts dòng 301](../../../tradie-kite-api/src/routes/jobs/index.ts#L301)

[Mở so sánh](index.html#case-05) · [Về danh sách](#danh-sách-đối-chiếu)

<a id="case-06"></a>

### 06 · Ghi chú có thể mất sau lần lưu lỗi

**Job → Notes → Edit → Back**

Điện thoại vẫn báo online. Ghi vật tư, đợi lưu bị timeout, sau đó rời và mở lại việc.

Có Retry khi còn trong màn hình. Sau lỗi, nội dung mới chỉ ở bộ nhớ của trình sửa. Khi trình sửa bị tháo và mở lại, thử nghiệm chỉ lấy được bản cũ.

**Đề xuất**

Bảo vệ cả nút Back lẫn vuốt quay lại. Cho thử lại hoặc giữ bản nháp theo việc và hồ sơ. Chỉ bỏ sau khi xác nhận và báo rõ nếu chưa lưu được trên máy.

**Kiểm tra lại**

Mô phỏng lỗi khi đang online, sửa tiếp rồi rời màn. Mở lại phải khôi phục đúng bản mới nhất. Đổi hồ sơ không được hiện nháp của người khác.

**Bằng chứng**

Giả lập lỗi lưu. Hook báo saveFailed. Rời màn rồi mở lại hook, chỉ còn ghi chú cũ. Thao tác vuốt vật lý chưa được thử.

[useJobNotes.ts dòng 29](../../../tradie-kite-app/src/screens/jobs/useJobNotes.ts#L29) · [useJobNotes.ts dòng 45](../../../tradie-kite-app/src/screens/jobs/useJobNotes.ts#L45) · [useJobNotes.ts dòng 65](../../../tradie-kite-app/src/screens/jobs/useJobNotes.ts#L65) · [useJobNotes.ts dòng 75](../../../tradie-kite-app/src/screens/jobs/useJobNotes.ts#L75) · [JobDetailScreen.tsx dòng 445](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L445) · [JobDetailScreen.tsx dòng 596](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L596) · [JobDetailScreen.tsx dòng 609](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L609)

[Mở so sánh](index.html#case-06) · [Về danh sách](#danh-sách-đối-chiếu)

<a id="case-07"></a>

### 07 · Quay lại khi đổi khách có thể mất báo giá

**Invoices → Quotes → New quote → Change**

Chọn Sam, nhập một dòng Sink giá $100. Chọn Change để tìm khách khác rồi bấm Back khi chưa chọn ai.

Change xóa lựa chọn khách và công việc ngay lập tức. Back trong danh sách gọi thoát toàn bộ màn báo giá, chưa lưu nội dung. Thợ chỉ định hủy việc chọn khách.

**Đề xuất**

Giữ khách và việc cũ đến khi xác nhận thay đổi. Back trong danh sách trả về đúng báo giá. Khi thoát hẳn mới hỏi có muốn bỏ nội dung chưa lưu.

**Kiểm tra lại**

Quay về phải còn Sam, công việc, số lượng và giá. Đổi thật sang khách khác thì yêu cầu chọn lại việc phù hợp. Áp dụng cho cả sửa nháp và tạo mới.

**Bằng chứng**

Sau Change, nút Back của trình chọn gọi goBack một lần, chưa yêu cầu lưu báo giá.

[QuoteEditor.tsx dòng 38](../../../tradie-kite-app/src/screens/invoices/QuoteEditor.tsx#L38) · [QuoteEditor.tsx dòng 119](../../../tradie-kite-app/src/screens/invoices/QuoteEditor.tsx#L119) · [QuoteEditor.tsx dòng 163](../../../tradie-kite-app/src/screens/invoices/QuoteEditor.tsx#L163) · [QuoteEditor.tsx dòng 179](../../../tradie-kite-app/src/screens/invoices/QuoteEditor.tsx#L179) · [QuoteScreen.tsx dòng 24](../../../tradie-kite-app/src/screens/invoices/QuoteScreen.tsx#L24) · [QuoteScreen.tsx dòng 156](../../../tradie-kite-app/src/screens/invoices/QuoteScreen.tsx#L156)

[Mở so sánh](index.html#case-07) · [Về danh sách](#danh-sách-đối-chiếu)

<a id="case-08"></a>

### 08 · Hủy chia sẻ nhưng hóa đơn vẫn hiện Sent

**Invoice → Send invoice → Hủy chia sẻ trên iOS**

Phát hành một hóa đơn nháp, sau đó đóng bảng chia sẻ mà chưa chọn người nhận.

API đã đặt SENT và có thể đã tạo hạn thanh toán trước khi mở chia sẻ. App báo Sharing cancelled, nhưng sau khi đóng thông báo vẫn thấy Sent. Lối gửi lại nằm dưới tên Share payment reminder.

**Đề xuất**

Ghi rõ hóa đơn đã phát hành. Khi biết người dùng hủy hoặc lấy link lỗi, cho Share again ngay tại chỗ. Tránh suy đoán người nhận đã nhận hay đã xem.

**Kiểm tra lại**

Hủy rồi chia sẻ lại không phát hành lần hai, không đổi ngày đến hạn và không gửi tự động. Khi không xác định được kết quả, tránh khẳng định đã giao.

**Bằng chứng**

Giả lập iOS trả về dismissedAction. Có cảnh báo Sharing cancelled, nhãn Sent và lựa chọn Share payment reminder.

[InvoiceDetailScreen.tsx dòng 296](../../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx#L296) · [InvoiceDetailScreen.tsx dòng 319](../../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx#L319) · [InvoiceDetailScreen.tsx dòng 440](../../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx#L440) · [InvoiceDetailScreen.tsx dòng 654](../../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx#L654) · [InvoiceLink.tsx dòng 17](../../../tradie-kite-app/src/screens/invoices/InvoiceLink.tsx#L17) · [index.ts dòng 311](../../../tradie-kite-api/src/routes/invoices/index.ts#L311)

[Mở so sánh](index.html#case-08) · [Về danh sách](#danh-sách-đối-chiếu)

<a id="case-09"></a>

### 09 · Bấm In 1 hr lúc 08:01 lại ra 09:30

**New job → Schedule → In 1 hr**

Mở form lúc 08:01 rồi chọn In 1 hr. Kiểm tra lại khi để form mở qua một mốc nửa giờ.

App làm tròn lên 08:30 rồi cộng thêm một giờ thành 09:30. Các mốc được tính một lần khi mở form. Nhãn tương đối dễ khiến thợ hẹn sai giờ với khách.

**Đề xuất**

Giữ quy tắc làm tròn nếu cần, nhưng ghi giờ thật ngay trên nút. Tính lại gợi ý khi trở lại form. Không tự đổi giờ mà thợ đã chọn.

**Kiểm tra lại**

08:01 phải thấy 09:30 trước khi chọn nếu giữ cách làm tròn. Thử lúc 23:45 và ghi rõ ngày mai khi qua nửa đêm.

**Bằng chứng**

Hàm tính mốc tại 08:01 trả 09:30, chênh 89 phút. Nút lấy giờ tính sẵn lúc mở biểu mẫu.

[when.ts dòng 5](../../../tradie-kite-app/src/utils/when.ts#L5) · [when.ts dòng 58](../../../tradie-kite-app/src/utils/when.ts#L58) · [JobForm.tsx dòng 201](../../../tradie-kite-app/src/components/jobs/JobForm.tsx#L201) · [JobForm.tsx dòng 235](../../../tradie-kite-app/src/components/jobs/JobForm.tsx#L235)

[Mở so sánh](index.html#case-09) · [Về danh sách](#danh-sách-đối-chiếu)

<a id="case-10"></a>

### 10 · Ca đã xác nhận thiếu cách dời giờ

**Jobs → Upcoming → Job đã có lịch**

Khách gọi dời lịch sửa vòi từ 09:00 sang 13:00. Mở một việc tạo thủ công đã có ngày và địa chỉ.

Nút Edit trong chi tiết dành cho ghi chú. Form xếp lịch chỉ dùng cho một số yêu cầu chưa đủ thông tin. API đã có đường dẫn dời lịch nhưng app chưa gọi.

**Đề xuất**

Đặt Reschedule cạnh ngày giờ cho việc đủ quyền ở trạng thái phù hợp. Hiện giờ cũ và mới, giữ mã việc, ghi chú và liên kết hóa đơn. Nêu rõ khách đã được thông báo hay chưa.

**Kiểm tra lại**

Đổi giờ phải cập nhật Jobs, Schedule và Today sau khi máy chủ xác nhận. Nếu lịch đã đổi ở thiết bị khác, báo xung đột. Không tự gửi SMS.

**Bằng chứng**

Việc MANUAL, UPCOMING, có địa chỉ và giờ. Edit trỏ đến ghi chú. Không tìm thấy thao tác dời lịch trong chi tiết.

[JobDetailScreen.tsx dòng 176](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L176) · [JobDetailScreen.tsx dòng 394](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L394) · [JobDetailScreen.tsx dòng 557](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L557) · [jobStatus.ts dòng 16](../../../tradie-kite-app/src/utils/jobStatus.ts#L16) · [index.ts dòng 361](../../../tradie-kite-api/src/routes/jobs/index.ts#L361)

[Mở so sánh](index.html#case-10) · [Về danh sách](#danh-sách-đối-chiếu)

<a id="case-11"></a>

### 11 · Cùng một ca có thể thuộc hai ngày khác nhau

**Schedule → Jobs today · Brisbane**

Đặt múi giờ máy là Brisbane. Lúc 08:00 ngày 30/12/2026, xem ca khẩn cấp 23:30 cùng ngày qua lịch và lối tắt Jobs today.

Lịch theo ngày trên điện thoại nên có ca này. Bộ lọc Jobs today khớp số liệu API theo Sydney, lúc đó đã qua nửa đêm ở Sydney. Ca không xuất hiện trong kết quả lọc.

**Đề xuất**

Chốt một quy tắc ngày làm việc theo hồ sơ cho lịch, số đếm và bộ lọc. Nếu cần giữ múi giờ báo cáo riêng, ghi rõ. Giữ nguyên thời điểm gốc của cuộc hẹn.

**Kiểm tra lại**

Thử Brisbane và Sydney ở cả hai mùa, gần nửa đêm. Chạm số việc hôm nay phải trả về đúng các việc được tính, kể cả sau khi app trở lại từ nền.

**Bằng chứng**

Ca 23:30 ở Brisbane có trong lịch 30/12. Hàm isDashboardJob trả false lúc 08:00 cùng ngày. Đã dùng TZ=Australia/Brisbane.

[CalendarScreen.tsx dòng 148](../../../tradie-kite-app/src/screens/calendar/CalendarScreen.tsx#L148) · [CalendarScreen.tsx dòng 164](../../../tradie-kite-app/src/screens/calendar/CalendarScreen.tsx#L164) · [JobListScreen.tsx dòng 115](../../../tradie-kite-app/src/screens/jobs/JobListScreen.tsx#L115) · [JobListScreen.tsx dòng 175](../../../tradie-kite-app/src/screens/jobs/JobListScreen.tsx#L175) · [handler.ts dòng 15](../../../tradie-kite-api/src/routes/tradies/handler.ts#L15)

[Mở so sánh](index.html#case-11) · [Về danh sách](#danh-sách-đối-chiếu)

<a id="case-12"></a>

### 12 · Khách vắng mặt, khó quay lại hóa đơn vừa tạo

**Create invoice → Customer Signature → Back**

Tạo hóa đơn $95 rồi quay lại vì khách không ở công trình. Thử tăng số giờ công trên màn tạo còn mở.

Màn ký có Back và Done. Trình tạo vẫn cho tăng số lượng để thấy $190 nhưng nút tạo đã khóa, bản đã lưu vẫn là $95. Không có lối xem ngay bản vừa tạo tại đây.

**Đề xuất**

Cho Review invoice hoặc Sign later đưa về đúng hóa đơn đã lưu. Khi quay lại, không để bản nhập trông như còn sửa được nếu các thay đổi không thể lưu.

**Kiểm tra lại**

Giữ cùng một ID và tổng tiền. Tôn trọng yêu cầu chữ ký, quyền phát hành và hạn chế ngoại tuyến. Không tự gửi hoặc tạo thêm hóa đơn.

**Bằng chứng**

App điều hướng tới Signature với $95. Khi giữ màn tạo bên dưới và chỉnh số lượng, giao diện đổi thành $190 nhưng nút bị khóa, API giả chỉ nhận một yêu cầu.

[InvoiceScreen.tsx dòng 375](../../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L375) · [InvoiceScreen.tsx dòng 417](../../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L417) · [InvoiceScreen.tsx dòng 456](../../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L456) · [InvoiceScreen.tsx dòng 572](../../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L572) · [SignatureScreen.tsx dòng 117](../../../tradie-kite-app/src/screens/invoices/SignatureScreen.tsx#L117) · [SignatureScreen.tsx dòng 125](../../../tradie-kite-app/src/screens/invoices/SignatureScreen.tsx#L125)

[Mở so sánh](index.html#case-12) · [Về danh sách](#danh-sách-đối-chiếu)

<a id="case-13"></a>

### 13 · Hai công trình giống hệt nhau khi gắn chi phí

**Profile → Expenses → Add expense → Link job**

Khách Mia có hai Quick Job, một ở Milton, một ở Toowong. Mở Link job để gắn hóa đơn vật tư.

Quick Job dùng cùng tiêu đề Job for Mia. Hai lựa chọn đều ghi Mia ở dòng phụ vì có tên khách nên địa chỉ bị ẩn. Khi chọn xong chỉ còn tiêu đề.

**Đề xuất**

Thêm ngày và địa chỉ ngắn vào từng lựa chọn, giữ lại khi thu gọn. Nếu vẫn trùng, thêm giờ hoặc số nhà. Ưu tiên tìm nhanh trong dữ liệu sẵn có.

**Kiểm tra lại**

Thợ phân biệt hai công trình bằng mắt và bằng trình đọc màn hình, kiểm tra được nơi đã chọn trước Save expense. Giữ lựa chọn No job và tải thêm.

**Bằng chứng**

Hai việc thử ở Milton và Toowong đều có tiêu đề Job for Mia, dòng phụ Mia. Khi chọn, nhãn chỉ có Job · Job for Mia.

[QuickJobScreen.tsx dòng 61](../../../tradie-kite-app/src/screens/jobs/QuickJobScreen.tsx#L61) · [ExpenseDetails.tsx dòng 45](../../../tradie-kite-app/src/screens/expenses/ExpenseDetails.tsx#L45) · [ExpenseDetails.tsx dòng 87](../../../tradie-kite-app/src/screens/expenses/ExpenseDetails.tsx#L87)

[Mở so sánh](index.html#case-13) · [Về danh sách](#danh-sách-đối-chiếu)

<a id="case-14"></a>

### 14 · Khó biết thay đổi nào đang kẹt đồng bộ

**Offline & sync → Saved on this phone**

Tạo hai ghi chú cho hai việc. Giả lập một mục đã lỗi một lần và một mục đã chạm ngưỡng năm lần.

Cả hai hàng hiện Job notes và Not synced · Try again dù trạng thái thử lại khác nhau. Chạm hàng không có tác dụng. Có Sync now và nút bỏ cả nhóm với bước xác nhận.

**Đề xuất**

Cho biết việc nào, giờ, trạng thái đang chờ hoặc cần can thiệp. Cho xem việc liên quan và dùng Sync now hiện có. Đặt thao tác bỏ dữ liệu cách xa thao tác phục hồi.

**Kiểm tra lại**

Nhận ra ngay mục đã dừng thử tự động. Không lộ toàn văn ghi chú. Giữ phạm vi từng hồ sơ, thứ tự xử lý và khóa chống ghi lặp khi đồng bộ lại.

**Bằng chứng**

Hai ghi chú của hai việc khác nhau, một mục lỗi một lần và một mục lỗi năm lần. Cả hai cùng tiêu đề, cùng dòng phụ và không phản hồi khi chạm vào hàng.

[SyncHealthScreen.tsx dòng 34](../../../tradie-kite-app/src/screens/settings/SyncHealthScreen.tsx#L34) · [SyncHealthScreen.tsx dòng 56](../../../tradie-kite-app/src/screens/settings/SyncHealthScreen.tsx#L56) · [SyncHealthScreen.tsx dòng 105](../../../tradie-kite-app/src/screens/settings/SyncHealthScreen.tsx#L105) · [useOfflineQueue.ts dòng 12](../../../tradie-kite-app/src/hooks/useOfflineQueue.ts#L12) · [useOfflineQueue.ts dòng 175](../../../tradie-kite-app/src/hooks/useOfflineQueue.ts#L175) · [useOfflineQueue.ts dòng 249](../../../tradie-kite-app/src/hooks/useOfflineQueue.ts#L249) · [useOfflineQueue.ts dòng 275](../../../tradie-kite-app/src/hooks/useOfflineQueue.ts#L275) · [useAutoSync.ts dòng 47](../../../tradie-kite-app/src/hooks/useAutoSync.ts#L47)

[Mở so sánh](index.html#case-14) · [Về danh sách](#danh-sách-đối-chiếu)

<a id="case-15"></a>

### 15 · Thông báo đã nhận tiền không mở hóa đơn

**Today → Notifications → Payment received**

Chạm thông báo thanh toán có sẵn ID và số hóa đơn. Thử mở lại thông báo khi đã đọc.

App đánh dấu đã đọc rồi dừng. Khi đã đọc, hàng không còn hành động. Thợ phải chuyển sang Invoices rồi tự tìm chứng từ.

**Đề xuất**

Cho mở đúng hóa đơn từ cả thông báo đã đọc và chưa đọc. Kiểm tra quyền và hồ sơ trước khi mở. Khi không có ID hợp lệ, vẫn cho đọc thông báo.

**Kiểm tra lại**

Tìm đúng chứng từ đã thanh toán kể cả khi Invoices đang lọc Unpaid. Quyền đã thay đổi thì giải thích lý do thay vì mở nhầm hồ sơ.

**Bằng chứng**

Thử một thông báo có invoiceId. App gọi đánh dấu đã đọc nhưng không gọi điều hướng.

[NotificationsScreen.tsx dòng 49](../../../tradie-kite-app/src/screens/notifications/NotificationsScreen.tsx#L49) · [NotificationsScreen.tsx dòng 155](../../../tradie-kite-app/src/screens/notifications/NotificationsScreen.tsx#L155) · [NotificationsScreen.tsx dòng 295](../../../tradie-kite-app/src/screens/notifications/NotificationsScreen.tsx#L295) · [payment.service.ts dòng 492](../../../tradie-kite-api/src/services/payment.service.ts#L492)

[Mở so sánh](index.html#case-15) · [Về danh sách](#danh-sách-đối-chiếu)

<a id="case-16"></a>

### 16 · Review invoices có thể mở nhầm danh sách

**Today → All done for today → Review invoices**

Kết thúc ca cuối, chỉ còn một hóa đơn nháp. Mở Review invoices khi tab Invoices đang để Unpaid hoặc trước đó xem Paid.

Máy chủ tính cả nháp trong số hóa đơn cần xem. Nút chỉ chuyển tab, không chỉ định danh sách. Unpaid loại nháp, còn bộ lọc cũ có thể vẫn được giữ.

**Đề xuất**

Nếu chỉ có nháp, mở Drafts. Nếu chỉ còn cần thu, mở Unpaid. Khi có cả hai, hiển thị số lượng và lối chuyển rõ ràng. Dùng trạng thái từng hóa đơn để xác định số nháp.

**Kiểm tra lại**

Ca thử chỉ có một nháp phải dẫn đúng đến nháp đó. Phân biệt lối tắt với việc chuyển tab thủ công. Không xóa bộ lọc người dùng ở lối vào thông thường.

**Bằng chứng**

Thử ngày đã xong việc và một hóa đơn cần xem. Nút chỉ mở Invoices. Việc Unpaid loại bản nháp được kiểm tra ở mã lọc.

[DashboardScreen.tsx dòng 681](../../../tradie-kite-app/src/screens/dashboard/DashboardScreen.tsx#L681) · [DashboardScreen.tsx dòng 755](../../../tradie-kite-app/src/screens/dashboard/DashboardScreen.tsx#L755) · [InvoiceListScreen.tsx dòng 240](../../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L240) · [InvoiceListScreen.tsx dòng 277](../../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L277) · [InvoiceListScreen.tsx dòng 317](../../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L317) · [handler.ts dòng 41](../../../tradie-kite-api/src/routes/tradies/handler.ts#L41)

[Mở so sánh](index.html#case-16) · [Về danh sách](#danh-sách-đối-chiếu)
