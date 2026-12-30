# TradieKite mobile · Rà soát UI/UX

30/12/2026 · TRAD-128 · [Mở báo cáo trực quan với 53 ảnh](index.html) · [Số đo và phạm vi thử nghiệm](evidence.md)

**Sau khi sửa** · [Đối chiếu 9 mục và 42 ảnh kiểm thử của TRAD-130](verification.md) · [ADR-0143](../../decisions/2026-12-30-mobile-ux-audit-fixes.md). Phần dưới ghi lại hiện trạng trước khi sửa.

**Nên giữ hệ thống bốn tab và ưu tiên ba chỗ dễ gây hậu quả cho thợ.** Trước khi ghi tiền cần biết đang thu của ai. Khi mất mạng vẫn phải mở được nút tạo việc. Quay lại xem thông tin không nên làm mất phần đang nhập.

## Những điểm nên giữ

- **Đầu ngày** — Today làm tốt việc chỉ ra nên đi đâu tiếp theo. Thẻ xanh đậm dành cho một việc. Tên việc, giờ kết thúc dự kiến, địa chỉ và người liên hệ đọc được trong cùng khối. Nút Open job màu vàng nổi bật hơn ba biểu tượng hỗ trợ.
- **Tại công trình** — Jobs xếp giờ thành cột, có nhãn trạng thái kèm chấm và tự chuyển về một cột khi chữ lớn. Trên chi tiết, thao tác chính chuyển từ bắt đầu sang hoàn tất rồi lập hóa đơn. Nên giữ cách ưu tiên này.
- **Lúc thu tiền** — Danh sách đẩy khoản quá hạn lên trên. Màn chi tiết cho đối chiếu khách, dòng hàng, GST và tổng trước khi thu. Đây là mẫu tốt để duy trì danh tính khách ở bước thanh toán.
- **Lần dùng đầu và hồ sơ** — Đăng nhập cho chọn Mobile hoặc Email, giải thích mã sáu chữ số. Profile tách trạng thái sẵn sàng khỏi công cụ. New job đưa tiêu điểm tới trường lỗi đầu tiên. Các ví dụ như Sarah Wilson trông khá giống dữ liệu đã điền, nên thử thêm với người mới.

## Chín phát hiện theo mức ưu tiên

P1 có thể ghi nhầm, mất nội dung hoặc chặn thao tác chính. P2 khiến người dùng khó tìm đúng dữ liệu hay bước tiếp theo. P3 ảnh hưởng đến tính nhất quán với một nhóm người dùng.

