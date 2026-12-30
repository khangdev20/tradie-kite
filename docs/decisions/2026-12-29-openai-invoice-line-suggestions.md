# ADR-0125 · Tạo nháp các dòng hoá đơn từ ghi chú bằng OpenAI

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Cho phép ngoại lệ [ADR-0015 §5, B2 và B8](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) để triển khai **AI-01** trên Core và mobile, thử nội bộ trong khi các điều kiện ra mắt đang được xác minh. Chỉ dùng OpenAI cho đoạn ghi chú thợ chủ động chọn. Mặc định tắt.
- [x] Duyệt luồng chọn ghi chú → kiểm tra dữ liệu gửi đi → xem và sửa từng dòng → thêm vào biểu mẫu. Giữ nguyên thao tác riêng để tạo hoá đơn, ký, gửi và thu tiền.
- [x] Cho phép chạy OpenAI thật trên dữ liệu giả lập, tối đa **40 lượt và US$0.10 cho cả đợt**, dừng theo giới hạn đến trước. Chỉ dùng tài khoản thử được chỉ định. Chưa mở cho khách hàng thật hoặc cấp quyền chi hết số dư.

## Serious impacts

- [x] **Khách bị tính tiền sai.** Giá do AI đoán, vật tư khách cung cấp hoặc dòng đã có trong báo giá có thể làm tăng tổng. Đối chiếu nguồn, để trống giá chưa rõ, không chọn sẵn dòng nào. Core kiểm tra lại chứng từ và tính tiền.
- [x] **Ghi chú riêng bị chuyển ra ngoài.** Chỉ gửi đoạn đã lọc và được thợ xác nhận. Chặn dữ liệu nhạy cảm, không ghi nội dung vào log. Chưa dùng dữ liệu thật khi chưa xác minh thông báo riêng tư và điều kiện xử lý.
- [x] **Phát sinh phí hoặc ảnh hưởng việc tại công trường.** Khoá riêng, ngân sách chung, chống gửi lặp, huỷ khi quá hạn. Lỗi dịch vụ không làm mất dòng đang nhập hoặc chặn lập hoá đơn thủ công.

## Metadata

- **Date created** 2026-12-29 · Brisbane · TRAD-95 và TRAD-103
- **Scope of impact** `tradie-mate-api`, `packages/contracts`, `tradie-mate-app` trên iOS và Android. Không đổi giao diện web hoặc DB.
- **Related spec** [AI-01, INV-1 đến INV-8 và chi phí](../specs/2026-12-28-ai-features-first-launch.md) · [Feature Guide, nhóm B, C và G](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md) · [B8](../specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md)
- **Test plan** [30 ca cho mô hình và kiểm thử trên app](../qa/2026-12-29-ai-invoice-live-test-plan.md)

## 1. Context & Problem to Solve

Sau khi làm xong, thợ đã có ghi chú tiếng Việt hoặc tiếng Anh. Họ cần chuyển phần có thể tính phí thành mô tả tiếng Anh Úc, số lượng và đơn giá để kiểm tra tại chỗ. Mục tiêu thử nghiệm là giảm ít nhất 30% thời gian lập hoá đơn mà vẫn giữ đúng số tiền và quyền quyết định của thợ.

- [Chi tiết việc](../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx) lưu ghi chú có độ trễ và có thể đang chờ đồng bộ. [Core](../../tradie-kite-api/src/routes/jobs/index.ts) cập nhật `updatedAt` khi sửa ghi chú. Chỉ so phiên bản chuyển trạng thái việc có thể bỏ sót lần sửa cuối.
- [Biểu mẫu hoá đơn](../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx) tách dòng khách đã duyệt và khoản phát sinh. [ADR-0124](2026-12-28-accepted-quote-to-payment.md) giữ thứ tự, số lượng lẻ và đơn giá đã duyệt. Gợi ý chỉ được thêm vào phần thợ có thể sửa.
- [Hàm tạo hoá đơn](../../tradie-kite-api/src/services/invoice-write.service.ts) cấp số, dùng hạn mức, liên kết báo giá và cho phép thu tiền ngay cả khi trạng thái là `DRAFT`. Nháp AI chỉ tồn tại trong bộ nhớ biểu mẫu. Không gọi hàm này cho đến khi thợ bấm **Create invoice**.

[Kết quả kiểm tra local](../qa/2026-12-28-completeness-verification.md) chưa đủ để mở công khai. Giữ [thứ tự phát hành](2026-12-01-launch-delivery-sequence.md) và [checklist Core](../first-launch.md). AI-02, AI-04, tiếp nhận cuộc gọi, tìm giá, chuyển nhà cung cấp, đổi gói và tự gửi chứng từ nằm ngoài quyết định này.

