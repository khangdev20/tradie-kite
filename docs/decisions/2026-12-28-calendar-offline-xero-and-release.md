# ADR-0123 · Lịch, đồng bộ ngoại tuyến, Xero và kiểm tra phát hành

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Tải đủ công việc và chốt lịch sau khi nhận yêu cầu. Giữ việc đã lưu trên máy theo đúng hồ sơ, đồng bộ lại khi có mạng. Kích hoạt luồng đồng bộ Xero có thể thử lại và kiểm tra bản tích hợp.

## Serious impacts

- [x] Mất dữ liệu, lộ thông tin giữa hồ sơ hoặc ghi trùng làm sai sổ. Tách bộ nhớ theo profile và org, dùng khóa chống lặp, không ghi nhận thu thẻ khi offline. Không phát hành hay thao tác dữ liệu thật chỉ dựa trên test cục bộ.

## Metadata

- **Date created** 2026-12-28
- **Scope of impact** TradieKite Free và Solo · Core, app và web · TRAD-87
- **Related spec** [Đánh giá tính năng](../qa/2026-12-28-feature-completeness.md), [spec](../specs/2026-12-25-mobile-construction-style.md), [phạm vi](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [thứ tự phát hành](2026-12-01-launch-delivery-sequence.md).

## 1. Context & Problem to Solve

T7–T10, F6, G6 và G7 cho thấy có phần bắt đầu nhưng thiếu các bước nối giữa app và Core.

## 2. Proposed Options & Trade-offs

### Option A · Thực hiện theo cặp

Dùng lịch, hàng đợi và worker hiện có. Giữ trạng thái chờ và lỗi nhìn thấy được, bật tích hợp khi thật sự kết nối. Xác minh theo [checklist phát hành](../first-launch.md) và ghi riêng các bước chưa chạy.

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

- [x] Tải trang tiếp, đổi hồ sơ, mất kết nối, mở lại app, đồng bộ và thử lại với worker. Kiểm tra hai nền tảng trên máy ảo.
- [x] Kiểm tra mã, test và giao diện liên quan theo [báo cáo local TRAD-87](../qa/2026-12-28-completeness-verification.md).
- [ ] Xác nhận trên bản phân phối và các dịch vụ thật trong môi trường thử trước khi mở công khai.

> Khi triển khai 0023, mọi kết nối Xero trước đó cần cấp quyền lại. Migration xóa token cũ vì các kết nối này chưa được gắn với tổ chức trong Core. Đã kiểm tra bằng dữ liệu giả từ 0019 lên 0023. Chưa áp dụng từ xa.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Khang Vo
- **Date approved** 2026-12-28
- **Notes** Duyệt cả 5 đợt theo báo cáo TRAD-85 và yêu cầu triển khai theo cặp trong cuộc trò chuyện. Các lựa chọn kỹ thuật nêu trên là cách triển khai của Codex trong phạm vi này. Phát hành công khai và chạy trên dữ liệu thật là bước riêng.
