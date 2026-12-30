# ADR-0100 — Jobs theo giờ hẹn

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Trên Jobs, dùng danh sách phẳng theo ngày. Căn giờ và thời lượng thành cột trái, tên việc, địa điểm và khách ở bên phải. Gộp số việc vào tiêu đề ngày theo ADR-0095.
- [x] Giữ pill trạng thái có chữ và chấm màu. Đưa pill dưới thông tin công việc, giảm độ đậm nền Confirmed. Giữ Directions và Call theo điều kiện hiện tại.

## Serious impacts

- [x] Cột giờ làm hẹp tên việc. Chuyển sang bố cục một cột khi màn hẹp hoặc chữ lớn, cho tiêu đề xuống dòng tự nhiên.
- [x] Thợ có thể bỏ sót việc đang làm khi bỏ nền thẻ. Giữ pill In progress nổi bật, nhấn giờ bằng màu chủ đạo và giữ dấu hiệu việc khẩn, sắp tới, chưa đồng bộ.

## Metadata

- **Date created** 2026-12-27
- **Scope** JobListScreen trên mobile. Chỉ đổi cách trình bày trong Jobs. Giữ Home, Calendar, Job Detail, bộ lọc, tìm kiếm, dock và API.
- **Related** [Jobs](complete/2026-12-21-jobs-list-card-redesign.md), [ADR-0092](2026-12-26-job-status-pills.md), [ADR-0095](2026-12-26-activity-group-headings.md), [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [Mobile](../specs/2026-12-25-mobile-construction-style.md).

## 1. Context & Problem to Solve

Viền thẻ, đồng hồ, ghim vị trí, mũi tên và nhãn xanh lặp lại trên từng việc. Khi tra lịch, người dùng cần tìm được giờ, việc và địa điểm trước.

## 2. Proposed Options & Trade-offs

Chỉ giảm màu nền sẽ giữ nguyên số lớp thông tin. Đề xuất thêm cách hiển thị theo giờ cho ScheduleCard, mặc định giữ nguyên cho Today và Calendar. Dùng chữ số cùng độ rộng, thời lượng chữ phụ. Ngăn các việc bằng đường mảnh. Bỏ đồng hồ, ghim và chevron trong danh sách Jobs. Giữ biểu tượng kèm chữ cho hai thao tác nhanh, đặt thẳng hàng với nội dung công việc. Tiêu đề ngày cách nhóm trước khoảng 20 pt. Dùng nhãn giờ hiện có cho việc chưa xếp lịch. Giữ thứ tự danh sách và logic trạng thái.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Ngày và số lượng là một heading. Mỗi việc là một nút có giờ, thời lượng, tiêu đề, trạng thái, địa điểm, khách và cảnh báo. Không đọc pill hai lần. Giữ nhãn riêng cho chỉ đường và gọi.

### 3.2. Keyboard & Navigation

Focus đi qua việc rồi đến các thao tác sẵn có. Giữ chỉ báo focus, phản hồi khi nhấn, chọn tab và vị trí cuộn. Không thêm lớp phủ.

### 3.3. Visual, Cognitive & Motor

Đảm bảo tương phản chữ 4,5:1 và thành phần giao diện 3:1. Không truyền trạng thái chỉ bằng màu. Vùng chạm 48 × 48 trở lên. Cho phép xếp dọc khi chữ lớn. Không thêm hiệu ứng chuyển động.

## 4. Verification Plan

Kiểm tra sáng, tối, 320–430 pt, Dynamic Type, tên dài, công việc chưa xếp lịch, trạng thái khẩn và ngoại tuyến. Thử ba tab, tìm kiếm, kéo làm mới, mở việc, gọi, chỉ đường, bàn phím và trình đọc màn hình. Đối chiếu Home và Calendar. Chạy type-check, lint và Jest --runInBand.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Người dùng — “duyệt nhé, triển khai giúp tôi nhé”
- **Date approved** 2026-12-27

## 6. Verification

- iPhone 14 simulator với dữ liệu mẫu, màn Jobs chạy độc lập. Kiểm tra [sáng](../design/assets/adr-0100/light.png), [tối](../design/assets/adr-0100/dark.png), [chữ lớn](../design/assets/adr-0100/large.png) và khung 320 pt. Tên dài xuống dòng, các thao tác xếp dọc khi tăng cỡ chữ.
- Type-check đạt. Lint có 18 cảnh báo, 0 lỗi. Jest đạt 508/508, bao gồm điều hướng từ công việc chưa xếp lịch.
- Chưa kiểm tra trên thiết bị thật, Android, VoiceOver hay bàn phím ngoài.
