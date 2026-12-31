# Thứ tự hoàn thiện ADR cho Free và Solo

01/01/2027 · [Điều kiện phát hành](../first-launch.md) · [Hồ sơ đã hoàn tất](complete/README.md) · [Quy trình duyệt](README.md#review-format)

**Hoàn thành cả Business Panel và ứng dụng di động trước khi làm Website Add-on.** [Quy tắc cho agent](../../AGENTS.md#business-panel-and-mobile-app-first) áp dụng ngay. Panel phải hoạt động khi chưa có website hoặc đã hủy gói. [ADR-0173 đến ADR-0176](README.md#business-panel) đã được phê duyệt ngày 01/01/2027, ưu tiên triển khai ADR-0173 trước. Giữ lịch nghiệm thu P0 của Free và Solo.

- **Triển khai Panel Dev trước màn hình đăng nhập riêng** — [ADR-0177](2027-01-01-business-panel-cloud-run-and-web-sign-in.md) chờ duyệt. Giữ đăng nhập qua Web. Chỉ map `dev-sites.tradiekite.com.au` qua Cloudflare Worker sau khi xác minh dịch vụ GCP thành công.
- **Việc tiếp theo trên API và app** — F01–F13 đã sửa local. Ưu tiên nghiệm thu các luồng P0 trên thiết bị và staging trước phát hành.
- **Cần chuẩn bị ngay trên iOS** — Profile trong hai bản iPhone Debug và Release của `build-device` hết hạn lúc **01:29 ngày 01/01/2027 theo giờ Brisbane**. Cấp lại profile và kiểm tra quyền theo ADR-0126 và ADR-0131.
- **Cần quyết định** — Ưu tiên an toàn thanh toán và theo dõi trên web (ADR-0134). Hoãn IAP trên iOS và Android đến khi có tài khoản Apple Developer.

[ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) giới hạn phạm vi Free và Solo. [ADR-0017](2026-12-01-launch-delivery-sequence.md) đặt kiểm tra danh tính, tiền và liên kết khách trước khi nghiệm thu các luồng nghiệp vụ. Đây là thứ tự đề xuất. Giữ nguyên trạng thái và phạm vi của từng ADR.

## P0 · Kiểm chứng trước khi phát hành

| Ưu tiên | ADR liên quan | Bằng chứng cần có |
| --- | --- | --- |
| 1. Tài khoản và quyền | [ADR-0012](2026-11-30-auth-step-1-hardening.md) · [ADR-0013](2026-11-30-auth-step-2-session-profiles.md) · [ADR-0016](2026-11-30-auth-step-3-business-panel-sign-in.md) · [ADR-0097](2026-12-26-account-controls-and-reauthentication.md) · [ADR-0118](2026-12-28-free-activation-and-job-start.md) | Chạy TRAD-13 trên staging sau khi đối chiếu dữ liệu [ADR-0014](complete/2026-11-30-c1-identity-backfill-personal-orgs-profiles.md). Đăng ký tạo đúng một tổ chức với một chủ sở hữu. Xác minh giới hạn OTP, thu hồi phiên trên hai máy, cách ly dữ liệu và xóa tài khoản thử. |
| 2. Khoản thu và chữ ký | [ADR-0040](2026-12-04-phase-1-payment-integrity-and-tenant-isolation.md) · [ADR-0119](2026-12-28-invoice-correctness-and-customer-ledger.md) · [ADR-0122](2026-12-28-invoice-payment-links-and-receipts.md) · [ADR-0149](2026-12-30-mobile-field-ux.md) | Thử F01–F03 trên hai máy, kể cả sau khi tắt và mở lại app. Job hủy không phát sinh khoản thu. Chờ lưu chữ ký trước khi ghi tiền. Đúng khách, một bút toán, không nhắc nợ khi tiền mặt chờ đồng bộ. Thử Stripe Connect ở chế độ test, đúng tài khoản thợ và phí nền tảng 0%. |
| 3. Liên kết khách | [ADR-0094](2026-12-26-isolate-customer-payment-prototypes.md) · [ADR-0096](2026-12-26-customer-link-purpose-and-expiry.md) · [ADR-0120](2026-12-28-quotes-and-customer-decisions.md) · [ADR-0122](2026-12-28-invoice-payment-links-and-receipts.md) | Tách trang mẫu khỏi giao dịch. Thử liên kết sai mục đích, hết hạn và bị thu hồi. Duyệt hai lần chỉ tạo một job. Chỉ báo đã trả sau khi Core xác nhận. |
| 4. Bản cài và dịch vụ | [ADR-0126](2026-12-29-ios-push-customer-links-and-worker.md) · [ADR-0131](2026-12-29-tap-to-pay-recovery.md) | Xác minh quyền trên bản phân phối, Firebase, push và liên kết mở app. Chỉ mở Tap to Pay khi có quyền và đã thử hủy, mất mạng, khôi phục trên máy thật ở chế độ test. [Chi tiết ký và worker](../qa/2026-12-29-delivery.md). |

**Biểu mẫu công khai** — TRAD-10 thuộc giai đoạn 2 của ADR-0017. Còn cần quyết định riêng về chống bot và giới hạn gửi. Khi kiểm thử, xác nhận người dùng bàn phím và trình đọc màn hình vẫn gửi được biểu mẫu.

**Đã sửa local** — TRAD-168 đã xử lý F01–F03 trong Core `76b94fa` và app `e745935`. Giữ lại các khoản chưa xác nhận để đối soát. Cập nhật Core trước hoặc cùng app. [ADR-0127](complete/2026-12-29-offline-subscription-and-review.md) đã hoàn tất phạm vi riêng, dùng lại [ca thử mất phản hồi](../qa/2026-12-29-offline-subscription-review.md) khi nghiệm thu.

## P1 · Việc làm được khi chưa có nhà cung cấp

**AI Missed Call Assistant · TRAD-166 và TRAD-206** — [ADR-0152](2026-12-30-openai-in-job-voice.md) đã duyệt. [Hạ tầng thử cục bộ](../ai-missed-call-pilot.md) đã kiểm tra hai kiểu chuyển cuộc gọi, xác nhận lời nhắn và duyệt tạo việc trong mô phỏng. [Ảnh kiểm chứng](../qa/2026-12-31-missed-call-pilot/index.html). Tiếp theo cần xác nhận SIM thử, hai đích khôi phục, cấu hình dịch vụ và ngân sách trước khi thử đường dây. Chưa nối app. Không thêm điều kiện phát hành Free/Solo.

**Đã sửa local** — TRAD-199 · F08 và F11 theo [ADR-0148](2026-12-30-mobile-compact-lists.md) và [ADR-0103](2026-12-27-notifications-by-day.md). Giữ độ chính xác của thời điểm tạo khi phân trang. Đã lấy đủ 101 hóa đơn, 26 khách và 26 chi phí. Từ Today có thể cuộn đến tin cũ, mở hóa đơn rồi quay lại đúng tin đã đọc. [Kiểm thử và ảnh](../qa/2026-12-30-paging-and-notifications/index.html).

**Đã sửa local** — TRAD-194 · [ADR-0162](2026-12-30-cash-receipt-and-invoice-due-dates.md) đã xử lý F06–F07. Tiền mặt ngoại tuyến giữ giờ nhận. Hóa đơn có hạn 7 ngày từ lần phát hành đầu, quá hạn sau khi hết ngày đó ở múi giờ tổ chức. [Kiểm thử và ảnh](../qa/2026-12-30-cash-and-invoice-dates/index.html). Cập nhật Core trước app và web.

**Đã sửa local** — TRAD-185 · [ADR-0159](2026-12-30-job-reschedule-and-notes-conflicts.md) đã xử lý F09–F10. Chỉ một máy dời được ca cùng phiên bản. Ghi chú khác nhau được giữ lại để thợ chọn trong Job Detail. Xem [kiểm thử và ảnh iOS](../qa/2026-12-30-job-edit-conflicts/index.html). Cập nhật Core trước app.

**Đã sửa local** — TRAD-181 · [ADR-0157](2026-12-30-mobile-invoice-balance-and-create-retries.md) đã xử lý F04–F05. Hóa đơn A$110 đã nhận A$30 chỉ đề nghị thu A$80. Thử lại cùng lần lưu chỉ tạo một job hoặc khách và tính hạn mức một lần. Cập nhật Core trước app. Còn kiểm tra thao tác và trợ năng trên thiết bị.

## P2 · Kỳ doanh thu và lịch sử gần đây

**Đã sửa local** — TRAD-201 · [F12 và F13, kiểm thử và ảnh](../qa/2026-12-30-earnings-and-recent-invoices/index.html). [Today](2026-12-27-today-money-summary.md), Invoices và [Earnings](2026-12-29-mobile-earnings-chart.md) dùng kỳ doanh thu tại Sydney. Lịch công việc vẫn theo thiết bị. Recent đọc đủ các trang hóa đơn trước khi chọn ba dòng. Hồ sơ khách ghi rõ 50 hóa đơn mới nhất khi chạm giới hạn. Tổng tiền vẫn tính trên toàn bộ lịch sử.

Các mã F thuộc [báo cáo TRAD-165](../qa/2026-12-30-provider-independent/README.md). Dùng [các bước tái hiện](../qa/2026-12-30-provider-independent/checks.md) để nghiệm thu lại với dữ liệu thử. Thay đổi hợp đồng API, kiến trúc hoặc luồng tương tác vẫn cần quyết định tương ứng.

**Phụ thuộc ngoài** — Chỉ ưu tiên D1 khi cần chạy Core với cấu hình tối thiểu hoặc D2 khi chờ bản đồ, PDF cản trở việc lưu. Hiện có thể dùng cấu hình thử và phản hồi mô phỏng để kiểm tra các lỗi trên.

## Nghiệm thu sau P0

| Luồng đã có | Cần xác nhận thêm |
| --- | --- |
| Thuê bao Solo · [ADR-0154](complete/2026-12-30-stripe-sandbox-solo-plan-provisioning-script.md) · TRAD-174 | Đã cấu hình hai giá tháng trên Stripe Sandbox. Dev/staging đang dùng A$19, có sẵn giá chuẩn A$29. [TRAD-175](../qa/2026-12-30-solo-checkout-sandbox.md) đã xác minh cấp và thu hồi Solo qua Stripe Sandbox trên Core cục bộ. [ADR-0155](2026-12-30-solo-web-stripe-and-native-iap.md) đã qua [Checkout và Portal trên web qua HTTPS cục bộ](../qa/2026-12-30-solo-web-checkout.md) (TRAD-177). Tiếp tục kiểm tra webhook staging và đường về app sau khi mở Checkout hoặc Portal từ bản cài nội bộ. |
| Báo giá → job → hóa đơn · [ADR-0120](2026-12-28-quotes-and-customer-decisions.md) · [ADR-0124](2026-12-28-accepted-quote-to-payment.md) | Trên cùng một bản staging, khách duyệt một lần, app nhận đúng trạng thái. Đối chiếu dòng hàng, giá, GST và chữ ký tới lúc thu tiền. Nếu khách từ chối thì không có job. |
| Chi phí, khách và thuế · [ADR-0121](2026-12-28-expense-tax-completion.md) · [ADR-0119](2026-12-28-invoice-correctness-and-customer-ledger.md) · [ADR-0123](2026-12-28-calendar-offline-xero-and-release.md) | Lặp lại [ca GST, sổ khách và phân quyền](../qa/2026-12-28-completeness-verification.md) trên hai tổ chức. Nếu bật Xero, xác minh worker ghi đúng một lần vào tổ chức Xero thử nghiệm. |
| App tại công trình · [ADR-0145](2026-12-30-mobile-option-b-app-wide.md) · [ADR-0146](2026-12-30-mobile-today-stop-routes.md) · [ADR-0148](2026-12-30-mobile-compact-lists.md) · [ADR-0149](2026-12-30-mobile-field-ux.md) | Trên iPhone thật, thử Back và vuốt cạnh trái từ Job Detail về Today hoặc Jobs đã lọc. Xem thanh trượt ở 100% và 200%, kéo ngắn rồi thả. Chỉ hoàn tất job thử. Cuộn bản đồ qua hai điểm dừng, chuyển tab và đo riêng [thời gian API](../qa/2026-12-30-iphone-today-performance.md) và lúc Today dùng được. Kiểm tra VoiceOver và TalkBack trên từng nền tảng. |

## Thứ tự xét duyệt 5 đề xuất

Cả năm ADR dưới đây còn `PENDING_HUMAN_APPROVAL`. Thứ tự này ưu tiên rủi ro đối với khách đang trả tiền và các điều kiện để thử Free, Solo. Mỗi đề xuất cần được duyệt trước khi triển khai.

| Thứ tự | Đề xuất | Quyết định cần chốt |
| --- | --- | --- |
| 1 | [ADR-0134 · Web khách hàng](2026-12-29-web-ux-reaudit-fixes.md) | Xem trước mục 04 khi chưa rõ kết quả thu tiền, 08 dừng theo dõi khi link trả 404/410, 01 và 05 khi bản đồ hoặc định vị mất tín hiệu. |
| 2 | [ADR-0153 · Tích hợp cũ](2026-12-30-retire-legacy-third-party-remnants.md) · TRAD-172 | Xét phần dọn tích hợp, lockfile và kiểm tra CI còn lại. Quyền riêng tư OCR đã tách sang [ADR-0167](2026-12-31-ocr-image-privacy.md). |
| 3 | [ADR-0005 · Mời khách](2026-11-28-mobile-invite-screen.md) · TRAD-15 | Xét cùng luồng Customers thuộc B8. Chốt cách ghi nhận đồng ý trước khi gửi SMS. |
| 4 | [ADR-0018 · Mẫu website](2026-12-01-site-template-presets-import.md) | Hoãn đến khi cả Panel và app hoàn thành. |
| 5 | [ADR-0078 · AI soạn website](2026-12-22-ai-assisted-website-drafts.md) | Hoãn đến khi cả Panel và app hoàn thành. |

**Đã sửa local · TRAD-204** — [ADR-0167](2026-12-31-ocr-image-privacy.md) khóa gửi biên lai và giấy tờ đi quét từ Core và worker. Chỉ mô phỏng trong test. Khi phát hành, cập nhật đồng bộ Core, worker, web và app để dùng bản điều khoản `2026-12-31`. [Kiểm thử và ảnh](../qa/2026-12-31-ocr-image-privacy/index.html).

**AI hóa đơn và OCR** — [ADR-0125](2026-12-29-openai-invoice-line-suggestions.md), [ADR-0129](2026-12-29-openai-ocr.md) và [ADR-0130](2026-12-29-mobile-ai-invoice-entry.md) đã duyệt phạm vi thử. [Đợt đo AI-01](../qa/2026-12-29-ai-openai-verification.md) đạt 16/20 và 8/10, sau đó chỉ chạy lại sáu ca. Giữ tắt cho khách thật. Cần đạt ít nhất 18/20 ca rõ và 10/10 ca cần thận trọng trong cùng lần chạy, đánh giá ngoài công trình và kiểm chứng OCR riêng.
