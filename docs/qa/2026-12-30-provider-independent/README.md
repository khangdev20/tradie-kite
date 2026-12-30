# TradieKite · Hoàn thiện API và app khi chưa có dịch vụ ngoài

30/12/2026 · Australia/Brisbane · TRAD-165 · Free và Solo · [Báo cáo tương tác](index.html) · [Dữ liệu thử](evidence.json) · [Đối chiếu tuyến API](routes.csv)

> **Sau đợt rà soát** — TRAD-168 đã sửa F01–F03. TRAD-181 đã sửa F04–F05 theo [ADR-0157](../../decisions/2026-12-30-mobile-invoice-balance-and-create-retries.md). TRAD-194 đã sửa [F06–F07](../2026-12-30-cash-and-invoice-dates/index.html) theo [ADR-0162](../../decisions/2026-12-30-cash-receipt-and-invoice-due-dates.md). TRAD-185 đã sửa [F09–F10](../2026-12-30-job-edit-conflicts/index.html) theo [ADR-0159](../../decisions/2026-12-30-job-reschedule-and-notes-conflicts.md). TRAD-199 đã sửa [F08 và F11](../2026-12-30-paging-and-notifications/index.html) trong Core và app. TRAD-201 đã sửa [F12 và F13](../2026-12-30-earnings-and-recent-invoices/index.html) về kỳ doanh thu và hoạt động hóa đơn gần đây. Cả sáu đợt đã qua kiểm thử với dữ liệu tách biệt. Báo cáo và dữ liệu bên dưới ghi nhận thời điểm trước khi sửa. Xem [thứ tự xử lý tiếp và các ca cần thử trên thiết bị](../../decisions/PRIORITIES.md).

## Kết luận

Có thể tiếp tục hoàn thiện Free và Solo ngay với tài khoản thử đã kích hoạt, PostgreSQL và Redis cục bộ. Việc đầu tiên là giữ đúng khách, đúng công việc và đúng khoản thu. Ba lỗi P0 dưới đây đều tái hiện được khi không gọi dịch vụ ngoài.

> **Một job đã hủy vẫn có thể phát sinh khoản thu A$110.** Khi đồng bộ, bước hoàn tất bị từ chối nhưng hóa đơn và khoản thu vẫn được ghi. Máy người thợ chỉ còn thấy lỗi hoàn tất. Ca thử dùng một tài khoản tổng hợp và mô phỏng hai máy thay đổi cùng một job.

Phạm vi gồm Core API và app React Native. “Làm được ngay” nghĩa là có thể phát triển và kiểm thử logic khi dịch vụ ngoài tắt hoặc được mô phỏng tại biên. Một số thao tác vẫn cần kết nối tới Core. Việc chạy toàn bộ API với cấu hình tối thiểu là mục tiêu riêng ở D1.

Đợt này chỉ kiểm tra và lập báo cáo. Chưa chỉnh mã sản phẩm hoặc thay đổi trạng thái ADR. Các hướng xử lý bên dưới cần được đánh giá theo quy trình dự án trước khi thay đổi hợp đồng, kiến trúc hay luồng tương tác.

## Nên làm theo thứ tự nào

| Đợt | Phát hiện | Kết quả cần đạt |
| --- | --- | --- |
| 1 · Giữ đúng khách và khoản thu | F01–F03 | Chặn nhầm job, nhầm khách và khóa mất chữ ký. Giữ đối soát tiền mặt, tách hồ sơ và các thao tác độc lập. Nếu phát hiện dữ liệu đã trả một phần, đưa F04 vào cùng đợt. |
| 2 · Khớp sổ và kỳ báo cáo | F04–F08 | Thống nhất số còn nợ, gửi lại an toàn, thời điểm thu, hạn trả và tổng toàn bộ danh sách. Chốt quy tắc ngày trước khi đổi hợp đồng API. |
| 3 · Giữ bản sửa và tìm lại hoạt động | F09–F13 | Đối chiếu hai thiết bị, hiển thị thông báo cũ, thống nhất thời gian và lịch sử gần đây. Chạy lại các ca tổng và quyền trước khi nghiệm thu. |

Có thể tách riêng hai việc kỹ thuật. D1 cần thiết khi muốn chạy API mà chưa có cấu hình tích hợp. D2 giúp tránh cho người dùng phải chờ bản đồ hoặc PDF khi lưu. Các lỗi nghiệp vụ đã tái hiện có thể xử lý độc lập với D1.

## Phần đã chạy được với dữ liệu thử

**Free · mất phản hồi** — Tạo job, bắt đầu, ghi chú, hoàn tất, lập hóa đơn rồi ghi tiền mặt. Bỏ phản hồi đầu sau khi máy chủ đã xử lý, khôi phục hàng đợi và gửi lại cả sáu mục. Còn đúng một job, một hóa đơn PAID, một dòng thu, một lượt hạn mức và không còn mục chờ. (`appCore.droppedReply`)

**Free · chuyển khoản thủ công** — Hủy hóa đơn chưa thu, lập lại cho cùng job và xác nhận chuyển khoản hai lần. Hai lần trả 200, sổ có đúng một dòng A$110. Thử hủy sau khi thu trả 409. (`freeManual`)

**Solo · từ báo giá đến báo cáo** — Khách chấp nhận liên kết thử qua Core. Job được xếp lịch, bắt đầu tại chỗ và hoàn tất dù không có tọa độ. Ghi mô tả, lập và phát hành hóa đơn, thu A$110, liên kết riêng hiện PAID. Chi phí A$11. Dữ liệu thử cho GST đầu ra A$10, đầu vào A$1 và chênh lệch A$9. (`manual`)

**Quyền và tệp** — Free không ghi được chi phí và không xem được báo cáo thuế trong ca thử. Khi giả lập kho tệp lỗi, xuất PDF hóa đơn và PDF báo cáo cùng trả 503. Chức năng ghi dữ liệu thủ công vẫn hoạt động. (`manual`)

**Ký rồi thu khi kho tệp sẵn sàng** — Đối chứng trên dịch vụ lưu trữ giả lập thành công. Ba bước đồng bộ xong, có chữ ký, hóa đơn PAID và đúng một dòng thu. (`appCore.normal`)

## Phạm vi theo tính năng

