# TradieKite • Lần phát hành đầu tiên

**Chưa sẵn sàng mở công khai · 26/12/2026 · TRAD-55**

**Cập nhật 29/12/2026** · [Đợt 8 · Đồng bộ ngoại tuyến, thuê bao và duyệt hồ sơ](qa/2026-12-29-offline-subscription-review.md). Đã thử gửi lại sau khi tắt app trên hai máy ảo với Core local. Stripe, nhà cung cấp SMS và kho tệp dùng dữ liệu mô phỏng.

**Cập nhật 29/12/2026** · [Đợt 7 · Kết quả kiểm tra chữ ký, push, liên kết khách và worker Xero](qa/2026-12-29-delivery.md). Cần cấp lại profile iOS, hoàn tất cấu hình dịch vụ và xác minh trên thiết bị thật.

**Cập nhật 28/12/2026** · [Bằng chứng kiểm tra Free và Solo trên môi trường local tách biệt](qa/2026-12-28-completeness-verification.md). Cần xác minh lại với nhà cung cấp và thiết bị thật trước khi mở đăng ký công khai.

Mục tiêu cho thợ làm độc lập là mở Today, biết việc tiếp theo, hoàn tất công việc và biết chính xác khách còn nợ bao nhiêu. Khách mở liên kết trên web để theo dõi việc, duyệt báo giá và kiểm tra hoá đơn. Core giữ trạng thái dùng chung cho cả hai bên.

Áp dụng [phạm vi Free và Solo](decisions/2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) và [thứ tự phát hành](decisions/2026-12-01-launch-delivery-sequence.md) cho app, web và API Core. Đây là checklist thực thi. Các thay đổi luồng vẫn cần ADR được duyệt.

## P0 · Làm ngay theo thứ tự

| Việc | Bằng chứng hiện tại | Điều kiện để đóng |
| --- | --- | --- |
| 1. Chặn xác nhận thanh toán giả trên web · TRAD-57 | [ADR-0094](decisions/2026-12-26-isolate-customer-payment-prototypes.md) đã duyệt và triển khai local. Bốn URL mẫu trả 404 trong production build. 11 kiểm tra qua. | Trước khi deploy, kiểm tra mẫu SMS/email ngoài repo và link đã phát hành. Sau deploy xác nhận lại trên staging. |
| 2. Chốt bản dùng để test | Lúc bắt đầu có 417 mục Git thay đổi trên dev, gồm 179 app, 70 web, 40 API. | Tách thay đổi theo luồng, giữ đúng dependency dùng chung. Review từng diff, loại dữ liệu QA và cấu hình cục bộ khỏi commit. Ghi SHA, migration và cách rollback. Chạy lại từ checkout sạch. |
| 3. Xác minh danh tính và quyền trên staging · TRAD-13, TRAD-11 | [ADR-0097](decisions/2026-12-26-account-controls-and-reauthentication.md) đã triển khai và kiểm tra local cho app và Core. Vẫn cần xác minh staging. | Đăng ký tạo đúng một org và owner. Thử OTP thật, hạn mức, đăng nhập lại, thu hồi mọi phiên, xác thực lại và xoá tài khoản trong app. Dùng hai org kiểm tra không đọc chéo khách, việc và hoá đơn. |
| 4. Bảo vệ liên kết khách · TRAD-9 | [ADR-0096](decisions/2026-12-26-customer-link-purpose-and-expiry.md) đã triển khai local cho tracking và review. Core lưu hash, tách quyền, thu hồi khi huỷ hoặc thay chuyến. | Chuyển đồng bộ app, web và Core theo hướng dẫn bên dưới. Kiểm tra SMS thật trên staging. Pay và Quote phải có token riêng trước khi mở. |
| 5. Đối soát tiền trên staging | [Stripe service](../tradie-kite-api/src/services/stripe.service.ts) truyền stripeAccount. 11 test payment local qua với provider giả lập. | Dùng Stripe test mode kiểm tra đúng tài khoản thợ, phí nền tảng 0%, bấm hai lần và phát lại webhook chỉ ghi một lần. Thử thất bại, huỷ, mất mạng, tiền mặt và biên nhận. Đối chiếu ledger với app sau khi mở lại. |

## P1 · Hoàn tất trước khi mở công khai

1. **Báo giá · TRAD-8.** [QuoteScreen](../tradie-kite-app/src/screens/invoices/QuoteScreen.tsx) còn hiển thị “coming soon”. Hoàn tất tạo, lưu, xem danh sách và gửi từ app. Khách duyệt trên web. App nhận trạng thái đúng sau khi tải lại. Duyệt lại cùng link không tạo bản ghi trùng.
2. **Chi phí và thuế.** [Core](../tradie-kite-api/src/routes/earnings/index.ts) đã có API. Tạo và xoá chi phí, đối chiếu GST và kỳ báo cáo với giao dịch mẫu, thử tài khoản không phải owner. Theo [spec B8](specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md).
3. **Khách hàng và hoá đơn · TRAD-12.** Tạo khách → đặt lịch → hoàn thành việc → lập hoá đơn nhiều dòng. [InvoiceDetailScreen](../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx) đã render danh sách. Kiểm tra số lượng, đơn giá, GST, tổng và lịch sử theo khách trước khi đóng ticket. Lời mời SMS riêng chờ quyết định ADR-0005.
4. **Web công khai.** Thử /find và /match → hồ sơ → /book → app nhận và quyết định một lần → /track đúng việc. Phân biệt preview mẫu với yêu cầu thật. Kiểm tra nhãn TradieKite, Free 30 việc/tháng, Solo $19 sáng lập và $29 chuẩn, liên kết tải app, nội dung mẫu và metadataBase theo domain phát hành.

