# TradieKite • Lần phát hành đầu tiên

**Chưa sẵn sàng mở công khai · 30/12/2026 · TRAD-55**

**Bắt đầu từ [thứ tự hoàn thiện ADR](decisions/PRIORITIES.md).** TRAD-168 đã sửa ba lỗi P0 về đồng bộ, chữ ký và chọn khách. TRAD-170 đã kiểm tra mã tại `7e14e4d` trong môi trường tách biệt. Còn cần xác minh staging và thiết bị thật.

Đối chiếu các lần kiểm thử trước về [Free và Solo](qa/2026-12-28-completeness-verification.md), [chữ ký ứng dụng, push, liên kết và worker](qa/2026-12-29-delivery.md) và [đồng bộ ngoại tuyến, thuê bao, duyệt hồ sơ](qa/2026-12-29-offline-subscription-review.md).

Mục tiêu cho thợ làm độc lập là mở Today, biết việc tiếp theo, hoàn tất công việc và biết chính xác khách còn nợ bao nhiêu. Khách mở liên kết trên web để theo dõi việc, duyệt báo giá và kiểm tra hoá đơn. Core giữ trạng thái dùng chung cho cả hai bên.

Áp dụng [phạm vi Free và Solo](decisions/2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) và [thứ tự phát hành](decisions/2026-12-01-launch-delivery-sequence.md) cho app, web và API Core. Đây là checklist thực thi. Các thay đổi luồng vẫn cần ADR được duyệt.

## P0 · Điều kiện phát hành

| Việc | Bằng chứng hiện tại | Điều kiện để đóng |
| --- | --- | --- |
| 1. Chốt bản kiểm thử | Mã nguồn tại `7e14e4d` đã qua kiểm thử local. [Migration 0024](../tradie-kite-api/drizzle/0024_job_completion_proofs.sql) bổ sung bằng chứng hoàn tất việc. | Ghi SHA thực tế trên staging và xác nhận đủ migration theo thứ tự trước khi triển khai Core. Nếu cần lùi, tắt hai thao tác mới, giữ bảng, dữ liệu và khả năng xoá tài khoản theo [ADR-0147](decisions/complete/2026-12-30-job-completion-proof-api.md). Kiểm tra [cách quay lui Core](deploy-api-gcp.md). |
| 2. Xác minh danh tính · TRAD-13, TRAD-11 | [ADR-0097](decisions/2026-12-26-account-controls-and-reauthentication.md) đã qua kiểm thử local. | Đối chiếu [backfill C1](decisions/complete/2026-11-30-c1-identity-backfill-personal-orgs-profiles.md) trên bản sao trước staging. Đăng ký tạo một tổ chức và một chủ sở hữu. Lần gửi OTP thứ sáu trong một giờ bị chặn. Web mở đúng tổ chức, Business API trả 401 khi Core ngừng chạy. Thử hai tổ chức, thu hồi phiên và xoá tài khoản như bên dưới. |
| 3. Đối soát tiền và đồng bộ | [TRAD-168](qa/2026-12-30-provider-independent/README.md) đã kiểm tra F01–F03 với dữ liệu thử. Đã thử [thanh toán, thuê bao và mất phản hồi](qa/2026-12-29-offline-subscription-review.md) với dịch vụ mô phỏng. | Thử trên hai máy, gồm cả mất mạng và mở lại app. Kiểm tra đúng khách, đúng chữ ký, sổ tiền mặt và biên nhận. Dùng Stripe test mode kiểm tra đúng tài khoản thợ, phí nền tảng 0%, bấm hai lần và phát lại webhook chỉ ghi một lần. Thử cả thất bại và huỷ. [Checkout Solo A$19 và webhook Sandbox](qa/2026-12-30-solo-checkout-sandbox.md) đã qua trên Core cục bộ. Thử webhook staging và đường về từ Stripe Checkout, Portal trên bản app nội bộ. [TRAD-177](qa/2026-12-30-solo-web-checkout.md) đã qua Checkout và Portal trên web với đường về HTTPS cục bộ. Còn kiểm tra cookie và đường về trên tên miền staging. Hoãn IAP trên iOS và Android đến khi có tài khoản Apple Developer. |
| 4. Chặn trang mẫu và bảo vệ liên kết · TRAD-57, TRAD-9 | Bốn URL mẫu trả 404 trong production build local theo [ADR-0094](decisions/2026-12-26-isolate-customer-payment-prototypes.md). Đã kiểm tra riêng link [báo giá](decisions/2026-12-28-quotes-and-customer-decisions.md) và [thanh toán](decisions/2026-12-28-invoice-payment-links-and-receipts.md) ở local. | Trước khi triển khai, kiểm tra mẫu SMS/email ngoài repo và link đã cấp. Chuyển app, web và Core theo ADR-0096 bên dưới. Thử lại trên staging với SMS gửi tới máy thử, link sai mục đích, hết hạn và đã thu hồi. Xác nhận chống bot và giới hạn gửi biểu mẫu công khai theo TRAD-10. |
| 5. Bản cài di động | Hai gói iPhone `build-device` dùng profile development, thiếu quyền APNs, Sign in with Apple, Associated Domains, Tap to Pay và thiếu cấu hình Firebase. | Kiểm tra [quyền trên bản phân phối, push và liên kết](qa/2026-12-29-delivery.md). Chỉ bật [Tap to Pay](decisions/2026-12-29-tap-to-pay-recovery.md) khi đã có quyền, thử huỷ và khôi phục giao dịch trên thiết bị thật. |

