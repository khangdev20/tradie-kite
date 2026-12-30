# ADR-0109 — Cân lại tên việc và giờ kết thúc trên Today

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Dùng kiểu chữ subtitle 20/26 pt cho tên việc đang làm, bỏ cỡ riêng 25/28 pt.
- [x] Đặt nhãn Est. end và ngày ở 13 pt, giờ ở 14 pt đậm vừa. Giữ ngày khi khác hôm nay và giữ nguyên quy tắc Scheduled.

## Serious impacts

- [x] Thợ có thể nhầm ngày khi đọc lướt. Giữ đầy đủ ngày khác hôm nay và cho phép xuống dòng khi thiếu chỗ.

## Metadata

- **Date created** 2026-12-27
- **Scope of impact** Thẻ IN_PROGRESS trong DashboardScreen, tradie-mate-app.
- **Related spec** [Today](../../specs/2026-12-25-mobile-construction-style.md), [ADR-0086](../2026-12-26-today-active-job-hierarchy.md), [ADR-0107](2026-12-27-today-active-job-alignment.md), ADR-0015.

## 1. Context & Problem to Solve

Tên việc 25 pt gần bằng tiêu đề màn 28 pt. Cụm ngày và giờ 16 pt cùng độ đậm khiến ngày chiếm nhiều chỗ cạnh trạng thái.

## 2. Proposed Options & Trade-offs

Dùng các kiểu chữ có sẵn của app. Tên việc vẫn lớn nhất thẻ. Giờ dễ tìm hơn khi ngày có nét nhẹ. Tên dài có thể chiếm nhiều dòng. Ép một dòng sẽ làm mất phần mô tả công việc. Giữ nguyên lề, trạng thái và các nút.

## 3. Pre-Decision Human Accessibility & UX Audit

- **Semantics & Screen Reader** Giữ nhãn đọc đầy đủ tên việc, ngày, giờ và ý nghĩa dự kiến hoặc đã lên lịch.
- **Keyboard & Navigation** Giữ thứ tự focus, chỉ báo focus và đích điều hướng.
- **Visual, Cognitive & Motor** Duy trì tương phản chữ tối thiểu 4,5:1, tăng cỡ chữ hệ thống, vùng chạm 48 pt/dp và bố cục tự xuống dòng. Không thêm chuyển động.

## 4. Verification Plan

- [x] Kiểm tra tên dài, giờ hôm nay, ngày khác, thiếu thời lượng, giao diện sáng và tối, màn hẹp và chữ lớn.
- [x] Chạy type-check, lint và Jest cho mobile.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Người dùng xác nhận “duyệt nhé, triển khai giúp tôi nhé” cho ADR-0109.
- **Date approved** 2026-12-27

## 6. Kết quả

- Trên iPhone 14 Simulator, [tên việc mẫu và ngày khác hôm nay](../../design/assets/adr-0109/active.png) vừa mỗi phần một dòng. Khoảng cách giữa các phần của cụm thời gian là 4 pt. [Cùng ngày, chế độ tối](../../design/assets/adr-0109/same-day.png) chỉ hiện nhãn và giờ. Tương phản đo trên nhãn Est. end của Tokyo Night đạt khoảng 11,8:1 ở giao diện sáng và 8,8:1 ở giao diện tối.
- [Chữ lớn](../../design/assets/adr-0109/large.png) và [iPhone SE thiếu thời lượng](../../design/assets/adr-0109/narrow.png) cho phép xuống dòng và giữ đủ nội dung. Ảnh dùng dữ liệu mẫu và bản sao Simulator với thông tin SDK 26.0 để chạy trên iOS 27.2. Không thay đổi cấu hình build.
- Jest kiểm tra nhãn đọc qua nửa đêm và cố định đồng hồ trong kiểm thử Later today để lịch 23:30 luôn ở tương lai. Type-check đạt, lint có 18 cảnh báo và 0 lỗi, 517/517 kiểm thử đạt trong 56 bộ.
