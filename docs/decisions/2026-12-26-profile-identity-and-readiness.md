# ADR-0087 — Profile làm rõ doanh nghiệp hiện tại và bước tiếp theo

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Đặt avatar cạnh tên và nghề. Giữ lối mở gói cước. Gộp tên doanh nghiệp, ABN nếu có và Switch thành một hàng duy nhất.
- [x] Đưa việc cần làm lên trước số mục đã hoàn thành. Một thẻ mở danh sách kiểm tra, kèm vòng tiến độ có số.
- [x] Thu gọn bốn lối tắt, bỏ nền lồng nhau. Căn dữ liệu ngắn ở cuối hàng và để thông tin dài xuống dòng.

## Serious impacts

- [x] Thợ có thể thao tác nhầm doanh nghiệp. Luôn hiện tên tổ chức đang chọn, khóa đổi lặp và không giữ dữ liệu của hồ sơ trước khi chuyển.
- [x] Thợ có thể hiểu nhầm giấy tờ đã đủ. Ưu tiên cảnh báo hết hạn, không suy diễn lúc đang tải, lỗi hoặc thiếu dữ liệu. Giữ chỉ báo và nhãn trên Documents.

## Metadata

- **Date created:** 2026-12-26
- **Scope of impact:** Hai route ProfileMain và Account của [AccountScreen](../../tradie-kite-app/src/screens/profile/AccountScreen.tsx). Đề xuất bổ sung cho một màn thuộc đợt 4, tách khỏi thẻ Today ở ADR-0086.
- **Related spec:** [Quy tắc mobile và đợt 4](../specs/2026-12-25-mobile-construction-style.md), [ADR-0062](2026-12-21-profile-screen-visual-and-ux-upgrade.md), [ADR-0085](2026-12-25-mobile-construction-style-rollout.md), [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md).

## 1. Context & Problem to Solve

Trong ảnh phản hồi, người dùng thấy tên công ty và cách đổi công ty hai lần. Bốn ô lối tắt, thẻ tiến độ và các hàng thông tin đều có nền đậm tương đương. Police check nằm ở dòng nhỏ dù đây là việc còn lại.

| Khi không có dữ liệu phụ | Với dữ liệu mẫu như ảnh phản hồi |
| --- | --- |
| ![Profile với bước Police check và bốn hàng công cụ doanh nghiệp](../design/assets/adr-0087/profile.png) | ![Profile với ABN, thông tin liên hệ và số khách dùng ứng dụng trong bản dev](../design/assets/adr-0087/profile-dev.png) |

Hai bản phác thảo tĩnh ở 428 pt, dùng cùng bố cục. ABN, Contact và số khách dùng app hiện lấy từ dữ liệu mẫu của bản dev. Giữ điều kiện hiện hành và để phần còn lại tự dồn lên khi thiếu.

## 2. Proposed Options & Trade-offs

**Đề xuất.** Hàng công ty mở bảng đổi hồ sơ hiện có khi có nhiều tổ chức. Với một tổ chức, bỏ Switch và vai trò nút. Gộp lối vào Business trước đây tại hàng này. Team plan vẫn mở BillingPlan. Giữ phân nhóm, quyền, thứ tự các lối tắt, cảnh báo đồng bộ và xác nhận đăng xuất.

Thẻ chính lấy mục ưu tiên từ logic hiện có. Khi còn việc, hiện tên mục và View checklist. Khi hết hạn, nêu rõ giấy tờ và trạng thái hết hạn. Khi hoàn tất, dùng trạng thái sẵn sàng. Trong lúc tải dùng skeleton, khi chưa biết kết quả dùng lời mời kiểm tra, không vẽ số giả. Cả thẻ mở Readiness, không thêm bước trung gian. Vòng tiến độ chỉ biểu diễn tổng số đã đạt, chi tiết từng mục ở checklist.

Màu nền xanh xám nhạt và các nền biểu tượng pastel là đề xuất cục bộ cho Forest sáng. Khi triển khai dùng màu từ theme, kiểm tra cả chế độ tối và không đổi giá trị mặc định của UI chung, thanh tab, API hay cơ sở dữ liệu.

