# TradieKite · Kiểm tra 5 đợt hoàn thiện Free và Solo

**28/12/2026 · Brisbane · TRAD-87 · Kiểm tra local theo lựa chọn của chủ dự án**

**Có thể review bản tích hợp. Chưa mở đăng ký công khai.** Core đã xử lý trọn một báo giá từ lúc tạo đến khi thanh toán tiền mặt và khách xem biên nhận. Stripe và Xero được mô phỏng ở ranh giới nhà cung cấp. Chưa có bằng chứng giao dịch qua các dịch vụ thật.

Đối chiếu [báo cáo trước khi sửa](2026-12-28-feature-completeness.md) và [checklist phát hành](../first-launch.md). Phạm vi là 5 đợt ưu tiên Free và Solo. Những hạng mục ngoài phạm vi phát hành đầu tiên và 64 mục của Feature Guide vẫn giữ cách đánh giá riêng.

## Kết quả theo đợt

| Đợt | Đã kiểm tra | Bằng chứng |
| --- | --- | --- |
| 1 · T1–T3 | Giữ chặn khi giấy tờ hoặc ABN chưa đạt. Duyệt đủ chỉ kích hoạt một lần. Tài khoản Free có thể bắt đầu và hoàn thành việc tại chỗ, lập hóa đơn thứ sáu. Hai yêu cầu cùng lúc ở mốc 29 chỉ lấy được một suất. Solo hết hạn mất quyền tương ứng. | [Đăng ký và quyền](../../tradie-mate-api/tests/integration/free-activation.test.ts) · [Quy trình duyệt](2026-12-28-onboarding-review.md) |
| 2 · T4–T7 | GST theo tổ chức. Chặn thay đổi cờ GST giữa xem trước và tạo. Giữ bản void và chỉ cho tạo một bản thay thế. Đối chiếu sổ với việc và khách. Trong ca 51 hóa đơn A$11, đã thu A$1, màn khách báo còn A$560 dù lịch sử chỉ tải 50 dòng mới nhất. | [Kiểm thử hóa đơn và thu tiền](../../tradie-mate-api/tests/integration/phase-1-payments.test.ts) |
| 3 · Báo giá, chi phí, thuế | Hai link duyệt đồng thời tạo đúng một việc. Hết hạn, thu hồi và từ chối đều được kiểm tra. Hóa đơn dùng lại số lượng 1,5 giờ từ báo giá. Kiểm tra quyền đọc và ghi chi phí, tệp riêng tư, xóa, xuất PDF, quý BAS và năm tài chính. | [Báo giá đến biên nhận](../../tradie-mate-api/tests/integration/quotes.test.ts) · [Chi phí và BAS](../../tradie-mate-api/tests/integration/earnings-expenses.test.ts) |
| 4 · Thanh toán, lịch, đồng bộ | Thử mất phản hồi, checkout hết hạn, lặp webhook, thu trùng, sai tổ chức, tải trang sau và khôi phục sau mất kết nối. Tài liệu mẫu được tách khỏi đường thanh toán thực. | [Liên kết thanh toán](../../tradie-mate-api/tests/integration/invoice-links.test.ts) · [Lịch](../../tradie-mate-app/__tests__/screens/designResyncJobs.test.tsx) · [Ngoại tuyến](../../tradie-mate-app/__tests__/hooks/offlineAuth.test.ts) · [Xero](../../tradie-mate-api/tests/integration/xero-delivery.test.ts) |
| 5 · T8–T10 và nghiệm thu chung | Solo nhận yêu cầu, nhập địa chỉ và giờ trước khi đi. Kiểm tra tracking, đánh giá và trả lời một lần. Ca GST thu A$110, chi A$11 cho kết quả thuế ròng A$9. Đã chạy web cùng app trên hai máy ảo với hai tổ chức độc lập. | [Luồng tích hợp Core](../../tradie-mate-api/tests/integration/free-activation.test.ts) · [Ảnh và cây trợ năng](2026-12-28-completeness/) |

## Bằng chứng giao diện và giới hạn của từng phép thử

