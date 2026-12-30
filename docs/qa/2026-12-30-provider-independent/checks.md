# Cách đọc kết quả và kiểm tra lại

30/12/2026 · TRAD-165 · [Báo cáo](README.md) · [Bằng chứng](evidence.json) · [Danh sách tuyến](routes.csv)

Đây là hướng dẫn tái hiện thủ công hoặc chuyển thành test hồi quy. Hai mươi ca chẩn đoán đã chạy trong bản sao tạm. Chúng ghi nhận hành vi thực tế, kể cả lỗi. Chúng chưa được đưa vào bộ test sản phẩm. Không dùng tài khoản thật hoặc dịch vụ gửi tin, theo dõi vị trí và thanh toán thật để chạy các ca này.

## Điều kiện chung

1. Dùng bản sao thư mục làm việc có cả thay đổi chưa commit. Chỉ checkout HEAD sẽ thiếu các sửa đổi đã đo. Dùng môi trường test tách biệt. Chỉ cho phép các kết nối thử cục bộ. Không đọc tệp cấu hình thật.
2. Tạo cụm PostgreSQL và Redis dùng riêng trên loopback với cổng riêng. Xác minh thư mục dữ liệu thuộc môi trường thử. Tạo cơ sở dữ liệu và vai trò theo `scripts/ci-db-fixtures.mjs` trên cụm đó, áp dụng các migration từ 0000 tới 0024 và cấp quyền vai trò thử. Mã chạy Fastify dùng vai trò `tm_core_runtime`. Dữ liệu thiết lập riêng do kết nối quản trị thử tạo.
3. Chạy `npm run type-check` và `npm test` trong API. App chạy `npm run type-check`, `npm run lint` và `npm test -- --runInBand --watchman=false`. Mỗi lần chạy đầy đủ API nên dùng cơ sở dữ liệu mới để số tác vụ dọn tài khoản cũ không làm sai kết quả.
4. Tạo tài khoản tổng hợp tách biệt cho từng ca bằng luồng email cục bộ của Better Auth. Chuẩn bị hồ sơ chủ đã kích hoạt, múi giờ tổ chức Australia/Sydney, ABN thử và GST bật. Gán gói Solo thử khi cần chi phí hoặc báo cáo. Đây là tiền điều kiện của dữ liệu thử. Không dùng kết quả để kết luận việc xác minh doanh nghiệp thật đã qua.
5. Gọi Fastify bằng `inject` với phiên thử và `X-Expected-Profile-Id` hiện hành. Dùng khách mẫu và một dòng công A$100 chưa GST. Trừ khi ghi khác, tổng hóa đơn là 11.000 cent. Tách dữ liệu từng ca, tạo khóa ghi riêng và chỉ dùng lại khóa cho đúng thao tác muốn thử gửi lại.
6. Dữ liệu đầu ra chỉ lưu trạng thái, mã lỗi, số đếm, cờ logic, mốc thời gian và tổng tiền. Không sao chép JWT, thông tin đăng nhập, mã hồ sơ, liên kết khách hoặc chữ ký.

## Tái hiện ba trường hợp cần xử lý trước

### F01 · Xung đột hủy và hoàn tất

- Tạo job, chuyển sang IN_PROGRESS, đọc phiên bản V trên A. Một thao tác khác hủy job tại Core trước khi A đồng bộ.
- Trên A, xếp UPDATE_STATUS với COMPLETED và expectedVersion V, CREATE_INVOICE mang mã hóa đơn tạm rồi RECORD_CASH_PAYMENT tham chiếu cùng mã. Giữ đúng tổ chức và hồ sơ.
- Gửi qua POST /sync. Kiểm tra từng phần tử trong results, chi tiết job, danh sách hóa đơn và số dòng trong payment_ledger. Lưu hàng đợi, tạo lại trạng thái trong bộ nhớ từ dữ liệu đã lưu rồi thử lại.
- Kết quả hiện tại ở `appCore.cancellation` và `cancel`. Máy chủ báo lỗi mục đầu, hai mục sau thành công. Khi khôi phục chỉ còn UPDATE_STATUS. Sau sửa, giữ nguyên khoản đã khai để đối soát, không tạo hóa đơn cho job bị hủy và vẫn đồng bộ các job độc lập.

