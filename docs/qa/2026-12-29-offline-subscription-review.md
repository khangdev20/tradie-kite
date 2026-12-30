# Đợt 8 · Đồng bộ ngoại tuyến, thuê bao và xét duyệt hồ sơ

Ngày 29/12/2026 · TRAD-97 · [ADR-0127](../decisions/complete/2026-12-29-offline-subscription-and-review.md)

## Thử mất phản hồi sau khi đã ghi dữ liệu

Dùng hai máy ảo riêng, iPhone 17 Pro Max và Pixel 9 Pro XL. Mỗi lượt có tài khoản, doanh nghiệp, hồ sơ và khách hàng mẫu riêng. App dùng hàng đợi MMKV, Axios và mã đồng bộ của sản phẩm. Tiến trình kiểm thử HTTP trên loopback chuyển yêu cầu vào Fastify với quyền Core giới hạn trên PostgreSQL và Redis tạm.

1. Tạo việc ngoại tuyến, bắt đầu, ghi chú, hoàn thành, tạo hóa đơn, ký và ghi nhận tiền mặt. Một dòng nhân công 1,5 giờ × A$90.00 cộng GST cho tổng A$148.50.
2. Cho Core xử lý đủ 7 thao tác, ngắt kết nối trước khi app nhận kết quả. Đóng hẳn tiến trình ứng dụng rồi mở lại, giữ nguyên vùng lưu trữ.
3. Gửi lại từ MMKV. Đối chiếu các khóa chống ghi trùng của cả hai yêu cầu, trạng thái hàng đợi và dữ liệu sau từng lần gửi.

| Kết quả | iOS | Android |
| --- | --- | --- |
| Sau khi mất phản hồi | 7 mục, chưa báo thành công | 7 mục, chưa báo thành công |
| Mở lại và gửi thành công | 7 → 0, giữ đủ 7 khóa | 7 → 0, giữ đủ 7 khóa |
| PostgreSQL trước và sau lần gửi lại | 1 việc INVOICED, 1 hóa đơn PAID đã ký, 1 bút toán | 1 việc INVOICED, 1 hóa đơn PAID đã ký, 1 bút toán |

Kiểm tra riêng trong [offlineAuth](../../tradie-kite-app/__tests__/hooks/offlineAuth.test.ts) và [accountReadiness](../../tradie-kite-app/__tests__/screens/accountReadiness.test.tsx) bao gồm đổi hồ sơ khi đang gửi, giữ dữ liệu khi thiếu xác nhận, chia lô, sửa trong lúc đồng bộ, dừng thử tự động, bỏ dữ liệu có xác nhận và kiểm tra lại các doanh nghiệp trước khi đăng xuất.

## Gói Free và Solo