- **Trình duyệt** · Chrome qua Playwright, khung 430 × 932 và 1280 × 880. Dùng Enter và Space trên [báo giá](2026-12-28-completeness/web0-quote.png) để đi qua [bước xác nhận](2026-12-28-completeness/web0-confirm.txt), [đồng ý](2026-12-28-completeness/web0-decision.txt) hoặc [từ chối](2026-12-28-completeness/web1-decision.txt). Mở [hóa đơn](2026-12-28-completeness/web0-invoice.png), [biên nhận](2026-12-28-completeness/web1-receipt.png) và [link sai](2026-12-28-completeness/web0-invalid.txt). Đã kiểm tra tràn ngang, lỗi JavaScript, vai trò, tiêu đề, nút, trạng thái và việc token có xuất hiện trong URL yêu cầu hay không.
- **iPhone 14 Plus mô phỏng, iOS 27.2, 1284 × 2778** · Sage Plumbing, Solo. Mở [báo giá đã duyệt](2026-12-28-completeness/ios-quote-detail.png), đi sang việc [chưa chốt giờ](2026-12-28-completeness/ios-to-schedule.png), chọn [8 giờ sáng hôm sau](2026-12-28-completeness/ios-scheduled-final.png), [bắt đầu tại chỗ](2026-12-28-completeness/ios-onsite.png) khi GPS bị từ chối và vuốt [hoàn tất](2026-12-28-completeness/ios-completed-final.png). Dữ liệu thử cho phép thực hiện việc sớm. Core ghi đúng một việc hoàn tất. Đọc QR từ ảnh chụp bằng Core Image và gọi lại Core local nhận HTTP 200, đúng Sage Plumbing, INV-001, A$100, SENT. Bỏ ảnh chứa QR và token khỏi bộ bằng chứng.
- **Pixel 10 giả lập, Android 17, 1080 × 2424** · River Plumbing, Free. [Từ chối báo giá](2026-12-28-completeness/android-quote-final.png) không sinh việc. Đối chiếu [hóa đơn A$100 trả tiền mặt](2026-12-28-completeness/android-paid.png) với [số dư khách A$0](2026-12-28-completeness/android-customer-detail.png). Ngắt đường kết nối app tới Core, đóng và mở lại app, kiểm tra [danh sách đã lưu](2026-12-28-completeness/android-customers-offline.png) và [sau khi kết nối lại](2026-12-28-completeness/android-reconnected.png).
- **Phân biệt các ca** · Tài khoản và thông tin liên hệ đều là dữ liệu thử. Hai tổ chức có cùng số hóa đơn INV-001 để kiểm tra tách dữ liệu. App debug dùng Metro tạm để đăng nhập và đi tới màn cần thử. Hai hóa đơn dùng khi chụp web và kiểm tra QR đã được chuẩn bị riêng. Luồng đi xuyên từ báo giá đến hóa đơn dùng lại dòng hàng đã duyệt được chạy bằng API. App vẫn để thợ xem và nhập các dòng khi lập hóa đơn. Quy trình xác minh hồ sơ mới có ca tích hợp riêng.
- **Worker** · PostgreSQL, Redis, BullMQ và quyền `tm_core_worker` chạy cục bộ. Xero mô phỏng nhận giao dịch SPEND A$11, trả mã giao dịch và worker xóa cờ chờ. Có kiểm thử thử lại sau lỗi và ngừng khi hủy kết nối. Các lần chạy cuối tách database worker, database kiểm thử và database cho app để tránh sự kiện cũ chen vào hàng đợi.

## Bản chạy và cách đọc kết quả

[Trích kết quả cuối](2026-12-28-completeness/checks.txt). Dùng PostgreSQL 17.11, Redis và dịch vụ ứng dụng trên loopback. Hai database sạch đã nhận 24 migration Core và 4 migration Business. Bốn migration Core mới là `0020_invoice_integrity`, `0021_document_links`, `0022_expense_details` và `0023_xero_delivery`. Chưa chạy trên database từ xa.