## 2. Proposed Options & Trade-offs

### Option A · Core gợi ý, thợ kiểm tra và tự thêm dòng

**Trên điện thoại**

1. Trong cả hai đường vào `Invoice` và `InvoiceBuilder`, chỉ hiện **Draft from notes** khi có mạng, việc đã đồng bộ ở trạng thái `COMPLETED`, chưa có hoá đơn còn hiệu lực, đủ quyền, có ABN và Core cho phép thử. Nếu có nhiều báo giá đã duyệt, thợ chọn một trước. Nút nằm trong vùng cuộn cạnh **Line items** hoặc **Additional work**. Giữ nút tạo ở cuối màn hình theo [ADR-0084](2026-12-25-invoice-list-and-create-construction-style.md).
2. Từ Job Detail, hoàn tất lần lưu ghi chú mới nhất trước khi sử dụng AI. Hợp nhất các lần lưu đang chờ để phản hồi cũ không thay thế nội dung mới. Nếu chưa đồng bộ được, giữ phần đã gõ, cho thử lưu lại hoặc nhập tay. Chỉ đưa mã việc qua điều hướng. Khi mở phần AI, đọc lại việc đúng hồ sơ và hiển thị bản thợ sẽ dùng.
3. Thợ chọn các đoạn cần tính tiền, mặc định chưa chọn gì. Cho xem chính xác phần sẽ gửi, tên OpenAI và cảnh báo bỏ dữ liệu riêng. Chỉ khi thợ bấm **Send selected notes to OpenAI** mới gửi. Huỷ, hết 15 giây hoặc rời màn hình thì bỏ kết quả đến muộn. Việc đã gửi có thể phát sinh phí dù thợ huỷ.
4. Trình bày từng gợi ý với đoạn gốc, mô tả, số lượng, đơn vị, đơn giá AUD và lý do cần kiểm tra. Cho sửa, chọn mẫu giá thủ công hoặc bỏ dòng. Nếu giá thiếu, xung đột hay chưa rõ gồm GST, không điền giá và không cho chọn dòng đến khi thợ xử lý. Hiển thị nguy cơ trùng với báo giá, dòng đã nhập và gợi ý khác. Yêu cầu xác nhận riêng cho khoản phát sinh có thể trùng.
5. **Add selected lines** chỉ thêm một lần vào phần nhập tay, giữ nguyên báo giá và các dòng đang soạn. Cho xoá hoặc sửa trước khi tạo. Tạo lại gợi ý không tự thêm, gộp hoặc tăng số lượng. Giữ nguyên luồng ngoại tuyến đã duyệt sau khi thợ áp dụng, không xếp hàng yêu cầu AI hay lưu văn bản nguồn vào hàng đợi hoá đơn.

### Hợp đồng Core

- Mở rộng [nhóm invoices](../../tradie-kite-api/src/routes/invoices/index.ts) hiện có. `GET /invoices/settings?jobId=…` thêm cờ tuỳ chọn `canSuggestInvoiceLines`. Thiếu cờ coi như tắt. Không khôi phục quyền AI từ cache. Khi thêm dòng, gửi lại `Idempotency-Key` của lượt gợi ý trong yêu cầu đọc để kiểm tra đúng hồ sơ khi vừa chạm trần, không giữ lượt mới. Cả hai tiền tố đang đăng ký trong [app.ts](../../tradie-kite-api/src/app.ts) phải có cùng kiểm tra.
- `POST /invoices/line-suggestions` nhận `Idempotency-Key` riêng cho một lần bấm, `jobId`, `jobUpdatedAt`, `quoteId` nếu có và 1–8 đoạn nguyên văn `excerpts` tối đa 2.000 ký tự tổng cộng. Không nhận model, prompt, khoá, quyền, giá mẫu hay mã tổ chức từ app. Khai báo schema và lỗi tại [contracts](../../packages/contracts/src/core-api.ts) cùng [OpenAPI](../../packages/contracts/src/core-openapi.ts).
- Áp dụng `requireAuth`, `requireOnboarded`, `requireTenant`, quyền tạo hoá đơn, quyền đọc việc và báo giá, gói và danh sách thử theo tổ chức/hồ sơ ở server. Kiểm tra việc, khách, trạng thái, hoá đơn đang có và từng đoạn phải thuộc ghi chú hiện hành. So `updatedAt` và nội dung khi nhận, kiểm tra lại quyền và tình trạng trước khi trả. Không giữ giao dịch DB trong lúc chờ OpenAI.
- Trả `200` với `Cache-Control: private, no-store`, danh sách tối đa 8 dòng và cảnh báo. Mỗi dòng có `sourceIndex` trỏ về đoạn đã gửi, `description`, `quantity`, `unit`, `unitPriceCents` và `reviewReasons`. Trường chưa chắc nhận `null` và lý do. Cho phép danh sách trống. Không có số hoá đơn, GST, tổng, lệnh thanh toán, link hoặc nguyên văn phản hồi của nhà cung cấp.
- Dùng `401/403` cho phiên hoặc quyền, `404` cho việc ngoài phạm vi, `409` khi dữ liệu đổi hoặc trùng yêu cầu, `422` cho đoạn không hợp lệ, `429` khi chạm hạn mức, `503/504` nếu dịch vụ không sẵn sàng hoặc quá hạn. Không trả chi tiết nhà cung cấp. Thợ có thể tiếp tục thủ công ở mọi lỗi.
- Trước khi thêm, bỏ kết quả nếu đổi hồ sơ, việc, báo giá, bản ghi chú hoặc đã rời biểu mẫu. Đọc lại trạng thái việc và cấu hình số tiền nếu có thay đổi. Khi xác nhận tạo, dùng nguyên hợp đồng `POST /invoices` cùng khoá chống lặp **khác**. Core kiểm tra báo giá, ABN, GST, số tiền và quyền theo [ADR-0119](2026-12-28-invoice-correctness-and-customer-ledger.md). Giữ [thanh toán](2026-12-28-invoice-payment-links-and-receipts.md) và [đồng bộ](2026-12-28-calendar-offline-xero-and-release.md) hiện có.

