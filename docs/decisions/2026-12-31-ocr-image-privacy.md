# ADR-0167 · Bảo vệ ảnh biên lai và giấy tờ trước khi dùng OCR

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Chỉ mô phỏng OCR như phạm vi đã duyệt trong [ADR-0129](2026-12-29-openai-ocr.md). Chặn Core và worker gửi ảnh tới OpenAI, kể cả khi cấu hình thử đầy đủ. Giữ nhập chi phí, đính kèm và xét duyệt thủ công.
- [x] Sửa thông báo về OpenAI, ảnh lưu ở R2 và dữ liệu trên ảnh. Đồng bộ Terms, Privacy và phiên bản đồng ý trên Core, web, mobile. Cho đọc cùng một văn bản trước khi đồng ý.
- [x] Tách phần OCR của [ADR-0153](2026-12-30-retire-legacy-third-party-remnants.md) để xử lý trước AI-05. Không duyệt thay các mục Supabase, lockfile, đổi tên module, bản đồ, analytics hoặc CI.

## Serious impacts

- [x] Ảnh có thể chứa chữ ký, số thẻ hoặc thông tin bên thứ ba. Xóa EXIF vẫn để lại chữ và hình trên ảnh. Khóa luồng gửi ra dịch vụ OCR tại máy chủ, kể cả khi app cũ gửi yêu cầu trực tiếp.
- [x] Người thử mất khả năng gọi OCR thật. Dùng ảnh giả với phản hồi mô phỏng trong kiểm thử. Tiếp tục cho tải chứng từ lên bình thường và kiểm tra bằng tay. Không tự gửi lại ảnh cũ.
- [x] Lệch phiên bản có thể chặn đăng ký. Cập nhật đồng bộ ba ứng dụng, báo lỗi có hướng khắc phục cho bản cũ, bảo toàn lịch sử người đã đồng ý.

## Metadata

- **Date created** 2026-12-31 · Brisbane · TRAD-204 · Phần quyền riêng tư của TRAD-172
- **Scope of impact** Core, worker, mobile, web và tài liệu dùng chung. Không thay đổi bảng dữ liệu, nhà cung cấp hoặc gói thuê bao.
- **Related spec** [AI-04 và mục 4](../specs/2026-12-28-ai-features-first-launch.md) · [B8](../specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md) · [Đăng ký](../specs/2026-11-30-auth-flow.md) · [Feature Guide](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md)
- **Related decisions** [ADR-0008](2026-11-29-legal-documents-terms-privacy-community.md) · [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) · [ADR-0054](2026-12-11-r2-private-media-and-short-lived-invoice-pdf.md) · [ADR-0097](2026-12-26-account-controls-and-reauthentication.md)

## 1. Context & Problem to Solve

[Privacy §§3, 4, 7, 8, 10, 12](../legal/privacy-policy.md) và [Terms §§7, 9](../legal/terms-and-conditions.md) cần phân biệt xử lý thanh toán với thông tin vô tình xuất hiện trong tệp tải lên. Tài liệu còn ghi AWS Textract. [Core](../../tradie-kite-api/src/services/openai-ocr.service.ts) có thể gửi nguyên nội dung ảnh JPEG sau khi bỏ siêu dữ liệu nếu mở đủ điều kiện thử. Cấu hình mặc định tắt và [QA trước đây](../qa/2026-12-29-ai-openai-verification.md) chỉ dùng mô phỏng cho OCR. Chưa có bằng chứng ảnh khách đã bị gửi.

Tải ảnh chứng từ để lưu, xin đọc ảnh và chấp thuận điều khoản là ba việc khác nhau. [Màn đăng ký mobile](../../tradie-kite-app/src/screens/auth/ABNScreen.tsx) có nội dung riêng. [Settings](../../tradie-kite-app/src/screens/settings/SettingsInfoScreen.tsx) đọc Markdown. [Web Join](../../tradie-kite-web/app/join/JoinWizard.tsx) gửi phiên bản đồng ý. Chỉ sửa tên nhà cung cấp trong Markdown sẽ bỏ sót các điểm này.

## 2. Proposed Options & Trade-offs

### A · Khóa OCR bên ngoài trong giai đoạn chỉ dùng mô phỏng

1. Dùng chung một quyết định tại Core và worker. Ở mọi tiến trình ứng dụng, báo không có khả năng quét, giữ mã lỗi hiện có khi gọi trực tiếp, chặn trước khi giữ lượt, đọc ảnh từ R2 cho OCR hoặc gửi tới SDK. Không cho biến môi trường, tiêu đề đồng ý hay hàng đợi cũ vượt qua. Mô phỏng nhà cung cấp chỉ trong bộ kiểm thử. Không chạm luồng AI hóa đơn.
2. [Biên lai](../../tradie-kite-api/src/services/receipt-scan.service.ts) vẫn nhập tay và đính kèm riêng. [Giấy tờ](../../tradie-kite-api/src/services/document-ocr.service.ts) đủ điều kiện chuyển sang xét duyệt thủ công. Giữ nguyên quyết định đã có. Không ghi thêm gợi ý, không xóa chứng từ, không ghi ảnh, URL, nội dung hay số giấy tờ vào log.
3. Dùng tiếng Anh Úc, giữ nhãn dự thảo chờ luật sư Úc xem xét. Cập nhật Privacy, Terms và Feature Guide. Dùng chung văn bản khi đăng ký trên mobile và web, qua liên kết đọc tài liệu ở bước đồng ý. Giữ dữ liệu đang nhập khi quay lại. Không tự chọn ô đồng ý.
4. Cùng một mốc `2026-12-31` cho Terms, Privacy và disclaimer gộp vào Terms trong [Core](../../tradie-kite-api/src/domain/legal.ts), [web](../../tradie-kite-web/legal/constants.ts) và [app](../../tradie-kite-app/src/store/auth.store.ts). Giữ Community Standards chỉ đọc và không đổi phiên bản. Không ghi đè sự chấp thuận cũ hoặc suy ra quyền quét từ việc đăng ký. Đồng bộ bản phát hành, không triển khai lên máy chủ trong bước này.

