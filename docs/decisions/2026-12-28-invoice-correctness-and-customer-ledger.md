# ADR-0119 · Đồng nhất số tiền, hóa đơn và công nợ khách

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Lấy GST theo tổ chức, lưu số tiền lúc phát hành, thống nhất PDF và thu tiền. Bảo toàn chứng từ đã hủy, cho thay thế hợp lệ. Tổng theo khách độc lập với số dòng lịch sử.

## Serious impacts

- [x] Sai thuế hoặc thu trùng ảnh hưởng cả hai bên. Ràng buộc hóa đơn còn hiệu lực theo việc, giữ khóa chống lặp, chặn hủy chứng từ đã thu. Không sửa số chứng từ cũ.

## Metadata

- **Date created** 2026-12-28
- **Scope of impact** TradieKite Free và Solo · Core, app và web · TRAD-87
- **Related spec** [Đánh giá tính năng](../qa/2026-12-28-feature-completeness.md), [spec](../specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md), [phạm vi](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [thứ tự phát hành](2026-12-01-launch-delivery-sequence.md).

## 1. Context & Problem to Solve

T4–T7 cho thấy chênh lệch tiền từ bản nháp tới sổ, hủy xong bị kẹt và lịch sử giới hạn 50 dòng.

## 2. Proposed Options & Trade-offs

### Option A · Thực hiện theo cặp

Core giữ số tiền nguyên cent và quyền theo org. Dùng lại đường ghi chung, giao dịch và chỉ mục theo trạng thái để xử lý cạnh tranh. Hiển thị hóa đơn hiện có từ job. Tách truy vấn tổng khỏi trang lịch sử để khoản cũ vẫn được tính.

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

- [x] T4–T7 với yêu cầu đồng thời, chặn chéo tenant, GST bật và tắt, số dư trên 50 dòng.
- [x] Kiểm tra mã, test và giao diện liên quan theo [báo cáo local TRAD-87](../qa/2026-12-28-completeness-verification.md).
- [ ] Xác nhận trên bản phân phối và các dịch vụ thật trong môi trường thử trước khi mở công khai.


## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Khang Vo
- **Date approved** 2026-12-28
- **Notes** Duyệt cả 5 đợt theo báo cáo TRAD-85 và yêu cầu triển khai theo cặp trong cuộc trò chuyện. Các lựa chọn kỹ thuật nêu trên là cách triển khai của Codex trong phạm vi này. Phát hành công khai và chạy trên dữ liệu thật là bước riêng.
