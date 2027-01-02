# Kiểm kê ADR cho lần ra mắt đầu tiên

[Baseline và việc tiếp theo](../first-launch.md) · [Quyết định cần xem](PRIORITIES.md) · TRAD-247 · 02/01/2027 · `35a1a45`

**192 hồ sơ** gồm 181 `APPROVED` (46 trong `complete/`, 135 ngoài thư mục đó), 7 `PENDING_HUMAN_APPROVAL` và 4 `REJECTED`. Hai hồ sơ từ chối trong `archive/`, ADR-0160 và ADR-0184 ở thư mục chính.

Đếm theo đường dẫn của từng file quyết định trong Git. Có 11 tiêu đề không có số và 6 số được dùng hai lần (0019, 0034, 0038, 0074, 0143, 0179). Mỗi dòng có một nhóm chính. Nhãn nhóm mô tả việc còn lại theo bằng chứng ở mốc này, không cấp quyền triển khai. Cột cuối dẫn tới một điểm đối chiếu. Sự tồn tại của file, ô đã đánh dấu hay kết quả Dev đều chưa đủ để kết luận chạy được trên staging.

**Cách đọc 135 hồ sơ đã duyệt ngoài thư mục hoàn tất**

- 5 hồ sơ có phần triển khai còn thiếu được nêu rõ dưới đây. Không lấy số này làm tổng số lỗi của dự án.
- 37 hồ sơ cần kiểm chứng theo luồng phát hành, 14 thuộc Panel và Core dùng chung, 53 dùng khi kiểm tra hồi quy. Một ca có thể đóng nhiều mục.
- 9 hồ sơ hoãn hoặc giữ tắt, 15 chỉ còn giá trị đối chiếu cho cách làm cũ, 2 quy định phạm vi và thứ tự.

Xem [các điểm chưa đủ bằng chứng](PRIORITIES.md) về đối soát đêm, form công khai và cam kết khi mở bán. Đợt kiểm kê đối chiếu hồ sơ, mã nguồn, test và báo cáo đã lưu. Chưa chạy lại mọi tiêu chí của từng ADR.

## Phần triển khai còn thiếu · 5

APPROVED · Các phần dưới đây còn thiếu chức năng hoặc bước tích hợp. Bốn quyết định Panel và một thử nghiệm thoại có phạm vi riêng.

| Hồ sơ | Hiện trạng và bước tiếp theo | Đối chiếu |
| --- | --- | --- |
| [ADR-0152 · Trợ lý cuộc gọi nhỡ](2026-12-30-openai-in-job-voice.md) | Đã mô phỏng. Còn đường dây thử, khôi phục và tích hợp app sau khi đạt. Ngoài đợt mở bán. | [QA](../qa/2026-12-31-missed-call-pilot/index.html) |
| [ADR-0173 · Panel độc lập và tăng trưởng](2027-01-01-business-panel-growth-and-dispatch-features.md) | Có intake, CSV, báo giá, cọc, điều phối, công nợ, Insights. Còn gửi bản tin thứ Hai tự động và xác minh worker. | [QA](../qa/2027-01-01-business-panel-insights-digest/index.html) |
| [ADR-0174 · Panel tiền và kế toán](2027-01-01-business-panel-money-and-accounting.md) | Có tổng quan và công nợ. Chưa thấy đủ luồng đối soát tiền về, thu/hoàn, duyệt chi, xuất file và kết nối kế toán trên Panel. | [Panel](../../tradie-kite-business/panel/app/dashboard/payments/page.tsx) |
| [ADR-0175 · Thành viên](2027-01-01-business-panel-team-and-membership.md) | Có quản trị, mã tham gia và gỡ thành viên. Còn gửi SMS và phía người nhận tham gia trên app/web. | [QA](../qa/2027-01-01-business-panel-team-licences/index.html) |
| [ADR-0176 · Bảo mật và lịch](2027-01-01-business-panel-security-settings-and-calendar.md) | Đã có chặng 2 cài đặt và nhật ký. Còn chặng 1 gồm 2FA, khôi phục và thu hồi phiên, chặng 3 đồng bộ lịch. | [QA](../qa/2027-01-01-business-panel-settings-activity/index.html) |

## Chờ quyết định · 7

PENDING_HUMAN_APPROVAL · Chưa được triển khai đề xuất. Bằng chứng ở đây mô tả hiện trạng hoặc tài liệu liên quan.

| Hồ sơ | Hiện trạng và bước tiếp theo | Đối chiếu |
| --- | --- | --- |
| [ADR-0005 · Mời khách SMS](2026-11-28-mobile-invite-screen.md) | TRAD-15. Màn Invite chưa chứng minh gửi và lưu đồng ý. Xét cùng Customers. | [App](../../tradie-kite-app/src/screens/profile/InviteScreen.tsx) |
| [ADR-0018 · Nhập preset website](2026-12-01-site-template-presets-import.md) | TRAD-16. Hoãn nhập bộ mẫu, kể cả khi đã có pack cho Puck. | [Panel](../../tradie-kite-business/panel/components/site-editor/packs.ts) |
| [ADR-0078 · AI soạn website](2026-12-22-ai-assisted-website-drafts.md) | Hoãn cùng Add-on. Không mở quyền dùng dữ liệu hoặc xuất bản. | [README.md](../design/site-templates/README.md) |
| [ADR-0134 · Rà soát web lần hai](2026-12-29-web-ux-reaudit-fixes.md) | 10 mục. Ưu tiên tái hiện 04 trả tiền khi chưa rõ kết quả, 08 polling sau 404/410. | [Đối chiếu](../design/2026-12-29-web-reaudit/README.md) |
| [ADR-0153 · Gỡ tích hợp cũ](2026-12-30-retire-legacy-third-party-remnants.md) | TRAD-172. Phần quyền riêng tư đã tách sang 0167. Chưa duyệt dọn SDK, lockfile và CI. | [QA](../qa/2026-12-31-ocr-image-privacy/index.html) |
| [ADR-0163 · Kế toán nhiều nhà cung cấp](2026-12-30-multi-provider-accounting-sync.md) | Không mở MYOB hoặc QuickBooks theo 0174. Kiểm thử Xero hiện có riêng. | [QA](../qa/2026-12-30-multi-provider-accounting-sync/index.html) |
| [ADR-0171 · Tax Invoice PDF](2026-12-31-ato-tax-invoice-pdf-compliance.md) | Đề xuất tên người mua từ A$1.000, đơn giá, thông báo GST. Mã 0025 đã dùng. | [Core](../../tradie-kite-api/src/services/pdf.service.ts) |

## Kiểm chứng bản phát hành · 37