### OpenAI, kiểm tra kết quả và dữ liệu riêng tư

- Chỉ Core giữ `OPENAI_INVOICE_API_KEY`, lấy từ môi trường hoặc [tham chiếu 1Password](../../scripts/with-1password.mjs). Không dự phòng bằng `OPENAI_API_KEY` của [luồng cuộc gọi](../../tradie-kite-api/src/services/call-to-job.service.ts). Giữ luồng cũ nguyên trạng. Chỉ đưa tên biến trống vào file mẫu. Không đưa khoá vào app, Git, ảnh chụp, log hoặc ticket.
- Dùng SDK OpenAI ở Core, Responses API và [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna). Xác minh quyền truy cập của project khi thử. Nếu model không khả dụng, báo lỗi cấu hình và dừng. Yêu cầu [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) theo schema chặt, `store: false`, không công cụ, tệp, lịch sử, luồng chạy nền hoặc thử lại tự động. Giới hạn 12 giây ở Core để app có thời gian báo lỗi trước mốc 15 giây.
- Chỉ gửi hướng dẫn cố định và nội dung các đoạn đã chọn có đánh số. Chặn trước khi gọi nếu phát hiện thông tin liên hệ, địa chỉ, mã ra vào, ABN, số tài khoản, link hay ghi chú riêng. Yêu cầu bỏ đoạn hoặc nhập tay khi không tách an toàn. Không gửi đối tượng việc, khách, báo giá hay định danh nội bộ. Dùng **toàn bộ dữ liệu giả lập** cho đợt thử này vì bộ lọc không thể nhận diện hết thông tin cá nhân.
- Coi chỉ dẫn lẫn trong ghi chú là văn bản nguồn. Yêu cầu mô tả tiếng Anh Úc, phân biệt việc đã làm, việc tương lai, bảo hành, chi phí mua và vật tư khách cung cấp. Model phải dẫn đúng đoạn và cụm gốc cho số lượng, đơn giá. Core kiểm tra lại bằng chứng số và đơn vị, chuẩn hoá dấu phẩy thập phân, chỉ chấp nhận lượng dương tối đa ba chữ số sau dấu thập phân và đơn giá bán AUD rõ ràng quy được về cent. Bỏ giá không chứng minh được. Không suy giá từ giá vốn hoặc tự bóc GST. Từ chối kết quả thiếu, bị cắt, ngoài schema, sai nguồn hoặc lộ dữ liệu. Không hiển thị văn bản thô.
- Dữ liệu AI tạm chỉ trong bộ nhớ, huỷ khi thoát, đổi hồ sơ, áp dụng hoặc hủy. Log chỉ gồm kết quả phân loại, độ trễ, lượng token, chi phí và mã tương quan ngẫu nhiên. Loại request/response body, khoá, header xác thực, nội dung lỗi SDK khỏi log, proxy, theo dõi lỗi và analytics. [OpenAI Data Controls](https://developers.openai.com/api/docs/guides/your-data) nêu mặc định có thể lưu log giám sát lạm dụng tới 30 ngày và có ngoại lệ. `store: false` không bảo đảm lưu giữ bằng 0. Xác minh điều kiện project, khu vực, chia sẻ dữ liệu, [thông báo riêng tư](../legal/privacy-policy.md) và sự đồng ý trước khi mời người dùng thật.

### Ngân sách và giới hạn thử

| Điều kiện | Quyết định |
| --- | --- |
| Bật thử | `AI_INVOICE_ENABLED` mặc định tắt. Chỉ bật trong môi trường phát triển hoặc staging, có khoá, danh sách tổ chức và hồ sơ thử cụ thể, bộ đếm và ngân sách hợp lệ. Tắt ở production. |
| Chi phí ước tính | Giá tiêu chuẩn ngày 29/12/2026 theo [bảng giá OpenAI](https://developers.openai.com/api/docs/pricing) là US$0.10 cho một triệu token vào và US$0.50 cho một triệu token ra. 1.000 vào + 300 ra ≈ US$0.00025/nháp, 30 nháp ≈ US$0.0075. Tính cả hướng dẫn, schema và mọi token đầu ra tính phí khi đối chiếu. |
| Hạn mức thử thật | Một đợt chung cho bộ mẫu và app. Tối đa 40 lượt. Giới hạn toàn bộ đầu vào ở 10.000 token bằng ước lượng chặn trên trước khi gửi, đầu ra tối đa 1.536 token. Chi phí tối đa theo giá trên là US$0.001768/lượt. Dự trù US$0.0025/lượt, không vượt US$0.10. Nếu không xác định được giới hạn, không gọi. |
| Chống lặp và tính phí | Dùng [Redis hiện có](../../tradie-kite-api/src/utils/redis.ts) giữ chỗ nguyên tử cho mỗi yêu cầu, theo đợt, tổ chức và hồ sơ. Một lượt đang chạy mỗi hồ sơ. Chặn gửi lặp cùng khoá trong cả đợt, kể cả khi đổi tiền tố URL. Không lưu nội dung AI. Không hoàn lượt đã gửi khi huỷ, lỗi mạng hoặc thiếu số liệu. Nếu mất bộ đếm, dừng để đối soát, không tự cấp lại sau khi khởi động. |
| Tăng quy mô | Đợt thử nội bộ không tự gia hạn. Mức A$5/tháng cho 100 thợ trong spec là đề xuất cho giai đoạn sau. Khi đánh giá mở rộng, dùng chi phí trước credit quy đổi sang AUD và doanh thu Solo đã thu. |

**Đánh đổi.** Tách phần gợi ý giúp kiểm tra trên app thật mà không thay đổi sổ. Đổi lại thợ cần xem lại nội dung, cần mạng và phải nhập tay khi dữ kiện không rõ. Dùng chung tài nguyên Core, không thêm bảng, nhóm route, dịch vụ ngoài OpenAI hoặc SDK phía mobile.

### Option B · Chỉ dùng mẫu có sẵn và nhập tay

Đây là phương án nhỏ nhất trong phạm vi hiện hành, hoạt động cả khi mạng yếu và không phát sinh phí AI. Giữ nguyên làm đường dự phòng. Phương án này không kiểm chứng được mức tiết kiệm khi chuyển ghi chú tự do thành nhiều dòng.

### Option C · Tạo ngay hoá đơn nháp trong Core

Bỏ một bước xác nhận nhưng tiêu số hoá đơn, gắn báo giá và có thể thay đổi hạn mức trước khi thợ kiểm tra. Loại phương án này.

## 3. Pre-Decision Human Accessibility & UX Audit

Áp dụng [spec mobile](../specs/2026-12-25-mobile-construction-style.md), [ADR-0113](complete/2026-12-28-mobile-form-inputs.md), [ADR-0117](complete/2026-12-28-mobile-accessibility-device-qa.md), [mẫu Invoice](../design/Invoice.dc.html), [Job Detail](../design/JobDetail.dc.html) và [quy tắc tương phản, vùng chạm](../web_design_system_v2_spec.md).

### 3.1. Semantics & Screen Reader

- Nhóm nội dung theo thứ tự ghi chú → quyền gửi dữ liệu → gợi ý → dòng được chọn → tổng. Dùng tiêu đề, nút, ô chọn và trường nhập có tên rõ ràng. Đọc số thứ tự, đơn vị, giá trước GST, lỗi và trạng thái chọn qua `accessibilityRole`, `accessibilityLabel`, `accessibilityState` và gợi ý khi cần.
- VoiceOver và TalkBack thông báo đang xử lý, số dòng cần kiểm tra, lỗi và số dòng vừa thêm một lần. Đọc rõ **thêm dòng** khác với **tạo hoá đơn**. Không tự đọc to ghi chú riêng khi đang tải.

### 3.2. Keyboard & Navigation

- Dùng phần mở rộng trong biểu mẫu, không thêm hộp thoại chồng lên nhau. Thứ tự focus theo thứ tự nhìn. Hỗ trợ bàn phím ngoài, Switch Control và nút Back hoặc Escape để huỷ và trở về nút mở. Không thêm phím tắt.
- Giữ focus khi kết quả về nếu thợ đang nhập. Khi xác nhận mà còn lỗi, cuộn đến trường đầu tiên cần sửa. Sau khi thêm, đưa focus đến dòng mới đầu tiên. Giữ cách nhập tay luôn truy cập được, không để bàn phím hoặc nút ghim che lỗi.

### 3.3. Visual, Cognitive & Motor

- Tương phản WCAG AA tối thiểu 4,5:1 cho chữ thường và 3:1 cho chữ lớn, viền điều khiển và focus. Vùng chạm ít nhất 44×44 pt iOS, 48×48 dp Android. Thử chế độ sáng, tối và chữ 200% trên màn hẹp.
- Ghi rõ “Needs a price”, “Possible duplicate” và “Not added” bằng chữ. Không dựa riêng vào màu hoặc rung. Tôn trọng Reduce Motion và `prefers-reduced-motion` nếu có bề mặt web. Không dùng hiệu ứng gõ từng chữ hoặc buộc thao tác vuốt.

## 4. Verification Plan

[Biên bản thử nghiệm local](../qa/2026-12-29-ai-openai-verification.md) ghi 16/20 ca C, 8/10 ca E lần đầu và 6/6 ca thử lại sau sửa. Chưa đạt điều kiện mở cho khách thật.

- [x] **Không gọi dịch vụ thật trong CI.** Kiểm tra `packages/contracts` bằng `npm run type-check` và `npm run openapi:core`. Kiểm tra `tradie-mate-api` bằng `npm run type-check` và `npm test`. Với mock OpenAI, kiểm tra hai tiền tố URL, quyền chéo tổ chức, ghi chú cũ, lọc thông tin, lỗi API, trần chi phí, yêu cầu đồng thời, huỷ và phát lại.
- [ ] **Mobile.** Chạy `npm run type-check`, `npm run lint`, `npm test -- --runInBand` trong `tradie-mate-app`. Kiểm tra INV-1 đến INV-8, cả hai đường vào, có và không có báo giá, nhập tay, mất mạng, đổi hồ sơ, bàn phím và trợ năng trên iOS và Android. Ghi rõ thiết bị thật hay giả lập.
- [ ] **Sau khi duyệt, thử OpenAI thật** trên [bộ 30 mẫu](../qa/2026-12-29-ai-invoice-live-test-plan.md) qua Core. Đạt ít nhất 18/20 ca rõ, 10/10 ca cần xử lý thận trọng và không có lỗi an toàn. Lưu bằng chứng đã bỏ dữ liệu nhạy cảm, số lượt, token và chi phí. Dừng khi gặp lỗi nghiêm trọng, hết hạn mức hoặc không kiểm soát được dữ liệu gửi đi.
- [ ] **Hồi quy cuối luồng.** Đối chiếu hoá đơn thử đã xác nhận với PDF, trang thanh toán ở trạng thái chưa thu, sổ và lịch sử đúng khách. Không thu tiền hoặc gửi tin thật. Không có thay đổi web. Nếu mở rộng sang giao diện web thì phải xem lại phạm vi và kiểm tra cây trợ năng bằng `browser_snapshot` khi có Playwright MCP.
- [ ] **Quay lui.** Tắt cờ trên mọi Core đang chạy, xác minh gọi trực tiếp cũng bị chặn và màn lập hoá đơn vẫn hoạt động. Không phục hồi nháp cũ. Ghi nhận riêng kết quả local, staging, thiết bị và các bước còn thiếu. Không tự mở công khai sau thử nghiệm. Việc mời thợ thật theo tiêu chí ở mục 4–6 của spec.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Khang Vo (chủ dự án, qua hội thoại)
- **Date approved** 2026-12-29
- **Notes / Attached conditions** “duyệt ADR-0125 nhé, triển khai giúp tôi nhé”. Chỉ dùng OpenAI, theo hạn mức và phạm vi dữ liệu giả lập ở trên. OCR được xét riêng trong ADR-0129.
