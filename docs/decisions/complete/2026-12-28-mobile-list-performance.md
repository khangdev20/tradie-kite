# ADR-0116 — Hiệu năng danh sách chi phí và thông báo, đợt 5

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Dùng FlatList của React Native cho Expenses và Notifications. Mỗi tiêu đề ngày và mỗi dòng có khóa riêng, kể cả khi cả danh sách thuộc cùng một ngày.
- [x] Giữ giao diện, quyền và hợp đồng API. Expenses tiếp tục tải 25 khoản theo con trỏ khi nhấn Load more. Notifications vẫn gọi GET /notifications như hiện tại.
- [x] Đo trước và sau với cùng dữ liệu mẫu trên điện thoại cỡ lớn. Đợt 6 kiểm tra trợ năng trên thiết bị riêng.

## Serious impacts
- [x] Người giữ sổ có thể thấy sai tổng khi phản hồi tải thêm cũ về sau khi làm mới. Bỏ phản hồi cũ, nhóm theo ngày chi trên các trang đã tải, chỉ hiển thị tổng tháng khi hết trang. Giữ xác nhận xóa theo tên, ngày và số tiền.
- [x] Hàng rời vùng hiển thị có thể mất trạng thái đang trả lời yêu cầu việc. Giữ trạng thái và khóa gửi theo công việc ở cấp hộp thư của hồ sơ hiện hành. Giữ cơ chế ẩn yêu cầu của tổ chức khác.

## Metadata
- **Date created** 2026-12-28
- **Scope of impact** tradie-mate-app
- **Related spec** [Audit](../../design/2026-12-28-react-native-audit/README.md), [Mobile](../../specs/2026-12-25-mobile-construction-style.md), [B8](../../specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md), [ADR-0015](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0103](../2026-12-27-notifications-by-day.md), [ADR-0105](2026-12-27-expenses-sync-customer-history.md), [ADR-0115](2026-12-28-mobile-settings-localisation.md).

## 1. Context & Problem to Solve
Hai màn dùng ScrollView và dựng toàn bộ hàng. Expenses còn sắp xếp và tính lại tổng khi chỉ thay đổi đường phân cách của thanh tiêu đề. API thông báo mặc định trả 30 tin, số dòng trong một ngày thay đổi. Cần giảm chi phí dựng khi vuốt, tải thêm và đọc tin.

## 2. Proposed Options & Trade-offs
### Option A
Đặt một FlatList trong Screen không cuộn. Giữ nội dung đầu và cuối danh sách, thanh tiêu đề và nút thêm cố định. Tính nhóm khi dữ liệu đổi, giữ tham chiếu ổn định cho các hàng không đổi. Chấp nhận chi phí dựng lại hàng khi cuộn xa rồi quay lại. Đo trường hợp nội dung dài và thay đổi cỡ chữ, tránh áp chiều cao cố định.
### Option B
Giữ ScrollView và chỉ ghi nhớ từng hàng giúp giảm cập nhật lặp nhưng vẫn tạo mọi view ngay lần đầu. Dựng cả ngày thành một hàng cũng không xử lý được ngày có nhiều tin. Không cần thêm thư viện.

## 3. Pre-Decision Human Accessibility & UX Audit
### 3.1. Semantics & Screen Reader
- [x] Giữ tiêu đề ngày, số chưa đọc, thứ tự đọc, ngày giờ, tên nút theo từng tin, trạng thái đọc và thông báo kết quả xóa hoặc lỗi.
### 3.2. Keyboard & Navigation
- [x] Giữ chỉ báo focus, quay lại, xác nhận native, nút tải thêm và đường mở chi tiết. Không thêm cử chỉ bắt buộc.
### 3.3. Visual, Cognitive & Motor
- [x] Giữ màu theo theme WCAG AA, kích thước chạm ít nhất 44 pt iOS và 48 dp Android, chữ co giãn, lề an toàn và Reduce Motion.

## 4. Verification Plan
- [x] Đo số hàng dựng và phản hồi với dữ liệu dài. Kiểm tra đầu, cuối, quay lại, chữ lớn và vùng nút cố định trên simulator, emulator.
- [x] Thử phân trang, lỗi, làm mới, xóa, quyền, đánh dấu đã đọc, phản hồi yêu cầu việc và chuyển hồ sơ bằng dữ liệu mô phỏng.
- [x] Chạy type-check, lint và Jest trên mobile.

