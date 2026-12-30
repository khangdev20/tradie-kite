# Bằng chứng thử nghiệm · TradieKite mobile

30/12/2026 · TRAD-128 · [Báo cáo trực quan](index.html) · [Kết quả theo ưu tiên](README.md)

Đánh giá ngày 30/12/2026 trên mã trong thư mục làm việc tại 4002086, gồm thay đổi PaymentScreen chưa commit. Dùng binary Debug có sẵn, Metro đóng gói JavaScript hiện tại với dev=false. Dùng màn hình và điều hướng của app, phiên giả lập, dữ liệu mẫu cùng phản hồi API cục bộ. Một số màn iOS được mở trực tiếp theo tên màn. Các thao tác tái hiện và số đo vùng chạm trong báo cáo thuộc Android trừ khi ghi rõ nền tảng khác.

| Thiết bị | Điều kiện |
| --- | --- |
| iPhone 17 Simulator, iOS 27.2 | 402 × 874 pt. Ảnh gốc 1206 × 2622 px. Nền sáng với cỡ chữ mặc định, nền tối ở Accessibility Medium. Thử thêm zh-Hans ở Jobs và New job. |
| Android Emulator API 37 | 420 dpi. Kích thước chính 1080 × 2400 px, xấp xỉ 411 × 914 dp. Đối chiếu thêm [360 dp](images/phone360.webp), [384 dp](images/phone384.webp), [390 dp](images/phone390.webp) ở Today. |
| Android cỡ chữ lớn | 840 × 1866 px, 320 dp. Nền tối, chữ 150% trên các tab chính và 200% trên màn thu tiền. |
| Phiên và nguồn dữ liệu | Vai trò chủ hồ sơ, Free hoặc Solo theo tình huống. Ứng dụng gọi API giả lập. Các ca thử được khởi tạo độc lập, số tiền và giờ hẹn phục vụ kiểm tra giao diện. Không gọi dịch vụ thu tiền. |

## 01 · Xác định hóa đơn trước khi thu

Mở Invoices và lần lượt bấm Collect của INV-0042 và INV-0041. Ảnh PNG gốc của hai lần mở giống nhau từng byte khi so bằng `cmp`. Báo cáo chỉ lưu một bản ảnh trùng. Cây trợ năng ở Invoices có đúng mã và tên cho hai nút. Sang Collect payment chỉ có số tiền cùng thông tin cần để chọn phương thức.

| Thành phần | Tọa độ vật lý trên Android | Nhãn và trạng thái |
| --- | --- | --- |
| Collect của Alex Chen | [843,938]–[1017,1064] | Collect payment for INV-0041, Alex Chen, $286.00 |
| Collect của Mia Carter | [843,1350]–[1017,1476] | Collect payment for INV-0042, Mia Carter, $286.00 |
| Tổng trong Collect payment | [105,393]–[477,577] | Total to collect, $286.00 |
| Ghi tiền mặt | [108,1050]–[972,1176] | Record cash payment |
| Thẻ trên Free | [63,2179]–[1017,2305] | Start Tap to Pay, disabled |

Chạm Record cash payment một lần ở (545, 1113) tạo một lần gọi mô phỏng `/payments/record-cash`, sau đó hiện Paid in cash. Không suy ra giao dịch thật hoặc thay đổi sổ từ phép thử. Đường đối chứng qua [Mark as paid](images/adetail.webp) → [Cash](images/markmethods.webp) → [hộp xác nhận](images/markdialog.webp) được hủy tại hộp thoại.

## 02 · Vùng chạm khi mất mạng

Dùng en-AU, chuỗi ngày “Wednesday 30 December”, Android 1080 × 2400 px, cỡ chữ 100%. Tắt Wi-Fi và dữ liệu di động trên máy giả lập tách biệt, đồng thời mô phỏng lỗi đọc API. Không có mục chờ tải lên. Mở Today và chờ hết trạng thái tải. Tái hiện ở hai lần khởi động.

| Phần tử | Trực tuyến | Ngoại tuyến |
| --- | --- | --- |
| Calendar | [765,173]–[891,299] | [567,320]–[693,446] |
| Good morning, Alex | [63,333]–[860,423] | [63,480]–[860,570] |
| Create job | [891,315]–[1017,441] | [891,462]–[1017,588] |
| Thông báo mở đồng bộ | Không xuất hiện | [63,483]–[1017,684] |