**Nội dung cốt lõi đề xuất cho người dùng**

> You can enter expenses by hand and attach receipts or upload documents for review. We store files you choose to upload in Cloudflare R2. An uploaded image can include card details or signatures visible in the picture. Removing photo metadata does not hide them. Keep unnecessary personal details out of the photo.
>
> We test receipt and document scanning with sample images and simulated OpenAI responses. We do not send your receipts or documents to OpenAI for scanning. Uploading a file or accepting these terms does not give permission to send it for AI scanning.

Chỉ dùng câu khẳng định về chặn gửi sau khi xác minh cả Core và worker. Muốn thử ảnh thật cần xác minh cách loại hoặc từ chối nội dung nhạy cảm trước khi gửi, thông báo bên nhận, khu vực, lưu giữ và xác nhận riêng từng ảnh theo ADR-0129. Không suy ra thời gian lưu bằng 0 từ `store: false`. Đối chiếu [OpenAI Data Controls](https://developers.openai.com/api/docs/guides/your-data), [OAIC APP 5](https://www.oaic.gov.au/privacy/australian-privacy-principles/australian-privacy-principles-guidelines/chapter-5-app-5-notification-of-the-collection-of-personal-information) và [OAIC APP 8](https://www.oaic.gov.au/privacy/australian-privacy-principles/australian-privacy-principles-guidelines/chapter-8-app-8-cross-border-disclosure-of-personal-information) khi rà soát trước phát hành.

### B · Chỉ cảnh báo hoặc yêu cầu mô hình bỏ qua thông tin

Người thử vẫn quét được ảnh tùy chọn nhưng ảnh đã tới bên nhận trước khi mô hình bỏ qua nội dung. Nhận diện tự động cũng có thể bỏ sót chữ ký hoặc số thẻ. Phương án A phù hợp hơn với giới hạn chỉ thử mô phỏng và không cần nhà cung cấp mới.

## 3. Pre-Decision Human Accessibility & UX Audit

Áp dụng [Design System v2](../web_design_system_v2_spec.md) và [mẫu Add Expense](../design/AddExpense.dc.html), [Documents](../design/Documents.dc.html), [Join](../design/Join.dc.html).

### 3.1. Semantics & Screen Reader

Duy trì tiêu đề tuần tự, liên kết có tên riêng cho Terms và Privacy, ô đồng ý có nhãn và trạng thái, thông báo lỗi một lần. VoiceOver và TalkBack phân biệt đính kèm, lưu và xét duyệt. Không đọc tự động dữ liệu trên giấy tờ.

### 3.2. Keyboard & Navigation

Tab và Shift+Tab theo thứ tự đọc, focus nhìn rõ. Enter mở đúng tài liệu. Back hoặc Escape đóng phần đọc và trả focus về nơi mở. Kiểm tra không mất dữ liệu đăng ký và không vô tình đồng ý khi mở liên kết.

### 3.3. Visual, Cognitive & Motor

WCAG AA 4,5:1 cho chữ thường và 3:1 cho chữ lớn, điều khiển và focus. Vùng chạm tối thiểu 44 × 44 trên web và iOS, 48 × 48 trên Android. Cho xuống dòng ở 200%, hỗ trợ chế độ tối, Reduce Motion và `prefers-reduced-motion`. Dùng chữ để báo lỗi và nêu cách tiếp tục nhập tay.

## 4. Verification Plan

- [x] Ảnh giả có chữ ký và số thẻ giả, bật đủ cờ, quyền, hạn mức và đồng ý. Thử cả biên lai, giấy tờ, gọi trực tiếp và tác vụ cũ. Xác nhận 0 lần gửi OCR, 0 lượt bị trừ, 0 gợi ý mới. Không dùng ảnh thật, không gọi dịch vụ thật.
- [x] Kiểm tra độc lập không cần DB, rồi kiểm tra tích hợp với DB và Redis thử tách biệt. Chứng minh vẫn đính kèm được, xét duyệt thủ công, không ghi đè quyết định, không làm hỏng luồng hóa đơn.
- [x] So khớp phiên bản, tiêu đề, thông báo và liên kết web, mobile. Thử đăng ký bản mới, lỗi bản cũ, giữ lịch sử đã chấp thuận. Kiểm tra bàn phím, cây trợ năng, tiêu điểm TalkBack trên máy ảo Android và chữ 200%.
- [x] Core chạy type-check và test. Mobile chạy type-check, lint và Jest tuần tự. Web chạy type-check, lint, build và kiểm tra cây trợ năng bằng Playwright nếu có. [Kết quả và ảnh kiểm thử](../qa/2026-12-31-ocr-image-privacy/index.html).
- [ ] Trước phát hành, rà soát pháp lý tại Úc và kiểm tra trên thiết bị thật với VoiceOver và TalkBack. Phối hợp cập nhật Core, worker, web và app. Nếu quay lui, giữ khóa gửi ảnh đi quét.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án qua hội thoại
- **Date approved** 2026-12-31
- **Notes / Attached conditions** “Duyệt ADR-0167 và triển khai phạm vi trên”. Chặn ảnh người dùng ra dịch vụ OCR, chỉ mô phỏng trong test, giữ nhập tay và tải chứng từ, đồng bộ thông báo và phiên bản đồng ý. Không cho phép ảnh thật với AI, chi phí OCR hoặc triển khai lên môi trường dùng chung.
