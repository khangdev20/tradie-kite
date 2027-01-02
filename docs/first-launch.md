# TradieKite · Baseline ra mắt Free và Solo

**Chưa mở công khai** · 02/01/2027 · TRAD-247 · Đối chiếu từ `35a1a45`

**TRAD-13 còn mở.** [Kết quả trên GCP Dev hiện tại](qa/2027-01-02-trad-13-auth/index.html) xác nhận hai tài khoản email vào đúng tổ chức. Tiếp theo cần một số di động Úc thử nghiệm được phép nhận SMS để xác minh đăng ký bằng điện thoại và giới hạn gửi OTP. Giữ nguyên cấu hình Dev.

[7 đề xuất chờ duyệt và phần Panel còn thiếu](decisions/PRIORITIES.md) · [Tra cứu 192 hồ sơ ADR](decisions/LAUNCH-AUDIT.md) · [Phạm vi ADR-0015](decisions/2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) · [Trình tự ADR-0017](decisions/2026-12-01-launch-delivery-sequence.md)

## Lần đầu phải làm được gì?

Một thợ độc lập mở Today, biết việc tiếp theo, làm xong, lập hóa đơn và biết khách còn nợ bao nhiêu. Khách có thể đặt việc, theo dõi, duyệt báo giá và thanh toán qua link. Core giữ trạng thái dùng chung.

- **Free** có tối đa 30 việc/tháng. Thử ở mốc 29, 30 và 31, cả hai lần tạo đồng thời. Giữ hóa đơn, GST, thu tiền qua link hoặc QR, offline, checklist và hạn việc theo [điều khoản hiện hành](legal/terms-and-conditions.md).
- **Solo** là gói Core trả phí duy nhất. A$19/tháng cho thành viên sáng lập khi duy trì thuê bao, A$29/tháng giá chuẩn. Không hứa tự động dùng thử 7 ngày theo bản đặc tả cũ. Kiểm tra giá, quyền, hủy và hết hạn. Thanh toán của khách đi thẳng tới tài khoản thợ qua Stripe Connect, phí nền tảng 0%.
- **Business Panel và app** tiếp tục theo phạm vi đã duyệt. Với Free/Solo, xác minh phần giao nhau như danh tính, dữ liệu tổ chức, liên kết khách và tiền. Kiểm tra Panel với tổ chức chưa từng mua website và đã hủy. Việc mở riêng các tính năng Panel phải có bằng chứng của từng ADR.
- **Giữ ngoài đợt này** việc mở Team/Enterprise, Website Add-on, IAP, AI/OCR/thoại mới, tự động gửi SMS và nhà cung cấp kế toán mới. Không dùng mẫu, dữ liệu giả hay tài khoản có website để thay bằng chứng bắt buộc. Tap to Pay và Xero cần kiểm chứng riêng trước khi bật hoặc quảng bá. Nếu thiếu quyền lợi đã cam kết, xin quyết định phạm vi trước khi bán.

## Cách chọn đúng một việc