| Tính năng | Khả năng | Phần có thể kiểm tra hoặc hoàn thiện | Điều kiện còn lại |
| --- | --- | --- | --- |
| Phiên và hồ sơ | Một phần | Better Auth đăng ký email và cấp phiên cục bộ. Có thể kiểm thử đăng nhập, đổi hồ sơ và quyền bằng tài khoản thử. | OTP qua SMS, đăng nhập Google/Apple và gửi email khôi phục cần kênh thật. |
| Kích hoạt tài khoản mới | Cần dịch vụ | Có thể kiểm tra logic điều kiện, thông báo còn thiếu và trạng thái duyệt. | Điện thoại, tra cứu ABN, tài liệu bắt buộc và duyệt hồ sơ cần xác minh riêng. Bản development mô phỏng tra ABN. |
| Customers và Quick Job | Có thể làm ngay | Tạo, tìm, sửa khách, xem công nợ và chọn khách cho job. Xử lý F03, F05 và F08. | Nhập địa chỉ thủ công được. Tạo và sửa hồ sơ khách riêng vẫn cần liên lạc với Core. |
| Today, Jobs và Calendar | Có thể làm ngay | Tạo, đặt lịch, bắt đầu tại công trình, ghi chú, hoàn tất và xem lịch. Tập trung F01, F09 và F10. | Tọa độ, ETA, tuyến đường, SMS và theo dõi trực tiếp phụ thuộc dịch vụ riêng. Kiểm tra thao tác thực trên máy sau. |
| Quotes và quyết định của khách | Có thể làm ngay | Tạo, sửa, cấp liên kết riêng, nhận quyết định và chuyển sang job. Đã chạy nhánh chấp nhận qua API. | Khách thực cần truy cập trang web của TradieKite. Việc chia sẻ qua hệ điều hành và giao tin cần kiểm tra riêng. |
| Bằng chứng hoàn thành | Core đã có | Mô tả bằng chữ có thể gửi, đọc lại và thử lại. Hợp đồng API đã duyệt. App chưa có luồng nhập riêng. | Tệp ảnh hoặc chữ ký lưu từ xa phụ thuộc kho tệp. Mô tả của thợ tách khỏi xác nhận của khách. |
| Invoices và biên nhận | Có thể làm ngay | Lập, phát hành, hủy khi hợp lệ, tạo lại, xem công nợ, liên kết hóa đơn và biên nhận. Xử lý F04, F07 và F08. | Phát hành không tự gửi tin. Đã thấy PDF trả 503 khi kho tệp lỗi. Thanh toán trực tuyến cần Stripe. |
| Tiền mặt và chuyển khoản | Có thể làm ngay | Ghi nhận thủ công tiền thực nhận. Đã thử thu tiền mặt và xác nhận chuyển khoản lặp trên Free. F01, F02, F04, F06. | Xác nhận thủ công không tra ngân hàng. Chuyển khoản cần Core khi ghi từ app. Thẻ, Tap to Pay, Checkout và payout cần Stripe. |
| Offline & sync | Một phần | Có hàng đợi cho job, trạng thái, ghi chú, hóa đơn, chữ ký, tiền mặt, chi phí và ảnh. Luồng gửi lại khi mất phản hồi đã qua. | Tác vụ kẹt cần chỉ rõ nguyên nhân và cách xử lý. Đồng bộ cần kết nối lại Core. Cần kiểm tra lưu trữ native và đổi hồ sơ. |
| Expenses | Có thể làm ngay | Solo có thể nhập tay và gắn chi phí vào job. Free thử ghi trả 403 và canWrite=false. Kiểm tra F08. | Quét biên lai, tải ảnh lên hoặc mở tệp riêng cần OCR hoặc kho tệp tùy thao tác. |
| Earnings và Tax report | Có thể làm ngay | Tổng thu, chi và GST của chủ tài khoản Solo tính trong Core. Free thử mở báo cáo trả 403. Đối chiếu F04, F06, F12 và F13. | Xuất PDF cần lưu tệp. Đối soát với Xero và chuyển tiền ra ngân hàng tách riêng. |
| Hộp thư và đánh giá | Một phần | Đọc và đánh dấu thông báo trong Core, kiểm tra F11. Có thể kiểm tra đọc và trả lời đánh giá với dữ liệu thử. | Nhận push trên thiết bị cần FCM và quyền hệ điều hành. Khách mở liên kết đánh giá cần web. |
| Cài đặt và quyền theo gói | Một phần | Kiểm tra hiển thị, màu, dữ liệu theo hồ sơ, hạn mức, quyền Free và Solo từ dữ liệu thử. | Mua gói, quản lý thanh toán và thay đổi do webhook cần kiểm thử Stripe riêng. |
| Kết nối và tự động hóa | Cần dịch vụ | Có thể kiểm tra trạng thái tắt, lỗi mạng, thao tác thủ công thay thế và thử lại có kiểm soát. | Chưa xác minh Xero, OpenAI, OCR, Maps, tracking, SMS, push, email, R2 và Stripe với nhà cung cấp thật. |

## 13 phát hiện cần xử lý

P0 cần xử lý trước khi tin cậy luồng thu tại công trình. P1 có thể làm sai số liệu, mất bản sửa hoặc che mất việc cần làm. P2 ảnh hưởng ca biên và lịch sử. S, M, L là ước lượng tương đối về phạm vi thay đổi, từ một màn hoặc truy vấn tới nhiều thao tác cần phối hợp. Mức ưu tiên dựa trên hậu quả và khả năng tái hiện, chưa có tần suất từ production.

| Mã | Ưu tiên | Khu vực | Phát hiện | Độ lớn |
| --- | --- | --- | --- | --- |
| F01 | P0 | Đồng bộ | Job đã hủy vẫn có thể phát sinh hóa đơn đã thu tiền | L |
| F02 | P0 | Đồng bộ | Thu tiền khóa hóa đơn trước khi lưu xong chữ ký | L |
| F03 | P0 | Khách hàng | Quick Job có thể gắn nhầm khách và đổi địa chỉ hồ sơ | M |
| F04 | P1 | Công nợ | Hóa đơn đã thu một phần vẫn đề nghị thu đủ tổng gốc | M |
| F05 | P1 | Lưu dữ liệu | Thử lại sau khi mất phản hồi có thể tạo trùng job hoặc khách | M |
| F06 | P1 | Báo cáo | Tiền mặt nhận trước nửa đêm có thể sang kỳ sau | L |
| F07 | P1 | Công nợ | Hóa đơn đã quá hạn vẫn nằm trong nhóm chờ thanh toán | M |
| F08 | P1 | Danh sách | Phân trang làm rơi bản ghi tạo trong cùng mili giây | M |
| F09 | P1 | Lịch | Hai người cùng dời lịch đều nhận báo lưu thành công | M |
| F10 | P1 | Ghi chú | Ghi chú cũ khi mất sóng ghi đè nội dung vừa lưu | M |
| F11 | P1 | Thông báo | Today báo còn thông báo nhưng hộp thư không hiển thị | S |
| F12 | P2 | Báo cáo | Today và Invoices dùng mốc ngày, tuần khác Earnings | S |
| F13 | P2 | Lịch sử | Earnings có doanh thu nhưng mục Recent có thể trống | M |

### F01 · P0 · L · Job đã hủy vẫn có thể phát sinh hóa đơn đã thu tiền

Job Detail không hiện hóa đơn, trong khi sổ thu đã ghi A$110. Sau khi mở lại hàng đợi, thợ chỉ thấy lỗi đổi trạng thái.

**Tái hiện** — Mô phỏng máy A đang xem job IN_PROGRESS rồi mất sóng. Máy B hủy việc. A hoàn tất, lập hóa đơn và ghi nhận tiền mặt. Khi kết nối lại, API trả INVALID_JOB_TRANSITION ở bước đầu. Hai bước sau đều thành công. Kết quả là CANCELLED, PAID và một dòng thu 11.000 cent.

**Nguyên nhân và giới hạn** — Core xử lý tiếp từng mục dù bước trước thất bại. Khi lập hóa đơn, Core kiểm tra khách của job nhưng chưa chặn trạng thái đã hủy. App xóa từng mục được xác nhận riêng. Job Detail chỉ trả hóa đơn cho một số trạng thái.

