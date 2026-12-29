# ADR-0122 · Link thanh toán, QR và biên nhận

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Chia sẻ link và QR của hóa đơn, dùng Stripe Connect của thợ và chỉ xác nhận thu theo Core. Cho mở biên nhận sau khi sổ xác nhận.

## Serious impacts

- [x] Cách ly trang mẫu theo ADR-0094. Không thu trên tài khoản nền tảng, không gửi tin thật trong thử nghiệm. Ràng buộc tổng, tiền tệ, chủ tài khoản và trạng thái trước khi xác nhận.

## Metadata

- **Date created** 2026-12-28
- **Scope of impact** TradieKite Free và Solo · Core, app và web · TRAD-87
- **Related spec** [Đánh giá tính năng](../qa/2026-12-28-feature-completeness.md), [spec](../specs/2026-11-30-auth-flow.md), [phạm vi](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [thứ tự phát hành](2026-12-01-launch-delivery-sequence.md).

## 1. Context & Problem to Solve

C9, D2, D3, D5 và D7 thiếu đường khách thanh toán an toàn và kiểm chứng thu tiền.

## 2. Proposed Options & Trade-offs

### Option A · Thực hiện theo cặp

Tái sử dụng token phân quyền ADR-0096, API thanh toán và sổ. Dùng giao diện thanh toán được Stripe lưu trữ khi có cấu hình. Phân biệt chia sẻ, chuyển đến Stripe, đang chờ và đã trả. Nếu nhà cung cấp lỗi thì giữ nguyên khoản nợ.

Ghép đợt 1 với 2 và đợt 3 với 4. Kiểm tra chung ở đợt 5. Chia theo luồng để giảm thời gian chờ, đổi lại cần kiểm thử lại chỗ dùng chung khi tích hợp. Duy trì ranh giới quyền, nhà cung cấp và 0% phí nền tảng của ADR-0015.

### Option B · Giữ nguyên và hướng dẫn xử lý thủ công

Cách này ít thay đổi mã nhưng để lại các tình huống đã ghi nhận trong báo cáo, khó đối chiếu sau khi mở lại app.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ tiêu đề tuần tự, nhãn và vai trò rõ cho nút, trường và liên kết. Đọc được tổng, thời hạn, trạng thái chờ hoặc lỗi bằng VoiceOver và TalkBack. Dùng thông báo động có chủ đích, tránh đọc lặp.

### 3.2. Keyboard & Navigation

Theo thứ tự đọc tự nhiên, hiện focus. Hỗ trợ bàn phím, nút Back và Escape khi có hộp thoại. Giữ focus trong hộp thoại rồi đưa trở lại nút mở. Không thêm phím tắt.

### 3.3. Visual, Cognitive & Motor

Dùng token chung, tương phản AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và điều khiển. Vùng bấm từ 44 × 44, ưu tiên 48 × 48. Hỗ trợ chữ lớn, thông báo bằng chữ ngoài màu, giảm chuyển động theo hệ thống. Khóa gửi trùng và cho phép thử lại rõ ràng.

## 4. Verification Plan

- [x] Link sai, khác tổ chức, mất phản hồi, hết phiên, webhook lặp, biên nhận tiền mặt và đối soát với Stripe giả lập.
- [x] Kiểm tra mã, test và giao diện liên quan theo [báo cáo local TRAD-87](../qa/2026-12-28-completeness-verification.md).
- [ ] Xác nhận trên bản phân phối và các dịch vụ thật trong môi trường thử trước khi mở công khai.


## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Khang Vo
- **Date approved** 2026-12-28
- **Notes** Duyệt cả 5 đợt theo báo cáo TRAD-85 và yêu cầu triển khai theo cặp trong cuộc trò chuyện. Các lựa chọn kỹ thuật nêu trên là cách triển khai của Codex trong phạm vi này. Phát hành công khai và chạy trên dữ liệu thật là bước riêng.
