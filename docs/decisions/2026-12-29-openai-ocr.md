# ADR-0129 · Đọc biên lai và giấy tờ bằng OpenAI

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Chỉ dùng OpenAI Responses API cho OCR. Thay AWS Textract trong worker giấy tờ và triển khai AI-04 cho biên lai Solo. Không chuyển nhà cung cấp khi gặp lỗi.
- [x] Thử nội bộ bằng dữ liệu giả lập, hai cờ mặc định tắt, chỉ cho phép đúng hồ sơ thử. Tách khỏi hạn mức hoá đơn của [ADR-0125](2026-12-29-openai-invoice-line-suggestions.md). Không chi thêm phí OCR thật trong đợt này.
- [x] Cho phép ngoại lệ phạm vi [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) cho thay đổi này. Chưa bật cho người dùng thực. Chỉ gửi ảnh khi người dùng chọn rõ ràng.

## Serious impacts

- [x] Biên lai và giấy tờ có thông tin cá nhân. Chỉ dùng mẫu giả, xác nhận riêng trước khi gửi, không log ảnh, văn bản hay URL, không chuyển giấy tờ cũ sang OpenAI. Cần rà chính sách quyền riêng tư hiện còn nêu Textract trước khi mở thật.
- [x] Sai số tiền, trừ GST hai lần hoặc xác minh nhầm thợ. Yêu cầu xem lại dữ liệu, giữ lưu thủ công và trạng thái chờ duyệt, không tự xác minh, từ chối hoặc ghi sổ.
- [x] Khi tắt OCR giấy tờ sẽ cần xử lý thủ công. Lỗi hoặc hết ngân sách cũng chuyển sang kiểm tra thủ công.

## Metadata

- **Date created** 2026-12-29 · Brisbane · TRAD-104
- **Scope of impact** Core, worker, contracts và mobile
- **Related spec** [AI-04 và EXP-1–4](../specs/2026-12-28-ai-features-first-launch.md), [Chi phí](2026-12-28-expense-tax-completion.md), [B8](2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md), [Quyền riêng tư](../legal/privacy-policy.md)

## 1. Context & Problem to Solve

Worker document-ocr hiện dùng Textract cho giấy tờ. Add Expense lưu ảnh sau khi tạo khoản chi và chưa đọc biên lai. Chủ dự án yêu cầu thống nhất OpenAI cho OCR. Cần giữ hai mục đích xử lý tách biệt.

## 2. Proposed Options & Trade-offs

Dùng SDK trên Core, Responses API với nội dung ảnh được kiểm tra định dạng, giới hạn kích thước, schema riêng, store false, giới hạn thời gian, không tự thử lại. Khoá riêng phía server. Không dùng model để quyết định quyền hoặc tiền. Không gửi URL ký, thông tin tài khoản, bản ghi việc hay siêu dữ liệu ảnh. Tách quyền, khoá và ngân sách OCR. Dùng mô phỏng khi kiểm thử. Trước khi bật thật cần xác minh model, giá ảnh, hạn mức độc lập, điều kiện lưu giữ và cập nhật thông báo dữ liệu.

**Biên lai.** Kiểm tra quyền ghi chi phí và gói Solo. Thợ xem ảnh và xác nhận gửi một ảnh tại Add Expense. API chỉ gợi ý nhà cung cấp, ngày, tổng AUD và GST in trên ảnh. Cảnh báo khoản trùng và phần chưa rõ. Người dùng duyệt trước khi áp dụng và tự chọn GST, việc, danh mục. Giữ quy trình lưu và đính kèm riêng, không tạo khoản chi từ thao tác quét.

**Giấy tờ.** Xác minh quyền, trạng thái PENDING, sự đồng ý, khoá R2 và loại tài liệu trước khi đọc. Chỉ dùng kết quả cho người kiểm tra. Không lưu toàn văn. Không ghi đè quyết định của người duyệt. Bản cũ không có đồng ý hoặc lỗi chuyển sang UNDER_REVIEW. Giữ cách tải lên thông thường.

Phương án duy trì hai nhà cung cấp thêm chi phí vận hành và nơi nhận dữ liệu. Chỉ nhập tay không đáp ứng nhu cầu đọc ảnh nhưng luôn phải dùng được khi tắt dịch vụ.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Đặt tên hành động, trường tiền, ngày, ảnh và trạng thái rõ ràng. Đọc thông báo kết quả, lỗi và cảnh báo trùng một lần. Không tự đọc nội dung riêng.

### 3.2. Keyboard & Navigation

Đi theo thứ tự ảnh, xác nhận, kiểm tra và lưu. Cho huỷ bằng Back hoặc Escape, trả focus về nút mở. Không cản nhập tay hoặc yêu cầu thao tác vuốt.

### 3.3. Visual, Cognitive & Motor

Độ tương phản chữ 4,5:1, điều khiển 3:1. Vùng chạm ít nhất 44 × 44 pt iOS, 48 × 48 dp Android. Lỗi bằng chữ, hỗ trợ phóng to 200% và Reduce Motion.

## 4. Verification Plan

[Biên bản thử nghiệm local](../qa/2026-12-29-ai-openai-verification.md) dùng ảnh giả và mô phỏng OpenAI. Kiểm thử tự động đã chạy, chưa xác minh trên thiết bị thật.

- [x] Kiểm tra EXP-1–4, quyền chéo tổ chức, tắt cờ, huỷ, ảnh mờ, ảnh quá lớn, không gửi ảnh cũ hoặc dữ liệu thật. Kiểm tra khi worker nhận kết quả muộn.
- [ ] Chạy type-check, OpenAPI, lint, test Core và mobile. Kiểm tra bàn phím, VoiceOver, TalkBack và nhập tay ngoại tuyến.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Khang Vo (chủ dự án, qua hội thoại)
- **Date approved** 2026-12-29
- **Notes** “Duyệt cả OCR biên lai và giấy tờ, chỉ dùng OpenAI”. Kiểm thử với ảnh giả và mô phỏng dịch vụ, không chi phí OCR.
