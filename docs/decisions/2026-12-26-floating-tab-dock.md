# ADR-0090 — Dock nổi trên iOS và Android, Liquid Glass bằng Swift trên iOS 26+

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Đặt dock nổi dạng viên thuốc trên cả hai nền tảng. Giữ bốn tab Today, Jobs, Invoices và Profile, biểu tượng kèm nhãn một dòng. Tab đang chọn có nền riêng, biểu tượng đậm và chữ đậm.
- [x] Dùng Swift và UIKit cho dock iOS. Dùng Liquid Glass của hệ thống từ iOS 26, vật liệu mờ hệ thống trên iOS cũ và nền đặc khi giảm độ trong suốt. Giữ mức hỗ trợ tối thiểu iOS 16.
- [x] Android dùng thanh React Native hiện có với nền đặc theo theme, bo tròn và bóng nhẹ. Cho phép riêng dock nổi thay đường kẻ ngang trên cùng bằng viền vật liệu hoặc bóng theo nền tảng.
- [x] React Navigation tiếp tục quản lý tab. Chỉ hiển thị dock trên bốn màn gốc. Dành đủ khoảng cuộn cuối để đưa thao tác cuối cùng lên trên dock.

## Serious impacts

- [x] Dock có thể che nút thu tiền, gọi khách hoặc đăng xuất. Tính khoảng trống cuối theo kích thước thực và vùng an toàn. Không cho thao tác chạm xuyên qua thân dock. Kiểm tra từng màn khi cuộn hết.
- [x] Người dùng có thể thấy sai tab nếu trạng thái native thay đổi trước khi ứng dụng chấp nhận chuyển trang. Chỉ tô tab theo khóa do React Navigation cấp. Giữ sự kiện tabPress, quyền chặn điều hướng và thao tác chạm lại để về đầu.
- [x] Chữ hoặc biểu tượng có thể khó đọc trên hình và nội dung cuộn. Dùng vật liệu regular, kiểm tra độ tương phản ở cả hai theme, chuyển sang nền đặc nếu cần và giữ tên đầy đủ cho trình đọc màn hình.

## Metadata

- **Date created:** 2026-12-26
- **Scope of impact:** `tradie-mate-app/ios`, cấu hình Codegen, `src/app/navigation`, bốn màn gốc và `packages/ui-native/src/components/ds/BottomTabBar.tsx`. Không đổi API, dữ liệu hay tên route.
- **Related spec:** [Native UI](../specs/2026-12-02-ui-native-package.md) · [Thiết kế mobile](../specs/2026-12-25-mobile-construction-style.md) · [Quy tắc thiết kế](../design/design-rules.json)
- **Prior decisions:** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) · [ADR-0032](2026-12-01-mobile-tab-bar-design-parity.md) · [ADR-0049](2026-12-09-app-design-parity-fixes.md) · [ADR-0059](2026-12-21-mobile-header-and-ux-optimization.md) · [Kiểm tra chữ lớn TRAD-48](2026-12-26-unpaid-invoice-cards.md)

## 1. Context & Problem to Solve

Thanh hiện tại nằm sát hai mép và chia tách nội dung bằng đường kẻ. Người dùng muốn dock nổi giống ảnh mẫu trên cả hai nền tảng, với Liquid Glass riêng cho iOS. Ảnh thứ hai dùng năm biểu tượng, trong khi ứng dụng có bốn điểm đến. Đề xuất giữ bốn điểm đến và nhãn để thợ vẫn phân biệt Jobs với Invoices khi nhìn nhanh.

![Phác thảo dock nổi với Jobs đang chọn trên iOS và Android](../design/assets/adr-0090/floating-docks.png)

Đây là bản minh họa tĩnh. Độ khúc xạ, màu nền và ánh sáng trên thiết bị iOS do hệ thống kết xuất.

## 2. Proposed Options & Trade-offs

### Option A (Proposed) — Một bộ điều hướng, hai cách hiển thị

