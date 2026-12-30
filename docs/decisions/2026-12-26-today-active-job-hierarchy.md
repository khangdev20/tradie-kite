# ADR-0086 — Ưu tiên tên việc và giờ kết thúc trên thẻ đang làm của Today

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Chỉ đổi thẻ `IN_PROGRESS` trên Today. Đưa tên việc lên cỡ chữ lớn nhất. Giữ một nhãn trạng thái, địa chỉ và khách hàng trên hai dòng riêng.
- [x] Chọn A với nền Forest, giờ kết thúc dự kiến và nút Open job vàng công trình.
- [x] Bỏ hình mái, nhãn ACTIVE JOB, thời lượng lặp và thời gian đi đường khi đã làm tại chỗ. Giữ Open job, gọi, nhắn tin và chỉ đường.

## Serious impacts

- [x] Thợ có thể nhầm giờ dự kiến với hạn chót. Dùng nhãn Est. end. Không suy ra giờ từ thời điểm hiện tại.
- [x] Thợ có thể nhấn nhầm liên hệ khi dùng một tay. Giữ vùng chạm riêng, tên hành động kèm người nhận và hành vi khi thiếu số điện thoại hoặc địa chỉ.

## Metadata

- **Date created:** 2026-12-26
- **Scope of impact:** `tradie-mate-app/src/screens/dashboard/DashboardScreen.tsx`, thẻ đang làm và kiểm thử liên quan.
- **Related spec:** [Today, đợt 1](../specs/2026-12-25-mobile-construction-style.md), [ADR-0067](complete/2026-12-21-today-dashboard-comprehensive-upgrade.md), [ADR-0085](2026-12-25-mobile-construction-style-rollout.md), [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md).

## 1. Context & Problem to Solve

Khi công việc đã bắt đầu, giờ hẹn cũ chiếm nhiều diện tích nhất. Hình mái và ba vòng tròn viền trắng thu hút mắt trước tên việc. Thời lượng xuất hiện hai lần. Dữ liệu mẫu về quãng đường còn tạo ấn tượng thợ đang di chuyển.

## 2. Proposed Options & Trade-offs

Hai bản phác thảo tĩnh ở chiều rộng 390 pt, dùng cùng thông tin minh họa.

| A · Forest | B · Nền sáng |
| --- | --- |
| ![Tên việc nổi bật, giờ kết thúc dự kiến ở góc phải](../design/assets/adr-0086/active-forest.png) | ![Tên việc trên nền trắng, cả khung giờ hiển thị ở đầu thẻ](../design/assets/adr-0086/active-light.png) |

**A — Đề xuất.** Giữ điểm nhấn nền đậm theo ADR-0085. Nút Open job dùng vàng công trình và chữ tối. Thẻ chỉ hiện giờ kết thúc dự kiến khi có giờ hẹn và thời lượng hợp lệ. Giờ bắt đầu vẫn có trong chi tiết. Khi thiếu thời lượng, hiện giờ hẹn với nhãn Scheduled nếu có.

**B — Phương án khác.** Nền surface cùng nút xanh, ba nét vàng nhỏ cạnh trạng thái. Thợ thấy cả khoảng giờ dự kiến nhưng khó nhận ra thẻ đang làm giữa các thẻ trắng. Đây là ngoại lệ cho nền đậm của ADR-0085.

Giữ điều kiện chọn việc, múi giờ, tuyến điều hướng và quyền hiện hành. Dùng thông tin giờ từ lịch hiện tại, xử lý việc qua nửa đêm, bỏ dòng giờ khi thiếu dữ liệu. Không sửa Upcoming, On the way, Arrived, danh sách Jobs, bộ UI, API hoặc cơ sở dữ liệu.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ phần nội dung là nút mở việc. Đọc tên, trạng thái, giờ dự kiến, địa chỉ và khách một lần. Nút phụ là các phần tử cùng cấp có vai trò button, nhãn hành động và trạng thái disabled khi phù hợp. Ẩn họa tiết khỏi cây trợ năng.

### 3.2. Keyboard & Navigation

Thứ tự tiêu điểm đi từ nội dung đến Open job, gọi, nhắn tin, chỉ đường. Hiện tiêu điểm rõ, kích hoạt bằng bàn phím và trở về đúng thẻ sau khi quay lại. Không thêm modal hoặc phím tắt.

### 3.3. Visual, Cognitive & Motor

Dùng màu theo theme, tối thiểu 4.5:1 cho chữ thường và 3:1 cho chữ lớn, biểu tượng, tiêu điểm. Mục tiêu chạm 48 × 48 pt/dp, tách nhau 8 pt/dp. Cho xuống dòng khi chữ lớn, giữ đủ địa chỉ, không thu nhỏ nút. Trạng thái có chữ. Không thêm chuyển động, tôn trọng Reduce Motion.

## 4. Verification Plan

- [x] Chạy DashboardScreen với dữ liệu mẫu trên giả lập iOS 390 pt và Android 320 dp, kể cả chữ lớn. Trên Android, kiểm tra TalkBack và phím Tab đi từ nội dung đến Open job, gọi, nhắn tin và chỉ đường. Các nút cao tối thiểu 48 dp, cách nhau 8 dp. Khi hàng hẹp, bỏ mũi tên trang trí để giữ nhãn Open job trên một dòng. Khi chữ lớn, các nút phụ xuống hàng.
- [x] Thử tên dài, địa chỉ dài, thiếu giờ hoặc thông tin liên hệ, qua ngày. Kiểm tra hành động bằng Jest với dữ liệu giả lập.
- [x] Type-check đạt. Lint không lỗi, còn 18 cảnh báo cũ. Jest đạt 471 kiểm thử trong 53 bộ. Tương phản đạt trên sáu preset sáng và tối. Chữ trên nút vàng đạt 6,66:1.
- [ ] Chưa kiểm tra VoiceOver trên iPhone thật.

| iOS 390 pt | Android 320 dp |
| --- | --- |
| ![Thẻ đang làm ở chế độ sáng](../design/assets/adr-0086/ios.png) | ![Thẻ đang làm ở chế độ tối](../design/assets/adr-0086/android.png) |

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Người dùng trong cuộc trò chuyện.
- **Date approved:** 2026-12-26
- **Notes / Attached conditions:** Người dùng yêu cầu “quay lại làm cái này nhé” và gửi lại riêng ảnh phương án A — Forest & Construction Yellow.
