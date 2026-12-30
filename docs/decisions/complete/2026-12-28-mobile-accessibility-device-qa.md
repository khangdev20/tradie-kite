# ADR-0117 — Trợ năng và kiểm tra thiết bị, đợt 6

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Kiểm tra hành vi và cây trợ năng của các tab chính, thao tác việc, danh sách, bộ lọc, thiết lập và biểu mẫu xác thực. Đo cả chữ mặc định và chữ lớn.
- [x] Sửa các vấn đề xác nhận được về vùng nhấn, tên, thứ tự đọc, vai trò, trạng thái và thao tác bằng trình đọc màn hình trong phạm vi đã duyệt. Giữ giao diện, quyền, điều hướng và hợp đồng API.
- [x] Ghi riêng kết quả máy thật, Simulator, Emulator, kiểm thử tự động và các bước chưa kiểm chứng.

## Serious impacts

- [x] Người dùng có thể vô tình đổi trạng thái việc nếu thao tác trợ năng gửi hai lần. Giữ khóa chống lặp và điều kiện vô hiệu hóa. Dùng dữ liệu thử cho các thao tác ghi.
- [x] Tránh đưa dữ liệu thật và thông tin thiết bị vào bằng chứng. Thử cài đặt trợ năng trên thiết bị thử riêng, chỉ thao tác trên iPhone cá nhân khi sẵn sàng và khôi phục cài đặt tạm.

