# ADR-0108 — Màu và khoảng cách phím tắt trên Profile

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Dùng bốn màu riêng cho Documents, Earnings, Expenses và Settings trong mọi theme. Giữ bốn cột khi đủ chỗ, không thêm thẻ bao hoặc bóng.
- [x] Giảm khoảng trống hai bên theo chiều dọc của hàng phím tắt và tăng khoảng cách từ tiêu đề nhóm đến danh sách.

## Serious impacts

None identified.

## Metadata

- **Date created** 2026-12-27
- **Scope of impact** AccountScreen trong tradie-mate-app, gồm ProfileMain và Account.
- **Related spec** [Mobile](../../specs/2026-12-25-mobile-construction-style.md), [ADR-0087](../2026-12-26-profile-identity-and-readiness.md), ADR-0015.

## 1. Context & Problem to Solve

Chỉ Forest sáng dùng bốn màu riêng. Tokyo Night trong ảnh dùng cùng màu cho cả bốn biểu tượng. Đệm dọc cộng với lề các nhóm tạo khoảng cách lớn quanh phím tắt, trong khi Business & clients lại sát danh sách.

## 2. Proposed Options & Trade-offs

Tái sử dụng bốn cặp màu sẵn có và đổi vai trò nền, nét trong chế độ tối để giữ độ tương phản. Giữ nhãn và chấm cảnh báo độc lập với màu phân loại. Dùng chung khoảng cách tiêu đề cho các nhóm cùng cấp để giữ nhịp đọc. Một thẻ bao sẽ thêm nền và thu hẹp chỗ cho nhãn.

## 3. Pre-Decision Human Accessibility & UX Audit

- **Semantics & Screen Reader** Giữ tiêu đề, tên nút, nhãn Documents cần chú ý và ẩn biểu tượng trang trí khỏi trình đọc.
- **Keyboard & Navigation** Giữ thứ tự focus, chỉ báo focus và đích điều hướng.
- **Visual, Cognitive & Motor** Kiểm tra tương phản biểu tượng tối thiểu 3:1, giữ màu chữ theo theme, vùng chạm tối thiểu 48 pt/dp và chế độ hai hoặc một cột khi chữ lớn. Không thêm chuyển động.

## 4. Verification Plan

- [x] Kiểm tra ảnh sáng, tối và chữ lớn, độ tương phản và trạng thái Documents.
- [x] Chạy type-check, lint và Jest trong ứng dụng di động.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Người dùng đã duyệt phương án bốn màu pastel, giảm khoảng trống và căn lại tiêu đề qua tin nhắn “duyệt nhé, triển khai giúp tôi nhé”.
- **Date approved** 2026-12-27

## 6. Kết quả

Hàng phím tắt cách nhóm trước và sau 20 pt. Khoảng cách từ tiêu đề đến danh sách là 16 pt. Tương phản nét với nền của Documents, Earnings, Expenses và Settings lần lượt là 6,17:1, 8,46:1, 6,83:1 và 7,18:1.

Đã kiểm tra trên iPhone 14 Simulator với dữ liệu mẫu và Tokyo Night ở [chế độ sáng](../../design/assets/adr-0108/profile.png), [chế độ tối](../../design/assets/adr-0108/profile-dark.png) và [chữ lớn](../../design/assets/adr-0108/profile-large.png). Chấm cảnh báo vẫn hiện và các phím tắt chuyển sang hai cột khi tăng cỡ chữ. Bản Debug có sẵn dừng ở kiểm tra UIScene trên iOS 27.2. Chỉ bản sao tạm trên Simulator dùng thông tin SDK 26.0 để kiểm tra giao diện. Không sửa cấu hình build hay mã native.

Type-check đạt, lint có 18 cảnh báo và 0 lỗi. Jest đạt 517/517 bài kiểm thử trong 56 bộ.
