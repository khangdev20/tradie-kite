# Năm danh sách sau khi áp dụng ADR-0148

[Quyết định đã duyệt](../../decisions/2026-12-30-mobile-compact-lists.md) · [Minh họa trước khi triển khai](README.md) · TRAD-141 · 30/12/2026

Ảnh chụp từ các màn React Native của ứng dụng trên iPhone 14 Simulator và Android Emulator. Ứng dụng dùng dữ liệu mẫu riêng cho từng tình huống, kết nối qua bộ giả lập API cục bộ. Tên, liên hệ và số tiền trong ảnh đều là ví dụ. Không gửi lời mời, thu tiền hay xóa dữ liệu thật.

## Invoices

| [Một hóa đơn quá hạn](after/ios-invoice.webp) | [Hai hóa đơn quá hạn](after/ios-duo.webp) | [Tìm 0009 trên Android](after/and-searched.webp) |
| --- | --- | --- |
| <img src="after/ios-invoice.webp" width="270" alt="Ba hóa đơn, mỗi hàng có mã và hạn. Có một khoản trễ 17 ngày."> | <img src="after/ios-duo.webp" width="270" alt="Hai hóa đơn quá hạn tổng 535,98 AUD. Hai hóa đơn còn lại chung hạn 3 tháng 1."> | <img src="after/and-searched.webp" width="270" alt="Một kết quả cho 0009 giữ số ngày trễ, hạn, mã và Collect."> |

Ở 390 × 844 pt, cả ba nút Collect, tên khách, mã, hạn và số tiền đều nằm trên dock. Hóa đơn $281.05 chỉ hiện số tiền này một lần. Ở mẫu bốn hóa đơn, hai khoản quá hạn có tổng $535.98, tổng cần thu toàn hồ sơ vẫn là $799.98. Khi tìm kiếm còn một kết quả, phần tổng và tiêu đề nhóm được ẩn.

## Đối chiếu năm màn

| Màn | iOS · 390 pt | Android · khoảng 411 dp | iOS · chữ trợ năng lớn | Android · 320 dp, chữ 200% |
| --- | --- | --- | --- | --- |
| Jobs | [Lịch trong ngày](after/ios-jobs.webp) | [Needs response](after/and-jobs.webp) | [Giờ hẹn](after/ios-large-job.webp) | [Directions và Call](after/and-job-l.webp) |
| Invoices | [Ngày ở từng hàng](after/ios-invoice.webp) | [Ba hóa đơn](after/and-invoice.webp) · [Bốn hóa đơn](after/and-duo.webp) | [Số tiền dài](after/ios-large.webp) | [Tổng xếp dọc](after/and-inv-l.webp) |
| Quotes | [Hạn báo giá](after/ios-quotes.webp) | [Ngày tạo](after/and-quotes.webp) | [Trạng thái](after/ios-large-quo.webp) | [Ngày có nhãn](after/and-quo-l.webp) |
| Customers | [Hai người trùng tên](after/ios-customers.webp) | [Nguồn khách](after/and-customers.webp) | [Tìm kiếm](after/ios-large-cus.webp) | [Liên hệ và Invite](after/and-cus-l.webp) |
| Expenses | [Tổng tháng và GST](after/ios-expenses.webp) | [Biên lai và xóa](after/and-expenses.webp) | [Tổng xếp dọc](after/ios-large-exp.webp) | [GST](after/and-expenses200scroll.webp) · [Khoản cuối](after/and-expenses200end.webp) |

| Jobs | Quotes | Customers | Expenses |
| --- | --- | --- | --- |
| <img src="after/ios-jobs.webp" width="230" alt="Lịch ba ca hôm nay và một yêu cầu chưa hẹn giờ."> | <img src="after/ios-quotes.webp" width="230" alt="Báo giá chờ trả lời có hạn hiệu lực. Các trạng thái khác ghi ngày tạo."> | <img src="after/ios-customers.webp" width="230" alt="Hai khách tên Mia Carter có số điện thoại và khu vực khác nhau."> | <img src="after/ios-expenses.webp" width="230" alt="Hai khoản cùng ngày dùng chung tiêu đề. Khoản còn lại ghi ngày bên cạnh loại chi phí."> |