## P1 · Hoàn tất trước khi mở công khai

1. **Báo giá · TRAD-8.** App đã hỗ trợ [tạo và lưu báo giá](../tradie-kite-app/src/screens/invoices/QuoteScreen.tsx). [Kiểm thử local](qa/2026-12-28-completeness-verification.md) đã xác nhận hai lượt duyệt đồng thời chỉ tạo một việc. Trên staging, tạo, lưu, mở lại và chia sẻ từ app. Thử cả duyệt và từ chối trên web. Kiểm tra trạng thái sau khi tải lại và đối chiếu dòng hàng khi lập hoá đơn.
2. **Chi phí và thuế.** Đã kiểm tra [quyền, chi phí và kỳ báo cáo](../tradie-kite-api/tests/integration/earnings-expenses.test.ts) ở local. Đối chiếu lại GST, kỳ BAS, báo cáo năm và PDF trên staging, gồm tài khoản không phải chủ sở hữu. Theo [spec B8](specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md).
3. **Khách hàng và hoá đơn · TRAD-12.** Tạo khách → đặt lịch → hoàn thành việc → lập hoá đơn nhiều dòng. [InvoiceDetailScreen](../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx) đã hiển thị danh sách. Kiểm tra số lượng, đơn giá, GST, tổng và lịch sử theo khách trước khi đóng ticket. Lời mời SMS riêng chờ quyết định [ADR-0005](decisions/2026-11-28-mobile-invite-screen.md).
4. **Web công khai.** Thử /find và /match → hồ sơ → /book → app nhận và quyết định một lần → /track đúng việc. Phân biệt preview mẫu với yêu cầu thật. Kiểm tra nhãn TradieKite, Free 30 việc/tháng, Solo A$19 sáng lập và A$29 chuẩn, liên kết tải app, nội dung mẫu và metadataBase theo domain phát hành.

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

## Bằng chứng local · 30/12/2026 · TRAD-170

Bản kiểm thử có cùng nội dung mã nguồn với `7e14e4d`. Cài từ bộ nhớ đệm npm vào thư mục tách biệt. Dùng PostgreSQL 17, Redis và tài khoản thử riêng trên loopback. Không dùng tệp môi trường của máy phát triển.

| Workspace | Kết quả |
| --- | --- |
| App | Type-check qua. Lint 0 lỗi, 11 cảnh báo. Jest 880/880 trong 76 bộ. |
| UI native | Type-check qua. Jest 456/456 trong 45 bộ. Kiểm tra tương phản đạt cả 14 bảng màu. |
| Core API và contracts | Type-check, build Core, xuất OpenAPI và kiểm tra migration đều đạt. 446/446 kiểm thử Core, gồm các ca tích hợp. |
| Business | 87/87 kiểm thử API, 13/13 worker và 113/113 Panel. |
| Web | Type-check, lint và production build qua. [Cách ly trang mẫu](../tradie-kite-web/scripts/check-customer-prototypes.mjs) đạt 11/11. [Hồi quy giao diện](../tradie-kite-web/scripts/check-web-ux.mjs) đạt 39/39 trên Chromium và 39/39 trên WebKit. Next cảnh báo `metadataBase` vẫn dùng localhost cho ảnh chia sẻ. |

Dùng `npm run ci:db-tests` với database riêng theo [CI](../.github/workflows/ci.yml), tắt telemetry Astro để worker không gọi ra ngoài. App và UI native chạy `npm test -- --runInBand`. Web chạy hai script với `node --test` trên bản production ở loopback. Khi build, đặt `NEXT_PUBLIC_API_URL` trỏ tới cổng thử hợp lệ để Playwright mô phỏng phản hồi. WebKit chặn cổng 9 trước khi bộ kiểm thử có thể trả dữ liệu.

Kết quả này chỉ áp dụng cho bản chạy local. Chưa xác minh triển khai, dịch vụ thật hoặc thiết bị thật trong đợt này.