| Mục | Tình huống | Bằng chứng |
| --- | --- | --- |
| P1 · 01 | [Ghi nhận tiền mặt mà không thấy tên khách và mã hóa đơn](index.html#case-1) | [Thu tiền](images/inv.webp) |
| P1 · 02 | [Thông báo Offline che nút tạo việc và nhận luôn cú chạm](index.html#case-2) | [Today khi mất mạng](images/today.webp) |
| P1 · 03 | [Quay lại làm mất nội dung chưa lưu](index.html#case-3) | [Biểu mẫu](images/lines.webp) |
| P2 · 04 | [View jobs mở danh sách trống dù có việc cần lập hóa đơn](index.html#case-4) | [Hóa đơn đầu tiên](images/doneinv.webp) |
| P2 · 05 | [Chạm Outstanding nhưng lại thấy hóa đơn đã thu](index.html#case-5) | [Lối tắt trên Today](images/home-return.webp) |
| P2 · 06 | [Yêu cầu đang chờ phản hồi nằm sau cả lịch tương lai](index.html#case-6) | [Yêu cầu từ khách](images/busylast.webp) |
| P2 · 07 | [Nút cố định ưu tiên phương thức không dùng được](index.html#case-7) | [Gói Free](images/iospay.webp) |
| P2 · 08 | [Không tìm lại được hóa đơn đã hủy trong Invoices](index.html#case-8) | [Tra cứu hóa đơn](images/voidinv.webp) |
| P3 · 09 | [Từ Jobs sang New job, nhãn chuyển lại tiếng Anh](index.html#case-9) | [Ngôn ngữ](images/ioszhjobs.webp) |

### 01 · P1 · Ghi nhận tiền mặt mà không thấy tên khách và mã hóa đơn

Trong Invoices, Alex Chen và Mia Carter cùng nợ A$286. Bấm Collect ở từng dòng cho hai ảnh giống hệt nhau. Tên khách và mã hóa đơn biến mất. Một lần chạm Record cash payment gửi ngay yêu cầu ghi nhận. Sau đó app báo Paid in cash.

Ở đường Invoice → Mark as paid → Cash, app đã có xác nhận kèm mã, số tiền và cảnh báo không thể hoàn tác. Người dùng đường tắt lại mất cơ hội đối chiếu cuối cùng.

**Đề xuất** — Giữ tên khách và mã cạnh tổng tiền trên màn thu. Dùng chung bước xác nhận tiền mặt ở cả hai đường, trước khi gửi hoặc đưa vào hàng đợi. Chỉ thêm bước này cho thao tác ghi nhận.

**Kiểm tra lại** — Dùng hai hóa đơn trùng số tiền. Mở từ mỗi dòng phải nhận ra đúng người. Cancel không tạo yêu cầu. Xác nhận hai lần liên tiếp chỉ ghi một lần. Thử thêm khi mất mạng.

[Hai khách, cùng A$286](images/inv.webp) · [Collect chỉ còn số tiền](images/pay.webp) · [Sau một lần bấm ghi tiền](images/cash.webp) · [Mark as paid có xác nhận](images/markdialog.webp)

[InvoiceListScreen.tsx L243](../../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L243) · [PaymentScreen.tsx L137](../../../tradie-kite-app/src/screens/invoices/PaymentScreen.tsx#L137) · [PaymentScreen.tsx L283](../../../tradie-kite-app/src/screens/invoices/PaymentScreen.tsx#L283) · [InvoiceDetailScreen.tsx L290](../../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx#L290)

### 02 · P1 · Thông báo Offline che nút tạo việc và nhận luôn cú chạm

Trên Android rộng 411 dp, chữ 100%, chuỗi ngày “Wednesday 30 December”, tắt Wi-Fi và dữ liệu di động rồi mở Today khi không tải được dữ liệu. Cụm trạng thái và biểu tượng tách hàng. Thông báo đầu trang phủ lời chào và phần lớn nút +.

Chạm đúng tâm nút Create job theo cây trợ năng lại mở Offline & sync. Cùng màn còn lặp You’re offline hai lần. Thợ vẫn có thể sang Jobs để tạo việc.

**Đề xuất** — Để cả cụm ngày và thao tác chiếm đủ chiều cao thực tế khi xuống dòng. Giữ nút + độc lập với cảnh báo. Gộp thông tin mất mạng, ưu tiên việc còn có thể làm và giữ đường thử lại.

**Kiểm tra lại** — Ở 320, 360, 384, 390 và 411 dp, thử ngày dài, chữ 100–200%, có và không có mục chờ. Tâm nút + phải mở Add a job. Cảnh báo chỉ nhận chạm trong vùng riêng.

[Cùng thiết bị khi online](images/today.webp) · [Nút + gần như biến mất](images/beforeTap.webp) · [Chạm tâm + mở đồng bộ](images/centerOffline.webp)

[DashboardScreen.tsx L398](../../../tradie-kite-app/src/screens/dashboard/DashboardScreen.tsx#L398) · [DashboardScreen.tsx L439](../../../tradie-kite-app/src/screens/dashboard/DashboardScreen.tsx#L439) · [DashboardScreen.tsx L847](../../../tradie-kite-app/src/screens/dashboard/DashboardScreen.tsx#L847) · [LargeTitle.tsx L44](../../../packages/ui-native/src/components/ds/LargeTitle.tsx#L44)

### 03 · P1 · Quay lại làm mất nội dung chưa lưu

Ở New job, nhập khách và điện thoại rồi bấm mũi tên quay lại. Mở lại chỉ còn ví dụ mẫu. Với việc Shower fittings đã hoàn tất, thêm Labour 1hr rồi dùng Back của Android. Khi mở Generate invoice lần nữa, tổng A$104.50 trở về A$0.

Người dùng có thể chỉ muốn xem lại địa chỉ hay ghi chú. Màn soạn hóa đơn thủ công cũng không nhắc lại tên việc hoặc khách trong tình huống đã thử. Chưa có hóa đơn nào được tạo ở bước này.

**Đề xuất** — Nhắc lại tên việc và khách trên màn soạn. Khi biểu mẫu có thay đổi chưa lưu, cho chọn tiếp tục nhập hoặc bỏ thay đổi. Không hỏi khi chưa sửa gì hoặc đã lưu thành công.

**Kiểm tra lại** — Thử nút trên màn hình, Back hệ thống và vuốt quay lại trên iOS. Ở lại phải giữ nguyên số lượng, đơn giá và trường đã nhập. Chỉ xóa khi người dùng chọn bỏ.

[Một dòng, tổng A$104.50](images/lines.webp) · [Back về việc đã xong](images/afterlines.webp) · [Mở lại còn 0 dòng](images/backtolines.webp) · [New job trước khi thoát](images/newkeyboard.webp) · [Mở lại chỉ còn chữ gợi ý](images/reopened.webp)

[NewJobScreen.tsx L43](../../../tradie-kite-app/src/screens/jobs/NewJobScreen.tsx#L43) · [NewJobScreen.tsx L195](../../../tradie-kite-app/src/screens/jobs/NewJobScreen.tsx#L195) · [InvoiceScreen.tsx L164](../../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L164) · [InvoiceScreen.tsx L452](../../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L452)

### 04 · P2 · View jobs mở danh sách trống dù có việc cần lập hóa đơn

Dùng hồ sơ có một việc đã hoàn tất, chưa có hóa đơn. Invoices hiện “Everything you have sent has been paid”. View jobs lại mở Upcoming với “No jobs found”. Phải tự chuyển sang Done, chọn việc rồi bấm Generate invoice.

Từ tab Invoices mất bốn lần chạm để đến biểu mẫu, trong đó một bước trông như đã hết việc. Hàng AI Invoice dành riêng cho Debug không giải quyết đường đi này ở bản phát hành.

**Đề xuất** — Phân biệt chưa lập hóa đơn với đã thu hết. Dùng nhãn hướng đến việc đã hoàn tất và mở thẳng danh sách Done khi muốn lập hóa đơn. Giữ kiểm tra điều kiện trên từng việc.

**Kiểm tra lại** — Thử hồ sơ chưa có việc, có việc đã hoàn tất, có bản nháp và đã thu hết. Với một việc đủ điều kiện, bước đầu phải thấy việc đó mà không phải xóa bộ lọc.

[Chưa từng lập hóa đơn](images/doneinv.webp) · [View jobs mở Upcoming](images/donejobs.webp) · [Việc đang ở Done](images/donesel.webp) · [Generate invoice ở chi tiết](images/donedetail.webp)

[InvoiceListScreen.tsx L478](../../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L478) · [InvoiceListScreen.tsx L492](../../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L492) · [JobListScreen.tsx L123](../../../tradie-kite-app/src/screens/jobs/JobListScreen.tsx#L123) · [JobDetailScreen.tsx L381](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L381)

### 05 · P2 · Chạm Outstanding nhưng lại thấy hóa đơn đã thu

Chọn Paid trong Invoices, về Today rồi bấm Outstanding A$572. Danh sách vẫn là Paid với một hóa đơn A$286. Tương tự, khi Jobs đang ở Done, nút Jobs today mở lại việc hôm qua.

Tổng đầu màn hình vẫn đúng cho toàn bộ hóa đơn. Chính các dòng bên dưới không trả lời câu hỏi mà người dùng vừa chọn. Việc giữ bộ lọc khi đổi tab thủ công vẫn hữu ích.

**Đề xuất** — Khi người dùng đi từ một con số cụ thể, mở đúng tập dữ liệu của con số đó và đưa danh sách về đầu. Khi tự đổi tab, có thể giữ lựa chọn cũ.

**Kiểm tra lại** — Chọn trước Paid, Done, khoảng ngày hoặc từ khóa. Mở lại từ Today và đối chiếu kết quả với số đã chạm. Chuyển tab theo cách thông thường vẫn giữ được trạng thái.

[Outstanding A$572](images/home-return.webp) · [Đích vẫn là Paid](images/outstanding.webp) · [Jobs today vẫn ở Done](images/jobstoday.webp)

[DashboardScreen.tsx L704](../../../tradie-kite-app/src/screens/dashboard/DashboardScreen.tsx#L704) · [DashboardScreen.tsx L731](../../../tradie-kite-app/src/screens/dashboard/DashboardScreen.tsx#L731) · [InvoiceListScreen.tsx L229](../../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L229) · [JobListScreen.tsx L123](../../../tradie-kite-app/src/screens/jobs/JobListScreen.tsx#L123)

### 06 · P2 · Yêu cầu đang chờ phản hồi nằm sau cả lịch tương lai

Với 10 cuộc hẹn bổ sung trong những ngày tới, yêu cầu Leaking tap chưa có giờ nằm cuối Upcoming, dưới No date với nhãn Draft. Chỉ khi mở chi tiết mới thấy Customer request và hai nút Accept, Decline.

Từ danh sách, thợ dễ hiểu đây là bản nháp của mình. Rủi ro rõ nhất khi xem lịch thủ công. Thông báo đẩy là đường vào khác, chưa thử trong lượt này.

**Đề xuất** — Tách nhóm cần phản hồi trước các lịch tương lai. Ghi rõ Customer request trên dòng có nguồn đặt việc và đang chờ quyết định. Giữ mốc giờ của việc đang làm và luồng xác nhận hiện tại.

**Kiểm tra lại** — Trộn yêu cầu mới, bản nháp cá nhân và việc đã nhận chưa chốt giờ. Người dùng cần phân biệt được ba trường hợp ngay trên Jobs.

[Sau lịch 10 tháng 1 mới đến Draft](images/busylast.webp) · [Mở ra mới thấy Accept và Decline](images/enquiry.webp)

[JobListScreen.tsx L58](../../../tradie-kite-app/src/screens/jobs/JobListScreen.tsx#L58) · [JobListScreen.tsx L149](../../../tradie-kite-app/src/screens/jobs/JobListScreen.tsx#L149) · [ScheduleCard.tsx L60](../../../tradie-kite-app/src/components/jobs/ScheduleCard.tsx#L60) · [JobDetailScreen.tsx L460](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L460)

### 07 · P2 · Nút cố định ưu tiên phương thức không dùng được

Trên cả hai hệ điều hành, Free hiện Tap to Pay unavailable ở đầu khối lựa chọn và ghim Start Tap to Pay bị vô hiệu hóa ở đáy. Link/QR và tiền mặt chỉ là hai nút phụ. Trên Android 320 dp, chữ 200%, phải cuộn để đọc trọn lựa chọn tiền mặt.

Khu vực thuận tay nhất không giúp người dùng hoàn tất việc thu. Khi thử với quyền Solo, nút này hiển thị ở trạng thái có thể bấm. Chưa thử đầu đọc thẻ.

**Đề xuất** — Ở trạng thái sẵn sàng, ưu tiên link/QR nếu có thể sử dụng. Để lời giải thích ngắn cạnh phương thức thẻ. Khi mất mạng, giữ lối ghi nhận tiền mặt có xác nhận. Giữ nguyên khóa khi giao dịch đang chờ kiểm tra.

**Kiểm tra lại** — Kiểm tra Free, Solo, thiết bị không hỗ trợ, mất mạng và giao dịch bị gián đoạn. Với mỗi trạng thái, hành động nổi bật phải dẫn tới một bước hợp lệ.

[Free trên iPhone](images/iospay.webp) · [Solo trên cùng iPhone](images/iossolo.webp) · [Free với chữ 200%](images/xxinv.webp) · [Cuộn mới thấy đầy đủ](images/xxinv2.webp)

[PaymentScreen.tsx L221](../../../tradie-kite-app/src/screens/invoices/PaymentScreen.tsx#L221) · [PaymentScreen.tsx L269](../../../tradie-kite-app/src/screens/invoices/PaymentScreen.tsx#L269) · [PaymentScreen.tsx L324](../../../tradie-kite-app/src/screens/invoices/PaymentScreen.tsx#L324) · [entitlement.service.ts L24](../../../tradie-kite-api/src/services/entitlement.service.ts#L24)

### 08 · P2 · Không tìm lại được hóa đơn đã hủy trong Invoices

Phản hồi thử có duy nhất INV-0042 ở trạng thái VOID. Danh sách thông báo mọi hóa đơn đã gửi đều được trả. Tìm 0042 không có kết quả. Bộ lọc chỉ có Unpaid, Paid và Drafts.

Mã đọc danh sách nhận VOID nhưng cả ba nhóm đều bỏ qua. Đây là vấn đề tra cứu tại tab Invoices. Không có bằng chứng bản ghi bị xóa.

**Đề xuất** — Cho phép tìm cả hóa đơn đã hủy và ghi rõ Voided. Tách nội dung khi không còn khoản phải thu khỏi khẳng định đã thu tiền. Loại hóa đơn hủy khỏi các tổng và thao tác thu.

**Kiểm tra lại** — Thử cùng mã ở trạng thái đã hủy, bản nháp và đã thanh toán trên các bộ dữ liệu tách biệt. Với VOID, mở được chứng từ và không thể bấm Collect.

[Chỉ có một hóa đơn đã hủy](images/voidinv.webp) · [Không tìm thấy 0042](images/voidquery2.webp) · [Không có lựa chọn Voided](images/voidchoices.webp)

[InvoiceListScreen.tsx L52](../../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L52) · [InvoiceListScreen.tsx L266](../../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L266) · [invoiceListRead.ts L25](../../../tradie-kite-app/src/services/invoiceListRead.ts#L25) · [index.ts L116](../../../tradie-kite-api/src/routes/invoices/index.ts#L116)

### 09 · P3 · Từ Jobs sang New job, nhãn chuyển lại tiếng Anh

Khởi tạo cùng lựa chọn tiếng Trung giản thể trên iPhone. Jobs, bộ lọc và thanh tab dùng tiếng Trung. New job hiện Client, Phone, Schedule và Save job bằng tiếng Anh.

Đây là phần dịch còn thiếu ở màn con. ADR-0115 đã giới hạn phạm vi đợt trước ở các tab chính và Settings. Tên việc, tên khách và địa chỉ do người dùng nhập được giữ nguyên là hợp lý.

**Đề xuất** — Ưu tiên dịch nhãn, hướng dẫn, lỗi và nút lưu của luồng tạo việc. Nếu hỗ trợ còn giới hạn, nêu rõ phạm vi ở màn chọn ngôn ngữ.

**Kiểm tra lại** — Với en-AU và zh-Hans, thử từ danh sách đến biểu mẫu, báo lỗi và lưu. Đối chiếu cả nhãn đọc màn hình, không dịch dữ liệu khách.

[Jobs với zh-Hans](images/ioszhjobs.webp) · [New job với cùng lựa chọn](images/ioszhnew.webp)

[JobListScreen.tsx L110](../../../tradie-kite-app/src/screens/jobs/JobListScreen.tsx#L110) · [NewJobScreen.tsx L80](../../../tradie-kite-app/src/screens/jobs/NewJobScreen.tsx#L80) · [NewJobScreen.tsx L201](../../../tradie-kite-app/src/screens/jobs/NewJobScreen.tsx#L201)

## Thứ tự xử lý

1. **Trước tiên** — Thống nhất xác nhận tiền mặt, tách các vùng chạm khi mất mạng và bảo vệ biểu mẫu khi quay lại. Thử riêng thao tác hủy, nhấn lặp và đổi trạng thái mạng.
2. **Tiếp theo** — Sửa đích của các lối tắt, cách trình bày yêu cầu khách và khả năng tìm lại hóa đơn. Kiểm tra cả tài khoản mới lẫn người đang dùng bộ lọc.
3. **Khi hoàn thiện trải nghiệm** — Ưu tiên phương thức thu thực sự dùng được theo gói và hoàn thiện ngôn ngữ màn con. Giữ nguyên quy tắc thanh toán, phân quyền và đồng bộ.

Đánh giá ngày 30/12/2026 trên mã trong thư mục làm việc tại 4002086, gồm thay đổi PaymentScreen chưa commit. Dùng binary Debug có sẵn, Metro đóng gói JavaScript hiện tại với dev=false. Dùng màn hình và điều hướng của app, phiên giả lập, dữ liệu mẫu cùng phản hồi API cục bộ. Một số màn iOS được mở trực tiếp theo tên màn. Các thao tác tái hiện và số đo vùng chạm trong báo cáo thuộc Android trừ khi ghi rõ nền tảng khác.

Chưa thử trên máy vật lý, với thợ thực tế, VoiceOver hoặc TalkBack trong lượt này. Chưa xác minh OTP, push, định vị, camera, ký tên, thu tiền thật hay đồng bộ đầu cuối. Ảnh minh họa gồm nhiều bộ dữ liệu độc lập. Mức ưu tiên phản ánh hậu quả quan sát được và khả năng khôi phục, chưa có số liệu tần suất.

Phạm vi công việc chỉ gồm phân tích và bằng chứng. Chưa thay đổi mã ứng dụng hay phê duyệt thay đổi luồng.
