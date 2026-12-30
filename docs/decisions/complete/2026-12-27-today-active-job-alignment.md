# ADR-0107 — Căn thẻ việc đang làm theo lề Today

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Bỏ lề ngang âm của thẻ In progress. Dùng lề chung 24 pt từ chiều rộng 360 pt và giữ lề 16 pt trên màn hẹp.

## Serious impacts

- [x] Bề rộng nội dung giảm 16 pt. Kiểm tra tên việc dài, giờ kết thúc và các nút khi chữ lớn.

## Metadata

- **Date created** 2026-12-27
- **Scope** DashboardScreen trong tradie-mate-app
- **Related** [Spec mobile](../../specs/2026-12-25-mobile-construction-style.md), ADR-0015, ADR-0086, ADR-0102, ADR-0104

## 1. Context & Problem to Solve

Thẻ việc đang làm nhô ra 8 pt mỗi bên so với thẻ tiền, tiêu đề và lịch.

## 2. Proposed Options & Trade-offs

Để vùng cuộn quản lý lề cho cả màn. Giữ đệm trong 20 pt của thẻ trên màn rộng. Mở rộng riêng thẻ tiền sẽ khiến cả hai thẻ lệch với lịch.

## 3. Pre-Decision Human Accessibility & UX Audit

- **Semantics & Screen Reader** Giữ nhãn, vai trò và thứ tự đọc của thẻ và từng nút.
- **Keyboard & Navigation** Giữ đường đi focus, chỉ báo focus và các đích điều hướng.
- **Visual, Cognitive & Motor** Giữ vùng chạm 48 pt/dp, màu theo theme và bố cục xếp dòng khi chữ lớn. Không thêm chuyển động.

## 4. Verification Plan

- [x] Đo lề trên ảnh iOS, kiểm tra các nút và chữ lớn.
- [x] Chạy type-check, lint và Jest trên mobile.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Người dùng — “duyệt nhé, triển khai giúp tôi nhé” cho đề xuất bỏ lề âm trên Today.
- **Date approved** 2026-12-27

## 6. Kết quả

Đã kiểm tra trên iPhone 14 Simulator với dữ liệu mẫu. Hai thẻ cùng cách mỗi mép 72 px ở tỷ lệ 3× (24 pt). [Cỡ chữ mặc định](../../design/assets/adr-0107/today.png) hiển thị đủ bốn nút trên một hàng. Với [chữ lớn và giao diện tối](../../design/assets/adr-0107/today-large.png), ba nút phụ chuyển xuống dưới Open job và tên việc dài xuống dòng đầy đủ.

Type-check đạt. Lint có 18 cảnh báo, 0 lỗi. Jest đạt 517/517 bài kiểm thử trong 56 bộ.