Từ cây UI Automator, vùng chồng là 126 × 105 px, tương đương **83,3%** diện tích nút. Tâm (954, 525) nằm trong vùng chồng. [Trước khi chạm](images/beforeTap.webp) · [Sau khi chạm](images/centerOffline.webp). Một nút đủ 48 × 48 dp trên cây trợ năng vẫn có thể mất phần lớn diện tích sử dụng. Chưa đo bên trong Yoga để kết luận nguyên nhân gốc. Không suy rộng sang mọi ngày hoặc iOS.

## 03–09 · Điều kiện thử thêm

- **Quay lại** — Tạo việc từ Jobs, nhập hai trường, đóng bàn phím, chạm Back trên thanh tiêu đề rồi mở lại. Với hóa đơn, chọn mẫu Labour 1hr, dùng Back hệ thống rồi bấm Generate invoice từ cùng việc. Cả hai phép thử diễn ra trước khi lưu.
- **Hóa đơn đầu** — Một việc COMPLETED từ hôm qua, không có lịch sắp tới và không có hóa đơn. Đi từ Invoices bằng View jobs → Done → Shower fittings → Generate invoice.
- **Lối tắt** — Áp dụng Paid ở Invoices, chạm tab Today rồi Outstanding. Làm tương tự với Done ở Jobs rồi Jobs today. Dữ liệu không đổi giữa các bước.
- **Yêu cầu mới** — Trong Upcoming, thêm mười lịch tương lai và một yêu cầu CUSTOMER_BOOKING ở DRAFT chưa có giờ. Cuộn đến cuối và mở yêu cầu. Có thể tiếp cận hàng cuối sau khi cuộn.
- **Gói dịch vụ** — Cùng hóa đơn, thử quyền thẻ bật và tắt. Nút Start Tap to Pay trên Solo chỉ được kiểm tra về mặt hiển thị.
- **Hóa đơn hủy** — API giả lập trả một dòng VOID có mã INV-0042. Nhập 0042 và mở danh sách trạng thái. Đối chiếu mã lọc phía app và điều kiện truy vấn phía Core.
- **Ngôn ngữ** — Khởi tạo zh-Hans ở Jobs và New job trên cùng loại máy. Không thử lưu tùy chọn qua lần đăng nhập mới.

## Giao diện và trợ năng

Trên Android 320 dp với chữ 150%, Open job và ba lối tắt của Today cao 126 px, tương đương 48 dp. Hai nút liên hệ có tên khách trong nhãn. Lời chào và dấu + hiện trọn. Invoices cho [vuốt để hiện Due date](images/filterrevealed.webp) và có nút All filters. Ở 200%, [cuộn được đến toàn bộ nút tiền mặt](images/xxinv2.webp). Đây là vấn đề về thứ tự ưu tiên và khả năng nhận biết, không phải mất hoàn toàn điều khiển.

Chưa thử trên máy vật lý, với thợ thực tế, VoiceOver hoặc TalkBack trong lượt này. Chưa xác minh OTP, push, định vị, camera, ký tên, thu tiền thật hay đồng bộ đầu cuối. Ảnh minh họa gồm nhiều bộ dữ liệu độc lập. Mức ưu tiên phản ánh hậu quả quan sát được và khả năng khôi phục, chưa có số liệu tần suất.

## Căn cứ

- [Chuẩn giao diện mobile](../../specs/2026-12-25-mobile-construction-style.md)
- [Hành trình của thợ](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md)
- [Phạm vi phát hành](../../decisions/2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md)
- [Lịch Jobs](../../decisions/2026-12-27-jobs-agenda.md)
- [Tương tác](../../decisions/complete/2026-12-28-mobile-interaction-polish.md)
- [Ngôn ngữ](../../decisions/complete/2026-12-28-mobile-settings-localisation.md)
- [Trợ năng](../../decisions/complete/2026-12-28-mobile-accessibility-device-qa.md)
- [Hóa đơn và báo giá](../../decisions/2026-12-28-accepted-quote-to-payment.md)
- [AI Invoice trong Debug](../../decisions/2026-12-29-mobile-ai-invoice-entry.md)
- [Khôi phục Tap to Pay](../../decisions/2026-12-29-tap-to-pay-recovery.md)