### F02 · Tải chữ ký thất bại trước khi ghi tiền

- Dùng job đã hoàn tất. Trong Jest, gọi hàm lưu hóa đơn ngoại tuyến và thêm SAVE_SIGNATURE, RECORD_CASH_PAYMENT. Dùng dữ liệu thay thế tại biên lưu tệp. Không dùng chữ ký của khách.
- Lần tải đầu trả STORAGE_UNAVAILABLE, lần kế sẵn sàng. Gọi lại sau khi khôi phục hàng đợi. Thử dữ liệu ngắn để ba mục đi chung và chuỗi thử dài 241.000 ký tự để app chia ba yêu cầu. Độ dài này phục vụ kiểm tra chia lô, không đánh giá chất lượng ảnh.
- Kiểm tra trạng thái hóa đơn, signedAt, số dòng thu, số lần gọi lưu tệp và mục tồn. Xem `appCore.signature`, `appCore.threeBatches` và đối chứng `appCore.normal`. Mục ký hiện nhận INVOICE_LOCKED khi thử lại. Sau sửa, khôi phục được chữ ký đã nhận và chỉ có một khoản thu.

### F03 · Khách dùng chung điện thoại

- Tạo khách A với điện thoại thử và địa chỉ trống. Tạo job qua POST /jobs theo trường mà Quick Job gửi, nhập tên khác, cùng số, địa chỉ công trình mới, không chọn customerId.
- So sánh customerId và customerName trên job với dữ liệu nhập. Đọc lại khách A và so địa chỉ trước, sau. Xem `phoneReuse`.
- Thử lại với khách chọn rõ ID, số dạng nội địa và +61, mất sóng rồi đồng bộ và trường hợp người dùng chọn tạo mới. Các biến thể mở rộng là tiêu chí sau sửa.

## Đối chứng khi mất phản hồi

Jest sử dụng hàng đợi của app, cách tạo hóa đơn tạm và cơ chế khôi phục của Zustand. Lớp lưu trữ native được thay thế trong Jest. Một cầu nối HTTP chỉ lắng nghe trên loopback chuyển nội dung POST /sync sang Fastify của cùng tài khoản thử. Đây là kiểm tra phối hợp logic app và Core.

Dùng dữ liệu theo mẫu Quick Job ngoại tuyến trên Free. Ghi lần lượt CREATE_JOB, UPDATE_STATUS tới IN_PROGRESS, UPDATE_NOTES, UPDATE_STATUS tới COMPLETED, CREATE_INVOICE và RECORD_CASH_PAYMENT. Giả lập mất phản hồi sau khi Core ghi thành công. Đọc lại dữ liệu lưu của hàng đợi rồi gửi lần nữa. Đối chiếu `appCore.droppedReply` với `retry` để phân biệt việc gửi lại hàng đợi và gửi lại hai POST khi đang online.

## Tra cứu các ca còn lại

