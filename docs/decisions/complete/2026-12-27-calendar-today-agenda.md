# ADR-0104 — Lịch theo giờ trên Calendar và Today

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Dùng cách hiển thị agenda sẵn có của Jobs cho danh sách dưới lịch tháng. Giữ ngày chọn, thứ tự, trạng thái trống, thử lại và mở Job Detail.
- [x] Dùng cùng cách hiển thị cho Later today và More jobs today. Giữ thẻ chính, tiền, tiến độ, See all và quy tắc loại việc đã hiện ở thẻ chính.

## Serious impacts

- [x] Tên việc dài có ít chỗ hơn khi giờ hẹn chiếm một cột. Dùng quy tắc của Jobs cho phép xuống dòng, xếp dọc khi chữ lớn hoặc màn hẹp.
- [x] Thợ có thể nhầm việc chính với việc sau. Không lặp thẻ chính hoặc thêm các hành động Directions và Call vào hàng phụ.

## Metadata

- **Date created** 2026-12-27
- **Scope** Đợt 1 của [báo cáo rà danh sách](../../design/2026-12-27-list-audit/README.md). Chỉ thay cách trình bày tại hai nơi gọi ScheduleCard. Đợt 2 và 3 đã được duyệt về kế hoạch, chưa triển khai ở đây.
- **Related** [ADR-0015](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0100](../2026-12-27-jobs-agenda.md), [ADR-0102](../2026-12-27-today-money-summary.md), [Spec mobile](../../specs/2026-12-25-mobile-construction-style.md).

## 1. Context & Problem to Solve

Ba màn hiển thị cùng lịch nhưng giờ hẹn ở vị trí khác nhau. Calendar và Today vẫn lặp khung thẻ, đồng hồ và ghim vị trí. Phạm vi đợt này mở rộng cách trình bày của ADR-0100 sang hai danh sách đã được chỉ ra trong báo cáo.

## 2. Proposed Options & Trade-offs

Bật thuộc tính agenda tại từng nơi sử dụng, bỏ khoảng cách dành cho các thẻ riêng. Hàng có sẵn đệm và đường phân cách. Giữ mặc định của thành phần dùng chung để giới hạn ảnh hưởng. Không thay API, điều hướng, logic chọn việc hay hành vi thao tác.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ nhãn nút gồm tên việc, giờ, thời lượng nếu có, địa điểm, khách, trạng thái và cảnh báo. Tránh đọc lặp nội dung phụ.

### 3.2. Keyboard & Navigation

Giữ thứ tự focus và chỉ báo focus của hàng agenda. Mở chi tiết đúng việc, không thêm lớp phủ hay thay đổi lối quay về.

### 3.3. Visual, Cognitive & Motor

Giữ nhãn trạng thái bằng chữ và màu, tương phản chữ thường 4,5:1 và biểu tượng 3:1. Vùng chạm cao ít nhất 48 pt hoặc dp. Dùng bố cục xếp dọc của Jobs khi cần. Không thêm chuyển động, tôn trọng Reduce Motion.

## 4. Verification Plan

- [x] Đối chiếu cùng dữ liệu trên Jobs, Calendar và Today. Kiểm tra tên dài và bố cục xếp dọc.
- [x] Kiểm tra thứ tự, mở chi tiết, không lặp việc chính và không thêm thao tác trên hàng phụ.
- [x] Chạy type-check, lint và Jest --runInBand.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Người dùng — “duyệt cả 3 đợt, triển khai đợt 1 trước giúp tôi nhé” theo đề xuất trong báo cáo rà danh sách
- **Date approved** 2026-12-27

## 6. Kết quả kiểm tra

Trên iPhone 14 Simulator với dữ liệu mẫu, việc lúc 1 giờ chiều vẫn nằm ở thẻ chính của Today. Hai việc lúc 2:30 và 4:30 thẳng cột giờ như trên Jobs và Calendar. Khi cuộn đến cuối Today, hàng cuối nằm trên dock. Ở cỡ chữ Accessibility Medium, giờ và thời lượng chuyển lên trên tên việc.

| Màn | Giao diện sáng | Giao diện tối, chữ lớn và tên dài |
| --- | --- | --- |
| [Jobs làm mốc](../../design/assets/adr-0104/jobs.png) | Ba việc trong ngày | — |
| Calendar | [Dưới lịch tháng](../../design/assets/adr-0104/calendar.png) | [Danh sách khi cuộn](../../design/assets/adr-0104/calendar-large.png) |
| Today | [Hai việc còn lại](../../design/assets/adr-0104/today-bottom.png) | [Cuối danh sách](../../design/assets/adr-0104/today-large.png) |

Type-check đạt, lint có 18 cảnh báo và 0 lỗi. Jest đạt 511/511 bài trong 56 bộ, gồm kiểm tra thứ tự và tham số điều hướng đến Job Detail. Chưa kiểm tra trên Android, máy thật, VoiceOver hoặc với API thật.