| Kiểm tra | Kết quả cuối |
| --- | --- |
| Core `npm run type-check`, `npm run ci:db-tests` tại gốc repo với tài khoản giới hạn quyền | 370 Core, 87 Business API, 13 Business worker. Không lỗi, không bỏ qua. Lần chạy lại trên database dùng chung trước đó có một ca outbox lỗi do còn hai sự kiện chờ. Dùng database sạch độc lập cho bộ kiểm thử cuối. |
| App `npm run type-check`, `npm run lint`, `npm test -- --runInBand` | 575 test trong 59 bộ, lint 0 lỗi và 18 cảnh báo. Đã build Debug iOS và Android. Sau cùng đã thử liên tiếp vuốt hoàn tất và vuốt quay lại trên iOS, cả hai thành công. |
| Web `npm run type-check`, `npm run lint`, `npm run build` | Qua cả ba bước và 11 kiểm tra cách ly trang mẫu. Next cảnh báo thiếu `metadataBase` cho ảnh chia sẻ. |
| Bản mã cục bộ | Nền Git `7cc4118` kèm thay đổi chưa commit. Dấu SHA-256 của 709 tệp đã chọn là `a4afafa4c609183a8d0475b2cff0a6defd977682b22e03bb1300dd357c16e7c1`. Đây là dấu nhận diện mã nguồn và test trong workspace, chưa phải mã của bản phân phối. |

Để đối chiếu, dùng `git ls-files -co --exclude-standard` lấy các tệp còn tồn tại. Chọn `package.json` ở gốc và ba workspace, `package-lock.json` ở gốc, Core `src, drizzle, tests`, app `src, __tests__`, web `app, components, lib` và `src` của các gói contracts, ui-native, domain và ui. Sắp xếp theo đường dẫn, bỏ trùng, tính SHA-256 trên các dòng gồm SHA-256 hex từng tệp, hai khoảng trắng, đường dẫn tương đối và LF.

## Trước khi mở công khai

1. Chạy lại bản phân phối trên staging với OTP, tra ABN, tệp riêng tư, SMS, push, tracking khi khóa màn hình và hết hạn phiên. Bố trí người duyệt hồ sơ. Kiểm tra đổi hồ sơ, xóa tài khoản, hủy thuê bao, dữ liệu giữ trên máy và cách quản lý khóa MMKV. Thử VoiceOver, TalkBack và chữ 200% trên thiết bị thật.
2. Xác minh giá Solo theo đợt bán, A$19 sáng lập hoặc A$29 chuẩn mỗi tháng. Checkout phải khớp giá Stripe đã cấu hình. Chưa bật dùng thử 7 ngày. Thử thẻ, Tap to Pay, thanh toán lỗi, hủy, hoàn tiền và đối soát 0% phí nền tảng trên tài khoản thử của thợ. Web local chỉ tới bước hiển thị liên kết chuyển sang Stripe. Đối chiếu [Direct charges](https://docs.stripe.com/connect/direct-charges), [xác nhận Checkout](https://docs.stripe.com/checkout/fulfillment) và [đóng phiên](https://docs.stripe.com/api/checkout/sessions/expire).
3. **Migration 0023 ngắt mọi kết nối Xero cũ và xóa hai token của từng kết nối.** Bản cũ chưa biết tổ chức nào đã đồng ý xuất dữ liệu. Cần thông báo trước, cấu hình `XERO_ACCOUNTS_JSON` theo tenant với mã sales, expenses và bank, kết nối lại qua OAuth rồi kiểm tra hóa đơn, khoản thu và chi trên tenant thử. Tham chiếu [quyền Xero](https://developer.xero.com/documentation/guides/oauth2/scopes) và [hợp đồng Accounting API](https://github.com/XeroAPI/Xero-OpenAPI/blob/master/xero_accounting.yaml).
4. Kiểm tra migration trên bản sao dữ liệu cũ, phiên làm việc đồng thời, ứng dụng bị đóng giữa lúc đồng bộ, khôi phục hàng đợi và thiết bị ghi ngoại tuyến. Tách ảnh và dữ liệu thử khỏi dữ liệu thật. Kiểm tra pháp lý về chứng từ và GST vẫn là bước riêng.

### Diễn tập nâng cấp bằng dữ liệu giả

Đã tạo thêm một database local ở bản 0019, thêm dữ liệu thử rồi nâng lên 0023. Giữ đủ hai hóa đơn, gồm một bản void, một khoản chi A$11 và hai liên kết tracking và review còn gắn đúng việc. Tạo được một hóa đơn thay thế trong giao dịch thử rồi rollback. Kết nối Xero mẫu bị ngắt và cả hai token đã trống. Hóa đơn và chi phí cũ không bị tự động đưa vào hàng đợi xuất dữ liệu.