APPROVED · Có code hoặc test liên quan. Kiểm tra theo chặng trong baseline, kể cả khi hồ sơ con đã đóng.

| Hồ sơ | Hiện trạng và bước tiếp theo | Đối chiếu |
| --- | --- | --- |
| [ADR-0010 · Schema hai DB](2026-11-29-schema-alignment-both-databases.md) | Có migration mở rộng. Đối chiếu đường nâng cấp và dữ liệu đích riêng. | [Core](../../tradie-kite-api/drizzle/0008_schema_alignment_expand.sql) |
| [ADR-0011 · An toàn schema](2026-11-29-schema-alignment-fixes.md) | Có bộ kiểm tra. Xác minh nâng cấp từ mốc cũ trước khi áp dụng. | [check-migration-safety.mjs](../../scripts/check-migration-safety.mjs) |
| [ADR-0046 · CI database](2026-12-05-ci-database-safety-guards.md) | Có workflow. Gắn kết quả CI của bản ứng viên, gồm kiểm tra skip và tính bất biến. | [ci.yml](../../.github/workflows/ci.yml) |
| [ADR-0012 · Bảo vệ đăng nhập](2026-11-30-auth-step-1-hardening.md) | Thử OTP, nâng cấp bản cài, mất kết nối và khôi phục thông tin phiên. | [Test Core](../../tradie-kite-api/tests/unit/auth.otp.test.ts) |
| [ADR-0013 · Phiên và hồ sơ](2026-11-30-auth-step-2-session-profiles.md) | Xác minh nhà cung cấp thật, đổi tổ chức, khởi động lại và cache. | [Test Core](../../tradie-kite-api/tests/integration/session-profile.test.ts) |
| [ADR-0016 · Web vào Panel](2026-11-30-auth-step-3-business-panel-sign-in.md) | Thử cookie, đúng tổ chức, đích quay về và 401 nếu Core dừng. | [Panel](../../tradie-kite-business/panel/server/test/session-verifier.test.ts) |
| [ADR-0019 · Đăng nhập web](2026-12-01-web-sign-in-design-system.md) | Thử các phương thức thật, lỗi và bàn phím trên domain đích. | [Web](../../tradie-kite-web/app/sign-in/sign-in-form.tsx) |
| [ADR-0020 · Đăng nhập app](2026-12-01-mobile-sign-in-flow-completion.md) | Thử reset email HTTPS, deep link, không lộ tài khoản và trình đọc màn hình. | [App](../../tradie-kite-app/src/screens/auth/ResetPasswordScreen.tsx) |
| [ADR-0097 · Kiểm soát tài khoản](2026-12-26-account-controls-and-reauthentication.md) | Thử hai máy, thu hồi, xoá, dọn R2 lỗi rồi thử lại. | [Core](../../tradie-kite-api/src/services/account-deletion.service.ts) |
| [ADR-0118 · Kích hoạt Free](2026-12-28-free-activation-and-job-start.md) | Chạy lại đăng ký, duyệt hồ sơ, mốc 29/30/31 và Solo hết hạn trên staging. | [Test Core](../../tradie-kite-api/tests/integration/free-activation.test.ts) |
| [ADR-0003 · Bỏ marketplace và escrow](2026-11-28-marketplace-escrow-vs-no-platform-cut.md) | Còn tệp lịch sử. Kiểm tra route và điều hướng không mở, phí nền tảng 0%. | [Core](../../tradie-kite-api/src/app.ts) |
| [ADR-0040 · Toàn vẹn tiền](2026-12-04-phase-1-payment-integrity-and-tenant-isolation.md) | Đã có ledger và đối soát theo yêu cầu. Thử Connect, phát lại, đối chiếu lịch chạy đêm với 0017. | [Test Core](../../tradie-kite-api/tests/integration/phase-1-payments.test.ts) |
| [ADR-0041 · Phân tách tổ chức](2026-12-04-phase-2-organisation-tenancy-and-storefront-sync.md) | Có kiểm thử RLS. Xác minh chéo tổ chức trên luồng phát hành, hoãn phần storefront. | [Test Core](../../tradie-kite-api/tests/integration/phase-2-tenancy.test.ts) |
| [ADR-0054 · R2 và PDF](2026-12-11-r2-private-media-and-short-lived-invoice-pdf.md) | Thử URL hết hạn, quyền chéo, metadata và thu hồi chứng từ ở môi trường đích. | [Test Core](../../tradie-kite-api/tests/unit/r2.private-media.test.ts) |
| [ADR-0094 · Cách ly mẫu thanh toán](2026-12-26-isolate-customer-payment-prototypes.md) | Thử 404 và rà SMS, email, liên kết cũ bên ngoài repo. | [Web](../../tradie-kite-web/scripts/check-customer-prototypes.mjs) |
| [ADR-0096 · Mục đích và hạn link](2026-12-26-customer-link-purpose-and-expiry.md) | Đối chiếu 0018, link cũ, thu hồi, giữ fragment và kết thúc GPS. | [Core](../../tradie-kite-api/src/services/customer-link.service.ts) |
| [ADR-0119 · Hóa đơn và sổ khách](2026-12-28-invoice-correctness-and-customer-ledger.md) | So dòng hàng, tổng, GST, khách và quyền đọc hai tổ chức. | [Core](../../tradie-kite-api/drizzle/0020_invoice_integrity.sql) |
| [ADR-0122 · Link thu và biên nhận](2026-12-28-invoice-payment-links-and-receipts.md) | Thử lỗi, hủy, webhook lặp, đối soát trước khi hiện đã trả. | [Test Core](../../tradie-kite-api/tests/integration/invoice-links.test.ts) |
| [ADR-0155 · Thuê bao Solo](2026-12-30-solo-web-stripe-and-native-iap.md) | Web có Checkout và Portal. Còn webhook, cookie, đổi hồ sơ, quay về app nội bộ. Hoãn IAP cả hai hệ. | [QA](../qa/2026-12-30-solo-web-checkout.md) |
| [ADR-0157 · Số dư và thử lại](2026-12-30-mobile-invoice-balance-and-create-retries.md) | F04–05. Thử thu phần còn lại và lặp lần tạo không sinh bản ghi trùng. | [Test app](../../tradie-kite-app/__tests__/screens/invoiceBalance.test.ts) |
| [ADR-0159 · Lịch và ghi chú](2026-12-30-job-reschedule-and-notes-conflicts.md) | F09–10. Thử hai thiết bị sửa cùng phiên bản, không mất nội dung. | [QA](../qa/2026-12-30-job-edit-conflicts/index.html) |
| [ADR-0162 · Tiền mặt và hạn trả](2026-12-30-cash-receipt-and-invoice-due-dates.md) | F06–07. Thử qua nửa đêm và hạn theo tổ chức cho hóa đơn mới, giữ lịch sử. | [QA](../qa/2026-12-30-cash-and-invoice-dates/index.html) |
| [ADR-0008 · Điều khoản](2026-11-29-legal-documents-terms-privacy-community.md) | Đối chiếu bản sử dụng, đồng ý và duyệt nội dung công khai. | [QA](../qa/2026-12-31-legal-docs-sync/index.html) |
| [ADR-0167 · Riêng tư OCR](2026-12-31-ocr-image-privacy.md) | Có chặn trên Core và worker. Đối chiếu phiên bản điều khoản, kiểm tra vẫn tắt. | [QA](../qa/2026-12-31-ocr-image-privacy/index.html) |
| [ADR-0172 · Pháp lý web](2027-01-01-web-legal-links-and-book-privacy-notice.md) | Có liên kết và thông báo khi đặt việc. Thử bàn phím, đọc và quay lại form. | [QA](../qa/2027-01-01-adr-0172-web-legal-links/index.html) |
| [ADR-0080 · Tìm thợ](2026-12-23-find-tradie-api-wiring.md) | Có client và API. Thử khu vực thật, lỗi bản đồ, danh sách thay thế. | [Web](../../tradie-kite-web/app/find/FindClient.tsx) |
| [ADR-0081 · Hồ sơ và đặt việc](2026-12-23-find-tradie-publication-and-job-requests.md) | Thử công khai, ẩn hồ sơ, nhận đúng một yêu cầu dù không có push. | [Test Core](../../tradie-kite-api/tests/integration/public-directory.test.ts) |
| [ADR-0082 · Smart Match](2026-12-25-smart-match-live-ranking-and-availability.md) | Hồi quy xếp hạng và giờ rảnh hiện có. Không mở rộng thuật toán. | [Test Core](../../tradie-kite-api/tests/unit/smart-match.test.ts) |
| [ADR-0004 · Khách hàng](2026-11-28-mobile-customers-screen.md) | Thử tìm, thêm, sửa, mở lịch sử đúng khách và phân quyền. | [Test app](../../tradie-kite-app/__tests__/screens/customers.test.tsx) |
| [ADR-0047 · B8 đợt đầu](2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md) | Test có luồng Expenses và Tax. Dùng 0120–0121 để kiểm tra luồng thật. | [Test Core](../../tradie-kite-api/tests/integration/earnings-expenses.test.ts) |
| [ADR-0120 · Báo giá](2026-12-28-quotes-and-customer-decisions.md) | TRAD-8. Có nháp và link. Thử gửi, từ chối, duyệt đồng thời trên staging. | [Test Core](../../tradie-kite-api/tests/integration/quotes.test.ts) |
| [ADR-0124 · Báo giá đến thanh toán](2026-12-28-accepted-quote-to-payment.md) | Kiểm tra một job, dòng bổ sung, chữ ký và số dư cuối. | [QA](../qa/2026-12-29-quote-invoice/) |
| [ADR-0121 · Chi phí và thuế](2026-12-28-expense-tax-completion.md) | Đối chiếu GST, BAS, năm tài chính, PDF và quyền Owner. | [Test Core](../../tradie-kite-api/tests/integration/earnings-expenses.test.ts) |
| [ADR-0123 · Lịch, offline và Xero](2026-12-28-calendar-offline-xero-and-release.md) | Thử mất mạng và kết nối lại, tổ chức Xero thử, mỗi chứng từ đúng một lần. | [Test Core](../../tradie-kite-api/tests/integration/xero-delivery.test.ts) |
| [ADR-0126 · Phân phối và worker](2026-12-29-ios-push-customer-links-and-worker.md) | Quyền iOS, push, deep link, lịch worker và nhà cung cấp trên bản phân phối. | [QA](../qa/2026-12-29-delivery.md) |
| [ADR-0131 · Khôi phục Tap to Pay](2026-12-29-tap-to-pay-recovery.md) | Có logic khôi phục. Thiếu bằng chứng quyền và giao dịch thử trên máy thật. | [Test app](../../tradie-kite-app/__tests__/screens/invoices.payment.test.tsx) |
| [ADR-0187 · Phiên bản job, quyền và đồng bộ](2027-01-02-job-lifecycle-p0-a.md) | TRAD-258 · Cục bộ `5953dfc`. TRAD-263 · Core Dev `1745035` đã qua A1–A4 ở chế độ strict, đủ 39 migration. Còn nâng cấp app, hai máy thật, trợ năng, mạng và quyền trên staging. | [QA Core Dev](../qa/2027-01-02-core-dev-0038-a1-a4/index.html) · [QA Android và Core](../qa/2027-01-02-job-lifecycle-p0-a/index.html) · [Đối chiếu V10](../design/2027-01-02-job-lifecycle-audit/index.html#V10) |

## Business Panel và Core dùng chung · 14

APPROVED · Dùng tổ chức không có website. Xác minh luồng được bật, kể cả quyền phía máy chủ.

| Hồ sơ | Hiện trạng và bước tiếp theo | Đối chiếu |
| --- | --- | --- |
| [2026-11-29 · Chuyển dashboard](2026-11-29-move-dashboard-to-business-panel.md) | Panel độc lập đã có. Không chuyển lại các trang sang Web. | [Panel](../../tradie-kite-business/panel/app/dashboard/DashboardShell.tsx) |
| [ADR-0007 · Outbox và quyền nội bộ](2026-11-28-core-outbox-and-internal-entitlements-api.md) | Có kiểm thử delivery. Kiểm tra phần dùng chung, không yêu cầu site cho Panel. | [Test Core](../../tradie-kite-api/tests/integration/phase-2-outbox.test.ts) |
| [ADR-0009 · Khởi tạo Business](2026-11-29-business-init.md) | Đã có workspace. Dùng cấu trúc Panel hiện hành khi xác minh. | [Panel](../../tradie-kite-business/panel/server/test/independent-panel.test.ts) |
| [ADR-0036 · API nội bộ v2](2026-12-02-internal-api-v2.md) | Có đường gọi theo tổ chức. Xác minh quyền từng thao tác còn dùng. | [Core](../../tradie-kite-api/src/routes/internal/index.ts) |
| [ADR-0037 · Facade theo giai đoạn](2026-12-02-panel-facade-routes-in-scope.md) | Kiểm tra lỗi, phiên và quyền trên hợp đồng hiện hành. | [Panel](../../tradie-kite-business/panel/server/test/facade-routes.test.ts) |
| [ADR-0039 · Nối giao diện với API](2026-12-04-panel-ui-api-wiring.md) | Có query thật. Phân biệt dữ liệu thật và mô phỏng khi nghiệm thu. | [Panel](../../tradie-kite-business/panel/lib/queries/facade.ts) |
| [ADR-0042 · Khoảng trống API](2026-12-05-panel-api-gaps-v2.md) | Có test hồi quy. Không suy ra đã đóng mọi mục D1–D15 ở staging. | [Test Core](../../tradie-kite-api/tests/integration/panel-gaps-b0.test.ts) |
| [ADR-0156 · Vận hành](2026-12-30-business-panel-operations.md) | Có ba đợt. Còn kiểm tra quyền thật, trợ năng và khôi phục. | [Test Core](../../tradie-kite-api/tests/integration/panel-operations.test.ts) |
| [ADR-0177 · Cloud Run và Web sign-in](2027-01-01-business-panel-cloud-run-and-web-sign-in.md) | TRAD-264 · Core Dev `def3e9d` đã qua đăng nhập, tải lại và đăng xuất trên Edge với cookie cũ và tài khoản thử. Còn kiểm tra vai trò thật và staging. | [Phiên Web](../qa/2027-01-02-web-sign-in-cookie/index.html) · [Triển khai](../qa/2027-01-01-adr-0177-business-panel-gcp-deploy/index.html) |
| [ADR-0178 · shadcn/ui](2027-01-01-business-panel-default-shadcn-ui.md) | Đã dựng lại. Theo 0182–0183 cho giao diện, giữ hành vi và quyền. | [QA](../qa/2027-01-01-adr-0178-panel-shadcn-rebuild/index.html) |
| [ADR-0179 · ChronoKit](2027-01-01-business-panel-schedule-chronokit.md) | Có lịch và adapter. Nghiệm thu múi giờ và thao tác không kéo thả. | [QA](../qa/2027-01-01-adr-0179-chronokit-schedule/index.html) |
| [ADR-0180 · SMS sau cuộc gọi nhỡ](2027-01-01-business-panel-missed-call-sms-preferences.md) | Có kiểm tra STOP với đầu gửi giả. Giữ tự động hóa tắt, còn đọc màn hình và zoom. | [QA](../qa/2027-01-01-business-panel-missed-call-sms/index.html) |
| [ADR-0182 · Field-Clarity](2027-01-01-business-panel-stitch-field-clarity.md) | Giữ tìm kiếm và quyền. 0183 thay cách bố trí khung và bề mặt. | [QA](../qa/2027-01-01-business-panel-stitch-field-clarity/index.html) |
| [ADR-0183 · Airy SaaS](2027-01-01-business-panel-airy-saas-flat-surface.md) | Giao diện hiện hành. Còn xác minh với dữ liệu và vai trò thật. | [QA](../qa/2027-01-01-business-panel-airy-saas/index.html) |

## Hồi quy theo luồng · 53

APPROVED · Kiểm tra khi chạy ca tương ứng. Một lần thử trên thiết bị có thể làm bằng chứng cho nhiều ADR. Không tạo một đợt thiết kế cho mỗi dòng.

| Hồ sơ | Hiện trạng và bước tiếp theo | Đối chiếu |
| --- | --- | --- |
| [2026-11-28 · Bộ UI app](2026-11-28-mobile-ui-component-library.md) | Kiểm tra trình đọc trên luồng thật dùng thành phần chung. | [App](../../tradie-kite-app/src/screens/dev/DesignCatalogScreen.tsx) |
| [2026-11-28 · Bộ UI web](2026-11-28-web-ui-component-library.md) | Kiểm tra focus và trình đọc trên form hiện hành, bỏ qua catalogue nội bộ. | [Web](../../tradie-kite-web/app/design/page.tsx) |
| [ADR-0034 · Tách ui-native](2026-12-02-ui-native-package-extraction.md) | Có gói dùng chung. Kiểm chứng trên máy thật khi chạm thành phần. | [package.json](../../packages/ui-native/package.json) |
| [ADR-0034 · Trạng thái TextField](2026-12-05-ui-native-textfield-status-prop.md) | Kiểm tra ABN lỗi và thông báo không chỉ dựa vào màu. | [TextField.tsx](../../packages/ui-native/src/components/ds/TextField.tsx) |
| [ADR-0038 · Chuyển màn 4a–c](2026-12-02-ui-native-phase-4-screen-migration.md) | Có test di chuyển. Kiểm tra lại màn đang dùng. | [Test app](../../tradie-kite-app/__tests__/screens/migration/migratedScreens.test.tsx) |
| [ADR-0038 · Chuyển màn 4d](2026-12-05-ui-native-phase-4d-board-less-screen-migration.md) | Đối chiếu sáu màn và điều hướng nếu có lỗi. | [Test app](../../tradie-kite-app/__tests__/screens/migration/boardlessScreens.test.tsx) |
| [ADR-0049 · App theo thiết kế](2026-12-09-app-design-parity-fixes.md) | Thử sheet, bàn phím, chọn ngày và Back trên Android. | [Test app](../../tradie-kite-app/__tests__/screens/designParity.test.tsx) |
| [ADR-0050 · Màn app khi ra mắt](2026-12-10-app-launch-screens-wiring.md) | Nghiệm thu quyền, trạng thái lỗi và điều hướng thật. | [Test app](../../tradie-kite-app/__tests__/screens/dailyTools.test.tsx) |
| [ADR-0051 · Dark mode](2026-12-11-app-design-parity-dark-mode-and-launch-polish.md) | Thử sáng/tối, tương phản và trình đọc. | [Test app](../../tradie-kite-app/__tests__/screens/darkModeAndLegacyScreens.test.tsx) |
| [ADR-0058 · Tải và đăng nhập](2026-12-19-mobile-data-states-and-sign-in-accessibility.md) | Thử mạng chậm, cỡ chữ 200%, lỗi và thử lại. | [Test app](../../tradie-kite-app/__tests__/screens/auth/signInHero.test.tsx) |
| [ADR-0059 · Header mobile](2026-12-21-mobile-header-and-ux-optimization.md) | Thử tiêu điểm và cỡ chữ lớn khi cuộn. | [Test app](../../tradie-kite-app/__tests__/screens/headerOptimization.test.tsx) |
| [ADR-0060 · Skeleton và tài khoản](2026-12-21-mobile-ux-skeleton-copy-and-account-ia.md) | Thử mất mạng, tải chậm, thao tác khi chưa có dữ liệu. | [Test app](../../tradie-kite-app/__tests__/screens/dailyCoreUpgrade.test.tsx) |
| [ADR-0062 · Hồ sơ](2026-12-21-profile-screen-visual-and-ux-upgrade.md) | Kiểm tra độ đọc và đường vào cài đặt. | [App](../../tradie-kite-app/src/screens/profile/ProfileScreen.tsx) |
| [ADR-0063 · Hóa đơn và khách](2026-12-21-invoice-and-customer-management-upgrade.md) | Hồi quy lịch sử, trạng thái rỗng và liên kết chi tiết. | [Test app](../../tradie-kite-app/__tests__/screens/invoiceAndCustomerUpgrade.test.tsx) |
| [ADR-0074 · Đổi tên TradieKite](2026-12-21-tradiekite-brand-rename.md) | Kiểm tra nâng cấp giữ phiên, liên kết và tên hiển thị công khai. | [Test app](../../tradie-kite-app/__tests__/screens/designResyncJobs.test.tsx) |
| [ADR-0075 · Nhận diện 01A](2026-12-21-tradiekite-brand-pack-01a.md) | Kiểm tra bộ cài, đọc màn hình và tương phản theo 0181. | [QA](../qa/2027-01-01-mobile-appearance-accent-only-themes/index.html) |
| [ADR-0083 · Chi tiết hóa đơn](2026-12-25-invoice-detail-construction-style.md) | Đọc từng dòng, số tiền và hành động với chữ lớn. | [App](../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx) |
| [ADR-0084 · Danh sách và tạo hóa đơn](2026-12-25-invoice-list-and-create-construction-style.md) | Kiểm tra tạo nhiều dòng, offline và quay lại. | [App](../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx) |
| [ADR-0086 · Việc chính trên Today](2026-12-26-today-active-job-hierarchy.md) | Thử VoiceOver, lộ trình nhiều ca và thiếu GPS. | [App](../../tradie-kite-app/src/screens/dashboard/DashboardScreen.tsx) |
| [ADR-0087 · Trạng thái hồ sơ](2026-12-26-profile-identity-and-readiness.md) | Đối chiếu quyền thực và thông báo sẵn sàng. | [Test app](../../tradie-kite-app/__tests__/screens/publicProfile.test.tsx) |
| [ADR-0088 · Thẻ chưa trả](2026-12-26-unpaid-invoice-cards.md) | Thử số tiền dài và cỡ chữ 200% với số dư một phần. | [Test app](../../tradie-kite-app/__tests__/screens/invoiceBalance.test.ts) |
| [ADR-0089 · Thao tác hóa đơn](2026-12-26-invoice-detail-actions.md) | Thử huỷ, chọn đúng hóa đơn và trả focus. | [Test app](../../tradie-kite-app/__tests__/screens/invoiceMarkPaid.test.tsx) |
| [ADR-0090 · Dock](2026-12-26-floating-tab-dock.md) | Hồi quy bốn tab, Back và hàng cuối danh sách. | [appTabBar.test.tsx](../../tradie-kite-app/__tests__/app/appTabBar.test.tsx) |
| [ADR-0091 · Danh sách hoạt động](2026-12-26-activity-lists.md) | Thử đổi ngày, trùng tên và lọc kết hợp. | [Test app](../../tradie-kite-app/__tests__/screens/activityLists.test.ts) |
| [ADR-0092 · Trạng thái job](2026-12-26-job-status-pills.md) | Kiểm tra tên trạng thái lạ và đọc không dựa màu. | [JobStatusPill.tsx](../../tradie-kite-app/src/components/jobs/JobStatusPill.tsx) |
| [ADR-0093 · Vuốt dock iOS](2026-12-26-ios-dock-scrubbing.md) | Thử hủy vuốt, chuyển tab và VoiceOver thật. | [glassDock.test.tsx](../../tradie-kite-app/__tests__/app/glassDock.test.tsx) |
| [ADR-0095 · Tiêu đề nhóm](2026-12-26-activity-group-headings.md) | Có kết quả trong ADR. Giữ khả năng phân biệt ngày và tiền quá hạn. | [Đối chiếu](../design/2026-12-27-list-audit/README.md) |
| [ADR-0098 · Hóa đơn dạng biên nhận](2026-12-27-invoice-detail-receipt.md) | Giữ phân biệt đang chờ với đã trả. | [App](../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx) |
| [ADR-0100 · Lịch trong Jobs](2026-12-27-jobs-agenda.md) | Kiểm tra ngày và bộ lọc sau khi quay về. | [App](../../tradie-kite-app/src/screens/jobs/JobListScreen.tsx) |
| [ADR-0101 · Sổ hóa đơn](2026-12-27-invoices-ledger.md) | So tổng, lọc và Collect trên số dư thực. | [App](../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx) |
| [ADR-0102 · Tiền trên Today](2026-12-27-today-money-summary.md) | Đối chiếu kỳ Sydney với Earnings, kể cả số 0. | [QA](../qa/2026-12-30-earnings-and-recent-invoices/index.html) |
| [ADR-0103 · Thông báo](2026-12-27-notifications-by-day.md) | F11. Thử cuộn, đánh dấu, mở đúng hồ sơ và quay lại. | [QA](../qa/2026-12-30-paging-and-notifications/index.html) |
| [ADR-0111 · Điều hướng header](2026-12-27-mobile-header-navigation-consistency.md) | Thử mở từ link, thông báo và khôi phục phiên. | [Test app](../../tradie-kite-app/__tests__/screens/headerOptimization.test.tsx) |
| [ADR-0128 · Biểu đồ thu nhập](2026-12-29-mobile-earnings-chart.md) | Đọc số liệu và thứ tự focus trên máy thật. | [App](../../tradie-kite-app/src/screens/earnings/EarningsChart.tsx) |
| [ADR-0132 · Web sau audit](2026-12-29-web-ux-audit-fixes.md) | Kiểm tra bàn phím, zoom 200%, giảm chuyển động và trình đọc. | [Đối chiếu](../design/2026-12-29-web-ux-verification/README.md) |
| [ADR-0133 · Tìm kiếm và thử lại](2026-12-29-web-directory-retry-match-and-payment-example.md) | Thử không có kết quả, lỗi mạng và ví dụ thanh toán. | [Đối chiếu](../design/2026-12-29-web-focused-review/README.md) |
| [ADR-0135 · CTA tải app](2026-12-29-web-home-cta-and-app-screens.md) | Xác minh link cửa hàng và ảnh ghim bản đồ trên bản phát hành. | [Đối chiếu](../design/2026-12-29-web-app-cta/README.md) |
| [ADR-0136 · Trang chủ](2026-12-29-web-landing-page-design.md) | Rà thông tin và thao tác cảm ứng. | [Đối chiếu](../design/2026-12-29-web-landing-page-design/README.md) |
| [ADR-0137 · Chuyển động trang chủ](2026-12-29-web-home-motion.md) | Hồi quy Reduce Motion và VoiceOver. | [Đối chiếu](../design/2026-12-29-web-home-motion/README.md) |
| [ADR-0138 · Hiện khi cuộn](2026-12-29-web-home-scroll-reveal.md) | Bảo đảm nội dung vẫn đọc được khi tắt chuyển động. | [Đối chiếu](../design/2026-12-29-web-home-scroll-reveal/README.md) |
| [ADR-0139 · Nền hero](2026-12-29-web-hero-background.md) | Thử độ tương phản và link trên điện thoại. | [Đối chiếu](../design/2026-12-29-web-hero-background/README.md) |
| [ADR-0143 · Audit mobile](2026-12-30-mobile-ux-audit-fixes.md) | Kiểm tra giọng đọc, bàn phím ngoài và focus trên máy thật. | [Đối chiếu](../design/2026-12-30-mobile-ux-audit/verification.md) |
| [ADR-0145 · Option B](2026-12-30-mobile-option-b-app-wide.md) | Đã triển khai 4 đợt, 53 điểm vào. Chỉ hồi quy màn thuộc ca phát hành. | [Đối chiếu](../design/2026-12-30-mobile-option-b/README.md) |
| [ADR-0146 · Lộ trình nhiều điểm](2026-12-30-mobile-today-stop-routes.md) | So ghim và tuyến, fallback, thao tác một tay. | [Đối chiếu](../design/2026-12-30-mobile-today-stop-routes/README.md) |
| [ADR-0148 · Năm danh sách gọn](2026-12-30-mobile-compact-lists.md) | Có ảnh hai nền tảng. Kiểm tra phân trang và trợ năng trên bản Release. | [Đối chiếu](../design/2026-12-30-mobile-compact-lists/verification.md) |
| [ADR-0149 · Thao tác tại công trình](2026-12-30-mobile-field-ux.md) | Các mục 01–16 đã có. Thử hai máy, huỷ, giữ nháp và chữ ký. | [Đối chiếu](../design/2026-12-30-mobile-field-ux/README.md) |
| [ADR-0158 · Minh họa AI](2026-12-30-web-ai-preview.md) | Phân biệt mẫu và dịch vụ đang bật khi kiểm tra nội dung. | [QA](../qa/2026-12-30-web-ai-preview/index.html) |
| [ADR-0164 · Trang Business](2026-12-30-web-business-reading.md) | Giữ nội dung đã kiểm tra, xác minh lời hứa sản phẩm. | [QA](../qa/2026-12-30-web-business-reading/index.html) |
| [ADR-0165 · Giá Team](2026-12-30-web-team-pricing.md) | Chỉ thông báo sắp có. Không mở gói. | [QA](../qa/2026-12-30-web-team-pricing/index.html) |
| [ADR-0166 · Thư viện ngành](2026-12-30-web-trade-gallery.md) | Hồi quy liên kết tới tìm kiếm. | [QA](../qa/2026-12-30-web-trade-gallery/index.html) |
| [ADR-0181 · Appearance](2027-01-01-mobile-appearance-accent-only-themes.md) | Dùng màu nhấn hiện tại khi kiểm tra độ đọc. | [QA](../qa/2027-01-01-mobile-appearance-accent-only-themes/index.html) |
| [ADR-0185 · Nhóm thông tin mobile](2027-01-02-mobile-screen-grouping.md) | TRAD-252 · `7b32a40`. Đã kiểm tra 48 màn và 3 trạng thái trên máy ảo. Còn bản đồ iOS, trợ năng và luồng trên máy thật. | [Ảnh iOS và Android](../qa/2027-01-02-mobile-screen-grouping/index.html) |
| [ADR-0186 · Chạm thanh chia sẻ hành trình](2027-01-02-mobile-trip-tap-confirmation.md) | TRAD-254 · `36ebdcc`. Đã thử chạm, vuốt và phím trên Android giả lập. Còn máy thật, trình đọc màn hình và thao tác iOS. | [Ảnh và kiểm tra](../qa/2027-01-02-mobile-trip-tap/index.html) |

## Hoãn hoặc giữ tắt · 9

APPROVED · Có quyết định cho một phạm vi cụ thể. Việc bật dịch vụ, xử lý dữ liệu hoặc mở bán phụ thuộc điều kiện riêng.

| Hồ sơ | Hiện trạng và bước tiếp theo | Đối chiếu |
| --- | --- | --- |
| [2026-11-29 · Puck](2026-11-29-site-editor-puck.md) | Giữ cấu hình, không phát triển editor. | [Panel](../../tradie-kite-business/panel/components/site-editor/puck.config.tsx) |
| [ADR-0006 · Kiến trúc website](2026-11-28-business-website-service-architecture.md) | Bảo toàn hợp đồng. Chưa mở bán hoặc phát hành. | [2026-11-28-business-website-and-panel.md](../specs/2026-11-28-business-website-and-panel.md) |
| [ADR-0019 · Pack Puck](2026-12-01-puck-editor-template-packs.md) | Đã có pack. Hoãn nghiệm thu website. | [Panel](../../tradie-kite-business/panel/components/site-editor/packs.ts) |
| [ADR-0043 · Nối editor với site](2026-12-05-panel-editor-wiring.md) | Có test editor. Hoãn cùng Add-on. | [Panel](../../tradie-kite-business/panel/server/test/editor-sites.test.ts) |
| [ADR-0048 · Domain](2026-12-09-panel-domain-os-shell.md) | Có trang cũ. Hoãn domain, DNS và xác minh website. | [Panel](../../tradie-kite-business/panel/app/dashboard/domain/page.tsx) |
| [ADR-0125 · AI nháp hóa đơn](2026-12-29-openai-invoice-line-suggestions.md) | Lần đo 16/20 và 8/10. Chưa đủ 18/20 và 10/10 cùng lượt, chưa nghiệm thu thực địa. | [QA](../qa/2026-12-29-ai-openai-verification.md) |
| [ADR-0129 · OCR](2026-12-29-openai-ocr.md) | Đã mô phỏng. 0167 khóa gửi ảnh, tiếp tục nhập tay. | [QA](../qa/2026-12-31-ocr-image-privacy/index.html) |
| [ADR-0130 · Nhập hóa đơn AI](2026-12-29-mobile-ai-invoice-entry.md) | Có điểm vào thử. Chưa kiểm chứng VoiceOver thật hoặc đủ điều kiện bật. | [QA](../qa/2026-12-29-ai-invoice-entry/README.md) |
| [ADR-0170 · Đường dây Dev](2026-12-31-direct-voice-dev.md) | Đã đến PIN. Chưa chứng minh hội thoại hai chiều, không tự cấp lượt mới. | [QA](../qa/2026-12-31-voice-verified-retry/index.html) |

## Tham chiếu lịch sử · 15

APPROVED · Một phần hoặc toàn bộ cách làm cũ đã thay đổi. Giữ ràng buộc còn hiệu lực, không phục dựng nguyên mẫu để đóng ô kiểm.

| Hồ sơ | Hiện trạng và bước tiếp theo | Đối chiếu |
| --- | --- | --- |
| [2026-11-29 · App mẫu](2026-11-29-app-missing-screens.md) | Màn mẫu chỉ để đối chiếu. Nghiệm thu 0118–0124 trên dữ liệu thử qua Core. | [QA](../qa/2026-12-28-completeness-verification.md) |
| [2026-11-29 · Dashboard mẫu](2026-11-29-dashboard-artboard-parity.md) | Xem 0183 khi có lỗi hiện hành. | [Panel](../../tradie-kite-business/panel/app/dashboard/DashboardShell.tsx) |
| [2026-11-29 · Bộ UI Site](2026-11-29-web-dashboard-component-library.md) | Giữ thư viện cũ, không khôi phục dashboard mẫu. | [DashboardPage.tsx](../../packages/ui/src/dash/DashboardPage.tsx) |
| [2026-11-30 · Lịch tự xây](2026-11-30-business-panel-first-party-schedule-calendar.md) | Đã chuyển sang ChronoKit theo 0179. | [Panel](../../tradie-kite-business/panel/app/dashboard/schedule/chronokit-adapter.ts) |
| [2026-11-30 · Header tài khoản](2026-11-30-business-panel-shell-header-account.md) | 0183 đặt menu tài khoản ở sidebar. | [Panel](../../tradie-kite-business/panel/components/shell/shell.test.tsx) |
| [2026-11-30 · Phân cấp giao diện Panel](2026-11-30-business-panel-visual-hierarchy.md) | Dùng đường phân cách hiện tại của 0183. | [QA](../qa/2027-01-01-business-panel-airy-saas/index.html) |
| [ADR-0031 · Màn mock](2026-12-01-app-screen-completion-mock.md) | Đối chiếu tính năng hiện hành, không đưa mẫu vào production. | [Đối chiếu](../design/2026-12-30-mobile-option-b/README.md) |
| [ADR-0032 · Tab bar cũ](2026-12-01-mobile-tab-bar-design-parity.md) | Dùng dock theo 0090 và 0093. | [AppTabBar.tsx](../../tradie-kite-app/src/app/navigation/AppTabBar.tsx) |
| [ADR-0033 · Bảng thiết kế OS](2026-12-02-panel-os-design-board-sync.md) | Lịch sử mẫu Panel trước 0178, 0182, 0183. | [Đối chiếu](../design/panel-sync/README.md) |
| [ADR-0045 · Đồng bộ hình ảnh Panel](2026-12-05-panel-wired-screens-ui-sync.md) | Chỉ giữ hành vi đã nối, không áp lại ảnh cũ. | [QA](../qa/2027-01-01-business-panel-stitch-field-clarity/index.html) |
| [ADR-0052 · Cloudflare và VPS](2026-12-11-cloudflare-web-and-core-vps.md) | Dùng biên bản GCP hiện hành khi xác minh Web và Core. | [QA](../qa/2027-01-01-dev-release-phase-3b3c/index.html) |
| [ADR-0053 · Panel trên một Worker](2026-12-11-panel-and-business-api-on-one-worker.md) | Theo 0177 cho Dev. Không khôi phục triển khai storefront. | [deploy-business-gcp.md](../deploy-business-gcp.md) |
| [ADR-0085 · Phong cách Construction](2026-12-25-mobile-construction-style-rollout.md) | ADR ghi đợt 1–3 và một phần 4. Không thấy nghiệm thu cả 6. Đối chiếu 0145 và 0181 trước khi xử lý lỗi. | [Đối chiếu](../design/2026-12-30-mobile-option-b/README.md) |
| [ADR-0168 · shadcn đợt cũ](2026-12-31-business-panel-shadcn-ui.md) | Giữ hành vi, đối chiếu bộ thành phần 0178. | [QA](../qa/2026-12-31-business-panel-shadcn-ui/index.html) |
| [ADR-0169 · UX Panel đợt cũ](2026-12-31-business-panel-production-ux.md) | Đã có báo cáo. Kiểm tra nghiệp vụ trên 0183. | [QA](../qa/2026-12-31-business-panel-production-ux/index.html) |

## Quy tắc đang áp dụng · 2

APPROVED · Dùng để quyết định phạm vi và thứ tự.

| Hồ sơ | Hiện trạng và bước tiếp theo | Đối chiếu |
| --- | --- | --- |
| [ADR-0015 · Phạm vi Free/Solo](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) | B1–B8 vẫn áp dụng. Ngoại lệ chỉ trong phạm vi đã ký. | [first-launch.md](../first-launch.md) |
| [ADR-0017 · Trình tự phát hành](2026-12-01-launch-delivery-sequence.md) | Ghi bằng chứng từng chặng. Chưa đủ biên bản staging và merge. | [ci.yml](../../.github/workflows/ci.yml) |

## Từ chối · 4

REJECTED · Không xếp việc, kể cả khi file vẫn ở thư mục chính.

| Hồ sơ | Hiện trạng và bước tiếp theo | Đối chiếu |
| --- | --- | --- |
| [2026-11-30 · FullCalendar](archive/2026-11-30-business-panel-schedule-fullcalendar.md) | Đã bỏ. Lịch hiện hành là ChronoKit. | [Panel](../../tradie-kite-business/panel/app/dashboard/schedule/chronokit-adapter.ts) |
| [ADR-0160 · GCP tạm](2026-12-30-deploy-business-panel-gcp.md) | Nằm ở thư mục chính nhưng đã từ chối. Dùng 0177. | [deploy-business-gcp.md](../deploy-business-gcp.md) |
| [ADR-0179 · Light Dashboard](archive/2027-01-01-business-panel-light-dashboard.md) | Đã lưu trữ. Khác quyết định ChronoKit cùng số. | [QA](../qa/2027-01-01-business-panel-stitch-field-clarity/index.html) |
| [ADR-0184 · Căn hàng mobile](2027-01-02-mobile-row-alignment.md) | Đề xuất hai màn đã được thay bằng ADR-0185. | [Mẫu](../qa/2027-01-02-mobile-row-alignment/index.html) |

## Đã hoàn tất theo hồ sơ · 46

APPROVED · Đối chiếu [chỉ mục hoàn tất](complete/README.md). Giữ giới hạn môi trường và các bước triển khai riêng, đặc biệt với C1, OTP Dev, Stripe Sandbox và liên kết khách.

- [ADR-0014 · Backfill personal organisations and profiles](complete/2026-11-30-c1-identity-backfill-personal-orgs-profiles.md)
- [ADR-0035 · Business Panel API and native launch routes](complete/2026-12-02-business-panel-api.md)
- [ADR-0044 · Pricing, state transitions, REST contracts and partner APIs](complete/2026-12-05-phase-3-pricing-contracts-partner-foundation.md)
- [ADR-0055 · Customer tracking from departure to the public tracking page](complete/2026-12-13-customer-live-tracking-completion.md)
- [ADR-0056 · Connect the sign-up flow to Core](complete/2026-12-13-web-tradie-join-wiring.md)
- [ADR-0057 · Mobile design alignment and development samples](complete/2026-12-14-app-design-resync.md)
- [ADR-0061 · Today summary and schedule](complete/2026-12-21-today-dashboard-visual-and-data-upgrade.md)
- [ADR-0064 · Jobs list and quick actions](complete/2026-12-21-jobs-list-card-redesign.md)
- [ADR-0065 · Earnings totals, chart and GST breakdown](complete/2026-12-21-earnings-screen-optimization.md)
- [ADR-0066 · New Job time and duration controls](complete/2026-12-21-new-job-screen-and-datetime-selector.md)
- [ADR-0067 · Today dashboard and active job](complete/2026-12-21-today-dashboard-comprehensive-upgrade.md)
- [ADR-0068 · Calendar, Quick Job, expenses and tax report](complete/2026-12-21-daily-core-screens-upgrade.md)
- [ADR-0069 · Onboarding and verification screens](complete/2026-12-21-onboarding-and-auth-upgrade.md)
- [ADR-0070 · Profile tools and settings screens](complete/2026-12-21-profile-tools-and-subscreens-upgrade.md)
- [ADR-0071 · Invoice list, details and builder](complete/2026-12-21-invoice-screens-v2-card-redesign.md)
- [ADR-0072 · Embedded Stripe Connect onboarding and payout status](complete/2026-12-21-stripe-connect-embedded-onboarding.md)
- [ADR-0073 · Payout schedule and embedded payouts](complete/2026-12-21-in-app-payout-schedule-and-embedded-payouts.md)
- [ADR-0074 · Theme presets and appearance settings](complete/2026-12-21-vscode-style-theme-presets-and-appearance-settings.md)
- [ADR-0076 · Brand Pack 01A and public web flows](complete/2026-12-21-tradiekite-web-stitch-redesign.md)
- [ADR-0077 · Find map and search controls](complete/2026-12-22-find-map-centric-overlay-refactor.md)
- [ADR-0079 · Development OTP for web and mobile](complete/2026-12-22-dev-default-otp-all-accounts.md)
- [ADR-0099 · Work progress and money due on Today](complete/2026-12-27-today-work-and-money.md)
- [ADR-0104 · Calendar and Today agendas](complete/2026-12-27-calendar-today-agenda.md)
- [ADR-0105 · Expenses, sync queue and customer history](complete/2026-12-27-expenses-sync-customer-history.md)
- [ADR-0106 · Mobile list layouts](complete/2026-12-27-mobile-list-polish.md)
- [ADR-0107 · Active job card alignment](complete/2026-12-27-today-active-job-alignment.md)
- [ADR-0108 · Profile shortcuts](complete/2026-12-27-profile-shortcut-colours-and-spacing.md)
- [ADR-0109 · Job title and time on Today](complete/2026-12-27-today-active-job-type.md)
- [ADR-0110 · Today header actions](complete/2026-12-27-today-header-actions.md)
- [ADR-0112 · Mobile interface review and profile updates](complete/2026-12-28-mobile-profile-and-ui-polish.md)
- [ADR-0113 · Mobile forms](complete/2026-12-28-mobile-form-inputs.md)
- [ADR-0114 · Interaction and accessibility](complete/2026-12-28-mobile-interaction-polish.md)
- [ADR-0115 · Settings and localisation](complete/2026-12-28-mobile-settings-localisation.md)
- [ADR-0116 · Expense and notification list performance](complete/2026-12-28-mobile-list-performance.md)
- [ADR-0117 · Accessibility and device testing](complete/2026-12-28-mobile-accessibility-device-qa.md)
- [ADR-0127 · Offline recovery, subscriptions and profile review](complete/2026-12-29-offline-subscription-and-review.md)
- [ADR-0140 · Smart Match introduction and illustration](complete/2026-12-29-smart-match-intro-visualisation.md)
- [ADR-0141 · Smart Match introduction redesign](complete/2026-12-29-smart-match-editorial-redesign.md)
- [ADR-0142 · Shared floating navigation header](complete/2026-12-30-unify-floating-stitch-header.md)
- [ADR-0143 · Off-white canvas colour](complete/2026-12-30-web-off-white-canvas-token.md)
- [ADR-0144 · Motion for navigation, loading and content](complete/2026-12-30-web-sitewide-motion-drawers-and-loading.md)
- [ADR-0147 · Job completion evidence in the Core API](complete/2026-12-30-job-completion-proof-api.md)
- [ADR-0150 · Take a job photo or select one from the library](complete/2026-12-30-job-photo-camera-and-library.md)
- [ADR-0151 · Remove individual job photos](complete/2026-12-30-remove-job-photo.md)
- [ADR-0154 · Stripe Sandbox pricing and Solo entitlements](complete/2026-12-30-stripe-sandbox-solo-plan-provisioning-script.md)
- [ADR-0161 · iPhone frames for the home page](complete/2026-12-30-web-iphone-frame.md)

## Đối chiếu lần sau

Từ gốc kho với Bash hoặc Zsh, chạy lệnh dưới đây để tìm hồ sơ thiếu, thừa hoặc lặp so với danh sách trên. Kết quả mong đợi là không có dòng khác biệt. Đọc lại trạng thái, điều kiện ký và bằng chứng khi có thay đổi. Chỉ cập nhật dòng liên quan và tổng của nhóm nếu cần.

```sh
diff -u \
  <(git ls-files 'docs/decisions/*.md' | sed -nE 's@^docs/decisions/((.*/)?[0-9]{4}-[0-9]{2}-[0-9]{2}-.*[.]md)$@\1@p' | LC_ALL=C sort) \
  <(sed -nE 's@^[-|] \[[^]]+\]\(((complete/|archive/)?[0-9]{4}-[^)]*[.]md)\).*@\1@p' docs/decisions/LAUNCH-AUDIT.md | LC_ALL=C sort)
```
