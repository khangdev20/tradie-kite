# TradieKite mobile · Kết quả kiểm tra hai đợt

30/12/2026 · TRAD-130 · [Phương án A của ADR-0143](../../decisions/2026-12-30-mobile-ux-audit-fixes.md) · [Báo cáo ban đầu](README.md)

Đã triển khai cả 9 mục. Dùng ứng dụng với bộ điều hướng thật, dữ liệu mẫu của gói Free và Solo cùng API mô phỏng trên Android Emulator API 37 và iPhone 17 Simulator chạy iOS 27.2. Các liên kết ở cột đầu mở tình huống trước khi sửa. Cột cuối mở ảnh sau khi sửa ở độ phân giải gốc.

## Đợt 1 · Giảm nguy cơ ghi nhầm và mất dữ liệu

| Trước | Kết quả kiểm tra | Sau |
| --- | --- | --- |
| [01 · Tiền mặt](index.html#case-1) | Cùng A$286, màn thu phân biệt Alex Chen, INV-0041 và Mia Carter, INV-0042. Hộp xác nhận nhắc lại khách, mã và số tiền. Khi mất mạng, nút xác nhận ghi rõ khoản thu sẽ chờ đồng bộ. | [Alex](after/01-alex.webp) · [Mia](after/01-mia.webp) · [Xác nhận](after/01-confirm.webp) · [Mất mạng](after/01-offline.webp) |
| [02 · Nút tạo việc](index.html#case-2) | Trên Today, chạm dấu cộng mở Add a job. Chạm cảnh báo mở Offline & sync. Hai vùng chạm tách biệt ngay cả khi cùng lúc tải việc và hóa đơn thất bại. | [Today](after/02-offline.webp) · [Tạo việc](after/02-create.webp) · [Đồng bộ](after/02-sync.webp) · [320 dp, chữ 200%](after/02-small.webp) |
| [03 · Đang nhập](index.html#case-3) | Back trên Android cho tiếp tục sửa hóa đơn, giữ tổng A$104.50. Trên iOS, vuốt từ cạnh trái đến 9% rồi thả vẫn giữ Alex. Vuốt tới 92% mở xác nhận. Keep editing giữ tên. Chọn Discard changes từ mũi tên Back mới trở về Upcoming. | [Back](after/03-guard.webp) · [Tổng tiền](after/03-kept.webp) · [Vuốt iOS](after/03-swipe.webp) · [Tên đã nhập](after/03-edit.webp) |

## Đợt 2 · Đến đúng dữ liệu và thao tác

| Trước | Kết quả kiểm tra | Sau |
| --- | --- | --- |
| [04 · Hóa đơn đầu tiên](index.html#case-4) | Ba lần chạm từ Invoices trống đến biểu mẫu qua View completed jobs → Shower fittings → Generate invoice. Khi chưa có việc, có lối tạo việc đầu tiên. | [Invoices](after/04-empty.webp) · [Done](after/04-done.webp) · [Biểu mẫu](after/04-builder.webp) · [Chưa có việc](after/04-no-jobs.webp) |
| [05 · Lối tắt Today](index.html#case-5) | Outstanding bỏ điều kiện Paid và tuần đã chọn, mở hai hóa đơn Unpaid tổng A$572. Jobs today mở All với ba việc trong ngày theo giờ Sydney và cho bỏ điều kiện ngày. Chuyển tab thủ công vẫn giữ Done. | [Bộ lọc cũ](after/05-paid-week.webp) · [Unpaid](after/05-unpaid.webp) · [Jobs today](after/05-today.webp) · [Chuyển tab](after/05-manual.webp) |
| [06 · Yêu cầu khách](index.html#case-6) | Leaking tap chưa hẹn giờ nằm trong Needs response sau nhóm hôm nay, trước mười lịch tương lai. Bản nháp cá nhân và yêu cầu đã nhận chờ xếp lịch không vào nhóm này. | [Android](after/06-android.webp) · [iOS](after/06-ios.webp) |
| [07 · Phương thức thu](index.html#case-7) | Free ưu tiên liên kết hoặc QR. Solo có quyền thẻ hiển thị Tap to Pay. Khi mất mạng chỉ hiện phương thức dùng được. Ở cỡ chữ lớn, cuộn được tới các lựa chọn và đọc đủ nhãn nút dưới cùng. | [Free](after/07-free.webp) · [Solo](after/07-solo.webp) · [Mất mạng](after/07-offline.webp) · [320 dp](after/07-small.webp) · [Sau cuộn](after/07-scroll.webp) · [Dynamic Type](after/07-dynamic.webp) |
| [08 · Hóa đơn hủy](index.html#case-8) | Tìm 0042 từ bộ lọc mặc định rồi chuyển sang Voided vẫn giữ từ khóa. INV-0042 có ngày tạo và chỉ cho xem. Hóa đơn hủy không cộng vào số phải thu hay đã thu. | [Tìm](after/08-search.webp) · [Voided](after/08-voided.webp) · [Chi tiết](after/08-detail.webp) |
| [09 · Ngôn ngữ](index.html#case-9) | Kiểm tra New job bằng tiếng Anh Úc và tiếng Trung giản thể. Với tiếng Trung, thử lưu thiếu trường, chọn 9 giờ sáng hôm sau, hủy thoát rồi lưu. Nhãn, hướng dẫn sửa lỗi và thông báo dùng cùng ngôn ngữ. | [iOS](after/09-ios.webp) · [Chữ lớn](after/09-dynamic.webp) · [Lỗi](after/09-errors.webp) · [Lịch](after/09-picker.webp) · [Thoát](after/09-discard.webp) · [Lưu](after/09-save.webp) |

## Kiểm tra liên màn hình và trợ năng

- **Ghi nhận tiền mặt trên Android** — Từ Shower fittings, lập INV-0050 cho Max Lee, [ký](after/flow-signature.webp) rồi [đối chiếu A$104.50](after/flow-confirm.webp). Escape đóng hộp thoại và không ghi tiền. Mở lại và xác nhận tạo đúng một yêu cầu `POST /payments/record-cash`. Màn hình hiện [Paid in cash](after/flow-paid.webp) sau phản hồi thành công.
- **Vùng chạm Today** — Với Wednesday 30 December ở 1080 × 2400 px, mật độ 420 dpi và chữ 100%, nút + nằm trong (891, 378)–(1017, 504), tương đương 48 × 48 dp. Cảnh báo bắt đầu ở y = 546, cách nút 42 px. Điểm cũ (954, 525) không kích hoạt gì. Tâm (954, 441) và bốn điểm sát cạnh trong (895, 441), (1012, 441), (954, 382), (954, 500) đều mở cùng bảng tạo việc. Chạm (460, 610) mở đồng bộ.
- **Bố cục** — Đo khoảng cách dọc giữa hai vùng bằng UI Automator. Cả 15 trường hợp đều có khoảng trống. Đã thử giao diện sáng và tối, thay đổi Dynamic Type trong khi màn hình đang mở và kiểm tra với giảm chuyển động.
- **Tiêu điểm** — Kiểm tra cây trợ năng và khung tiêu điểm TalkBack tại [nội dung xác nhận](after/talkback-confirm.webp) và [nút Record cash payment sau khi hủy](after/talkback-return.webp). Dùng sự kiện Tab, Enter và Escape qua ADB. Dùng Maestro kiểm tra thao tác vuốt iOS.

| Chiều rộng Android | Chữ 100% | Chữ 150% | Chữ 200% |
| --- | ---: | ---: | ---: |
| 320 dp | 69 px | 69 px | 89 px |
| 360 dp | 42 px | 42 px | 89 px |
| 384 dp | 42 px | 42 px | 89 px |
| 390 dp | 42 px | 42 px | 89 px |
| ~411 dp | 42 px | 42 px | 42 px |

## Kiểm thử tự động

| Phạm vi | Kiểu dữ liệu | Jest | Kiểm tra bổ sung |
| --- | --- | --- | --- |
| `tradie-kite-app` sau đợt 1 | Đạt | 654/654, 65 bộ | ESLint có 0 lỗi, 18 cảnh báo |
| `tradie-kite-app` sau đợt 2 | Đạt | 666/666, 65 bộ | ESLint có 0 lỗi, 18 cảnh báo |
| `packages/ui-native` | Đạt | 446/446, 45 bộ | 32 cặp tương phản đạt trên từng bảng màu trong 12 bảng |

Hai gói chạy `npm run type-check` và `npm test -- --runInBand`. App chạy thêm `npm run lint`. Gói UI chạy `npm run check:contrast`. Cảnh báo lint nằm ở App, TradieMapView, location và polyline, ngoài các tệp sửa cho hai đợt.

Kiểm thử hồi quy bao gồm xác nhận lặp, mất phản hồi rồi mở lại, thay hồ sơ, ánh xạ ID cục bộ, kết nối lại, khóa thẻ, thiết bị báo không hỗ trợ, khôi phục sau lỗi lưu, lọc qua nhiều trang, ngày theo giờ Sydney và chuyển ngôn ngữ khi đang nhập.

## Phạm vi chưa xác minh

Chưa thử trên điện thoại và bàn phím vật lý, chưa kiểm tra VoiceOver hoặc nghe đối chiếu toàn bộ lời đọc TalkBack. Chưa kết nối đầu đọc hay thực hiện giao dịch Stripe thật. Khả năng hỗ trợ của thiết bị được xác định khi người dùng khởi động Tap to Pay. Nếu SDK báo không hỗ trợ, app chuyển ưu tiên sang liên kết hoặc QR khi được phép. Các kết quả trên dùng dữ liệu thử, không phát sinh khoản thu thật.