**Hướng xử lý** — Kiểm tra trạng thái job trong giao dịch và từ chối lập hóa đơn mới nếu job đã hủy. Theo dõi quan hệ giữa các bước của cùng job và hóa đơn qua nhiều lần gửi. Giữ thông tin tiền đã nhận để đối soát, đồng thời tiếp tục đồng bộ job độc lập.

**Nghiệm thu** — Lặp lại ca trên trong một lô, nhiều lô và sau khi khôi phục hàng đợi. Không có hóa đơn hay dòng thu mới từ job đã hủy. Khoản thợ đã khai vẫn xem được và không thể thu hoặc nhắc lại. Job khác vẫn lưu. Gửi lại ca hợp lệ chỉ ghi thu một lần.

**Dữ liệu** — `cancel`, `appCore.cancellation`, `appCore.droppedReply` trong [evidence.json](evidence.json).

**Vị trí** — [App · hooks/useOfflineQueue.ts:206](../../../tradie-kite-app/src/hooks/useOfflineQueue.ts#L206) · [App · hooks/useOfflineQueue.ts:264](../../../tradie-kite-app/src/hooks/useOfflineQueue.ts#L264) · [App · screens/jobs/JobDetailScreen.tsx:306](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L306) · [App · screens/invoices/InvoiceScreen.tsx:389](../../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L389) · [API · routes/sync/index.ts:77](../../../tradie-kite-api/src/routes/sync/index.ts#L77) · [API · routes/sync/index.ts:146](../../../tradie-kite-api/src/routes/sync/index.ts#L146) · [API · services/invoice-write.service.ts:40](../../../tradie-kite-api/src/services/invoice-write.service.ts#L40) · [API · routes/jobs/index.ts:104](../../../tradie-kite-api/src/routes/jobs/index.ts#L104) · [API · services/invoice-lifecycle.service.ts:27](../../../tradie-kite-api/src/services/invoice-lifecycle.service.ts#L27)

### F02 · P0 · L · Thu tiền khóa hóa đơn trước khi lưu xong chữ ký

Khách đã ký trên máy. Nếu lần tải lên đầu tiên thất bại, hóa đơn có thể chuyển sang PAID mà thiếu chữ ký. Thử lại vẫn bị khóa.

**Tái hiện** — Tạo hóa đơn ngoại tuyến, ký rồi thu tiền mặt. Mô phỏng lưu tệp trả 503 một lần. SAVE_SIGNATURE báo STORAGE_UNAVAILABLE, RECORD_CASH_PAYMENT thành công. Khôi phục lưu trữ và hàng đợi, lần sau báo INVOICE_LOCKED trước khi tải tệp. Lỗi xảy ra cả trong một yêu cầu và khi app chia ba yêu cầu.

**Nguyên nhân và giới hạn** — App gửi bước lưu chữ ký và bước thu riêng. API tiếp tục thu sau khi bước lưu lỗi, rồi khóa hóa đơn. Trường signedAt vẫn trống. Hàng đợi giữ chữ ký nhưng chưa có cách hoàn tất.

**Hướng xử lý** — Khi có chữ ký chờ lưu, xử lý chữ ký trước khi khóa hóa đơn hoặc ghép cùng lệnh đồng bộ đã hỗ trợ signatureData. Giữ xác nhận tiền mặt ở trạng thái chờ và có cách đối soát hóa đơn đã khóa. Giữ luồng thu hợp lệ khi khách không ký.

**Nghiệm thu** — Cho kho tệp lỗi một lần rồi phục hồi. Sau khi khởi động lại và thử lại, có đúng một chữ ký, một khoản thu, không còn mục kẹt. Kiểm tra cả khi chia lô, không ký, đổi hồ sơ và gửi lặp.

**Dữ liệu** — `signature`, `appCore.signature`, `appCore.threeBatches`, `appCore.normal` trong [evidence.json](evidence.json).

**Vị trí** — [App · screens/invoices/SignatureScreen.tsx:92](../../../tradie-kite-app/src/screens/invoices/SignatureScreen.tsx#L92) · [App · screens/invoices/cashPayment.ts:133](../../../tradie-kite-app/src/screens/invoices/cashPayment.ts#L133) · [App · hooks/useOfflineQueue.ts:228](../../../tradie-kite-app/src/hooks/useOfflineQueue.ts#L228) · [API · routes/sync/index.ts:171](../../../tradie-kite-api/src/routes/sync/index.ts#L171) · [API · services/invoice-write.service.ts:170](../../../tradie-kite-api/src/services/invoice-write.service.ts#L170) · [API · services/payment.service.ts:371](../../../tradie-kite-api/src/services/payment.service.ts#L371)

### F03 · P0 · M · Quick Job có thể gắn nhầm khách và đổi địa chỉ hồ sơ

Hai người cùng dùng một số điện thoại. Người thợ nhập tên mới nhưng việc được gắn cho người cũ. Địa chỉ công trình còn có thể đi vào hồ sơ khách.

**Tái hiện** — Tạo khách A có điện thoại và để trống địa chỉ. Nhập tên B, cùng số và địa chỉ thi công khác qua cấu trúc dữ liệu Quick Job. API trả ID và tên A. Địa chỉ trống của A trở thành địa chỉ thi công.

**Nguyên nhân và giới hạn** — Quick Job gửi thẳng tên, số và địa chỉ. Core bỏ khoảng trắng rồi lấy khách đầu tiên trùng số. Nếu hồ sơ thiếu địa chỉ, Core tự điền từ job. Màn New Job có bước kiểm tra riêng nên cần đối chiếu cả hai lối vào.

**Hướng xử lý** — Khi có nhiều cách hiểu, yêu cầu chọn khách đã lưu hoặc tạo người riêng. Chuẩn hóa số Úc để gợi ý. Chỉ cập nhật địa chỉ khách từ thao tác sửa hồ sơ có chủ ý. Dùng cùng quy tắc cho CREATE_JOB khi đồng bộ.

**Nghiệm thu** — Thử số dùng chung, 04…, +61…, số có dấu cách, trường địa chỉ rỗng và khác địa chỉ thi công. Cả online và offline đều giữ đúng khách, đúng địa chỉ. Không thay đổi hồ sơ khi chưa xác nhận. Kiểm tra tên trên hóa đơn tiếp theo.

**Dữ liệu** — `phoneReuse` trong [evidence.json](evidence.json).

**Vị trí** — [App · screens/dashboard/DashboardScreen.tsx:490](../../../tradie-kite-app/src/screens/dashboard/DashboardScreen.tsx#L490) · [App · screens/jobs/QuickJobScreen.tsx:61](../../../tradie-kite-app/src/screens/jobs/QuickJobScreen.tsx#L61) · [App · screens/jobs/QuickJobScreen.tsx:86](../../../tradie-kite-app/src/screens/jobs/QuickJobScreen.tsx#L86) · [App · screens/jobs/NewJobScreen.tsx:193](../../../tradie-kite-app/src/screens/jobs/NewJobScreen.tsx#L193) · [App · components/jobs/JobCustomerPicker.tsx:36](../../../tradie-kite-app/src/components/jobs/JobCustomerPicker.tsx#L36) · [API · services/job.service.ts:72](../../../tradie-kite-api/src/services/job.service.ts#L72) · [API · services/job.service.ts:163](../../../tradie-kite-api/src/services/job.service.ts#L163)

### F04 · P1 · M · Hóa đơn đã thu một phần vẫn đề nghị thu đủ tổng gốc

Với dữ liệu cũ có khoản thu một phần, xác nhận trên app có thể cao hơn số còn nợ. Ưu tiên ngang P0 nếu có loại dữ liệu này khi phát hành.

**Tái hiện** — Dựng hóa đơn A$110 với trường paidCents là 3.000 (A$30). Hồ sơ khách còn nợ A$80. Today và chỉ số chờ thu của Earnings trả A$110. Hàm tạo dữ liệu xác nhận của app cũng trả A$110. Khi ghi nhận, sổ chỉ tăng đúng A$80.

**Nguyên nhân và giới hạn** — Danh sách và chi tiết hóa đơn thiếu paidCents. Một số tổng dùng nguyên totalCents. Hàm ghi thu và tổng ở Customers trừ số đã nhận. Đây là mô phỏng dữ liệu lịch sử, chưa xác định có bản ghi tương tự hay trường hợp thu dư thực tế.

**Hướng xử lý** — Tách tổng gốc, số đã nhận và số còn thu trên API. Dùng cùng số còn thu cho Today, Invoices, Earnings và hộp xác nhận. Kiểm tra lại số dư khi ghi và yêu cầu xác nhận mới nếu đã thay đổi.

**Nghiệm thu** — Với 110/30, mọi nơi cần thu đều ghi A$80. Tổng gốc vẫn A$110. Nếu số dư thay đổi giữa lúc mở và xác nhận, dừng để người dùng xem lại. Thử cả hóa đơn đã trả đủ và hóa đơn không còn hiệu lực.

**Dữ liệu** — `partial`, `appCore.display` trong [evidence.json](evidence.json).

**Vị trí** — [API · services/customer-invoice-totals.ts:13](../../../tradie-kite-api/src/services/customer-invoice-totals.ts#L13) · [API · routes/tradies/handler.ts:34](../../../tradie-kite-api/src/routes/tradies/handler.ts#L34) · [API · routes/earnings/index.ts:173](../../../tradie-kite-api/src/routes/earnings/index.ts#L173) · [API · routes/invoices/index.ts:141](../../../tradie-kite-api/src/routes/invoices/index.ts#L141) · [API · routes/invoices/index.ts:212](../../../tradie-kite-api/src/routes/invoices/index.ts#L212) · [API · services/payment.service.ts:344](../../../tradie-kite-api/src/services/payment.service.ts#L344) · [App · screens/invoices/InvoiceListScreen.tsx:278](../../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L278) · [App · screens/invoices/cashPayment.ts:26](../../../tradie-kite-app/src/screens/invoices/cashPayment.ts#L26) · [App · screens/invoices/cashPayment.ts:139](../../../tradie-kite-app/src/screens/invoices/cashPayment.ts#L139) · [App · screens/invoices/cashPayment.ts:169](../../../tradie-kite-app/src/screens/invoices/cashPayment.ts#L169)

### F05 · P1 · M · Thử lại sau khi mất phản hồi có thể tạo trùng job hoặc khách

Hai lần gửi cùng một thao tác tạo job qua mạng đã dùng hai lượt trong hạn mức Free. Gửi lại CREATE_JOB từ hàng đợi giữ nguyên một job.

**Tái hiện** — Gửi hai POST /jobs với cùng nội dung và cùng Idempotency-Key, sau đó thử tương tự với POST /customers. Mỗi cặp cho hai phản hồi 201 với hai ID khác nhau. Đây là mô phỏng gửi lại yêu cầu, chưa đo tần suất xảy ra trên thiết bị.

**Nguyên nhân và giới hạn** — New Job, Quick Job và tạo khách chưa duy trì khóa cho mỗi lần bấm lưu qua mọi lần thử. Đường tạo job trực tiếp cũng chưa dùng cơ chế nhận diện yêu cầu gửi lại như khi đồng bộ.

**Hướng xử lý** — Tạo khóa cho mỗi ý định lưu. Giữ nguyên qua mất phản hồi, mở lại và chuyển sang hàng đợi. Core lưu kết quả theo phạm vi hồ sơ, kiểm tra nội dung thay đổi và tính hạn mức một lần.

**Nghiệm thu** — Cùng khóa, cùng nội dung chỉ có một dòng và một lượt sử dụng dù gửi đồng thời. Cùng khóa khác nội dung trả xung đột. Hai lần tạo có chủ ý với khóa khác nhau vẫn thành công. Kiểm tra cả chuyển hồ sơ.

**Dữ liệu** — `retry`, `appCore.droppedReply` trong [evidence.json](evidence.json).

**Vị trí** — [App · screens/jobs/NewJobScreen.tsx:112](../../../tradie-kite-app/src/screens/jobs/NewJobScreen.tsx#L112) · [App · screens/jobs/QuickJobScreen.tsx:86](../../../tradie-kite-app/src/screens/jobs/QuickJobScreen.tsx#L86) · [App · screens/customers/CustomerDetailScreen.tsx:255](../../../tradie-kite-app/src/screens/customers/CustomerDetailScreen.tsx#L255) · [API · routes/jobs/index.ts:125](../../../tradie-kite-api/src/routes/jobs/index.ts#L125) · [API · routes/customers/index.ts:169](../../../tradie-kite-api/src/routes/customers/index.ts#L169) · [API · services/job.service.ts:135](../../../tradie-kite-api/src/services/job.service.ts#L135)

### F06 · P1 · L · Tiền mặt nhận trước nửa đêm có thể sang kỳ sau

Thợ xác nhận lúc 23:59 ngày 30/06, có mạng lại lúc 00:01 ngày 01/07. Theo cách xử lý hiện tại, A$110 vào kỳ bắt đầu ngày 01/07.

**Tái hiện** — Chạy đồng hồ thử tại thời điểm qua năm tài chính của tổ chức dùng Australia/Sydney. Hàng đợi mang thời điểm 13:59 UTC. Máy chủ lưu 14:01 UTC và báo cáo kỳ mới có A$110. Thời gian được mô phỏng.

**Nguyên nhân và giới hạn** — App đã gửi timestamp. Nhánh thu tiền trong /sync không truyền ngày nhận vào dịch vụ thanh toán. Dịch vụ gán paidAt khi ghi. Tax report dựa vào paidAt theo múi giờ tổ chức.

**Hướng xử lý** — Cần chốt ngày sử dụng cho báo cáo theo quy tắc sản phẩm. Tách thời điểm người dùng khai đã nhận tiền khỏi thời điểm máy chủ ghi sổ. Xử lý đồng hồ máy sai, ngày quá cũ hoặc tương lai và giữ lịch sử đối soát.

**Nghiệm thu** — Kiểm tra qua ngày, quý, 30/06 và lúc đổi giờ mùa hè. Gửi lại không đổi ngày đã xác nhận. Thử đồng hồ sai và giữ một dòng thu. Đối chiếu báo cáo với quy tắc đã duyệt.

**Dữ liệu** — `midnight`, `offlineTime` trong [evidence.json](evidence.json).

**Vị trí** — [App · hooks/useOfflineQueue.ts:217](../../../tradie-kite-app/src/hooks/useOfflineQueue.ts#L217) · [App · screens/invoices/cashPayment.ts:133](../../../tradie-kite-app/src/screens/invoices/cashPayment.ts#L133) · [API · routes/sync/index.ts:176](../../../tradie-kite-api/src/routes/sync/index.ts#L176) · [API · services/payment.service.ts:371](../../../tradie-kite-api/src/services/payment.service.ts#L371) · [API · services/tax-report.service.ts:11](../../../tradie-kite-api/src/services/tax-report.service.ts#L11)

### F07 · P1 · M · Hóa đơn đã quá hạn vẫn nằm trong nhóm chờ thanh toán

Người thợ mở danh sách quá hạn có thể không nhìn thấy khoản cần xử lý. Bản nháp để lâu còn có thể hết hạn ngay khi phát hành.

**Tái hiện** — Dựng nháp 10 ngày tuổi với hạn trả đã qua 3 ngày rồi phát hành. Kiểm tra thêm một hóa đơn đã phát hành 20 ngày, quá hạn 13 ngày. Cả hai vẫn SENT, lọc OVERDUE không có dòng. Hàm hiển thị chi tiết trả nhãn invoices.awaiting cho SENT đã qua hạn.

**Nguyên nhân và giới hạn** — Hạn mặc định được tính từ lúc tạo nháp. Lệnh phát hành giữ hạn đã có. Danh sách lọc theo trạng thái lưu và app dựa vào trạng thái đó. Trong các ca thử không có bước chuyển trạng thái tự động.

**Hướng xử lý** — Chốt mốc tính hạn, ví dụ 7 ngày từ lần phát hành đầu nếu chưa đặt hạn riêng. Tính trạng thái quá hạn thống nhất khi đọc, lọc và tổng hợp. Giữ đúng hạn trên liên kết khách và tệp PDF đã tạo lại.

**Nghiệm thu** — Thử nháp cũ, ngày đến hạn và ngày sau hạn. Lọc, nhãn, tổng và hồ sơ khách phải đồng nhất. Phát hành lại không gia hạn ngoài ý muốn. Loại DRAFT, VOID, PAID khỏi nhóm quá hạn. Không tự gửi nhắc.

**Dữ liệu** — `due`, `recent`, `appCore.display` trong [evidence.json](evidence.json).

**Vị trí** — [API · services/invoice-write.service.ts:146](../../../tradie-kite-api/src/services/invoice-write.service.ts#L146) · [API · routes/invoices/index.ts:127](../../../tradie-kite-api/src/routes/invoices/index.ts#L127) · [API · routes/invoices/index.ts:304](../../../tradie-kite-api/src/routes/invoices/index.ts#L304) · [API · routes/public/invoice.ts:34](../../../tradie-kite-api/src/routes/public/invoice.ts#L34) · [App · screens/invoices/InvoiceListScreen.tsx:303](../../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L303) · [App · screens/invoices/InvoiceDetailScreen.tsx:88](../../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx#L88)

### F08 · P1 · M · Phân trang làm rơi bản ghi tạo trong cùng mili giây

Với 101 hóa đơn cùng thời điểm, Invoices cộng được A$1.100, trong khi Today và hồ sơ khách cùng ghi A$1.111. Dữ liệu vẫn nằm trong cơ sở dữ liệu.

**Tái hiện** — Dùng PostgreSQL với created_at có đuôi .123456Z. Với giới hạn thực của app, Invoices trả 100 rồi 0 trên 101 dòng. Customers và Expenses trả 25 rồi 0 trên 26. Đối chứng giới hạn 1 cho hai dòng cùng thời điểm, Jobs trả đủ 1 rồi 1.

**Nguyên nhân và giới hạn** — Con trỏ trang sau đi qua Date của JavaScript, mất phần nhỏ hơn mili giây trước khi so sánh thời điểm và ID. ID chỉ phân biệt đúng nếu phần thời gian vẫn bằng nhau. Dễ gặp hơn với dữ liệu tạo theo lô.

**Hướng xử lý** — Giữ dấu thời gian chính xác của PostgreSQL và ID theo cùng thứ tự ở cả hai trang, tham khảo Jobs. Xử lý chuyển đổi con trỏ cũ. Dùng tổng từ toàn bộ dữ liệu cho các số tiền quan trọng.

**Nghiệm thu** — Tạo 2, 26 và 101 dòng, gồm trùng thời gian và khác phần triệu giây. Duyệt tới hết phải đủ ID duy nhất, đúng thứ tự. Thử thêm trang rỗng, trang cuối vừa đầy và đối chiếu tổng với Today.

**Dữ liệu** — `pagination`, `realPages` trong [evidence.json](evidence.json).

**Vị trí** — [API · utils/cursor.ts:22](../../../tradie-kite-api/src/utils/cursor.ts#L22) · [API · routes/customers/index.ts:53](../../../tradie-kite-api/src/routes/customers/index.ts#L53) · [API · routes/invoices/index.ts:131](../../../tradie-kite-api/src/routes/invoices/index.ts#L131) · [API · services/expense.service.ts:52](../../../tradie-kite-api/src/services/expense.service.ts#L52) · [API · services/expense.service.ts:76](../../../tradie-kite-api/src/services/expense.service.ts#L76) · [API · routes/jobs/index.ts:54](../../../tradie-kite-api/src/routes/jobs/index.ts#L54) · [App · services/invoiceListRead.ts:11](../../../tradie-kite-app/src/services/invoiceListRead.ts#L11) · [App · screens/expenses/ExpensesScreen.tsx:59](../../../tradie-kite-app/src/screens/expenses/ExpensesScreen.tsx#L59)

### F09 · P1 · M · Hai người cùng dời lịch đều nhận báo lưu thành công

Lịch của người lưu trước có thể bị thay thế. Một yêu cầu dời giờ cũ vẫn được chấp nhận sau khi job đã bắt đầu.

**Tái hiện** — Gửi đồng thời hai PATCH /jobs/:id/reschedule cho cùng phiên bản. Cả hai trả 200 và version vẫn bằng 1. Chuyển sang IN_PROGRESS rồi gửi yêu cầu cũ, API tiếp tục trả 200 và giờ đã thay đổi.

**Nguyên nhân và giới hạn** — App đọc lại trước khi gửi nhưng dữ liệu có thể đổi giữa hai bước. Lệnh ghi chỉ xét job và tổ chức. Đường /schedule đã có điều kiện về phiên bản và trạng thái. ADR-0149 ghi nhận giới hạn này.

**Hướng xử lý** — Truyền expectedVersion, kiểm tra UPCOMING và tăng phiên bản ngay trong cùng câu lệnh ghi. Khi có xung đột, trả lịch mới nhất và giữ lựa chọn đang nhập.

**Nghiệm thu** — Hai máy dùng cùng phiên bản thì chỉ một máy ghi được. Máy còn lại thấy lịch mới và có thể chọn lại. Job đã bắt đầu, hủy hoặc hoàn tất giữ nguyên. Ngày lịch vẫn theo thiết bị.

**Dữ liệu** — `schedule` trong [evidence.json](evidence.json).

**Vị trí** — [App · components/jobs/RescheduleJob.tsx:87](../../../tradie-kite-app/src/components/jobs/RescheduleJob.tsx#L87) · [API · routes/jobs/index.ts:378](../../../tradie-kite-api/src/routes/jobs/index.ts#L378) · [API · routes/jobs/index.ts:388](../../../tradie-kite-api/src/routes/jobs/index.ts#L388) · [API · services/job.service.ts:288](../../../tradie-kite-api/src/services/job.service.ts#L288)

### F10 · P1 · M · Ghi chú cũ khi mất sóng ghi đè nội dung vừa lưu

Một lần đồng bộ thành công có thể làm biến mất ghi chú mới của người khác mà cả hai không nhận được cảnh báo.

**Tái hiện** — Lưu ghi chú ban đầu. Máy A sửa khi mất mạng. Máy B lưu nội dung khác. Gửi UPDATE_NOTES từ A với thời điểm cũ hơn một phút. Máy chủ xác nhận SUCCESS và nội dung trên B bị thay thế. Phiên bản trước và sau khi B lưu cùng bằng 1.

**Nguyên nhân và giới hạn** — Hàng đợi gộp các bản ghi chú cục bộ. Core cập nhật theo job và tổ chức mà không kiểm tra bản gốc. Chính sách hiện tại ưu tiên lần ghi tới máy chủ sau cùng. Bảo vệ nháp khi rời màn hình chưa xử lý sửa đồng thời.

**Hướng xử lý** — Chọn cơ chế phát hiện ghi chú đã đổi, chẳng hạn so sánh phiên bản ghi chú gốc. Giữ cả bản trên máy và bản mới trên máy chủ cho tới khi người dùng chọn. Tránh làm sai thứ tự các lệnh chuyển trạng thái đang chờ.

**Nghiệm thu** — Nếu hai bản khác nhau, không mất bản nào trước khi người dùng quyết định. Nếu giống nhau, đồng bộ gọn một lần. Thử thay đổi khi đang gửi, thoát app và đổi hồ sơ.

**Dữ liệu** — `notes` trong [evidence.json](evidence.json).

**Vị trí** — [App · hooks/useOfflineQueue.ts:121](../../../tradie-kite-app/src/hooks/useOfflineQueue.ts#L121) · [App · screens/jobs/JobDetailScreen.tsx:125](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L125) · [API · routes/jobs/index.ts:419](../../../tradie-kite-api/src/routes/jobs/index.ts#L419) · [API · routes/sync/index.ts:89](../../../tradie-kite-api/src/routes/sync/index.ts#L89) · [API · services/job.service.ts:237](../../../tradie-kite-api/src/services/job.service.ts#L237)

### F11 · P1 · S · Today báo còn thông báo nhưng hộp thư không hiển thị

Một thông báo cũ chưa đọc có thể bị khuất dù Today vẫn hiện số 1. Lỗi xảy ra ngay cả khi tắt push.

**Tái hiện** — Tạo 31 thông báo. Đánh dấu 30 mục mới nhất đã đọc. Truy vấn đếm trả 1, trang mặc định trả 30 mục đã đọc. Gọi tiếp với offset=30 thấy đúng một mục chưa đọc.

**Nguyên nhân và giới hạn** — Core hỗ trợ offset và đếm độc lập. Màn Notifications lấy một trang rồi tính số chưa đọc từ trang đó. Thao tác đánh dấu tất cả phụ thuộc số hiện trên màn hình.

**Hướng xử lý** — Lấy số chưa đọc từ máy chủ và cho truy cập mục cũ bằng tải thêm hoặc xem mục chưa đọc. Dùng thứ tự ổn định khi nhiều thông báo cùng thời điểm.

**Nghiệm thu** — Thử 0, 30, 31 và 61 mục. Từ Today mở được thông báo cũ, đi đến đúng chứng từ và quay về. Sau khi đọc, số trên Today trở về 0. Mục đã đọc vẫn truy cập được.

**Dữ liệu** — `inbox` trong [evidence.json](evidence.json).

**Vị trí** — [API · routes/notifications/index.ts:15](../../../tradie-kite-api/src/routes/notifications/index.ts#L15) · [API · routes/notifications/index.ts:27](../../../tradie-kite-api/src/routes/notifications/index.ts#L27) · [App · screens/notifications/NotificationsScreen.tsx:268](../../../tradie-kite-app/src/screens/notifications/NotificationsScreen.tsx#L268) · [App · screens/notifications/NotificationsScreen.tsx:495](../../../tradie-kite-app/src/screens/notifications/NotificationsScreen.tsx#L495) · [App · screens/notifications/NotificationsScreen.tsx:538](../../../tradie-kite-app/src/screens/notifications/NotificationsScreen.tsx#L538)

### F12 · P2 · S · Today và Invoices dùng mốc ngày, tuần khác Earnings

Một khoản vào cuối ngày có thể thiếu trên Today. Trong mùa hè, đầu tuần tại Brisbane và Sydney còn lệch nhau một giờ.

**Tái hiện** — Dựng A$110 lúc 23:59:59.999 tại Sydney. Today trả 0, Earnings tháng trả A$110. Tính riêng bằng date-fns với máy Brisbane vào 30/12/2026, khoản lúc 13:30 UTC ngày 27/12 đã sang thứ Hai ở Sydney nhưng vẫn là Chủ nhật ở Brisbane.

**Nguyên nhân và giới hạn** — Today so sánh nhỏ hơn endOfDay nên loại chính mili giây cuối. Invoices bắt đầu tuần theo thiết bị. Earnings đã dùng khoảng từ đầu kỳ đến trước đầu kỳ sau tại Sydney. Ca tuần là phép tính tách riêng từ mã, chưa chạy UI thật.

**Hướng xử lý** — Dùng chung khoảng ngày và tuần cho doanh thu ở Sydney. Giữ ngày thiết bị cho lịch công việc và múi giờ tổ chức cho báo cáo thuế.

**Nghiệm thu** — Thử ngay trước, đúng và sau 00:00, đầu tuần, chuyển mùa. Mỗi khoản nằm trong đúng một kỳ. So sánh Today, Invoices và Earnings với thiết bị ở Brisbane và Perth.

**Dữ liệu** — `todayEnd`, `week` trong [evidence.json](evidence.json).

**Vị trí** — [API · routes/tradies/handler.ts:19](../../../tradie-kite-api/src/routes/tradies/handler.ts#L19) · [API · routes/tradies/handler.ts:35](../../../tradie-kite-api/src/routes/tradies/handler.ts#L35) · [API · routes/earnings/index.ts:96](../../../tradie-kite-api/src/routes/earnings/index.ts#L96) · [App · screens/invoices/InvoiceListScreen.tsx:284](../../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L284)

### F13 · P2 · M · Earnings có doanh thu nhưng mục Recent có thể trống

Khách vừa trả một hóa đơn cũ. Nếu có đủ nháp mới, người thợ không thấy khoản vừa nhận trong ba hoạt động gần nhất.

**Tái hiện** — Phát hành hóa đơn cũ, tạo 25 nháp mới hơn rồi thu A$110 hôm nay. Earnings tuần có A$110. Trang /invoices?limit=25 chỉ chứa nháp, không còn dòng đủ điều kiện sau khi lọc.

**Nguyên nhân và giới hạn** — App lấy 25 hóa đơn theo ngày tạo, sau đó mới loại nháp và sắp xếp theo ngày thanh toán. Riêng hồ sơ khách cũng chỉ lấy 50 hóa đơn gần đây dù tổng công nợ tính trên tất cả.

**Hướng xử lý** — Lọc và sắp xếp theo thời điểm hoạt động trước khi lấy ba mục gần nhất. Làm rõ giới hạn lịch sử trong hồ sơ khách hoặc cho xem tiếp mà vẫn giữ tổng toàn bộ.

**Nghiệm thu** — Với 25 nháp mới và một khoản vừa thu, khoản này phải hiện đầu tiên. Không hiển thị nháp hay hóa đơn hủy. Ở hồ sơ có 51 hóa đơn trở lên, cho biết rõ phạm vi danh sách.

**Dữ liệu** — `recent`, `realPages` trong [evidence.json](evidence.json).

**Vị trí** — [App · screens/earnings/EarningsScreen.tsx:82](../../../tradie-kite-app/src/screens/earnings/EarningsScreen.tsx#L82) · [App · screens/earnings/EarningsScreen.tsx:210](../../../tradie-kite-app/src/screens/earnings/EarningsScreen.tsx#L210) · [API · routes/invoices/index.ts:165](../../../tradie-kite-api/src/routes/invoices/index.ts#L165) · [API · routes/customers/index.ts:132](../../../tradie-kite-api/src/routes/customers/index.ts#L132) · [App · screens/customers/CustomerDetailScreen.tsx:522](../../../tradie-kite-app/src/screens/customers/CustomerDetailScreen.tsx#L522)

## Hai điểm phụ thuộc ở cấp hệ thống

### D1 · Core vẫn cần cấu hình dịch vụ ngoài khi khởi động

Không thể chỉ cung cấp PostgreSQL, Redis và khóa phiên rồi chạy Core như hiện tại.

**Tái hiện** — Trong thư mục cách ly không có .env, chỉ cung cấp cấu hình kết nối dữ liệu, Redis, khóa phiên và chế độ chạy. Cả development và production đều dừng ở bước xác thực cấu hình với mã thoát 1. Có 9 trường bắt buộc thuộc Firebase (3), Stripe (2), Twilio (3) và tra cứu ABN (1).

**Nguyên nhân và giới hạn** — Chế độ test tự cấp giá trị thử. Firebase, Stripe và Twilio còn được khởi tạo khi nạp mô-đun. Production có thêm điều kiện cho email. Chín trường là kết quả lần kiểm tra đầu, chưa đại diện toàn bộ yêu cầu vận hành.

**Hướng xử lý** — Nếu mục tiêu là khởi động khi chưa có tài khoản dịch vụ, tách cấu hình theo chức năng và khởi tạo khi dùng. Giữ kiểm tra nghiêm cho chức năng bật, chặn rõ chức năng chưa cấu hình. Không vô hiệu xác thực, phê duyệt hồ sơ hoặc kiểm tra quyền. Cần ADR riêng nếu thay đổi cách khởi động.

**Nghiệm thu** — Chạy thử cấu hình tối thiểu đã duyệt trong môi trường cô lập. Health, đăng nhập tài khoản hợp lệ, tạo việc và thu thủ công hoạt động. Chức năng tắt trả trạng thái không khả dụng. Cấu hình thiếu của chức năng bắt buộc vẫn phải bị phát hiện.

**Dữ liệu** — `boot` trong [evidence.json](evidence.json).

**Vị trí** — [API · config/env.ts:8](../../../tradie-kite-api/src/config/env.ts#L8) · [API · config/env.ts:56](../../../tradie-kite-api/src/config/env.ts#L56) · [API · config/env.ts:94](../../../tradie-kite-api/src/config/env.ts#L94) · [API · config/env.ts:156](../../../tradie-kite-api/src/config/env.ts#L156) · [API · config/firebase.ts:5](../../../tradie-kite-api/src/config/firebase.ts#L5) · [API · config/stripe.ts:4](../../../tradie-kite-api/src/config/stripe.ts#L4) · [API · routes/jobs/index.ts:26](../../../tradie-kite-api/src/routes/jobs/index.ts#L26) · [App · app/App.tsx:71](../../../tradie-kite-app/src/app/App.tsx#L71)

### D2 · Lưu job và hóa đơn còn chờ bản đồ hoặc tệp PDF

Thao tác chính có thể hoàn thành mà vẫn phải chờ một dịch vụ phụ trả lời.

**Tái hiện** — Giả lập mỗi lần tra địa chỉ chờ 300 ms rồi không có kết quả. Bước kiểm tra địa chỉ trả 404, bước tạo job tra lại, tổng hai yêu cầu là 618 ms. Khi lưu PDF chờ 300 ms rồi lỗi, hóa đơn đã có trong DB ở mốc 125 ms nhưng phản hồi tạo mất 315 ms.

**Nguyên nhân và giới hạn** — New Job có thể gọi geocode rồi Core gọi lại khi vẫn thiếu tọa độ. API tạo hóa đơn đợi nhánh tạo và lưu PDF dù có xử lý lỗi. Đây là phép đo có chèn độ trễ, chưa đo tốc độ thật của Mapbox, R2 hay giao diện.

**Hướng xử lý** — Dùng một lần tra với giới hạn chờ rõ ràng và cho giữ địa chỉ văn bản khi không định vị được. Chỉ tạo PDF khi cần hoặc sau xác nhận lưu theo cơ chế đã duyệt. Cho biết tình trạng tệp và cho thử lại.

**Nghiệm thu** — Thử tắt, phản hồi chậm, không có kết quả và lỗi lưu. Job giữ nguyên địa chỉ, không sinh tọa độ giả. Hóa đơn được lưu một lần và có thể mở ngay. Khi kho tệp phục hồi, yêu cầu PDF tạo đúng phiên bản.

**Dữ liệu** — `optionalWait`, `manual` trong [evidence.json](evidence.json).

**Vị trí** — [App · screens/jobs/NewJobScreen.tsx:229](../../../tradie-kite-app/src/screens/jobs/NewJobScreen.tsx#L229) · [API · routes/maps/index.ts:15](../../../tradie-kite-api/src/routes/maps/index.ts#L15) · [API · services/job.service.ts:251](../../../tradie-kite-api/src/services/job.service.ts#L251) · [API · services/mapbox.service.ts:51](../../../tradie-kite-api/src/services/mapbox.service.ts#L51) · [API · routes/invoices/index.ts:190](../../../tradie-kite-api/src/routes/invoices/index.ts#L190) · [API · routes/invoices/index.ts:366](../../../tradie-kite-api/src/routes/invoices/index.ts#L366)

## Việc có thể bổ sung sau khi dữ liệu đã ổn định

**Offline & sync giải thích được lỗi** — Đã có danh sách chờ và tạm dừng. Lưu mã lỗi an toàn, nêu đúng mục cần xử lý và cho thử lại theo nhóm liên quan. Giữ khóa chống thu hoặc nhắc lại khi tiền mặt đang chờ.

[App · hooks/useOfflineQueue.ts:267](../../../tradie-kite-app/src/hooks/useOfflineQueue.ts#L267) · [App · screens/settings/SyncHealthScreen.tsx:121](../../../tradie-kite-app/src/screens/settings/SyncHealthScreen.tsx#L121)

**Biên bản hoàn thành bằng chữ trên app** — PUT cùng nội dung trả 201 rồi 200, nội dung khác trả 409, GET trả 200. Có thể thêm ghi chú hoàn thành tùy chọn cho job đã xong. ADR-0147 duyệt phần API. Luồng app cần được duyệt riêng.

[API · routes/jobs/completion-proof.ts:10](../../../tradie-kite-api/src/routes/jobs/completion-proof.ts#L10) · [App · screens/jobs/JobDetailScreen.tsx:478](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L478)

**Nháp khách và báo giá khi mất mạng** — Đường lưu khách và báo giá hiện gọi trực tiếp Core. Nếu ưu tiên làm ngoại tuyến, bảo vệ nháp theo hồ sơ, liên kết khách tạm, xử lý xung đột và chỉ cấp liên kết cho khách khi Core xác nhận.

[App · screens/customers/CustomerDetailScreen.tsx:241](../../../tradie-kite-app/src/screens/customers/CustomerDetailScreen.tsx#L241) · [App · screens/invoices/quotes.ts:67](../../../tradie-kite-app/src/screens/invoices/quotes.ts#L67) · [App · hooks/useOfflineQueue.ts:54](../../../tradie-kite-app/src/hooks/useOfflineQueue.ts#L54)

Không đưa Team, Enterprise, Business, voice-agent hoặc mở rộng Supplies vào kế hoạch này. Nearby Supplies đánh dấu dữ liệu mẫu khi thiếu nhà cung cấp. Những màn truy cập qua Design Catalog cần kiểm tra đường vào trong app phát hành trước khi tính là đã hoàn tất.

[API · routes/supplies/index.ts:56](../../../tradie-kite-api/src/routes/supplies/index.ts#L56) · [App · screens/supplies/SuppliesScreen.tsx:71](../../../tradie-kite-app/src/screens/supplies/SuppliesScreen.tsx#L71) · [App · screens/dev/DesignCatalogScreen.tsx:146](../../../tradie-kite-app/src/screens/dev/DesignCatalogScreen.tsx#L146)

## Phương pháp và giới hạn

| Hạng mục | Cách làm và kết quả |
| --- | --- |
| Bản mã | Nhánh dev, HEAD 4002086 kèm thay đổi chưa commit. Bản sao lúc 12:21 ngày 30/12/2026 theo giờ Brisbane, tách khỏi các chỉnh sửa song song. Dấu nhận diện bản mã nằm trong evidence.json. |
| Kiểm tra nền | Core đạt type-check và 440/440 test thuộc 78 bộ trên cơ sở dữ liệu mới. App đạt type-check và 873/873 test thuộc 76 bộ. Lint app có 0 lỗi và 11 cảnh báo. |
| Đối chiếu tuyến API | 147 vị trí gọi trực tiếp trong 55 tệp TypeScript của app, gộp thành 105 cặp phương thức và đường dẫn. Fastify đăng ký đủ 105 ở cả đường dẫn gốc lẫn /api/v1. Đây chỉ là kiểm tra định tuyến. |
| Đo hành vi | 20 kịch bản chẩn đoán riêng bằng Vitest và Fastify, gồm một kịch bản nối hàng đợi Zustand trong Jest với Core qua loopback. Thêm kiểm tra nạp cấu hình và phép tính ranh giới tuần. Kết quả chẩn đoán ghi cả hành vi sai. |
| Dữ liệu thử | Cụm PostgreSQL 17 với 25 migration và Redis 8 tách riêng. Tài khoản tổng hợp dùng phiên Better Auth, hồ sơ chủ, tổ chức giả lập đã kích hoạt và bật GST. Trạng thái Solo được tạo bằng dữ liệu thử. Core chạy với vai trò giới hạn. |
| Giới hạn | Không chạy app trên iPhone, Android hoặc simulator. Chưa thử quy trình đăng ký công khai từ đầu, hệ điều hành lưu dữ liệu khi tắt cưỡng bức, web hiển thị thật, tốc độ mạng thực hay nhà cung cấp thật. Không gửi tin, chuyển tiền hoặc tác động công việc thật. |

Trong quá trình kiểm tra, một lượt chạy API trên cơ sở dữ liệu tái sử dụng báo hai tài khoản chờ dọn thay vì một ở `phase-2-tenancy.test.ts`. Lượt chạy đầy đủ trên cơ sở dữ liệu mới đã qua. Bản app trung gian có lỗi lint ở `JobPhotoActions.tsx`. Khi đồng bộ lại bản mã đang được chỉnh song song trong workspace, lỗi này không còn. Các con số ở bảng trên là lượt chạy cuối trên bản mã đối chiếu.

Các bước tạo dữ liệu, điều kiện đo và danh sách nghiệm thu thiết bị ở [checks.md](checks.md). [evidence.json](evidence.json) ghi giá trị tiền bằng cent AUD, thời điểm theo UTC. [routes.csv](routes.csv) có một dòng cho mỗi vị trí gọi trong app, kèm phân nhóm phụ thuộc để tra cứu. Các nhóm không phải phần trăm hoàn thiện.

## Quyết định đã đối chiếu

[ADR-0015](../../decisions/2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) · [ADR-0017](../../decisions/2026-12-01-launch-delivery-sequence.md) · [ADR-0118](../../decisions/2026-12-28-free-activation-and-job-start.md) · [ADR-0119](../../decisions/2026-12-28-invoice-correctness-and-customer-ledger.md) · [ADR-0120](../../decisions/2026-12-28-quotes-and-customer-decisions.md) · [ADR-0121](../../decisions/2026-12-28-expense-tax-completion.md) · [ADR-0122](../../decisions/2026-12-28-invoice-payment-links-and-receipts.md) · [ADR-0123](../../decisions/2026-12-28-calendar-offline-xero-and-release.md) · [ADR-0124](../../decisions/2026-12-28-accepted-quote-to-payment.md) · [ADR-0127](../../decisions/complete/2026-12-29-offline-subscription-and-review.md) · [ADR-0147](../../decisions/complete/2026-12-30-job-completion-proof-api.md) · [ADR-0149](../../decisions/2026-12-30-mobile-field-ux.md) · [ADR-0150](../../decisions/complete/2026-12-30-job-photo-camera-and-library.md) · [ADR-0151](../../decisions/complete/2026-12-30-remove-job-photo.md)

Ưu tiên trong ADR-0015 gồm Quotes, Tax report, Expenses và Customers. ADR-0147 giới hạn bằng chứng hoàn thành ở Core. Giữ các quy tắc của ADR-0149 về địa chỉ công trình, nháp theo hồ sơ và tiền mặt chờ đồng bộ. Các công việc về ảnh trong ADR-0150 và ADR-0151 được xem là phạm vi riêng.
