# Hàng chờ quyết định Free và Solo

**02/01/2027 · TRAD-247** · [Bắt đầu ở baseline phát hành](../first-launch.md) · [Kiểm kê theo từng file ADR](LAUNCH-AUDIT.md)

Ưu tiên hiện tại là **TRAD-13 trên staging**. Trong khi chuẩn bị bằng chứng, có thể đối chiếu các rủi ro dưới đây. Chỉ mở phần code liên quan sau khi xác nhận khoảng trống và có phê duyệt tương ứng. Không cần duyệt cả hàng chờ để phát hành.

## Tám đề xuất chờ duyệt

Tất cả vẫn ở trạng thái `PENDING_HUMAN_APPROVAL`. Thứ tự dưới đây phản ánh rủi ro đối với luồng đang bán. Đề xuất chỉ được thực hiện theo phần con người xác nhận.

| Khi nào | ADR | Việc cần quyết định |
| --- | --- | --- |
| Trước khi sửa vòng đời job đợt A | [0187 · Phiên bản, hồ sơ và đồng bộ](2027-01-02-job-lifecycle-p0-a.md) · TRAD-257 | Chốt cách từ chối lệnh cũ, giữ nháp, tránh ghi lặp và tính ngày theo nơi hẹn. [Sáu ca P0](../design/2027-01-02-job-lifecycle-audit/index.html#wave-A). |
| Trước khi chốt thanh toán và tracking | [0134 · Web khách](2026-12-29-web-ux-reaudit-fixes.md) | Tái hiện mục 04 trên [hóa đơn](../../tradie-kite-web/app/invoice/CustomerInvoice.tsx) khi chưa rõ giao dịch và mục 08 khi [tracking](../../tradie-kite-web/screens/TrackPage.tsx) trả 404/410. Kiểm tra 01, 05 khi mất bản đồ hoặc GPS. Tách lỗi ảnh hưởng tiền và riêng tư khỏi việc chỉnh hình thức. |
| Trước khi chốt hóa đơn | [0171 · Tax Invoice PDF](2026-12-31-ato-tax-invoice-pdf-compliance.md) | Đối chiếu [PDF hiện tại](../../tradie-kite-api/src/services/pdf.service.ts) với đề xuất tên người mua cho hóa đơn GST từ A$1.000, đơn giá và cách giữ dữ liệu. Cần rà soát nội dung với chuyên gia. Nếu duyệt, cấp số migration còn trống. [0025 đã dùng cho intake](../../tradie-kite-api/drizzle/0025_panel_intake_links.sql). |
| Cùng Customers trong B8 | [0005 · SMS mời khách](2026-11-28-mobile-invite-screen.md) · TRAD-15 | Chốt có gửi ở lần đầu và ghi nhận đồng ý ở đâu. Nếu hoãn phần này, xác nhận điều chỉnh B8. Không dùng việc đã có danh bạ để kết luận đã gửi được SMS. |
| Khi có lỗi cụ thể | [0153 · Tích hợp cũ](2026-12-30-retire-legacy-third-party-remnants.md) | TRAD-172. Hoãn dọn SDK và lockfile. [0167](2026-12-31-ocr-image-privacy.md) đã xử lý riêng việc chặn OCR. |
| Sau luồng Xero đã cam kết | [0163 · Nhiều dịch vụ kế toán](2026-12-30-multi-provider-accounting-sync.md) | Giữ MYOB và QuickBooks ngoài phạm vi. Phê duyệt 0174 không mở hai dịch vụ này. |
| Sau cả Panel và app | [0018 · Preset website](2026-12-01-site-template-presets-import.md) · TRAD-16 | Hoãn. Chưa có đủ bằng chứng hoàn tất cả hai sản phẩm. |
| Sau cả Panel và app | [0078 · AI soạn website](2026-12-22-ai-assisted-website-drafts.md) | Hoãn theo cùng [quy tắc](../../AGENTS.md#business-panel-and-mobile-app-first). |

## Khoảng trống cần xác minh trong P0

- **Đối soát tiền.** [0017](2026-12-01-launch-delivery-sequence.md) có mục chạy đêm. [0040](2026-12-04-phase-1-payment-integrity-and-tenant-isolation.md) và [Core](../../tradie-kite-api/src/routes/payments/index.ts) có đối soát theo yêu cầu. Chưa thấy lịch riêng cho đối soát tiền trong [worker](../../tradie-kite-api/src/queues/worker.ts). Kiểm tra lịch thực tế và ca mất webhook trước khi quyết định có thiếu phần triển khai.
- **Form công khai.** TRAD-10 mô tả form trên website của thợ. Tạm giữ phần đó cùng Add-on. Với /book và intake độc lập, kiểm tra giới hạn đang có, gửi lặp và khả năng gửi bằng bàn phím. Cần quyết định riêng nếu phải thêm cơ chế chống bot. Không bật storefront để thử.
- **Nội dung chào bán.** [Điều khoản](../legal/terms-and-conditions.md) đã ghi thu phí khi đăng ký, không tự động dùng thử. Đối chiếu bản phát hành với Checkout và quyền Core. Hướng dẫn sản phẩm cũ và một [CTA](../../tradie-kite-web/components/sections/CTA.tsx) còn nói 7 ngày. Kiểm tra trang thực sự hiển thị trước khi sửa.
- **Quyền riêng tư.** Xác nhận Core, worker, web và app dùng đồng bộ bản thông báo `2026-12-31` theo [kiểm tra OCR](../qa/2026-12-31-ocr-image-privacy/index.html). [Tài liệu pháp lý Panel](../specs/2027-01-01-business-panel-legal-and-gov-design-spec.md) là bản nháp cần rà soát.

## Business Panel độc lập

[0177](2027-01-01-business-panel-cloud-run-and-web-sign-in.md) đã duyệt. [GCP Dev](../qa/2027-01-01-deploy-business-panel-airy-saas-gcp/index.html) đã triển khai. Giữ đăng nhập qua Web và [giao diện 0183](2027-01-01-business-panel-airy-saas-flat-surface.md). Kiểm tra độc lập bằng [test Panel](../../tradie-kite-business/panel/server/test/independent-panel.test.ts) và vai trò thật trước khi mở nghiệp vụ. Không dùng ca đã mock làm bằng chứng quyền thật.

| Phạm vi đã duyệt | Đã thấy | Còn thiếu hoặc cần kiểm chứng |
| --- | --- | --- |
| [0173 · Nền tảng](2027-01-01-business-panel-growth-and-dispatch-features.md) | [Intake](../qa/2027-01-01-adr-0173-independent-panel/index.html), [báo giá và cọc](../qa/2027-01-01-business-panel-phase-1ef/index.html), [điều phối](../qa/2027-01-01-business-panel-phase-2ab/index.html), [công nợ](../qa/2027-01-01-business-panel-phase-3b3c/index.html), [Insights và Digest](../qa/2027-01-01-business-panel-insights-digest/index.html) | Xác minh quyền trên tổ chức không site, thu cọc một lần, số dư và worker. Còn gửi bản tin tự động thứ Hai. Giữ tự động hóa tắt khi chưa đủ bằng chứng. |
| [0176 · Bảo mật](2027-01-01-business-panel-security-settings-and-calendar.md) | [Chặng 2](../qa/2027-01-01-business-panel-settings-activity/index.html) có cài đặt, hạn hóa đơn và nhật ký | Ưu tiên chặng 1 cho Owner và Manager trước khi mở quyền nhạy cảm. Còn 2FA, khôi phục và thu hồi phiên. Lịch Google và Apple hai chiều là chặng 3 riêng. |
| [0174 · Tiền](2027-01-01-business-panel-money-and-accounting.md) | [Payments](../../tradie-kite-business/panel/app/dashboard/payments/page.tsx) có tổng quan và hóa đơn | Chưa thấy đủ luồng Panel từ payout, phí, tiền mặt, hoàn tiền đến duyệt chi, xuất báo cáo và kết nối Xero. Đối chiếu từng chặng trước khi sửa. Không tính tính năng app thay cho Panel. |
| [0175 · Thành viên](2027-01-01-business-panel-team-and-membership.md) | [Quản trị, lời mời, mã và gỡ thành viên](../qa/2027-01-01-business-panel-team-licences/index.html) | Còn gửi SMS và phía người nhận tham gia từ app/web. Không mở gói Team. |

[0180 · SMS cuộc gọi nhỡ](2027-01-01-business-panel-missed-call-sms-preferences.md) có kiểm tra STOP và đầu gửi giả. Giữ tắt. [0152 · Thoại](2026-12-30-openai-in-job-voice.md) còn đường dây và nối app. [0170 · Thử trên Dev](../qa/2026-12-31-voice-verified-retry/index.html) mới chứng minh đến bước PIN. Không cấp lượt mới. [AI hóa đơn](../qa/2026-12-29-ai-openai-verification.md) chưa đạt ngưỡng thử, không chặn luồng thủ công theo [spec AI](../specs/2026-12-28-ai-features-first-launch.md).

## Ca hồi quy đã có bản sửa

Dùng [hướng dẫn tái hiện](../qa/2026-12-30-provider-independent/checks.md) với dữ liệu thử. [Báo cáo gốc](../qa/2026-12-30-provider-independent/README.md) ghi tình trạng trước sửa. Chỉ mở lại khi lỗi còn xảy ra trên bản ứng viên.

| Mã | Bằng chứng local | Kiểm tra lại |
| --- | --- | --- |
| F01–03 | TRAD-168 · Core `76b94fa`, app `e745935` | Hủy việc, chữ ký trước thu tiền, đúng khách |
| F04–05 | [TRAD-181](2026-12-30-mobile-invoice-balance-and-create-retries.md) | Số dư, tạo lại không trùng |
| F06–07 | [TRAD-194](../qa/2026-12-30-cash-and-invoice-dates/index.html) | Giờ nhận tiền, hạn hóa đơn theo tổ chức |
| F08 và F11 | [TRAD-199](../qa/2026-12-30-paging-and-notifications/index.html) | Phân trang, mở đúng thông báo |
| F09–10 | [TRAD-185](../qa/2026-12-30-job-edit-conflicts/index.html) | Xung đột lịch, giữ ghi chú |
| F12–13 | [TRAD-201](../qa/2026-12-30-earnings-and-recent-invoices/index.html) | Kỳ Sydney, hóa đơn gần nhất |
