# ADR-0149 · Giảm sai sót khi nhận việc, xếp lịch và thu tiền trên TradieKite

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Chọn phương án A cho cả 16 tình huống trên iOS và Android. Triển khai theo ba đợt, nghiệm thu độc lập từng đợt.
- [x] Chặn tạo hóa đơn khi còn dòng nhập dở. Dùng cùng trạng thái tiền mặt chờ đồng bộ ở mọi lối thu tiền và nhắc nợ.
- [x] Gắn khách theo hồ sơ đã chọn, tách địa chỉ thi công và cho thợ biết trước ai có thể nhận liên kết vị trí.
- [x] Giữ nội dung chưa lưu khi quay lại. Phân biệt lưu nháp, phát hành, chia sẻ và thanh toán hóa đơn.
- [x] Dùng ngày trên thiết bị cho lịch làm việc và số việc hôm nay. Giữ ngày báo cáo doanh thu theo Sydney. Chỉ dời ca đủ điều kiện khi có mạng.
- [x] Giữ bố cục Option B, bốn tab, bottom dock và Appearance. Lối tắt chỉ áp dụng bộ lọc đích một lần.

## Serious impacts

- [x] Thợ có thể bỏ sót tiền vật tư hoặc nhắc khách trả khoản đã thu. Yêu cầu xử lý dòng dở và khóa hành động thu, nhắc nợ khi chưa đối soát.
- [x] Khách có thể bị sửa nhầm liên hệ hoặc nhận vị trí của thợ. Xác nhận khi đổi khách, kiểm tra số trùng và hiển thị người nhận trước khi khởi hành.
- [x] Thợ có thể mất ghi chú, báo giá hoặc chữ ký khi quay lại. Chặn thoát khi còn thay đổi, cho phục hồi và yêu cầu xác nhận riêng trước khi bỏ.
- [x] Hai người có thể dời cùng một ca. Kiểm tra lại lịch trước và sau khi lưu, báo thay đổi phát hiện được. API hiện tại vẫn có khoảng thời gian hai yêu cầu có thể ghi đè nhau.
- [x] Người đổi hồ sơ có thể thấy dữ liệu của hồ sơ trước. Kiểm tra lại tài khoản, hồ sơ và quyền sau mỗi lần tải, bỏ qua phản hồi cũ.

## Metadata

- **Date created** 2026-12-30 · Australia/Brisbane · TRAD-154
- **Scope of impact** `tradie-kite-app` · Today, Jobs, Schedule, Customers, Quotes, Invoices, Expenses, Offline & sync và Notifications trong app.
- **Related spec** [Hướng dẫn sản phẩm](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md) · [UI native](../specs/2026-12-02-ui-native-package.md) · [Thiết kế mobile](../specs/2026-12-25-mobile-construction-style.md) · [Chi phí và thuế](../specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md)
- **Bằng chứng TRAD-153** [Báo cáo và vị trí mã nguồn](../design/2026-12-30-mobile-field-audit/README.md) · [16 so sánh tương tác](../design/2026-12-30-mobile-field-audit/index.html) · [Cách tái hiện](../design/2026-12-30-mobile-field-audit/checks.md)

## 1. Context & Problem to Solve

Thợ nhập thêm vật tư ngay trước khi khách ký, nhận tiền mặt ở nơi mất sóng và đổi giờ hẹn giữa hai công trình. Có lúc ứng dụng hiển thị một lựa chọn nhưng lưu dữ liệu khác. Có lúc thợ đã thao tác xong mà màn tiếp theo vẫn mời làm lại. Ưu tiên sửa những sai lệch khó phát hiện hoặc khó khôi phục trước.

Đã chạy lại 16 ca hiện trạng trong 7 nhóm Jest ở múi giờ Brisbane. Các ca dùng dữ liệu mẫu và mô phỏng thao tác ghi, gửi, chia sẻ và điều hướng. Kết quả xác nhận hành vi hiện tại. Chưa đo tần suất ngoài thực địa hoặc kiểm chứng phương án đề xuất trên thiết bị. Các liên kết đánh số bên dưới mở minh họa tương ứng.

