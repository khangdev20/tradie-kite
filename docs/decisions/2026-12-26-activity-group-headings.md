# ADR-0095 — Tiêu đề nhóm gọn cho danh sách hoạt động

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Bỏ dải nền và đệm ngang của GroupHeading trên Invoices, Customers và Reviews. Căn tiêu đề theo lề danh sách, đặt số lượng ngay sau dấu phân cách giữa dòng.
- [x] Dùng chữ phụ đậm vừa và khoảng trắng để phân nhóm. Giữ nguyên hàng dữ liệu, bộ lọc và thao tác Collect.

## Serious impacts

- [x] Thợ có thể khó nhận ra ranh giới nhóm hoặc bỏ sót hóa đơn quá hạn. Giữ khoảng cách rõ giữa các nhóm, chữ Overdue và cảnh báo trên từng hóa đơn.

## Metadata

- **Date created** 2026-12-26
- **Scope** GroupHeading trong ActivityFilters.tsx, iOS và Android.
- **Related** [ADR-0091](2026-12-26-activity-lists.md), [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [Mobile](../specs/2026-12-25-mobile-construction-style.md).

## 1. Context

Trong chế độ tối, mảng xám lặp lại trên mỗi nhóm một hóa đơn thu hút mắt trước tên khách và số tiền. Số đếm ở mép phải nằm cùng cột với tiền.

## 2. Options and trade-offs

Ưu tiên tiêu đề dạng văn bản như “Mon, 28 Dec 2026 · 1”, dùng token label, muted, 600 cho tiêu đề và 400 cho số. Chừa khoảng 16 pt trước nhóm tiếp theo và 8 pt đến nội dung, tính cả đệm của hàng. Giữ đường phân cách hiện có. Không thêm đường kẻ mới. Nền bo tròn vẫn dễ bị hiểu là bộ lọc có thể nhấn. Chỉ sửa riêng Invoices sẽ tạo hai kiểu cho cùng thành phần.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ một header đọc tên và số lượng một lần cho VoiceOver và TalkBack. Dấu phân cách chỉ trang trí.

### 3.2. Keyboard & Navigation

Không thêm điểm dừng hay thay thứ tự focus. Giữ chỉ báo focus và thao tác bàn phím hiện tại.

### 3.3. Visual, Cognitive & Motor

Chữ tương phản tối thiểu 4,5:1, biểu tượng 3:1. Cho phép xuống dòng khi tăng cỡ chữ, giữ số đi cùng dấu phân cách. Giữ vùng chạm 48 × 48, tối thiểu 44 × 44 pt trên iOS. Không thêm chuyển động. Giữ Reduce Motion và cảnh báo bằng chữ.

## 4. Verification Plan

Kiểm tra ba màn sáng và tối, chữ lớn, nhóm đơn và nhiều hàng, tên dài, bàn phím và trình đọc màn hình. So sánh ảnh trước và sau. Chạy type-check, lint và Jest --runInBand.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Người dùng — “duyệt nhé, triển khai giúp tôi nhé”
- **Date approved** 2026-12-26

## 6. Kết quả kiểm tra

Đã xem [ảnh ba màn sáng và tối](../design/assets/adr-0095/) và thử chữ lớn trên iOS Simulator với dữ liệu mẫu. Type-check và 499 bài kiểm thử đạt. Lint có 18 cảnh báo, không có lỗi. Kiểm tra tương phản đạt trên 12 bảng màu. Chưa kiểm tra trực tiếp Android, bàn phím hoặc trình đọc màn hình.