| Mục | Thiết lập và quan sát | Khóa dữ liệu |
| --- | --- | --- |
| F04 | Dựng hóa đơn A$110 với trường paidCents là 3.000 (A$30). Hồ sơ khách còn nợ A$80. Today và chỉ số chờ thu của Earnings trả A$110. Hàm tạo dữ liệu xác nhận của app cũng trả A$110. Khi ghi nhận, sổ chỉ tăng đúng A$80. | `partial` · `appCore.display` |
| F05 | Gửi hai POST /jobs với cùng nội dung và cùng Idempotency-Key, sau đó thử tương tự với POST /customers. Mỗi cặp cho hai phản hồi 201 với hai ID khác nhau. Đây là mô phỏng gửi lại yêu cầu, chưa đo tần suất xảy ra trên thiết bị. | `retry` · `appCore.droppedReply` |
| F06 | Chạy đồng hồ thử tại thời điểm qua năm tài chính của tổ chức dùng Australia/Sydney. Hàng đợi mang thời điểm 13:59 UTC. Máy chủ lưu 14:01 UTC và báo cáo kỳ mới có A$110. Thời gian được mô phỏng. | `midnight` · `offlineTime` |
| F07 | Dựng nháp 10 ngày tuổi với hạn trả đã qua 3 ngày rồi phát hành. Kiểm tra thêm một hóa đơn đã phát hành 20 ngày, quá hạn 13 ngày. Cả hai vẫn SENT, lọc OVERDUE không có dòng. Hàm hiển thị chi tiết trả nhãn invoices.awaiting cho SENT đã qua hạn. | `due` · `recent` · `appCore.display` |
| F08 | Dùng PostgreSQL với created_at có đuôi .123456Z. Với giới hạn thực của app, Invoices trả 100 rồi 0 trên 101 dòng. Customers và Expenses trả 25 rồi 0 trên 26. Đối chứng giới hạn 1 cho hai dòng cùng thời điểm, Jobs trả đủ 1 rồi 1. | `pagination` · `realPages` |
| F09 | Gửi đồng thời hai PATCH /jobs/:id/reschedule cho cùng phiên bản. Cả hai trả 200 và version vẫn bằng 1. Chuyển sang IN_PROGRESS rồi gửi yêu cầu cũ, API tiếp tục trả 200 và giờ đã thay đổi. | `schedule` |
| F10 | Lưu ghi chú ban đầu. Máy A sửa khi mất mạng. Máy B lưu nội dung khác. Gửi UPDATE_NOTES từ A với thời điểm cũ hơn một phút. Máy chủ xác nhận SUCCESS và nội dung trên B bị thay thế. Phiên bản trước và sau khi B lưu cùng bằng 1. | `notes` |
| F11 | Tạo 31 thông báo. Đánh dấu 30 mục mới nhất đã đọc. Truy vấn đếm trả 1, trang mặc định trả 30 mục đã đọc. Gọi tiếp với offset=30 thấy đúng một mục chưa đọc. | `inbox` |
| F12 | Dựng A$110 lúc 23:59:59.999 tại Sydney. Today trả 0, Earnings tháng trả A$110. Tính riêng bằng date-fns với máy Brisbane vào 30/12/2026, khoản lúc 13:30 UTC ngày 27/12 đã sang thứ Hai ở Sydney nhưng vẫn là Chủ nhật ở Brisbane. | `todayEnd` · `week` |
| F13 | Phát hành hóa đơn cũ, tạo 25 nháp mới hơn rồi thu A$110 hôm nay. Earnings tuần có A$110. Trang /invoices?limit=25 chỉ chứa nháp, không còn dòng đủ điều kiện sau khi lọc. | `recent` · `realPages` |
| D1 | Trong thư mục cách ly không có .env, chỉ cung cấp cấu hình kết nối dữ liệu, Redis, khóa phiên và chế độ chạy. Cả development và production đều dừng ở bước xác thực cấu hình với mã thoát 1. Có 9 trường bắt buộc thuộc Firebase (3), Stripe (2), Twilio (3) và tra cứu ABN (1). | `boot` |
| D2 | Giả lập mỗi lần tra địa chỉ chờ 300 ms rồi không có kết quả. Bước kiểm tra địa chỉ trả 404, bước tạo job tra lại, tổng hai yêu cầu là 618 ms. Khi lưu PDF chờ 300 ms rồi lỗi, hóa đơn đã có trong DB ở mốc 125 ms nhưng phản hồi tạo mất 315 ms. | `optionalWait` · `manual` |

| Đối chứng | Quan sát | Khóa dữ liệu |
| --- | --- | --- |
| Free · mất phản hồi | Tạo job, bắt đầu, ghi chú, hoàn tất, lập hóa đơn rồi ghi tiền mặt. Bỏ phản hồi đầu sau khi máy chủ đã xử lý, khôi phục hàng đợi và gửi lại cả sáu mục. Còn đúng một job, một hóa đơn PAID, một dòng thu, một lượt hạn mức và không còn mục chờ. | `appCore.droppedReply` |
| Free · chuyển khoản thủ công | Hủy hóa đơn chưa thu, lập lại cho cùng job và xác nhận chuyển khoản hai lần. Hai lần trả 200, sổ có đúng một dòng A$110. Thử hủy sau khi thu trả 409. | `freeManual` |
| Solo · từ báo giá đến báo cáo | Khách chấp nhận liên kết thử qua Core. Job được xếp lịch, bắt đầu tại chỗ và hoàn tất dù không có tọa độ. Ghi mô tả, lập và phát hành hóa đơn, thu A$110, liên kết riêng hiện PAID. Chi phí A$11. Dữ liệu thử cho GST đầu ra A$10, đầu vào A$1 và chênh lệch A$9. | `manual` |
| Quyền và tệp | Free không ghi được chi phí và không xem được báo cáo thuế trong ca thử. Khi giả lập kho tệp lỗi, xuất PDF hóa đơn và PDF báo cáo cùng trả 503. Chức năng ghi dữ liệu thủ công vẫn hoạt động. | `manual` |
| Ký rồi thu khi kho tệp sẵn sàng | Đối chứng trên dịch vụ lưu trữ giả lập thành công. Ba bước đồng bộ xong, có chữ ký, hóa đơn PAID và đúng một dòng thu. | `appCore.normal` |
| Bằng chứng bằng chữ | PUT cùng nội dung hai lần, PUT nội dung khác rồi GET. Mã HTTP lần lượt 201, 200, 409, 200. | `freeManual` |