## Metadata
- **Date created** 2026-12-28
- **Scope of impact** tradie-mate-app và các thành phần liên quan trong packages/ui-native
- **Related spec** [Audit](../../design/2026-12-28-react-native-audit/README.md), [Mobile](../../specs/2026-12-25-mobile-construction-style.md), [UI Native](../../specs/2026-12-02-ui-native-package.md), [ADR-0015](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [Dock](../2026-12-26-ios-dock-scrubbing.md), [Header](../2026-12-27-mobile-header-navigation-consistency.md), [ADR-0114](2026-12-28-mobile-interaction-polish.md), [ADR-0115](2026-12-28-mobile-settings-localisation.md), [ADR-0116](2026-12-28-mobile-list-performance.md).

## 1. Context & Problem to Solve
Các đợt trước đã kiểm tra ảnh, trạng thái và thao tác cuộn. Cần đo vùng nhấn, kiểm chứng điều hướng khi dùng trình đọc màn hình và xác nhận lựa chọn giảm chuyển động. Các nút hiện mật khẩu dùng kích thước khác nhau giữa các màn.

## 2. Proposed Options & Trade-offs
### Option A
Dùng API trợ năng sẵn có và sửa tại thành phần gây lỗi. Đối chiếu cây trợ năng, ảnh, thao tác thật hoặc mô phỏng và kiểm thử hồi quy. Tách dữ liệu mẫu khỏi bản đang sử dụng. Chỉ đưa ra kết luận cho tổ hợp đã kiểm tra.
### Option B
Đổi toàn bộ kích thước hoặc thay thư viện cử chỉ sẽ ảnh hưởng nhiều màn và cần thử lại bố cục, nằm ngoài phạm vi này.

## 3. Pre-Decision Human Accessibility & UX Audit
### 3.1. Semantics & Screen Reader
- [x] Tên và vai trò đúng với hành động, trạng thái đã chọn và vô hiệu hóa khớp dữ liệu, không lặp nhãn con hay đọc biểu tượng trang trí. Không đọc mật khẩu trong nhãn.
### 3.2. Keyboard & Navigation
- [x] Kiểm tra thứ tự, thao tác kích hoạt, Back, thoát lớp phủ và giữ tiêu điểm hợp lý. Bảo toàn cử chỉ thường và đường kích hoạt trợ năng.
### 3.3. Visual, Cognitive & Motor
- [x] Vùng nhấn ít nhất 44 pt trên iOS và 48 dp trên Android. Kiểm tra khi tăng chữ, WCAG AA, trạng thái qua chữ và Reduce Motion.

## 4. Verification Plan
- [x] Kiểm tra trên iOS và Android, ghi cấu hình, số đo và giới hạn VoiceOver, TalkBack, máy thật.
- [x] Chạy type-check, lint, Jest mobile, kiểm tra ui-native và tương phản.
- [x] Lưu bằng chứng có thể mở ở độ phân giải gốc.

### Kết quả ngày 28/12/2026

[Xem 18 ảnh gốc và đối chiếu trước, sau](../../design/assets/adr-0117/index.html). Ảnh lấy từ thiết bị thử với dữ liệu mẫu. Dịch vụ giả lập ghi số lần gọi đổi trạng thái công việc. Không gửi SMS, gọi điện, thu tiền hay lưu chữ ký thật.

| Kiểm tra | Quan sát |
| --- | --- |
| iPhone 13 Pro Max thật | Mở TradieKite đã cài, chạy tạm màn Schedule bằng gói JS kiểm thử. Ứng dụng nhận trạng thái VoiceOver tắt → bật → tắt. Khung tiêu điểm nằm ở nút Back. Đã khôi phục VoiceOver, ngắt máy chủ thử và mở lại bản đã cài. Không thay binary hay đưa ảnh máy cá nhân vào kho mã. |
| iPhone 14 Plus Simulator, iOS 27.2, 428 × 926 pt | Bật VoiceOver, dùng XCUITest chạm rồi chạm hai lần trên dock từ Today sang Jobs và Invoices, mở bộ lọc. Trước sửa, thanh bắt đầu di chuyển nhận tiêu điểm nhưng trạng thái giữ nguyên. Sau sửa, một lần kích hoạt chuyển Confirmed sang On the way với đúng một yêu cầu. Tắt VoiceOver, kiểm tra một lần chạm vẫn là Confirmed và kéo đủ ngưỡng chuyển thành On the way. |
| Pixel 6 Emulator, API 37, 412 × 915 dp | Bật TalkBack 17 và tắt hiệu ứng chuyển động. Xác nhận ứng dụng nhận cả hai cài đặt. Chuyển bốn tab, chọn Paid, Apply và trở về bộ lọc, đổi ngôn ngữ trong Settings, chạm hai lần để bắt đầu di chuyển. Kiểm tra đổi tháng 12 sang tháng 1 và quay lại. Vuốt lần lượt từ Clear đến vùng ký và Done. Tắt TalkBack, vẽ nét thử rồi xóa, kiểm tra Done bật rồi tắt. |
| Chữ lớn và giảm chuyển động | iOS Accessibility Medium với Reduce Motion được ứng dụng nhận, Android 135% và đối chứng 100%. Đã xem lịch, danh sách việc, chi tiết việc, hóa đơn, thiết lập ngôn ngữ, mật khẩu và vùng ký. Bản sửa nhãn ngày, tháng và trạng thái lịch tiếng Trung được kiểm tra lại trên hai máy ảo. |

### Khung trợ năng trước và sau

Đo theo khung native bằng XCUITest và UI Automator, không tính phần mở rộng `hitSlop`. Với bàn phím mở, phần dưới biểu mẫu có thể nằm ngoài vùng nhìn thấy. Nút Back to sign in đo lại được 98 × 48 dp khi đóng bàn phím.

| Thành phần | Trước | Sau |
| --- | ---: | ---: |
| Today · See all, iOS | 43,7 × 20 pt | 44 × 44 pt |
| Today · See all, Android | 42 × 20 dp | 48 × 48 dp |
| Android · Back, Show password | 44 × 44 dp | 48 × 48 dp |
| Android · Upcoming | 116 × 44 dp | 116 × 48 dp |
| Android · Terms | 43 × 48 dp | 48 × 48 dp |
| Android · Add customer | 44 × 48 dp | 48 × 48 dp |
| Android · Clear signature | 67 × 44 dp | 67 × 48 dp |
| Android · Hai mũi tên tháng | 40 × 40 dp, thiếu tên | 48 × 48 dp, nút tháng trước và sau |

### Chi tiết kỹ thuật và giới hạn

- VoiceOver có thể chuyển chạm hai lần thành một lần nhấn tại tâm phần tử. `SlideAction` chỉ gắn vùng nhấn đó khi VoiceOver hoạt động. Cả nhấn, sự kiện trợ năng và vuốt dùng chung khóa. Khi VoiceOver tắt, chạm thường không xác nhận. TalkBack tiếp tục dùng `activate`.
- Bảng lọc và bảng hành động loại nền tối khỏi thứ tự đọc. Nút đóng, phím Back và chạm nền vẫn dùng được. Nút ngắn ở Today có tên đầy đủ “See all jobs”. Vùng ký có nhãn và trạng thái trống hoặc đã có nét vẽ.
- Các màn được mở bằng dịch vụ và điều hướng thử. Bản sao dành cho Simulator dùng metadata SDK 26 để tương thích UIScene. Máy thật chỉ kiểm tra mở màn lịch, tiêu điểm và sự kiện cài đặt VoiceOver. Các cử chỉ nhiều bước chạy trên máy ảo. Chưa có Android vật lý và chưa nghe đối chiếu từng câu đọc. Đây là kết quả cho các luồng đã thử, chưa đánh giá toàn bộ WCAG.
- `tradie-mate-app` đạt type-check, lint có 0 lỗi và 18 cảnh báo, 552 kiểm thử trong 59 bộ đều đạt. `packages/ui-native` đạt type-check và 446 kiểm thử trong 45 bộ. Kiểm tra tương phản đạt 32 cặp trên mỗi bảng trong 12 bảng màu. Đã tạo thành công gói JavaScript production từ `index.js` cho iOS và Android.

## 5. Human Sign-off
- **Decision** APPROVED
- **Approver** Người dùng, ngày 28/12/2026
- **Notes** “duyệt cả 3 đợt, triển khai đợt 4 trước giúp tôi nhé” và “triển khai tiếp đợt 6 giúp tôi nhé”.
