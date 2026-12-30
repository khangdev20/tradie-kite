# TradieKite · Option B cho điện thoại

Mở [trình xem](index.html) ngay trong thư mục này. Chọn **Xem nhóm** để đối chiếu ba màn, hoặc chọn **Dùng thử** rồi bật **Vùng bấm**. Mũi tên trái và phải chuyển ảnh, Esc đưa bạn về nhóm hiện tại. Trên điện thoại có danh sách chọn màn ở đầu trang.

[Ảnh tổng quan](preview.jpg) · [Lịch và bản đồ](schedule.jpg) · [Báo giá đến hóa đơn](billing.jpg) · [Thu tiền và thu nhập](payment.jpg)

## Thử một ca thay vòi bếp

1. Ở [Today](index.html#today), đối chiếu ba số trên bản đồ với Jobs và Schedule. Mở ca số 1 ở Paddington.
2. Trong [Job details](index.html#job), chạm **Slide to finish job** một lần để xem trạng thái đã xong. Chọn **Generate invoice** và đối chiếu hai hạng mục của báo giá Q0148 trước khi xem bản nháp.
3. Trong [bản nháp](index.html#draft), chọn **Send invoice**, **Collect payment** rồi **Record cash payment**. Kiểm tra tên khách Sarah Mitchell, hóa đơn INV-0043 và số tiền trước khi xem biên nhận mẫu.
4. Chọn **Done** để xem tổng thu nhập sau khi thu tiền. Bấm **Xem nhóm** trong phần Thu nhập để đối chiếu hai thời điểm.

## Tám nhóm màn hình

| Nhóm | Ảnh gốc |
| --- | --- |
| [Lịch làm việc](index.html#group-day) | [Today](screens/today.webp) · [Jobs](screens/jobs.webp) · [Schedule](screens/calendar.webp) |
| [Khách hàng](index.html#group-clients) | [Customers](screens/customers.webp) · [Customer details](screens/customer.webp) · [New job](screens/newjob.webp) |
| [Báo giá](index.html#group-quotes) | [Quotes](screens/quotes.webp) · [Quote Q0148](screens/quote.webp) · [Job details](screens/job.webp) |
| [Lập hóa đơn](index.html#group-billing) | [Completed job](screens/complete.webp) · [New invoice](screens/builder.webp) · [Invoice draft](screens/draft.webp) |
| [Công nợ](index.html#group-ledger) | [Invoices · 9:41](screens/before.webp) · [Invoices · 10:04](screens/invoices.webp) · [Invoice INV-0043](screens/invoice.webp) |
| [Thu tiền](index.html#group-pay) | [Collect payment](screens/payment.webp) · [Cash confirmation](screens/cash.webp) · [Sample receipt](screens/receipt.webp) |
| [Thu nhập](index.html#group-income) | [Earnings · 9:41](screens/morning.webp) · [Paid invoice](screens/paid.webp) · [Earnings · 10:08](screens/earnings.webp) |
| [Tài khoản](index.html#group-account) | [Profile](screens/profile.webp) · [Settings](screens/settings.webp) · [Appearance](screens/appearance.webp) |

## Dữ liệu minh họa

Mỗi màn là một thời điểm cố định. Việc chuyển ảnh không ghi dữ liệu, gửi hóa đơn, liên lạc với khách, chỉ đường hay thu tiền. Các phần tử ngoài vùng bấm là minh họa. Bản đồ chỉ thể hiện thứ tự các điểm. Màu xanh dương dùng để đối chiếu bố cục B. Màn Appearance minh họa các lựa chọn chủ đề.

| Mốc ngày 30/12/2026 | Chờ thu | Đã thu hôm nay | Đã thu trong tuần |
| --- | ---: | ---: | ---: |
| 9 giờ 41 · Đang làm | $572.00 | $286.00 | $1,419.00 |
| 10 giờ 04 · Đã gửi hóa đơn | $1,057.00 | $286.00 | $1,419.00 |
| 10 giờ 06 · Có biên nhận mẫu | $572.00 | $771.00 | $1,904.00 |

Tất cả số tiền tính bằng AUD. Báo giá và hóa đơn đều gồm $220.00 vật tư, $220.91 công lắp và $44.09 GST, tổng cộng $485.00.

## Phạm vi và đối chiếu

Bộ này gồm 24 bản thiết kế và trạng thái, có Today làm mốc so sánh. Bố cục theo [Option B](../2026-12-30-tradiekite-concepts/README.md), dùng [bản đồ minh họa](../2026-12-30-tradiekite-concepts/artwork/route.svg), [nhận diện TradieKite](../../../tradie-kite-web/public/brand/) và [biểu tượng Phosphor](Phosphor-LICENSE.txt). Tham chiếu [quy tắc mobile](../../specs/2026-12-25-mobile-construction-style.md), [báo giá đã duyệt](../../decisions/2026-12-28-accepted-quote-to-payment.md), [thu nhập](../../decisions/2026-12-29-mobile-earnings-chart.md) và [xác nhận tiền mặt](../../decisions/2026-12-30-mobile-ux-audit-fixes.md).

Đã kiểm tra trình xem ở 320, 390, 820, 1024, 1280, 1440 và 1536 px trên Chromium và WebKit. Đã thử 104 vùng chuyển màn ở 390 px, phím mũi tên, Esc và một số ảnh chụp cây trợ năng. Kết quả chỉ áp dụng cho trình xem bản mẫu. Chưa triển khai vào ứng dụng.