Chọn bước đầu chưa đạt. Ghi **luồng → điều kiện chưa đạt → cách thử → bằng chứng để đóng**. Nếu đã có code, chạy lại ca còn thiếu. Chỉ sửa lỗi tái hiện được trong ca đó. Không nhân tiện đổi giao diện, thay thư viện hay dọn toàn bộ dự án. Thay đổi luồng, hợp đồng hoặc kiến trúc vẫn theo [quy trình duyệt](../AGENTS.md#2-mandatory-3-stage-workflow).

Nếu chưa có staging, chuẩn bị số liệu đối chiếu C1 bằng [test danh tính](../tradie-kite-api/tests/integration/c1-identity.test.ts) và [test phiên](../tradie-kite-api/tests/integration/session-profile.test.ts) trên DB tạm. Ghi điều kiện còn thiếu. Không đánh dấu đạt bằng mock. Khi nghiệm thu, ghi ngày, SHA từng dịch vụ, bản app, môi trường, kết quả và đường dẫn bằng chứng an toàn tại dòng tương ứng. Giữ mỗi thay đổi trong một phạm vi, tối đa một migration mỗi PR theo ADR-0017.

## P0 · Điều kiện phát hành

| Thứ tự | Bằng chứng hiện có | Cần đạt trên bản ứng viên |
| --- | --- | --- |
| 0 · Chốt bản | [Core Dev](qa/2027-01-02-web-sign-in-cookie/index.html) chạy `def3e9d` trên `00053-bup`, [39/39 migration đến 0038](qa/2027-01-02-core-dev-0038-a1-a4/index.html). [Panel đã lên Dev](qa/2027-01-01-deploy-business-panel-airy-saas-gcp/index.html). Ảnh Panel dùng API mô phỏng. | Ghi SHA Core, worker, Web, Panel và bản iOS/Android. Kiểm tra CI cùng phiên bản, lịch sử migration từng DB, sao lưu và [quay lui](deploy-api-gcp.md). Không chạy lại migration đã áp dụng. |
| 1 · Danh tính · TRAD-13 | Đã chạy [C1](decisions/complete/2026-11-30-c1-identity-backfill-personal-orgs-profiles.md) trên Dev, kiểm tra Web → Panel, chặn đổi sang hồ sơ của tài khoản khác, thu hồi phiên và [xoá tài khoản thử](decisions/2026-12-26-account-controls-and-reauthentication.md). | Còn thiếu bằng chứng trên bản sao production, đăng ký bằng điện thoại với một Owner, lần gửi OTP thứ sáu trong giờ và các ca thiết bị bên dưới. Cần đối chiếu yêu cầu 401 khi Core ngừng với [đặc tả API](specs/2026-12-02-business-panel-api.md) quy định 503 khi mất kết nối. Chưa dừng Core trên Dev. |
| 2 · Thu tiền | [F01–F13](decisions/PRIORITIES.md) có bản sửa local. Có [test sổ thanh toán](../tradie-kite-api/tests/integration/phase-1-payments.test.ts). | Hai máy, offline rồi mở lại. Job hủy không thu, đúng khách, lưu chữ ký trước, A$110 đã nhận A$30 chỉ thu A$80. Stripe test đúng tài khoản, phí 0%, bấm đôi và phát lại webhook vẫn một bút toán. Thử hủy, lỗi và mất phản hồi. Kiểm chứng đối soát khi thiếu webhook. |
| 3 · Link và biểu mẫu | [Trang mẫu](decisions/2026-12-26-isolate-customer-payment-prototypes.md), [link có hạn](decisions/2026-12-26-customer-link-purpose-and-expiry.md), [giới hạn đặt việc](../tradie-kite-api/src/routes/public/directory.ts) và [intake Panel](../tradie-kite-business/panel/server/routes/intake.ts) đã có mã. | Thử link thật qua máy thử, sai mục đích, cũ, hết hạn, thu hồi, không lộ token, mẫu trả 404. Chỉ hiện đã trả khi Core xác nhận. Thử gửi lặp, chống lạm dụng và bàn phím trên form đang mở. Tách phần website của TRAD-10 theo [phạm vi](decisions/PRIORITIES.md). |
| 4 · Thuê bao Solo | [Stripe Sandbox](qa/2026-12-30-solo-checkout-sandbox.md) và [Checkout, Portal qua HTTPS local](qa/2026-12-30-solo-web-checkout.md) đã thử. | Hai tài khoản, đổi hồ sơ, webhook trễ hoặc lặp, cookie và đường về Web/app nội bộ. Quyền do Core xác nhận. Giữ IAP hoãn theo [0155](decisions/2026-12-30-solo-web-stripe-and-native-iap.md). |
| 5 · Phân phối | [Profile iOS đã kiểm tra](qa/2026-12-29-delivery.md) hết hạn 01/01/2027 theo giờ Brisbane. Chưa có bằng chứng thay thế cho bản phát hành. | Kiểm tra chữ ký, APNs, Apple Sign-In, Associated Domains, Firebase, push, deep link và hàng đợi worker. Trên máy đủ quyền, thử [hủy và khôi phục Tap to Pay](decisions/2026-12-29-tap-to-pay-recovery.md) bằng chế độ test. |

## P1 · Nghiệm thu B8 và luồng công khai

| Luồng | Ca phải qua sau P0 |
| --- | --- |
| Báo giá · TRAD-8 | [Tạo, lưu và cấp link](../tradie-kite-app/src/screens/invoices/quotes.ts) đã có. Mở lại, gửi, duyệt hai lần chỉ tạo một job, từ chối không có job. App đọc lại đúng trạng thái, giá và dòng hàng. Kiểm tra truy vấn B8 giới hạn theo tổ chức, không chỉ theo `tradie_id`. |
| Chi phí | Tạo, sửa, xoá, thử đồng bộ lại, đối chiếu GST, biên nhận, giới hạn quyền và không trùng khoản chi theo [B8](specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md). |
| Khách và hóa đơn · TRAD-12 | [Chi tiết hóa đơn](../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx) đã có. Tạo khách → đặt lịch → hoàn tất → lập hóa đơn. Đọc từng dòng bằng trình đọc màn hình, so số lượng, giá, GST, tổng và lịch sử đúng khách. Quyết định lời mời SMS riêng theo 0005. |
| Báo cáo thuế | So sổ tiền mặt, ngày biên nhận, kỳ BAS, năm tài chính và PDF. Chặn tài khoản không phải Owner. Nếu bật Xero, [thử lại trên tổ chức Xero thử nghiệm](qa/2026-12-28-completeness-verification.md), mỗi giao dịch đúng một lần. |
| Web công khai | /find hoặc /match → hồ sơ → /book → app nhận đúng một yêu cầu → /track đúng việc. Thử khi GPS mất tín hiệu. Kiểm tra liên kết tải, điều khoản, giá và nội dung mẫu trên tên miền đích. |

## Quyết định phát hành · TRAD-14

- [ ] Cùng một bản staging chạy trọn hai ca trên iOS, Android và web di động. Ca đầu tạo việc từ app và thu tiền mặt. Ca sau nhận yêu cầu web, gửi báo giá, khách duyệt, lập hoá đơn và thử thanh toán thành công lẫn thất bại.
- [ ] Lưu SHA, phiên bản app, kết quả từng ca, ảnh đã che dữ liệu và mã giao dịch test. Không còn lỗi mất dữ liệu, sai quyền, sai tiền hay xác nhận giả.
- [ ] Kiểm tra bàn phím, VoiceOver/TalkBack, cỡ chữ 200%, giảm chuyển động, trạng thái tải/lỗi và thử lại. Kiểm tra vùng chạm 44×44 px trên web, 44×44 pt trên iOS và 48×48 dp trên Android. Xác nhận worker, webhook, cảnh báo lỗi và cách quay lui trước khi phát hành.
- [ ] Nếu còn thiếu luồng B8, xin quyết định thay đổi phạm vi trước khi cắt. So lời hứa trên web và điều khoản với quyền đã thử. Rà soát pháp lý, nội dung tiền mặt, thuế và bản PDF theo [hướng dẫn sản phẩm](TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md). Ghi quyết định mở hoặc hoãn. Chỉ merge và phát hành khi được phép.

## Chuyển sang link khách mới · ADR-0096

1. Với DB cũ chưa có 0018, thử nâng cấp từ 0017 trên bản sao riêng. Nếu đã có 0018, chỉ xác minh kết quả và chạy các ca hồi quy. Chuẩn bị app và web tương thích. Xác minh WEB_APP_URL và NEXT_PUBLIC_API_URL đúng môi trường. Loại header X-Customer-Link và fragment khỏi log, analytics, báo lỗi và proxy. Tắt ghi lại link qua dịch vụ rút gọn.
2. Chỉ với hệ thống đang chuyển từ link cũ, thông báo người dùng về việc link cũ mất hiệu lực. Tạm dừng cấp link, đợi hết chuyến cũ. Migration chặn khi còn link cũ đang di chuyển chưa hết hạn. Chạy migration và chuyển Core cùng web, chỉ mở lại sau khi app tương thích.
3. Từ app dùng hai thiết bị kiểm tra SMS giữ nguyên fragment, chia sẻ lại khi mở app, đổi chuyến, huỷ, kết thúc GPS và review sau khi trả tiền. Xác minh 404 với link cũ. Nếu lỗi, ngừng cấp link và sửa tiếp, không khôi phục cột token rõ.

## Kiểm tra tài khoản trên staging · ADR-0097

1. Chỉ dùng tài khoản thử. Xác minh 0019 sau 0018 trên DB đích, cùng bản Core và worker tương thích. Trước khi phát hành app, kiểm tra lịch BullMQ account-document-cleanup chạy mỗi 5 phút và quyền liệt kê, xoá tệp trong bucket R2 thử.
2. Đăng nhập cùng tài khoản trên hai máy. Sau 10 phút, xác thực lại rồi xác nhận thủ công trong Account → Security. Kiểm tra cả hai phiên, push và link cá nhân hết hiệu lực. Trên máy còn việc offline, thử đồng bộ lỗi rồi thử lại. Không mất hàng đợi.
3. Thử xoá khi còn thành viên, khi mất mạng và khi huỷ. Sau đó dùng tài khoản thử không còn thành viên. Xác minh chứng từ và lịch sử org khác. Kiểm tra VoiceOver, TalkBack, cỡ chữ 200% và phím Back.
4. DELETE /account trả 202 và cleanup_pending khi quyền truy cập đã bị thu hồi. Worker chờ ít nhất 6 phút để URL upload cũ hết hạn rồi xử lý prefix documents/{accountId}/. Mô phỏng mất kết nối với R2 thử, xác minh còn document_cleanup_due_at, khôi phục và kiểm tra mốc chỉ được xoá khi prefix rỗng. Nếu còn lỗi, giữ tính năng ngoài bản phát hành. Không khôi phục phiên đã thu hồi.
5. Xác nhận luồng huỷ thuê bao bên nhà cung cấp trước khi mở cho người dùng trả phí. Xoá tài khoản không tự huỷ thuê bao. Xác nhận lịch xử lý chứng từ hết thời hạn lưu giữ riêng.

## Bằng chứng local · 02/01/2027 · TRAD-247

Đối chiếu `35a1a45` và cập nhật duy nhất bài kiểm tra Web ở `4f230af`. App qua 963/963 test. Trong các bộ được chọn, Core qua 246/246, Panel qua 114/114 giao diện và 26/26 máy chủ. Đã chạy với PostgreSQL 17 và Redis tạm, migrations Core 0000–0037, phiên, Core phía Panel và nhà cung cấp bên ngoài được mô phỏng ở các ca liên quan.

Web qua type-check, lint, build, cách ly mẫu 11/11. Giao diện và điều khoản đạt 64/64 trên mỗi trình duyệt Chromium và WebKit. Dùng production build local, `ENABLE_WEBSITE_ADDON=false`, cấu hình HTTPS thử cho `WEB_APP_URL`, `BUSINESS_PANEL_URL`, `CORE_AUTH_URL` và `NEXT_PUBLIC_API_URL`. Chạy [test UX](../tradie-kite-web/scripts/check-web-ux.mjs) và [test điều khoản](../tradie-kite-web/scripts/check-join-legal.mjs) với cùng cấu hình, giữ `WEB_TEST_ORIGIN` trên loopback. Đích /sites trở về /dashboard, hướng đến lịch hoặc khách vẫn được giữ.

Chưa chạy trọn CI, staging, giao dịch thật hay thiết bị thật trong lần này. Kết quả ở các mốc dưới đây chỉ áp dụng cho phiên bản ghi tại từng mốc.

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
