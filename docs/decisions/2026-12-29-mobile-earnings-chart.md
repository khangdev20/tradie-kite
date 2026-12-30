# ADR-0128 · Biểu đồ thu nhập theo kỳ trên điện thoại

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Chỉ sửa biểu đồ Earnings. Bỏ khung thẻ và hai nền nút lớn. Dùng cột phẳng theo màu chủ đề, chung đường đáy, đường đứt nét ngang đỉnh kèm số tiền và nhãn kỳ ở giữa. Giữ thẻ tổng, GST và các mục bên dưới.
- [x] Week có bảy cột kèm ngày và thứ. Month gom theo ngày 1–7, 8–14, 15–21, 22–28 và phần còn lại. Chạm một khoảng để xem từng ngày và có nút quay lại cả tháng. Year hiển thị 12 tháng. Giữ thao tác chọn và hai nút bước qua từng cột.

## Serious impacts

- [x] Thợ có thể nhầm tiền của một khoảng với tiền ngày hoặc tổng tháng. Ghi rõ khoảng ngày, cộng theo cent từ dữ liệu đã thu, giữ nguyên tổng kỳ và GST. Tính lại đỉnh theo các cột đang xem. Ngày trống có nhãn và giá trị 0, không vẽ cột giả.
- [x] Cột hẹp khó chọn khi đeo găng hoặc dùng trình đọc màn hình. Cung cấp nút điều hướng 48 × 48, thông báo ngày và tiền. Không dựa vào màu để biểu thị lựa chọn.

## Metadata

- **Date created** 2026-12-29 · Brisbane
- **Scope of impact** `tradie-mate-app` · iOS và Android · TRAD-101
- **Related spec** [Giao diện mobile](../specs/2026-12-25-mobile-construction-style.md), [Earnings](complete/2026-12-21-earnings-screen-optimization.md), [Danh sách tiền](complete/2026-12-27-mobile-list-polish.md), [Phạm vi](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md).

## 1. Context & Problem to Solve

Ảnh của thợ cho thấy 31 ngày chen trong một thẻ. Cột thu nhập mỏng, các vạch cho ngày trống tạo thêm một đường đáy. Mốc tiền đỉnh đứng tách khỏi chiều cao cột. Ảnh Uber Driver cho thấy cách so sánh các cột rộng theo cùng một thang đo.

## 2. Proposed Options & Trade-offs

Chọn tổng quan theo khoảng trong Month để đọc cả tháng trên một màn hình. Đổi lại, cần thêm một lần chạm để xem ngày. Giữ biểu đồ từng ngày khi mở khoảng, kể cả phần cuối tháng ngắn. Phương án cuộn 31 cột ngang khó so sánh đầu và cuối tháng. Giữ mặc định Month, dùng dữ liệu kỳ hiện tại theo giờ Sydney như Core. Các mũi tên chọn cột trong kỳ. Không thêm truy vấn lịch sử, thư viện, API hoặc thay đổi cách tính tiền.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Đọc tổng kỳ, khoảng đang xem và số tiền. Nút có tên và trạng thái. Với cột dày đặc, cho phép đọc lần lượt bằng điều khiển điều chỉnh hoặc nút trước và sau. Trang trí không nhận focus và không đọc lặp nhãn. Giữ nội dung khi tải lại lỗi và phân biệt kỳ trống với lỗi.

### 3.2. Keyboard & Navigation

Thứ tự focus đi từ bộ chọn kỳ tới biểu đồ, thao tác và thống kê. Giữ focus rõ ràng, có cách quay về cả tháng tại chỗ. Không chặn cuộn dọc, không mở modal. Đổi kỳ xóa lựa chọn cũ.

### 3.3. Visual, Cognitive & Motor

Kiểm tra sáng và tối, chữ thường 4,5:1, chữ lớn và đồ họa chính 3:1. Vùng bấm tối thiểu 44 × 44, ưu tiên 48 × 48. Dùng nhãn tiền và dấu chọn. Giảm mật độ nhãn khi chữ lớn, giữ đầy đủ thông tin qua điều khiển. Không thêm chuyển động.

## 4. Verification Plan

- [x] Kiểm tra tháng 28–31 ngày, tuần giao năm, khoảng trống, tổng theo cent, đỉnh, chọn ngày, quay lại và đổi kỳ nhanh.
- [x] Type-check đạt. Jest đạt 605/605 bài trong 61 bộ. Lint có 0 lỗi và 18 cảnh báo.
- [x] Kiểm tra màn Earnings với dữ liệu mẫu trên iPhone 17 Pro Max Simulator và Android Emulator, gồm màn hình 320 dp ở cỡ chữ 200%. Độ tương phản giữa cột và nền đạt ít nhất 4,75:1 trên 12 bảng màu.
- [ ] Kiểm tra thứ tự focus bằng bàn phím, VoiceOver và TalkBack trên thiết bị thật.

Ảnh iOS minh họa [tổng quan tháng](../design/assets/adr-0128/ios-month.png), [khoảng 15–21](../design/assets/adr-0128/ios-range.png) và [ngày 21](../design/assets/adr-0128/ios-day.png). Ảnh Android minh họa [tuần giao năm](../design/assets/adr-0128/android-week.png) và [cả năm](../design/assets/adr-0128/android-year.png).

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án qua hội thoại
- **Date approved** 2026-12-29
- **Notes** “Duyệt, gom tháng theo khoảng 7 ngày”. Giới hạn trong biểu đồ Earnings.
