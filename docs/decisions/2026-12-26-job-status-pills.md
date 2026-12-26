# ADR-0092 — Nhãn trạng thái có nền màu trên thẻ lịch công việc

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Dùng pill gồm chấm và chữ như Home cho ScheduleCard trong Jobs, danh sách Today và Calendar. Giữ nguyên thẻ nổi bật trên Home, Job Detail và các nhãn khác.
- [x] Phân màu theo trạng thái, giữ nguyên nội dung nhãn từ jobStatusDisplay. Cho phép ngoại lệ cục bộ với quy tắc trạng thái của ADR-0057, ADR-0064 và design-rules.json.

## Serious impacts

- [x] Pill rộng hơn có thể đẩy mất giờ làm trên màn hẹp. Cho nhãn xuống hàng riêng khi cần, giữ nguyên giờ và vùng thao tác.
- [x] Thợ khó phân biệt màu có thể hiểu nhầm trạng thái. Luôn giữ tên đầy đủ, kiểm tra tương phản cả hai theme.

## Metadata

- **Date created:** 2026-12-26
- **Scope of impact:** Mobile, ScheduleCard. Giữ API, trạng thái nghiệp vụ, đồng bộ và điều hướng.
- **Related spec:** [Mobile](../specs/2026-12-25-mobile-construction-style.md), [UI native](../specs/2026-12-02-ui-native-package.md), [Design rules](../design/design-rules.json). Tham chiếu ADR-0015, 0057, 0064, 0085, 0086.

## 1. Context & Problem to Solve

Confirmed, On the way, Arrived và In progress đang cùng dùng chấm xanh. Người dùng muốn phân biệt nhanh trạng thái trong danh sách theo mẫu pill của Home.

## 2. Proposed Options & Trade-offs

### Option A — Pill theo trạng thái trong ScheduleCard (đề xuất)

Giữ góc phải hàng giờ. Bo tròn hoàn toàn, chấm 6 dp, cách chữ 6 dp, đệm ngang 10 và dọc 4 dp. Dùng màu ngữ nghĩa theo theme cho nền, chữ và chấm. Giữ tên việc toàn chiều rộng. Cập nhật ngoại lệ trong tài liệu thiết kế khi duyệt.

| Nhãn | Màu |
| --- | --- |
| In progress | Nền Forest, chữ sáng và chấm mint như Home |
| Confirmed | Xanh dương nhạt |
| On the way | Vàng công trình |
| Arrived | Xanh ngọc |
| Done | Xanh lá nhạt |
| Invoiced | Tím nhạt |
| Cancelled | Đỏ nhạt |
| Draft và trạng thái khác | Xám trung tính |

### Option B — Chỉ đổi màu chấm

Ít chiếm chỗ hơn nhưng khó nhận biết khi quét danh sách và thiếu nền như mẫu Home. Không đổi mặc định StatusText dùng cho hóa đơn và tài liệu.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ trạng thái trong tên đọc của thẻ, tránh đọc hai lần. Chấm trang trí không nhận tiêu điểm.

### 3.2. Keyboard & Navigation

Pill chỉ hiển thị thông tin. Giữ thứ tự focus, mở thẻ, Directions và Call. Không thêm điểm dừng bàn phím.

### 3.3. Visual, Cognitive & Motor

Chữ đạt tối thiểu 4,5:1, dấu hiệu màu 3:1. Kiểm tra 320 dp, chữ 200% và Dynamic Type. Giữ vùng chạm hiện hữu tối thiểu 48 × 48 dp. Không thêm chuyển động, tôn trọng Reduce Motion.

## 4. Verification Plan

- [ ] Kiểm tra ánh xạ màu, nhãn, trạng thái lạ, light/dark, chữ lớn và thẻ có cảnh báo đồng bộ.
- [ ] Đối chiếu Jobs, Today, Calendar và kiểm tra đọc màn hình, bàn phím, thao tác nhanh.
- [x] Chạy type-check, lint và Jest --runInBand của app.

### Kết quả

Đã kiểm tra với dữ liệu mẫu trên iOS Simulator ở [Jobs](../design/assets/adr-0092/Jobs.png), [Today](../design/assets/adr-0092/Today.png), [Calendar](../design/assets/adr-0092/Calendar.png), [chế độ tối](../design/assets/adr-0092/JobsDark.png) và [khi tăng cỡ chữ](../design/assets/adr-0092/JobsLarge.png). 498 bài Jest đạt, gồm kiểm tra tương phản tám nhóm màu trên hai theme. Type-check đạt, lint không lỗi và còn 18 cảnh báo. Chưa xác minh trực tiếp với Android, máy thật, trình đọc màn hình hay bàn phím ngoài.

## 5. Human Sign-off

- **Decision:** APPROVED
- **Approver:** Người dùng — “duyệt nhé, triển khai giúp tôi nhé”
- **Date approved:** 2026-12-26