Giữ [phạm vi Free/Solo](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [Option B](2026-12-30-mobile-option-b-app-wide.md), [tuyến đường Today](2026-12-30-mobile-today-stop-routes.md) và [năm danh sách gọn](2026-12-30-mobile-compact-lists.md). Giữ thẻ Ready for jobs, biểu tượng thẻ trên Collect, đồng hồ quá hạn cạnh tên khách và khoảng trống dành cho dock. Không đổi web, API, cơ sở dữ liệu, gói dịch vụ, nhà cung cấp, thư viện hay cách tính tiền.

## 2. Proposed Options & Trade-offs

### Phương án A · Sửa ngay tại nơi thợ đang thao tác (đề xuất)

Hiển thị thông tin ảnh hưởng đến quyết định cạnh nút tương ứng. Chỉ hỏi thêm khi có lựa chọn chưa rõ hoặc thao tác có thể mất dữ liệu. Tái sử dụng biểu mẫu, danh sách, điều hướng, kiểm tra quyền và hàng đợi sẵn có. Một lần chạm lại sau lỗi phải tiếp tục trên đúng đối tượng và giữ khóa chống ghi lặp hiện hành.

#### Đợt 1 · Lưu đúng người, ngày và số tiền

##### [01 · Tính đủ vật tư trước khi lập hóa đơn](../design/2026-12-30-mobile-field-audit/index.html#case-01)

Ở cả Invoice và InvoiceBuilder, kiểm tra dòng đang thêm hoặc sửa tại nút tạo và trong hàm xử lý. Khi có dữ liệu chưa áp dụng, cho **Add item** hoặc **Cancel item**, hiện tổng dự kiến và đưa tiêu điểm tới ô thiếu. Giữ nội dung khi lưu lỗi. Tôn trọng GST và các dòng khóa theo [báo giá đã chấp nhận](2026-12-28-accepted-quote-to-payment.md).

**Nghiệm thu** — Dùng mẫu tắt GST, tiền công A$95 và vật tư A$15.50. Khi dòng còn dở, app chưa gửi yêu cầu, xếp hàng hay mở màn ký. Chọn thêm phải lưu hai dòng với tổng A$110.50. Chọn hủy giữ A$95. Thử cả trực tuyến, ngoại tuyến và nhấn hai lần.

##### [02 · Đổi khách mà không gắn nhầm liên hệ](../design/2026-12-30-mobile-field-audit/index.html#case-02)

Từ Customers → New job, hiện tên và điện thoại của khách đã liên kết trong một hàng chỉ đọc. **Change customer** mở tìm kiếm theo tên hoặc số. Chỉ thay liên kết sau khi xác nhận. Tách tạo khách, sửa hồ sơ và sửa địa chỉ thi công. Khi nhập khách mới, bỏ ID cũ và cảnh báo trước khi lưu nếu có số trùng hoặc chưa thể kiểm tra ngoại tuyến vì máy chủ có thể cập nhật khách theo số.

**Nghiệm thu** — Chọn B thay A thì ID, tên và số đều thuộc B, kể cả khi đồng bộ sau. Hủy chọn giữ A và nội dung công việc. Đổi địa chỉ công trình không sửa A. Khi số trùng, cho chọn hồ sơ đã có hoặc sửa lại số trước khi tiếp tục. Thử cả hai người trùng tên.

##### [03 · Giữ ngày đã chọn từ Schedule](../design/2026-12-30-mobile-field-audit/index.html#case-03)

Truyền ngày lịch địa phương dạng `YYYY-MM-DD` từ ô ngày sang New job. Chọn giờ trên ngày đó, hiện ngày và khoảng giờ cạnh **Save job**. Giữ lựa chọn qua lỗi nhập liệu và khi quay lại. Nếu giờ không hợp lệ, yêu cầu chọn lại. Mở trực tiếp từ Jobs vẫn dùng mặc định hiện tại.

**Nghiệm thu** — Chọn 10/01/2030, nhập giờ, sửa một lỗi rồi lưu. Cả `scheduledAt` quy về giờ địa phương lẫn ngày hiển thị khi về lịch đều là 10/01. Thử thêm lúc chuyển tháng, chuyển năm và qua nửa đêm.

##### [04 · Đã nhận tiền mặt, đang chờ đồng bộ](../design/2026-12-30-mobile-field-audit/index.html#case-04)

Đối chiếu `RECORD_CASH_PAYMENT` theo hồ sơ, ID tạm và ID máy chủ ở danh sách, chi tiết, menu và màn thanh toán. Thay **Collect** bằng **Cash · Waiting to sync** có lối xem đồng bộ. Chặn thu lại, gửi liên kết thu tiền và nhắc nợ, kể cả từ màn đang mở. Giữ [khóa Tap to Pay](2026-12-29-tap-to-pay-recovery.md) và tổng tiền máy chủ. Chỉ hiện Paid sau xác nhận.

**Nghiệm thu** — Nhận tiền khi mất mạng, mở lại app rồi đồng bộ qua lúc đổi ID. Chỉ hóa đơn tương ứng bị khóa. Mất phản hồi hoặc hết lượt thử phải có lối đối soát ở mục 14. Tải lại tình trạng thanh toán trước khi mở khóa. Khi xác nhận thành công, số tiền chỉ được ghi một lần.

#### Đợt 2 · Biết điều gì sẽ được gửi và giữ phần đang làm

##### [05 · Nói rõ tác dụng của thao tác khởi hành](../design/2026-12-30-mobile-field-audit/index.html#case-05)

Với ca `UPCOMING` đủ quyền theo dõi và có mạng, hiện tên, số rút gọn và khả năng gửi SMS kèm liên kết vị trí trước khi vuốt. Theo [ADR-0186](2027-01-02-mobile-trip-tap-confirmation.md), người không vuốt được có thể chạm hoặc kích hoạt chính thanh này để mở hộp xác nhận. **Start work now** nêu rõ chuyển thẳng sang `IN_PROGRESS` tại chỗ, không theo dõi. Giữ [điều kiện chia sẻ vị trí](complete/2026-12-13-customer-live-tracking-completion.md).

**Nghiệm thu** — Hủy hoặc bắt đầu tại chỗ không gọi khởi hành. Thiếu số thì không hứa gửi. Phân biệt `smsSent` đúng, sai và chưa rõ, không suy diễn khách đã nhận hoặc tự gửi lại khi mất phản hồi.

##### [06 · Bảo vệ ghi chú chưa lưu](../design/2026-12-30-mobile-field-audit/index.html#case-06)

Khi Back, vuốt hoặc chuyển màn làm mất trình sửa, lưu ngay bản mới nhất kể cả khi chưa hết 1,5 giây chờ tự lưu. Nếu lỗi, cho thử lại, tiếp tục sửa, giữ nháp trong phiên hoặc xác nhận bỏ. Tách nháp theo tài khoản, hồ sơ và việc. Nói rõ nháp trong bộ nhớ mất khi kết thúc phiên. Xóa nháp khi lưu thành công, xác nhận bỏ hoặc đăng xuất. Khi ngoại tuyến, chỉ báo đã lưu trên máy sau khi ghi thành công vào hàng đợi cục bộ. Không tự đưa lỗi từ chối quyền vào hàng đợi.

**Nghiệm thu** — Cho lần lưu đầu hết thời gian, sửa tiếp, giữ nháp rồi mở lại cùng việc trong phiên. Bản mới nhất còn nguyên dù phản hồi cũ về muộn. Thử cả ghi chú rỗng, lỗi ghi cục bộ, chuyển hồ sơ và đăng xuất. Giữ điều kiện lưu trước khi [tạo hóa đơn từ ghi chú](2026-12-29-openai-invoice-line-suggestions.md).

##### [07 · Hủy đổi khách vẫn còn báo giá](../design/2026-12-30-mobile-field-audit/index.html#case-07)

Giữ khách, việc và các dòng báo giá trong trình sửa khi mở bộ chọn. Back trong bộ chọn chỉ đóng bộ chọn. Khi xác nhận đổi khách mới gỡ việc không còn phù hợp và yêu cầu chọn lại nếu cần. Hỏi trước khi thoát hẳn với nội dung chưa lưu. Giữ [quyền sửa theo trạng thái báo giá](2026-12-28-quotes-and-customer-decisions.md).

**Nghiệm thu** — Với báo giá mới và bản nháp đang sửa, Change → Back giữ Sam, việc, số lượng, giá và thuế. Chọn khách khác không giữ việc của Sam. Thử thoát, hủy thoát và lưu lại sau lỗi.

##### [08 · Phân biệt phát hành và chia sẻ hóa đơn](../design/2026-12-30-mobile-field-audit/index.html#case-08)

Máy chủ có thể đặt `SENT` và hạn thanh toán trước khi mở bảng chia sẻ. Hiện **Issued** cho mốc đó. Khi hủy, lấy liên kết lỗi hoặc chưa rõ kết quả, giữ lời giải thích và **Share again** ngay trong chi tiết nếu còn đủ quyền. Dùng lại [luồng lấy liên kết](2026-12-28-invoice-payment-links-and-receipts.md) cho đúng ID, không lưu liên kết, không tự gửi. Ưu tiên khóa ở mục 04.

**Nghiệm thu** — Hủy rồi chia sẻ lại chỉ phát hành một lần, giữ ngày đến hạn và lịch sử. Nếu mất phản hồi phát hành, đọc lại trạng thái trước khi thử tiếp. Không báo đã giao cho khách dựa vào kết quả bảng chia sẻ.

#### Đợt 3 · Tìm đúng lịch, công trình và chứng từ

##### [09 · Gợi ý đúng giờ sẽ lưu](../design/2026-12-30-mobile-field-audit/index.html#case-09)

Giữ cách làm tròn giờ. Đổi **In 1 hr** thành giờ đích, thêm ngày nếu sang ngày khác. Tính lại gợi ý khi app trở về từ nền và khi chạm. Nếu mốc vừa thay đổi, cho xem giờ mới trước khi chọn. Giữ giờ nhập tay và ngày từ mục 03 cho đến khi thợ chủ động thay đổi.

**Nghiệm thu** — Lúc 08:01, nút hiện 09:30 và chọn đúng 09:30. Lúc 23:45, mốc tương ứng ghi 01:00 ngày mai. Thử mở lâu qua mốc nửa giờ và thêm từ lịch tuần sau.

##### [10 · Dời giờ hẹn ngay trong chi tiết việc](../design/2026-12-30-mobile-field-audit/index.html#case-10)

Hiện **Reschedule** cạnh giờ của ca đã hẹn `UPCOMING` đủ quyền và đã đồng bộ. Yêu cầu mạng. Cho so sánh ngày giờ cũ và mới, ghi rõ khách chưa được báo. Đọc lại việc ngay trước khi gọi [`PATCH /jobs/:id/reschedule`](../../tradie-kite-api/src/routes/jobs/index.ts#L361). Nếu giờ, trạng thái hoặc quyền đã đổi, dừng để thợ xem lại. Giữ riêng luồng `/schedule` cho yêu cầu chưa chốt lịch.

**Nghiệm thu** — Dời ca thủ công 09:00 sang 13:00 hoặc sang ngày khác. Cùng ID, thời lượng, ghi chú và chứng từ. Tải lại Jobs, Schedule, Today và các điểm dừng sau xác nhận. Không gửi SMS, không xếp hàng dời lịch. Khi hết thời gian chờ, đối chiếu lại trước khi cho thử lại. Kiểm tra cả ca đã bắt đầu trên máy khác.

##### [11 · Thống nhất hôm nay trên các màn công việc](../design/2026-12-30-mobile-field-audit/index.html#case-11)

Thay **riêng ranh giới ngày của Jobs today** ở [ADR-0143 mobile, mục 05](2026-12-30-mobile-ux-audit-fixes.md). Dùng từ đầu ngày địa phương đến trước đầu ngày kế tiếp trên thiết bị cho Schedule, New job, Today, điểm dừng, số đếm và bộ lọc Jobs. Giữ thời điểm gốc và điều kiện trạng thái của từng màn. Tính lại khi đổi ngày, đổi múi giờ hoặc mở lại app. Hồ sơ hiện chưa có múi giờ làm việc chuẩn.

Đếm và lọc Jobs today từ cùng tập việc đã đọc đủ trang, gộp ID cục bộ đúng hồ sơ. Có dữ liệu thiếu hoặc cũ thì ghi rõ và cho tải lại. Tránh hiển thị số 0 hoặc kết luận đã xong ngày khi chưa biết. [Thống kê doanh thu](../../tradie-kite-api/src/routes/tradies/handler.ts#L17) vẫn theo Sydney. Ghi rõ múi giờ cạnh các chỉ số khi hai nơi khác nhau.

**Nghiệm thu** — Lúc 08:00 ngày 30/12/2026 ở Brisbane, ca 23:30 hôm đó thuộc 30/12 trên cả ba màn. Khi chuyển máy sang Sydney, cùng ca thuộc 31/12. Chạm số đếm mở đúng tập việc. Thử mùa đông, ngày đổi giờ mùa hè, qua nửa đêm và dữ liệu chờ đồng bộ.

##### [12 · Xem lại hóa đơn khi khách chưa ký](../design/2026-12-30-mobile-field-audit/index.html#case-12)

Sau khi tạo thành công, **Review invoice**, **Sign later** và Back từ màn ký đưa về đúng bản đã lưu ở chế độ xem. Nếu đang có nét ký, cho tiếp tục hoặc xác nhận bỏ nét trước khi rời. Giữ đường quay về Jobs hoặc Invoices và cho ký tiếp theo quyền. Với ID tạm, hiện bản đã lưu trên máy cùng trạng thái đồng bộ.

**Nghiệm thu** — Tạo A$95 rồi quay lại từ màn ký ở cả hai lối vào. Không thể tăng thành A$190 trên biểu mẫu đã khóa. Sau đồng bộ vẫn một hóa đơn A$95. Không tự phát hành, bỏ qua điều kiện chữ ký hay thu tiền.

##### [13 · Phân biệt công trình khi gắn chi phí](../design/2026-12-30-mobile-field-audit/index.html#case-13)

Trong **Link job** và hàng đã chọn, hiện ngày, khu vực và địa chỉ ngắn cùng tên việc. Khi trùng hoặc thiếu thông tin, thêm giờ hoặc mã tham chiếu phân biệt được. Tìm trong dữ liệu sẵn có. Giữ **No job**, tải thêm và lựa chọn hợp lệ khi ngoại tuyến.

**Nghiệm thu** — Hai dòng Job for Mia ở Milton và Toowong phân biệt được cả bằng mắt và khi nghe đọc. Chọn Toowong, đóng bộ chọn và lưu chi phí. Kiểm tra đúng ID sau khi đổi ID tạm và khi việc nằm ngoài trang đầu.

##### [14 · Chỉ rõ thay đổi nào cần xử lý trong Offline & sync](../design/2026-12-30-mobile-field-audit/index.html#case-14)

Mỗi hàng cho biết loại thay đổi, việc hoặc mã chứng từ, giờ và trạng thái. Dùng cùng ngưỡng `MAX_RETRIES` với hàng đợi. Cho xem đối tượng liên quan nếu có quyền. **Sync now** thử lại theo hồ sơ và thứ tự phụ thuộc hiện tại. Tách thao tác bỏ dữ liệu, xác nhận kèm số mục sẽ mất. Ẩn nội dung ghi chú và lỗi kỹ thuật.

**Nghiệm thu** — Một mục lỗi một lần còn chờ, mục lỗi năm lần đã dừng tự thử và cần xử lý. Thử lại không đảo thứ tự, đổi khóa chống ghi lặp hay tác động hồ sơ khác. Hủy bỏ nhóm phải giữ nguyên dữ liệu.

##### [15 · Mở đúng hóa đơn từ thông báo nhận tiền](../design/2026-12-30-mobile-field-audit/index.html#case-15)

Cho **View invoice** trên thông báo trong app cả đã đọc và chưa đọc. Dùng `invoiceId` để đọc lại hóa đơn với quyền hiện tại, kiểm tra lại hồ sơ khi có kết quả rồi mở chi tiết. Đánh dấu đã đọc độc lập với mở hóa đơn. Không tự chuyển hồ sơ hay suy ra ID từ số hóa đơn.

**Nghiệm thu** — Đang lọc Unpaid vẫn mở được đúng hóa đơn đã trả. Back về Notifications, giữ bộ lọc cũ. Thiếu ID, mất mạng, mất quyền hoặc đổi hồ sơ khi đang tải thì vẫn cho đọc thông báo hợp lệ, giải thích vì sao chưa mở được và không lộ dữ liệu khác.

##### [16 · Review invoices mở đúng nhóm cần xử lý](../design/2026-12-30-mobile-field-audit/index.html#case-16)

Từ **All done for today**, truyền yêu cầu xem hóa đơn một lần. Đọc đủ các trang trong hồ sơ, gộp nháp cục bộ theo ID và phân nhóm bằng trạng thái. Chỉ có `DRAFT` thì mở **Drafts**. Chỉ có `SENT` hoặc `OVERDUE` thì mở **Unpaid**. Có cả hai thì cho chọn với số lượng từng nhóm. Không suy ra số nháp từ tiền phải thu. **Outstanding** vẫn vào Unpaid.

**Nghiệm thu** — Một nháp phải hiện ngay dù tab đang có từ khóa và bộ lọc cũ. Thử riêng hai nhóm, hỗn hợp, không còn mục nào và dữ liệu thiếu. Nếu chưa rõ, cho thử lại hoặc chọn nhóm không kèm số. Khi rỗng thật, cập nhật Today. Khi vào từ lối tắt, xóa từ khóa và bộ lọc cũ gây ẩn kết quả, đưa danh sách về đầu rồi xóa yêu cầu. Chạm tab thủ công giữ lựa chọn hiện tại. Không làm mất biểu mẫu đang sửa.

#### Đánh đổi và giới hạn của phương án A

Thợ tiếp tục làm việc ở màn quen thuộc. Bước xác nhận chỉ xuất hiện khi cần bảo vệ dữ liệu hoặc làm rõ lựa chọn. Đổi lại, ứng dụng phải đối chiếu bản cục bộ với máy chủ và đôi khi cần tải thêm trước khi đưa ra con số. Tái sử dụng lần đọc danh sách đang có, tránh gọi lại theo từng hàng hoặc mỗi lần cuộn.

Ngày làm việc đi theo thiết bị nên hai máy ở hai múi giờ có thể nhóm cùng một ca vào hai ngày. API dời lịch chưa kiểm tra phiên bản trong lúc ghi. Kiểm tra trước và sau chỉ giúp phát hiện một số xung đột. Bản nháp ghi chú trong phiên không bảo đảm phục hồi sau khi hệ điều hành đóng app. Nếu cần bảo đảm mạnh hơn, phải xét riêng thay đổi dữ liệu và đồng bộ.

### Phương án B · Thêm bước rà soát riêng trước khi hoàn tất

Giữ cùng quy tắc dữ liệu, khóa thu tiền, bảo vệ nội dung và đích điều hướng. Gom việc kiểm tra khách, địa chỉ, giờ, tổng tiền và người nhận vào màn xác nhận riêng cho từng luồng tạo việc, lập hóa đơn và khởi hành. Ưu điểm là có nhiều chỗ đối chiếu trước quyết định khó sửa. Mỗi lần làm việc đơn giản cũng thêm một lượt chuyển màn, thêm trạng thái cần phục hồi khi Back và dễ khiến thợ bấm qua theo thói quen. Vì vậy ưu tiên A. Cả hai phương án đều giữ thiết kế Option B của ADR-0145.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Dùng `accessibilityRole` cho tiêu đề, nút và trường nhập theo thứ tự màn → nhóm → dòng. Đặt `accessibilityLabel` cho mọi nút biểu tượng, `accessibilityHint` cho tác động gửi vị trí, bỏ dữ liệu hoặc chuyển bộ lọc và `accessibilityState` cho trạng thái chọn, bận, bị khóa.
- VoiceOver và TalkBack đọc được khách, địa chỉ đủ phân biệt, ngày giờ, số tiền và trạng thái. Tách vùng mở chi tiết khỏi nút hành động. Đọc thay đổi kết quả một lần, không lặp sau mỗi lần vẽ lại. Lỗi có hướng xử lý còn hiện sau thông báo.

### 3.2. Keyboard & Navigation

- Thứ tự Tab và Shift+Tab theo trình tự đọc, tiêu điểm luôn thấy được khi bật bàn phím. Enter hoặc Space kích hoạt đúng nút. Không thêm phím tắt toàn cục. Có cách kích hoạt không cần vuốt với cùng thông tin và mức xác nhận.
- Giữ tiêu điểm trong bảng chọn hoặc hộp thoại. Escape, Back Android và vuốt iOS đóng lớp trên cùng, tôn trọng điều kiện giữ nháp và trả tiêu điểm về nút mở. Khi nhập sai, đưa đến trường lỗi đầu tiên. Sau khi thử lại, đưa đến kết quả hoặc bước tiếp theo.

### 3.3. Visual, Cognitive & Motor

- Dùng token theo Appearance. Kiểm tra WCAG AA với chữ thường tối thiểu 4,5:1, chữ lớn và thành phần tương tác 3:1. Trạng thái có chữ hoặc biểu tượng kèm nhãn, kể cả khi màu nhấn thay đổi.
- Vùng chạm tối thiểu 44 × 44 pt trên iOS và 48 × 48 dp trên Android. Ưu tiên 48 cho thao tác một tay. Tách nút bỏ dữ liệu khỏi thử lại. Cho xuống dòng ở cỡ chữ 200%, không che tổng tiền, ngày, cảnh báo, nút cuối hoặc tiêu điểm sau dock và bàn phím.
- Tôn trọng Reduce Motion của hệ điều hành. Không yêu cầu nhìn chuyển động để hiểu kết quả. Dùng i18next cho cả `en-AU` và `zh-Hans`, gồm thông báo lỗi và nhãn trợ năng.

## 4. Verification Plan

- [x] Sau khi duyệt, viết kiểm thử hồi quy theo các tiêu chí 01–16. Dùng dữ liệu của ca hiện trạng, đổi kỳ vọng sang hành vi đích. Tách kiểm thử theo đợt 01–04, 05–08 và 09–16.
- [x] Sau mỗi đợt, từ `tradie-kite-app` chạy `npm run type-check`, `npm run lint` với 0 lỗi và `npm test -- --runInBand`. Chạy lại các đợt trước. Dùng dữ liệu mẫu, mô phỏng SMS, chia sẻ và thanh toán.
- [x] Thử mất mạng, kết nối lại, phản hồi muộn, chạm hai lần, đổi hồ sơ, thay đổi quyền và đăng xuất. Đối chiếu ID, tổng, ngày và số lần ghi. Kiểm tra Brisbane và Sydney ở cả hai mùa.
- [ ] Trên iOS và Android, thử màn nhỏ 320–360, chữ thường và 200%, hai ngôn ngữ, các màu Appearance, một tay, bàn phím ngoài, VoiceOver, TalkBack và Reduce Motion. Lưu bằng chứng trước và sau theo số mục.
- [ ] Chỉ chuyển đợt sau khi các mục trong đợt đạt tiêu chí. Nếu có sai tiền, sai hồ sơ hoặc mất nội dung, dừng phát hành và hoàn tác thay đổi của đợt liên quan. Giữ nguyên hàng đợi và chứng từ đã ghi. Không có thay đổi web cần kiểm tra Playwright.

### Kết quả triển khai · 30/12/2026

- **TRAD-155** · Đã triển khai các mục 01–16 trên ứng dụng. Các nhóm được phát triển song song và kiểm tra hồi quy theo từng đợt. Đã sửa các lỗi phát hiện khi tích hợp, gồm trạng thái tiền mặt khi mở lại hóa đơn từ danh sách cũ và xung đột giữa khởi hành và dời giờ trên cùng máy.
- **Bản kiểm tra cuối** · TypeScript đạt, ESLint không có lỗi và còn 11 cảnh báo trong các tệp ngoài phần thay đổi. Jest đạt 802/802 ca thuộc 72 bộ. Đã kiểm tra riêng mốc nửa đêm, mùa hè và mùa đông với `Australia/Brisbane` và `Australia/Sydney`.
- **[Ảnh và các thao tác đã kiểm tra](../design/2026-12-30-mobile-field-ux/README.md)** · iPhone SE mô phỏng và Android 360 dp, dùng dữ liệu mẫu. Chưa kiểm tra thủ công đầy đủ bằng VoiceOver, TalkBack, bàn phím ngoài và trên thiết bị thật. Chưa phát hành.
- **Giới hạn** · Nháp ghi chú chỉ tồn tại trong phiên. Ứng dụng kiểm tra lại người nhận trước khi khởi hành và giờ hẹn trước khi dời. API chưa khóa thay đổi từ máy khác giữa lúc kiểm tra và ghi.

## 5. Human Sign-off

- **Decision** `APPROVED` · Phương án A, cả ba đợt
- **Approver** Chủ dự án, xác nhận trong hội thoại
- **Date approved** 2026-12-30
- **Notes / Attached conditions** “Duyệt ADR-0149 phương án A, triển khai cả 3 đợt luôn nhé.” · TRAD-155