## 5. Human Sign-off
- **Decision** APPROVED
- **Approver** Người dùng, ngày 28/12/2026
- **Notes** “duyệt cả 3 đợt, triển khai đợt 4 trước giúp tôi nhé” và “triển khai tiếp đợt 5 giúp tôi nhé”. Phạm vi triển khai lần này chỉ gồm đợt 5.

## 6. Kết quả ngày 28/12/2026

[Xem 22 ảnh gốc](../../design/assets/adr-0116/index.html) · [Tải 80 mẫu đo CSV](../../design/assets/adr-0116/timings.csv)

### Thời gian tới lần bố cục đầu tiên

Đơn vị ms, trung vị 5 lần mỗi trường hợp sau khi mở thử từng màn một lần. Mốc đầu là lúc dịch vụ mô phỏng trả dữ liệu đã tạo sẵn, mốc cuối là khi JavaScript nhận `onLayout` của dòng dữ liệu đầu tiên. Hai bản dùng cùng bộ đo với Metro `dev=false`, cùng cấu hình thiết bị và dữ liệu. 250 dòng cùng một ngày là dữ liệu thử tải cấp cho màn hình trong một lần để tách chi phí dựng khỏi thời gian tải mạng. Cấu hình phân trang thực giữ nguyên.

| Màn | Dòng | iOS trước | iOS sau | Android trước | Android sau |
| --- | ---: | ---: | ---: | ---: | ---: |
| Expenses | 25 | 59 | 27 | 79 | 74 |
| Notifications | 30 | 36 | 18 | 52 | 22 |
| Expenses | 250 | 282 | 26 | 661 | 84 |
| Notifications | 250 | 254 | 18 | 313 | 25 |

Bộ đo đếm số ID riêng biệt đã qua hàm dựng dòng, bỏ qua tiêu đề ngày. Trước thay đổi, cả 250 dòng đều đã dựng tại thời điểm nhận sự kiện đầu. Sau thay đổi, Expenses dựng 13 dòng và Notifications dựng 9 dòng. Sau 750 ms đứng yên, số dòng tương ứng là 39 và 26. Bộ đếm này không đo bộ nhớ hay FPS. Chênh lệch nhỏ ở Expenses 25 dòng trên Android nằm trong khoảng dao động giữa các lần chạy.

### Kiểm tra thao tác

- iPhone 14 Plus Simulator 428 × 926 pt sáng và Android Emulator 412 × 915 dp tối. Kiểm tra thêm Accessibility Medium và chữ 150%. Ảnh gốc 1284 × 2778 và 1236 × 2745 px. Dùng điều hướng và dịch vụ mẫu. Bản sao ứng dụng iOS trong bộ thử dùng thông tin SDK 26 để chạy trên Simulator.
- Expenses giữ nguyên vị trí khoản 25 khi nạp thêm hai khoản cùng ngày và khi tổng tháng xuất hiện. Chỉ giữ vị trí khi người dùng đã cuộn xuống để màn hình chữ lớn mở ngay đầu danh sách. Quay lên đầu thấy đủ 27 khoản, tổng $4,314.50 và GST $392.27. Trên Android, kéo làm mới trả về trang đầu và ẩn tổng.
- Notifications hiển thị đủ số chưa đọc theo ngày. Kiểm tra đánh dấu tất cả, cuộn đến tin thứ 30 và quay lại trên hai nền tảng. Android đã thử đọc một tin, nhận việc ở dòng cuối, cuộn đi rồi quay lại kiểm tra Accepted và thử riêng danh sách 250 tin.
- Type-check đạt, lint 0 lỗi và 18 cảnh báo có sẵn. 551 kiểm thử trong 59 bộ đạt, gồm 7 bài mới về danh sách dài, trạng thái cuộn, trang cũ, thử lại, xóa, đọc tin, khóa yêu cầu và chuyển hồ sơ. Đã đóng gói JavaScript production cho cả hai nền tảng từ index.js.
- Chưa đo máy thật, FPS khi cuộn, VoiceOver hay TalkBack. Không gửi quyết định nhận việc, xóa chi phí hay cập nhật thông báo trên dịch vụ thật. Đợt 6 chưa triển khai.