## Đọc routes.csv

Phân tích cây cú pháp TypeScript của các lời gọi trực tiếp trên đối tượng `api` trong `tradie-kite-app/src`. Chuẩn hóa tham số động thành `:id`, bỏ query string và đối chiếu thủ công đường dẫn xây dựng trong invoiceListRead và RescheduleJob. Dùng Fastify findRoute với UUID thử, lần lượt cho đường dẫn gốc và tiền tố `/api/v1`. Cột line là dòng đầu của lời gọi trên bản mã đã đo.

| Nhóm | Cách hiểu |
|---|---|
| core | Đọc hoặc ghi nghiệp vụ chính trên Core với phiên, dữ liệu và quyền hợp lệ. Có thể có tác vụ phụ sau khi lưu. |
| core-web | Core tạo liên kết. Khách cần truy cập web của TradieKite để sử dụng thực tế. |
| mixed | Một phần do Core xử lý, phần khác có nhánh tích hợp, tác vụ phụ, tệp hoặc yêu cầu xác minh. |
| provider | Kết quả đầy đủ của chức năng cần dịch vụ ngoài. Vẫn có thể kiểm tra lỗi và phương án nhập tay. |
| outside-launch | Nhóm tách khỏi đợt Free/Solo theo phạm vi đang áp dụng. |

Phân nhóm do người rà soát đánh giá cho từng tuyến. Phép đối chiếu tự động chỉ xác nhận phương thức và đường dẫn đã đăng ký. Chưa kiểm tra toàn bộ tổ hợp payload, trạng thái quyền, lỗi trả về, thư viện native, SDK, URL tải tệp trực tiếp hoặc mọi phương thức gọi gián tiếp.

## Cần xác nhận trên thiết bị sau sửa

- [ ] Trên iPhone thử, dùng việc giả hoàn toàn. Mất mạng, thêm việc, hoàn tất, lập hóa đơn và ghi nhận tiền thử. Tắt hẳn app rồi mở lại, đổi hồ sơ và trở lại. Hàng đợi và trạng thái chặn thu lần hai vẫn đúng.
- [ ] Chạy lại F01–F03 với hai phiên thử. Trong lúc đang đối soát, không hiện hành động thu hoặc nhắc nợ cho khoản chờ. Đổi tab và quay lại vẫn giữ đúng đối tượng.
- [ ] Dùng VoiceOver hoặc TalkBack và cỡ chữ lớn. Đọc được tên job, khách, số tiền và nguyên nhân chưa đồng bộ. Sau khi thử lại, tiêu điểm tới kết quả. Không dùng riêng màu để truyền đạt trạng thái.
- [ ] Kiểm tra Today và Jobs mở rồi quay lại từ Job Detail, giữ bộ lọc. Thử Back và vuốt cạnh trái. Xem thanh trượt ở cỡ chữ thường và lớn. Không hoàn tất việc thật.
- [ ] Tắt quyền định vị và làm chậm dịch vụ bản đồ. Tạo được việc bằng địa chỉ chữ, không có ghim giả. Khi có lại dịch vụ, xác nhận thứ tự các điểm dừng và cuộn Today trên máy thật.

Các ô trên để trống vì chưa chạy nghiệm thu thiết bị trong đợt audit này.