## Kiểm tra thao tác và khả năng tiếp cận

- **Jobs** giữ số điểm khi lọc, giữ nhóm yêu cầu cần trả lời dù chỉ có một yêu cầu. Kiểm thử tách thao tác chỉ đường và gọi điện khỏi mở việc.
- **Invoices** giữ mốc ngày theo trạng thái chứng từ. Kiểm thử khoảng ngày, tìm kiếm, phân trang, số tiền quá hạn sau lọc, mã và quyền thu. Trên bản JavaScript Debug, AI Invoice xuất hiện một lần, ngoài vùng cuộn của bộ lọc. Ở 320 pt hoặc chữ lớn, nút nằm riêng. Mở tìm kiếm sẽ ẩn nút.
- **Quotes** thử hai báo giá trùng khách, số tiền, trạng thái và hạn. Chỉ thêm ngày tạo khi ngày này giúp phân biệt. Kiểm tra đích mở theo ID.
- **Customers** kiểm tra chuyển từ 10 sang 11 kết quả, lọc nguồn, email thay điện thoại, khách trùng tên, đổi hồ sơ và bảng chia sẻ. Khi lọc, nhãn trợ năng vẫn đọc nguồn.
- **Expenses** kiểm tra khoản 25 và 26 cùng ngày qua hai trang, GST, ngoại tuyến, khoản chờ đồng bộ, quyền và danh sách trống. Trên Android, mở [xác nhận xóa](after/and-delete.webp), dùng Back để hủy và kiểm tra khoản chi vẫn còn. Đổi cỡ chữ khi đang mở danh sách rồi cuộn đến khoản cuối.
- **Android** đo các nút có trong cây trợ năng của cả năm màn tại mật độ 420 dpi. Cạnh ngắn nhất là 126 px, tương ứng 48 dp. Ở khoảng 430 dp, bật TalkBack và dùng Tab trên trình giả lập. Tiêu điểm đi từ Search qua dock rồi tới phần tổng và bộ lọc. Sau đó [hàng hóa đơn](after/key-12.webp) và [Collect](after/key-13.webp) nhận tiêu điểm riêng, rồi mới tới hóa đơn tiếp theo. Giữ nguyên dock theo ADR. Đã kiểm tra khi tắt hoạt ảnh Android.
- **Appearance** đã xem các mẫu [Blue](after/ios-dark.webp), [Forest](after/ios-zh.webp), [Hi-Vis](after/ios-hivis.webp), [Tokyo Night](after/ios-tokyo.webp), [Nord](after/ios-nord.webp), [Dracula](after/ios-dracula.webp) và [Solarized](after/ios-solarized.webp). Ảnh có cả giao diện sáng, tối, tiếng Anh Úc và tiếng Trung giản thể.

## Kết quả tự động

| Lệnh | Kết quả |
| --- | --- |
| `npm run type-check` | Đạt |
| `npm run lint` | 0 lỗi, 11 cảnh báo trong App, TradieMapView, location và polyline, ngoài phạm vi thay đổi |
| `npm test -- --runInBand` | 69 bộ, 726 bài đạt |
| `npm run check:contrast` trong `packages/ui-native` | Đạt trên 14 bảng màu sáng và tối của 7 chủ đề |

**Giới hạn.** Ảnh dùng ứng dụng native Debug với gói JavaScript `dev: false`. Đã thử riêng nhánh `dev: true` trên iOS. Chưa đóng gói bản Release để phân phối. Chưa kiểm tra trọn luồng trên thiết bị thật, VoiceOver, nội dung giọng đọc TalkBack hoặc bàn phím vật lý. Kiểm tra tương phản áp dụng cho các cặp màu của hệ thống thiết kế. Ảnh đại diện không bao phủ mọi tổ hợp chủ đề, cỡ chữ và ngôn ngữ.
