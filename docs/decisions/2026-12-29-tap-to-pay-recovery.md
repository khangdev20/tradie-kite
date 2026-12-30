# ADR-0131 · Khôi phục Tap to Pay sau khi gián đoạn

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Đợt 9 giữ một lần thu đang mở cho mỗi hoá đơn. Core kiểm tra với tài khoản Stripe đã tạo lần thu. Thợ chỉ có thể thu lại hoặc đổi phương thức sau khi biết trạng thái.
- [x] App tự yêu cầu huỷ khi SDK báo người dùng huỷ lúc đọc thẻ, trước bước xác nhận. Tách thao tác kiểm tra khỏi thao tác huỷ. Kiểm tra thiết bị trước khi tạo giao dịch và bổ sung kiểm tra chữ ký iOS.
- [x] Dựng các gói dùng chung trước khi kiểm tra TypeScript mobile trên CI.

## Serious impacts

- [x] Khách có thể bị thu hai lần nếu thanh toán đã xong nhưng app mất mạng. Khoá các cách thu khác khi chưa rõ kết quả, kể cả lúc mở lại app. Chỉ ghi sổ khi xác minh được số tiền, tiền tệ, tài khoản, hoá đơn và lần thu.
- [x] Lệnh huỷ cũ có thể làm gián đoạn một giao dịch mới. Gắn lệnh với đúng lần thu và tổ chức. Không huỷ Checkout, khoản đang xử lý hoặc tiền đã được uỷ quyền. Không tạo khoản hoàn tiền.

## Metadata

