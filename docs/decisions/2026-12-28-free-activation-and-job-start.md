# ADR-0118 · Kích hoạt tài khoản và bắt đầu việc trên Free

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Kiểm tra điều kiện thật trong Core trước khi cấp quyền và phản ánh trạng thái chờ duyệt trên app. Cho bắt đầu việc tại chỗ mà không bật tracking. Áp dụng Free 30 việc mỗi tháng và giá Solo A$19 sáng lập, A$29 chuẩn nhất quán.

## Serious impacts

- [x] Không tự xác minh giấy tờ hoặc bật GPS cho thợ. Tránh cấp nhầm quyền khi gói hết hạn hoặc profile thay đổi. Chặn checkout nếu giá nhà cung cấp chưa được cấu hình đúng.

## Metadata

- **Date created** 2026-12-28
- **Scope of impact** TradieKite Free và Solo · Core, app và web · TRAD-87
- **Related spec** [Đánh giá tính năng](../qa/2026-12-28-feature-completeness.md), [spec](../specs/2026-11-30-auth-flow.md), [phạm vi](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [thứ tự phát hành](2026-12-01-launch-delivery-sequence.md).

## 1. Context & Problem to Solve

T1–T3 cho thấy hồ sơ hết mục thiếu vẫn bị chặn, quyền tracking chặn cả việc thường và hạn mức khác web.

## 2. Proposed Options & Trade-offs

### Option A · Thực hiện theo cặp

Tách bắt đầu làm khỏi bắt đầu hành trình. Dùng quy tắc xác minh phía máy chủ, xử lý cả hồ sơ đang chờ và phân biệt điều kiện kích hoạt với quyền nhận yêu cầu công khai. Không nâng gói để né giới hạn. Kiểm tra quyền tại nơi ghi và dùng dữ liệu gói đã xác nhận.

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

- [x] Kiểm tra T1–T3 với dịch vụ giả lập, hồ sơ chờ duyệt, bắt đầu tại chỗ, mốc 30 và 31, hết hạn và điều kiện giá.
- [x] Kiểm tra mã, test và giao diện liên quan theo [báo cáo local TRAD-87](../qa/2026-12-28-completeness-verification.md).
- [ ] Xác nhận trên bản phân phối và các dịch vụ thật trong môi trường thử trước khi mở công khai.


## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Khang Vo
- **Date approved** 2026-12-28
- **Notes** Duyệt cả 5 đợt theo báo cáo TRAD-85 và yêu cầu triển khai theo cặp trong cuộc trò chuyện. Các lựa chọn kỹ thuật nêu trên là cách triển khai của Codex trong phạm vi này. Phát hành công khai và chạy trên dữ liệu thật là bước riêng.
