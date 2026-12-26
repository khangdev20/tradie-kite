# ADR-0093 — Nhấn giữ và vuốt chọn tab trên dock iOS

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Giữ kích thước, vị trí, bốn biểu tượng và nhãn của ADR-0090. Trên iOS, cho vùng chọn trượt khi chạm tab và nổi thành thấu kính khi nhấn giữ.
- [x] Cho phép giữ rồi vuốt ngang qua nhiều tab. Chỉ chuyển màn khi thả trên tab hợp lệ, hủy khi thả ngoài dock. Giữ Android như hiện tại.
- [x] Dùng Swift xử lý chuyển động và rung nhẹ khi đổi tab dự kiến. React Navigation tiếp tục xác nhận lựa chọn cuối cùng.

## Serious impacts

- [x] Thợ có thể chuyển nhầm màn hoặc mất vị trí cuộn khi vuốt. Không phát sự kiện cho tab đi ngang qua. Giữ rồi thả ở tab hiện tại không cuộn về đầu, chạm nhanh lần nữa vẫn giữ hành vi cũ.
- [x] Hiệu ứng kính và phóng to có thể làm khó đọc. Giới hạn mức nở, giữ nhãn rõ, tôn trọng Reduce Motion, Reduce Transparency và Increase Contrast.

## Metadata

- **Date created:** 2026-12-26
- **Scope of impact:** Dock Swift iOS và xử lý sự kiện chọn tab qua Fabric nếu cần. Không đổi Android, API, lịch sử stack, safe area hay nội dung các màn.
- **Related spec:** [ADR-0090](2026-12-26-floating-tab-dock.md), ADR-0015, [UI native](../specs/2026-12-02-ui-native-package.md), [Mobile](../specs/2026-12-25-mobile-construction-style.md), [Design rules](../design/design-rules.json).

## 1. Context & Problem to Solve

GlassDock hiện dùng UIGlassEffect cho nền và UIButton riêng cho từng tab. Sự kiện touchUpInside xử lý chạm, chưa có vùng chọn di chuyển liên tục. Ảnh Threads minh họa thấu kính nổi khi thao tác. Các thông số dưới đây là đề xuất để thử trên iPhone.

## 2. Proposed Options & Trade-offs

### Option A — Một vùng chọn di chuyển bằng UIKit (đề xuất)

- Chạm nhanh vẫn phát tabPress ngay, không đợi hết thời gian giữ. Khi activeKey đổi, chuyển vùng chọn tới tab mới trong khoảng 220 ms với độ nảy nhẹ. Cho phép ngắt chuyển động bằng lần chạm tiếp theo.
- Giữ khoảng 180 ms trên một tab để bắt đầu kéo. Nâng vùng chọn, nở khoảng 8% và nhấn nhẹ biểu tượng bên dưới. Dùng vật liệu hệ thống trên iOS 26+, giữ phương án dự phòng của ADR-0090 trên iOS cũ. Không mô phỏng viền quang học bằng ảnh chụp màn hình.
- Theo sát vị trí ngang của ngón tay bằng UIKit. Tính tab dự kiến theo khung nút thực tế, có khoảng đệm ở ranh giới tránh rung liên tục. Chỉ rung nhẹ khi qua ranh giới, không thay trạng thái selected hoặc gửi cập nhật JS từng khung hình.
- Khi giữ đã được nhận diện, hủy lần nhấn UIButton tương ứng để tránh sự kiện kép. Thả trên tab khác chỉ gửi một yêu cầu. Trả về activeKey khi bị chặn, thả ngoài, hệ thống ngắt, đổi cấu hình hoặc dock biến mất. Nếu cần phản hồi từ JS, gắn mã cho từng yêu cầu để bỏ qua phản hồi cũ. Không để hiệu ứng tràn làm rộng vùng bắt cử chỉ hệ thống.
- Chi phí là xử lý đồng bộ giữa cử chỉ, animation và điều hướng. Cần thử trên máy thật vì ảnh tĩnh không thể hiện tốc độ, rung và độ khúc xạ.

### Option B — Chỉ hoạt ảnh khi chạm

Đơn giản hơn, ít trạng thái cần kiểm tra, nhưng thiếu thao tác giữ và vuốt mà người dùng muốn.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ bốn nút, tên đọc, số chưa đọc và thứ tự. Chỉ đọc trạng thái đã xác nhận. Thấu kính trang trí không nhận focus. VoiceOver vẫn chọn từng tab bằng thao tác chuẩn.

### 3.2. Keyboard & Navigation

Giữ chạm một lần, kích hoạt bằng bàn phím và viền focus. Vuốt là tùy chọn. Kiểm tra cuộn danh sách, Home indicator, mở màn con, trở về và chuyển tab liên tục.

### 3.3. Visual, Cognitive & Motor

Giữ vùng chạm tối thiểu 48 × 48 pt. Đảm bảo chữ 4,5:1, biểu tượng 3:1, hỗ trợ Dynamic Type. Reduce Motion bỏ nảy và phóng to, chỉ đổi điểm nhấn theo tab. Giữ chỉ báo trực quan khi tắt rung và nền đặc khi cần tăng tương phản.

## 4. Verification Plan

- [ ] Kiểm tra chạm, giữ, vuốt qua nhiều tab, đổi hướng, hủy, tabPress bị chặn và không phát sự kiện kép.
- [x] Type-check đạt, lint 0 lỗi, Jest đạt 498 bài. Build iOS cho simulator và iPhone thành công. Không sửa mã Android.
- [ ] Kiểm tra iPhone thật, sáng/tối, chữ lớn, VoiceOver, bàn phím và tùy chọn trợ năng. Ghi video bằng dữ liệu mẫu để đánh giá chuyển động.

### Kết quả ngày 26/12/2026

XCUITest trên simulator đã xác nhận kéo từ Jobs sang Profile, kéo ngược từ Profile sang Today, thả ngoài dock để hủy, chạm Invoices, giữ lại trên Invoices và chạm Jobs. [Video thao tác với dữ liệu mẫu](../design/assets/adr-0093/dock.mp4).

Đã cài và mở bản Debug trên iPhone 13 Pro Max. Log xác nhận dock khởi tạo với UIGlassEffect. Cần kiểm tra thêm cảm giác rung, đổi hướng giữa một lần kéo và các chế độ trợ năng trên máy thật.

## 5. Human Sign-off

- **Decision:** APPROVED
- **Approver:** Người dùng — “duyệt nhé, triển khai và build lên iphone giúp tôi nhé”
- **Date approved:** 2026-12-26