- Core dùng khách hàng thử, chữ ký webhook do SDK tạo với khóa local, dữ liệu thuê bao và phiên Checkout mô phỏng. Đã kiểm tra URL trả về, giá, số lượng, khách hàng, phiên còn mở, gia hạn giá sáng lập A$19 khi giá mới lên A$29, hết hạn thanh toán, khôi phục và hủy cuối kỳ. Gói cũ gửi sự kiện muộn sau khi đăng ký lại không làm mất gói mới.
- Liên kết trả về chỉ yêu cầu đọc lại quyền từ Core. Thử cả trường hợp kết quả đến sau liên kết, quay lại từ trang quản lý, hủy, mở lạnh và đổi hồ sơ. [Kiểm thử nhận liên kết](../../tradie-kite-app/__tests__/services/billingReturn.test.ts) và [kiểm thử Core](../../tradie-kite-api/tests/integration/free-activation.test.ts) ghi lại các tình huống này.
- Cơ sở đối chiếu gồm [webhook thuê bao](https://docs.stripe.com/billing/subscriptions/webhooks), [khóa chống ghi trùng](https://docs.stripe.com/api/idempotent_requests) và [hủy cuối kỳ](https://docs.stripe.com/billing/subscriptions/cancel).

## Xét duyệt

Từ tài khoản đăng ký qua API, thử nộp hai giấy tờ, từ chối giấy phép, thay tệp, duyệt bản cũ và duyệt đồng thời bản mới. Tài khoản nhận hướng dẫn nộp lại cho đúng giấy tờ. Giấy tờ đã đạt vẫn giữ kết quả. Thay tệp thành công xóa hướng dẫn cũ. Hai lượt duyệt đồng thời chỉ kích hoạt một lần. Quyền truy cập công việc đổi từ 403 sang 200. Đã thử riêng luồng đặt việc, theo dõi, ghi nhận tiền mặt, gửi đánh giá một lần và phản hồi.

### Kiểm tra camera Android 17

Pixel 9 Pro XL gặp lỗi khi CameraX 1.5.0-alpha03 đọc mã dải tương phản 8192. Bản debug đã được kiểm tra lại với CameraX 1.5.3 theo [ghi chú của Android Developers](https://developer.android.com/jetpack/androidx/releases/camera). Từ chối quyền camera vẫn mở được trình chọn tệp. Với hai camera ảo, cấp quyền một lần, chọn chụp và giữ camera hoạt động đến khi ghi xong. Kho thử trên loopback nhận đúng một PUT JPEG 189.517 byte, không có header xác thực của app. Giấy phép chuyển sang chờ duyệt và bảo hiểm vẫn được xác minh.

## Bằng chứng trên máy ảo

| Tình huống | iPhone 17 Pro Max · 1320 × 2868 | Pixel 9 Pro XL · 1344 × 2992 |
| --- | --- | --- |
| Hủy cuối kỳ | [Ngày chuyển gói](2026-12-29-phase8/ios-solo-end.png) | [Ngày chuyển gói](2026-12-29-phase8/android-solo-end.png) |
| Mất quyền Solo, còn thuê bao cần xử lý | [Quản lý thanh toán](2026-12-29-phase8/ios-billing-recovery.png) | [Quản lý thanh toán](2026-12-29-phase8/android-billing-recovery.png) |
| Giấy tờ bị từ chối | [Dynamic Type ở mức Accessibility Medium](2026-12-29-phase8/ios-documents-large.png) | [Chữ 150%](2026-12-29-phase8/android-documents-large.png) |
| Kiểm tra bổ sung | [Gói Free khi đổi cỡ chữ](2026-12-29-phase8/ios-free-large.png) | [Hồ sơ sau khi nộp lại](2026-12-29-phase8/android-replaced.png) |

## Kiểm tra kỹ thuật

- Core đạt `npm run type-check` và `npm test` với 378/378 bài trong 72 bộ. Gói contracts đạt kiểm tra kiểu.
- App đạt `npm run type-check`, `npm run lint` với 0 lỗi và 18 cảnh báo, cùng `npm test -- --runInBand` với 598/598 bài trong 61 bộ. Android đạt `:app:assembleDebug`. Đã tăng heap Gradle riêng cho lần build local.
- Hai lượt kiểm tra MMKV trên máy ảo chạy riêng ngoài bộ test. iOS dùng bản Simulator có sẵn và JS mới cho kịch bản thử. Android dùng APK debug. Maestro xác nhận các nút và trạng thái trên iOS. Android nhận intent qua đúng ba đường dẫn success, cancel và portal.

## Phạm vi kiểm tra

Các màn thử trên máy ảo dùng thành phần của app với dữ liệu mẫu, tách khỏi thử nghiệm hàng đợi kết nối Core. Bộ chạy tạm đi thẳng vào các màn cần thử. Luồng đăng nhập và thanh toán qua nhà cung cấp thật, gửi SMS thật, tải tệp lên kho thật, thiết bị vật lý và VoiceOver/TalkBack chưa được xác nhận trong đợt này. Không thay đổi dữ liệu từ xa hoặc chuẩn bị bản phát hành.