**Phương án giữ bố cục hiện tại và chỉ đổi màu.** Ít thay đổi hơn nhưng vẫn còn hai nơi đổi hồ sơ và dòng nhắc việc nhỏ.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Tên người dùng và tên nhóm là tiêu đề. Đọc tên doanh nghiệp hiện tại và tác dụng của Switch. Đọc thẻ tiến độ một lần với số mục, mục cần xử lý và đích mở. Ẩn họa tiết và vòng tròn khỏi cây trợ năng. Contact là văn bản. Các nút có nhãn, trạng thái bận và vô hiệu hóa phù hợp.

### 3.2. Keyboard & Navigation

Đi theo thứ tự hiển thị, tiêu điểm rõ. Bảng đổi hồ sơ giữ tiêu điểm, hỗ trợ Back và Escape, trả về hàng công ty khi đóng. Giữ header thu gọn ở ProfileMain và nút quay lại ở Account.

### 3.3. Visual, Cognitive & Motor

Mục tiêu chạm tối thiểu 48 × 48 pt/dp. Lối tắt chuyển từ bốn sang hai hoặc một cột khi thiếu chỗ. Chữ hoặc dữ liệu dài được xuống dòng. Tương phản 4.5:1 cho chữ thường, 3:1 cho chữ lớn và thành phần giao diện. Trạng thái có chữ rõ ràng. Vòng tiến độ tĩnh, tôn trọng Reduce Motion.

## 4. Verification Plan

- [x] Kiểm tra ProfileMain và Account với một và nhiều doanh nghiệp. Mô phỏng đổi từ owner sang manager, chạm lặp, phản hồi muộn, thiếu dữ liệu, lỗi mạng, hết hạn, đủ hồ sơ và đăng xuất khi còn dữ liệu chờ.
- [x] Đối chiếu giao diện trên iOS và Android từ 320 tới 428 pt/dp, chữ lớn 155% và sáu preset sáng/tối. Kiểm tra nhãn qua cây trợ năng Android. Thử Tab, Enter, Back và Escape. TalkBack trả tiêu điểm về hàng doanh nghiệp sau khi đóng bảng chọn.
- [x] TypeScript và lint đạt, 0 lỗi, 18 cảnh báo. Jest với `--runInBand` đạt 450/450 ca trong 52 bộ. `check:contrast` đạt 12 bảng màu. Các cặp màu chữ riêng của thẻ Forest sáng đạt ít nhất 7,78:1.
- [ ] Chưa kiểm tra VoiceOver trên thiết bị thật hoặc chính sách phân quyền với máy chủ thật.

### Ảnh chạy thử ngày 26/12/2026

Ảnh dùng component React Native trên máy giả lập với phản hồi API giả lập. Khi chuyển doanh nghiệp, tên nghề, gói, tiến độ và số khách cùng tải lại. Checklist dùng chung chỉ tính giấy tờ `VERIFIED` còn hiệu lực là đạt. Hồ sơ `UNDER_REVIEW`, `REJECTED` hoặc có trạng thái lạ không làm tăng số mục đạt.

| iOS 428 pt | iOS có dữ liệu mẫu | Android 393 dp |
| --- | --- | --- |
| ![Profile trên iOS](../design/assets/adr-0087/ios.png) | ![Profile có ABN và Contact](../design/assets/adr-0087/ios-dev.png) | ![Profile trên Android](../design/assets/adr-0087/android.png) |

| Android tối 320 dp | Chữ 155% và tên dài | Tiêu điểm sau Escape |
| --- | --- | --- |
| ![Hai cột lối tắt](../design/assets/adr-0087/android-dark.png) | ![Gói cước xuống hàng khi tăng cỡ chữ](../design/assets/adr-0087/android-large.png) | ![TalkBack trở về hàng doanh nghiệp](../design/assets/adr-0087/android-focus.png) |

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Người dùng trong phiên làm việc này
- **Date approved:** 2026-12-26
- **Notes / Attached conditions:** “duyệt nha” cho thiết kế Profile ở trên. Phạm vi gồm ProfileMain và Account.