- **Hình dáng.** Lề ngang 20 pt/dp, giảm còn 12 trên màn hẹp. Cao tối thiểu 64, bo bằng nửa chiều cao. Mép dưới cách vùng thao tác hệ thống ít nhất 8. Bốn vùng chạm bằng nhau, biểu tượng 24, nhãn khởi điểm 12. Dùng màu Forest theo theme mặc định và token tương ứng khi đổi theme. Dock luôn hiện trên màn gốc, không thu nhỏ khi cuộn.
- **iOS.** Tạo một UIView bằng Swift với UIVisualEffectView và [UIGlassEffect](https://developer.apple.com/documentation/uikit/uiglasseffect) kiểu regular khi hệ điều hành hỗ trợ. Đặt nút trong contentView và dùng nền chọn nhẹ, tránh xếp chồng nhiều lớp kính. Với iOS trước 26, dùng UIBlurEffect.systemMaterial cùng hình dáng. Khi Reduce Transparency bật, dùng nền đặc. Kiểm tra điều kiện SDK khi biên dịch và phiên bản lúc chạy.
- **Kết nối.** Dùng [Fabric Native Component và Codegen của React Native 0.85](https://reactnative.dev/docs/0.85/fabric-native-components-introduction) cùng lớp Objective-C++ mỏng để gắn Swift vào cây React. Giới hạn đăng ký native cho iOS. Truyền khóa, nhãn, biểu tượng, số chưa đọc, theme và tab đang chọn. Mỗi lần nhấn chỉ gửi một sự kiện kèm khóa, kể cả chạm lại tab đang chọn. Android không tải module iOS. Giữ phương án hiển thị React Native nếu thành phần native chưa có trong bản cài.
- **Android.** Dùng BottomTabBar với biến thể nổi. Nền surface đặc, bóng elevation nhẹ, vùng chọn xanh dịu, không có hiệu ứng kính. Chừa chỗ cho cả hệ điều hướng bằng cử chỉ và ba phím. Phần ngoài viên thuốc trong suốt.
- **Vùng cuộn.** Giữ renderTabBar của AppNavigator và quy tắc TAB_ROOTS. Lớp phủ ngoài cho phép chạm qua các khoảng trống. Thống nhất chiều cao, khoảng cách và inset giữa dock và nội dung. Áp dụng cho Dashboard, JobList, InvoiceList và ProfileMain khi ở tab gốc. Tính khoảng đệm cuối một lần, cập nhật khi bố cục hoặc cỡ chữ thay đổi. Giữ HomeIndicatorSpace và ScreenFooter của màn con. Kiểm tra ô tìm kiếm và bàn phím. Không thêm cập nhật state theo từng lần cuộn.
- **Chi phí.** Phải build lại iOS và kiểm tra Codegen khi nâng React Native. Không thêm thư viện giao diện hoặc trình điều hướng mới. Sau khi duyệt, cập nhật quy tắc thiết kế về đường kẻ, bóng và kích thước riêng cho dock.

### Option B — Dùng thanh React Native nền đặc trên cả hai nền tảng

Tái sử dụng nhiều mã hơn và có ít khác biệt khi kiểm thử. Phương án này thiếu hiệu ứng kính hệ thống mà người dùng yêu cầu trên iOS.

### Option C — Chuyển toàn bộ app sang bộ điều hướng native

Cần kiểm tra lại lịch sử từng stack, deep link, điều hướng bị chặn và thao tác chạm lại. Phạm vi lớn hơn yêu cầu thay hình dáng thanh tab.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ một nhóm tab theo thứ tự Today → Jobs → Invoices → Profile. Trên iOS, cung cấp ngữ nghĩa thanh tab, tên, trạng thái được chọn và số chưa đọc qua UIKit. Android giữ tablist, tab và selected. Mỗi mục chỉ có một điểm đọc. Ẩn lớp kính, bóng và biểu tượng trang trí khỏi cây trợ năng.

### 3.2. Keyboard & Navigation

Kiểm tra thứ tự tiêu điểm, viền khi có tiêu điểm, kích hoạt qua bàn phím ngoài, VoiceOver và TalkBack. Giữ thao tác Back, mở liên kết sâu, trở về từ màn con và tabPress bị chặn. Modal và bảng chọn phải nằm trên dock, giới hạn tiêu điểm bên trong khi mở và trả lại khi đóng. Không thêm phím tắt.

### 3.3. Visual, Cognitive & Motor

Vùng chạm ít nhất 48 × 48 pt/dp. Giữ nhãn một dòng và tên đọc đầy đủ, kiểm tra 320 dp ở mức chữ 200% và Dynamic Type lớn nhất. Đảm bảo tương phản chữ thường 4,5:1, biểu tượng và dấu chọn 3:1. Kiểm tra trên nền sáng, tối, có chữ cuộn phía dưới và Increase Contrast. Tôn trọng Reduce Motion, không thêm chuyển động phóng to hay hiệu ứng theo tốc độ cuộn. Giữ trạng thái được chọn khi chuyển trang bị từ chối.

## 4. Verification Plan

- [x] Chạy type-check và Jest của ui-native, type-check, lint và Jest --runInBand của app. Build iOS và Android. Kiểm tra không đăng ký thành phần Swift trên Android.
- [ ] Chụp cả bốn tab trên iOS 26+, một phiên bản iOS cũ khi có runtime và Android. Kiểm tra giao diện sáng, tối, màn hẹp, chữ lớn, xoay máy và các tùy chọn trợ năng.
- [ ] Thử chọn, chạm lại, chặn tabPress, chuyển stack, mở màn con, Back, bàn phím và deep link. Đối chiếu tên, thứ tự, trạng thái, số chưa đọc và khả năng điều khiển bằng VoiceOver, TalkBack và bàn phím.
- [ ] Cuộn hết từng màn để thao tác được với mục cuối. Kiểm tra tìm kiếm, kéo làm mới và không tái tạo danh sách khi cuộn qua dock. Dùng dữ liệu mẫu.

### Kết quả ngày 26/12/2026

- Debug build thành công trên hai nền tảng. App đạt 491 bài Jest, ui-native đạt 436 bài. Type-check đạt cả hai, lint app còn 18 cảnh báo và 0 lỗi.
- Dùng dữ liệu mẫu với AppNavigator trên iOS 27.2 Simulator và Android Emulator. Đã chụp bốn tab. Xem Jobs trên [iOS](../design/assets/adr-0090/ios.png) và [Android](../design/assets/adr-0090/android.png). Maestro chuyển qua bốn tab iOS bằng nhãn và chạm lại Jobs. Jest kiểm tra sự kiện bị chặn và màn con.
- Android đã cuộn cuối bốn màn, mở tìm kiếm với bàn phím, thử giao diện tối ở 320 dp và chữ 200%. iOS đã thử giao diện tối, Dynamic Type lớn nhất và Increase Contrast. Nhãn dock vẫn một dòng. Ngoài dock, Jobs cắt số việc trên Android hẹp và cắt chữ ở thẻ công việc khi tăng Dynamic Type tối đa trên iOS.
- Chưa xác minh toàn bộ các mục còn mở, gồm iOS trước 26, thiết bị thật, xoay máy, đọc màn hình, bàn phím ngoài và deep link.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Người dùng
- **Date approved:** 2026-12-26
- **Notes / Attached conditions:** Người dùng xác nhận “approve” cho cả hai nền tảng.