## Quyết định phát hành · TRAD-14

- [ ] Cùng một bản staging chạy trọn hai ca trên iOS, Android và web di động. Ca đầu tạo việc từ app và thu tiền mặt. Ca sau nhận yêu cầu web, gửi báo giá, khách duyệt, lập hoá đơn và thử thanh toán thành công lẫn thất bại.
- [ ] Lưu SHA, phiên bản app, kết quả từng ca, ảnh đã che dữ liệu và mã giao dịch test. Không còn lỗi mất dữ liệu, sai quyền, sai tiền hay xác nhận giả.
- [ ] Kiểm tra bàn phím, VoiceOver/TalkBack, cỡ chữ 200%, giảm chuyển động, trạng thái tải/lỗi và thử lại. Xác nhận worker, webhook, cảnh báo lỗi và cách quay lui trước khi phát hành.
- [ ] Nếu còn thiếu luồng B8, xin quyết định thay đổi phạm vi trước khi cắt. Hoãn Business, Team, Enterprise, tính năng mới và các đợt đổi giao diện chỉ vì thẩm mỹ. Với phần đã có như Smart Match, tập trung kiểm tra hồi quy.

## Chuyển sang link khách mới · ADR-0096

1. Thử migration 0018 sau 0017 trên DB staging riêng. Chuẩn bị app và web tương thích. Xác minh WEB_APP_URL và NEXT_PUBLIC_API_URL đúng môi trường. Loại header X-Customer-Link và fragment khỏi log, analytics, báo lỗi và proxy. Tắt ghi lại link qua dịch vụ rút gọn.
2. Thông báo người dùng về việc link cũ mất hiệu lực. Tạm dừng cấp link, đợi hết chuyến cũ. Migration chặn khi còn link cũ đang di chuyển chưa hết hạn. Chạy migration và chuyển Core cùng web, chỉ mở lại sau khi app tương thích.
3. Từ app dùng hai thiết bị kiểm tra SMS giữ nguyên fragment, chia sẻ lại khi mở app, đổi chuyến, huỷ, kết thúc GPS và review sau khi trả tiền. Xác minh 404 với link cũ. Nếu lỗi, ngừng cấp link và sửa tiếp, không khôi phục cột token rõ.

## Kiểm tra tài khoản trên staging · ADR-0097

1. Chỉ dùng tài khoản thử. Áp dụng migration 0019 sau 0018, cập nhật Core và worker. Trước khi phát hành app, kiểm tra lịch BullMQ account-document-cleanup chạy mỗi 5 phút và quyền liệt kê, xoá tệp trong bucket R2 thử.
2. Đăng nhập cùng tài khoản trên hai máy. Sau 10 phút, xác thực lại rồi xác nhận thủ công trong Account → Security. Kiểm tra cả hai phiên, push và link cá nhân hết hiệu lực. Trên máy còn việc offline, thử đồng bộ lỗi rồi thử lại. Không mất hàng đợi.
3. Thử xoá khi còn thành viên, khi mất mạng và khi huỷ. Sau đó dùng tài khoản thử không còn thành viên. Xác minh chứng từ và lịch sử org khác. Kiểm tra VoiceOver, TalkBack, cỡ chữ 200% và phím Back.
4. DELETE /account trả 202 và cleanup_pending khi quyền truy cập đã bị thu hồi. Worker chờ ít nhất 6 phút để URL upload cũ hết hạn rồi xử lý prefix documents/{accountId}/. Mô phỏng mất kết nối với R2 thử, xác minh còn document_cleanup_due_at, khôi phục và kiểm tra mốc chỉ được xoá khi prefix rỗng. Nếu còn lỗi, giữ tính năng ngoài bản phát hành. Không khôi phục phiên đã thu hồi.
5. Xác nhận luồng huỷ thuê bao bên nhà cung cấp trước khi mở cho người dùng trả phí. Xoá tài khoản không tự huỷ thuê bao. Xác nhận lịch xử lý chứng từ hết thời hạn lưu giữ riêng.

## Bằng chứng local · dev tại 2c52f02 kèm thay đổi chưa commit

| Workspace | Kết quả |
| --- | --- |
| App | Type-check qua. Lint 0 lỗi, 18 cảnh báo. Jest 506/506 qua trong 56 suite. |
| Web | Type-check, lint và production build qua. Next cảnh báo metadataBase dùng localhost cho ảnh chia sẻ. |
| API Core | Type-check qua. Vitest mặc định 275 qua, 69 bỏ qua. Chạy riêng thêm 44 test thuộc 9 suite Core trên PostgreSQL 17 và Redis tạm, đều qua. 25 test thuộc 5 suite panel nằm ngoài phạm vi. |

Chạy trong từng workspace với `npm run type-check`. App chạy thêm `npm run lint` và `npm test -- --runInBand`. Web chạy `npm run lint` và `npm run build`. API chạy `npm test`. Để kiểm tra tích hợp, dùng database loopback riêng với role và biến fixture Core theo [CI](../.github/workflows/ci.yml). Lần này dùng Drizzle migrator trực tiếp vì lệnh db:migrate lấy tham chiếu môi trường chưa được giải quyết. Chưa xác minh pipeline triển khai, thiết bị thật hoặc dịch vụ thật.