- **Date created** 2026-12-29
- **Scope of impact** Đợt 9 · TRAD-109 · mobile, Core, CI. Không phát hành, không thu tiền thật, không đổi schema.
- **Related spec** [Thu tiền tại chỗ](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [PaymentScreen](../specs/2026-12-25-mobile-construction-style.md), [phạm vi](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [sổ thanh toán](2026-12-04-phase-1-payment-integrity-and-tenant-isolation.md), [Checkout](2026-12-28-invoice-payment-links-and-receipts.md).

## 1. Context & Problem to Solve

Sau khi Stripe tạo PaymentIntent, khách có thể dừng quẹt hoặc thiết bị có thể mất kết nối. Ngắt đầu đọc vẫn để lại giao dịch ở Core. App từng đưa thợ về màn thu tiền mặt dù Core từ chối. Ngoài ra, runner mobile chưa dựng các kiểu dữ liệu chi phí từ contracts.

## 2. Proposed Options & Trade-offs

### A · Đối chiếu trên Core

App lưu một cờ chờ theo hồ sơ và hoá đơn trước khi gửi yêu cầu tạo giao dịch. Cờ này không chứa thông tin thẻ hay client secret. Khi SDK trả `CANCELED` trong `collectPaymentMethod`, app tự gửi `POST /payments/tap-to-pay/cancel` kèm `invoiceId` và `paymentIntentId`. Không tự huỷ khi rời màn hình, mất kết nối, hết thời gian chờ hoặc đã gọi `confirmPaymentIntent`.

Core tra tài khoản đã tạo lần thu, truy vấn Stripe ngoài khoá DB và chỉ gọi [Stripe Cancel](https://docs.stripe.com/api/payment_intents/cancel) cho `card_present` ở trạng thái `requires_payment_method` khi số tiền đã nhận và số tiền chờ thu đều bằng 0. Khóa chống lặp gắn với mã lần thu. Nếu kết quả thay đổi trong lúc huỷ, Core đọc lại từ Stripe.

| Kết quả | Hành động |
| --- | --- |
| `canceled` | Đóng đúng lần thu dưới khoá hoá đơn. Chỉ mở lại các phương thức khi không còn giao dịch khác đang mở. |
| `paid` | Ghi sổ qua cùng đường xử lý với webhook. Không ghi tiền lần hai. |
| `pending` | Giữ khoá, chỉ cho kiểm tra lại. |
| `resumable` | Cho phép thợ tiếp tục Tap to Pay. Dùng lại PaymentIntent hoặc khoá tạo ban đầu nếu phản hồi bị mất. Không thử tạo lại giao dịch chưa có mã Stripe sau 23 giờ. |

`POST /payments/reconcile` có thể trả thêm `tapToPay` khi kiểm tra hoá đơn. Kiểm tra trạng thái không gọi tạo hoặc huỷ giao dịch. Cần triển khai Core trước khi cập nhật app.

### B · Mở khoá theo thời gian

Cách này giảm một lượt kiểm tra nhưng có thể ghi tiền mặt khi thẻ đã bị trừ tiền. Loại bỏ.

## 3. Pre-Decision Human Accessibility & UX Audit

- **Semantics & Screen Reader** Giữ nhãn số tiền, trạng thái và tên hành động riêng. Thông báo thay đổi cho VoiceOver và TalkBack, kể cả khi chưa xác minh được.
- **Keyboard & Navigation** Thứ tự đọc theo màn hình. Không thêm hộp thoại sau khi khách đã huỷ ở đầu đọc. Chọn quay lại vẫn giữ lần thu cũ.
- **Visual, Cognitive & Motor** Nút cao tối thiểu 48, cho chữ xuống dòng. Dùng màu chủ đề và giải thích bằng chữ. Khoá thao tác lặp, không thêm chuyển động.

## 4. Verification Plan

- [x] Tái hiện 6 lỗi TypeScript trên bản sạch. Chạy lại các bước mobile trong workflow trên macOS với Node 22, 645/645 test đạt, lint 0 lỗi và 18 cảnh báo ở các file có sẵn.
- [x] Core build và kiểm tra kiểu đạt. PostgreSQL và Redis tách biệt, Stripe mô phỏng. 401 test Core, 87 test Business API và 13 test worker đạt, không bỏ qua ca nào. Bao gồm huỷ lặp, mất phản hồi, thanh toán thắng lệnh huỷ, sai tổ chức, Checkout, webhook đến trước và yêu cầu cũ sau khi có lượt mới.
- [x] Maestro trên iPhone 17 Pro Max giả lập với dữ liệu, SDK và phản hồi API mô phỏng. Đã thử giao diện sáng và tối với chữ trợ năng lớn ở chế độ tối. Sau khi tắt hẳn rồi mở lại app, chỉ có thể kiểm tra trạng thái cho đến khi xác nhận huỷ. Đã kiểm tra nhãn và thông báo tự động qua test. Chưa nghe VoiceOver hoặc TalkBack trên máy thật.
- [x] Đã kiểm tra chữ ký hai bản Debug và Release sẵn có. Cả hai và profile cục bộ cho ứng dụng đều thiếu [quyền Tap to Pay trên iPhone](https://developer.apple.com/documentation/proximityreader/setting-up-the-entitlement-for-tap-to-pay-on-iphone). Đã thêm khai báo cho cấu hình đầy đủ và kiểm tra riêng profile, chữ ký trong `scripts/verify-ios.py`. Giữ cấu hình ký thử giới hạn như cũ.

**Kiểm tra còn lại trên máy thật** Sau khi Apple cấp quyền, dựng lại với profile mới, chạy `npm run ios:verify -- <đường-dẫn-app> --host <tên-miền>` trong thư mục mobile. Cần kiểm tra lại cả APNs, Sign in with Apple, Associated Domains và Firebase còn thiếu trên hai bản cũ. Dùng tài khoản Stripe thử nghiệm và đầu đọc đủ điều kiện để thử huỷ trước xác nhận, ngắt mạng sau xác nhận, khôi phục và kiểm tra sổ. Chưa chạy giao dịch thật.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Chủ dự án · 2026-12-29
- **Notes** “Tự yêu cầu huỷ khi SDK báo người dùng huỷ trước bước xác nhận”. Chỉ nhận mã CANCELED từ bước đọc thẻ. Sau khi bắt đầu xác nhận, chỉ đối chiếu.
- **Scope** Đợt 9 trong kế hoạch 9–13 đã được chủ dự án duyệt. Không bao gồm thao tác với tài khoản Stripe thật hay TestFlight.
