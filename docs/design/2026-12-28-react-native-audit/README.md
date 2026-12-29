# TradieKite · Rà soát giao diện mobile ngày 28/12/2026

[Mở thư viện đối chiếu 242 ảnh](index.html) · [Quy chuẩn mobile](../../specs/2026-12-25-mobile-construction-style.md) · [Header](../../decisions/2026-12-27-mobile-header-navigation-consistency.md) · [Dock](../../decisions/2026-12-26-floating-tab-dock.md) · [Skill đã dùng](../../../.agents/skills/react-native-design/SKILL.md)

**Bộ ảnh mặc định dùng điện thoại màn hình lớn và cỡ chữ 100%.** Chọn ảnh trong thư viện để mở bản đủ độ phân giải. Mỗi hàng so sánh cùng một màn trên hai nền tảng. Trên cửa sổ hẹp, hai ảnh xếp dọc để giữ kích thước dễ đọc.

| Màn | iPhone 14 Plus · 428 × 926 pt | Android · 412 × 915 dp |
| --- | --- | --- |
| Today | [Ảnh sáng](images/plus-Today-Dashboard.jpg) | [Ảnh tối](images/pixel-Today-Dashboard.jpg) |
| Jobs | [Ảnh sáng](images/plus-Jobs-JobList.jpg) | [Ảnh tối](images/pixel-Jobs-JobList.jpg) |
| Invoices | [Ảnh sáng](images/plus-Invoices-InvoiceList.jpg) | [Ảnh tối](images/pixel-Invoices-InvoiceList.jpg) |
| Profile | [Ảnh sáng](images/plus-Profile-ProfileMain.jpg) | [Ảnh tối](images/pixel-Profile-ProfileMain.jpg) |
| Integrations | [Ảnh sáng](images/plus-Profile-Integrations.jpg) | [Ảnh tối](images/pixel-Profile-Integrations.jpg) |

**Kết quả trên màn lớn.** Lời chào và nút tạo việc hiện đủ ở Today. Tên Xero Accounting, trạng thái kết nối và nút Connect Xero đều đọc được ở Integrations. Hai lỗi dưới đây thuộc bộ kiểm tra màn hẹp và chữ lớn. Trong thư viện, chọn “Kiểm tra màn hẹp” để đối chiếu.

## Kiểm tra màn hẹp và chữ lớn

Trên Android 320 dp ở cỡ chữ 150%, người dùng gần như mất dấu nút tạo việc và khó đọc tên dịch vụ kế toán. Hai lỗi này lặp lại khi mở màn riêng. Nên giữ phân cấp tiêu đề hiện tại và kiểm tra bố cục theo chiều rộng còn lại sau khi chữ xuống dòng.

| Today · Android 320 dp, 100% | Today · cùng chiều rộng, 150% | Xero · Android 320 dp, 150% | Xero · iOS chữ lớn |
| --- | --- | --- | --- |
| ![Lời chào và nút thêm hiện đủ](images/narrow-Today-Dashboard.jpg) | ![Thẻ việc che lời chào và nút thêm](images/android-Today-Dashboard.jpg) | ![Xero thành cột dọc](images/android-Profile-Integrations.jpg) | ![Tên và mô tả bị bẻ giữa từ](images/large-Profile-Integrations.jpg) |

## Hai lỗi nên sửa trước

1. **Today.** Cụm ngày, Online và hai biểu tượng chiếm ba hàng. Thẻ việc kế tiếp bắt đầu khi lời chào chưa kết thúc. Ở [384 dp mặc định](images/regular-Today-Dashboard.jpg) và [iPhone chữ lớn](images/large-Today-Dashboard.jpg), nút cộng hiện đủ. Cần đo chiều cao các hàng trong [LargeTitle](../../../packages/ui-native/src/components/ds/LargeTitle.tsx#L44) và [Dashboard](../../../tradie-kite-app/src/screens/dashboard/DashboardScreen.tsx#L386) khi cụm thao tác tự xuống dòng. Giả thuyết là chiều cao đo được của hàng chứa nhóm nút thấp hơn nội dung hiển thị. Chưa có số đo layout để kết luận nguyên nhân. Kiểm tra lại với tên dài, offline, đồng bộ chờ, không có việc và khi cuộn về đầu. Nút cộng cần hiện đủ và bấm được.
2. **Integrations.** [Phần đầu thẻ](../../../tradie-kite-app/src/screens/integrations/IntegrationsScreen.tsx#L174) xếp biểu tượng 40, tên và trạng thái cùng hàng. [Khối tên co lại](../../../tradie-kite-app/src/screens/integrations/IntegrationsScreen.tsx#L252) đến mức từng ký tự xếp đứng. [320 dp mặc định](images/narrow-Profile-Integrations.jpg) đã bẻ giữa từ, [384 dp](images/regular-Profile-Integrations.jpg) còn đủ chỗ. Đưa Connected hoặc Not connected xuống dưới khi thiếu chiều rộng. Kiểm tra cả tổ chức tên dài, ngày đồng bộ, nút kết nối và ngắt kết nối.

## Sáu điểm tiếp theo

| Màn và bằng chứng | Tác động | Hướng kiểm tra sau chỉnh sửa |
| --- | --- | --- |
| [Add expense khi cuộn](images/date.jpg) · [iOS chữ lớn](images/large-Profile-AddExpense.jpg) | Date chỉ còn D… khi ngày chiếm hết chỗ. [DateTimeField](../../../tradie-kite-app/src/components/shared/DateTimeField.tsx#L39) dùng [ListRow giới hạn tiêu đề hai dòng](../../../packages/ui-native/src/components/ds/ListRow.tsx#L63). | Khi thiếu chỗ, xếp nhãn trên ngày. Thử cả When ở các nơi dùng chung trước khi sửa ListRow toàn app. |
| [Team](images/android-Profile-Team.jpg) | Số điện thoại bị tách giữa dãy số. [Vai trò, tên, nghề và số](../../../tradie-kite-app/src/screens/team/TeamScreen.tsx#L189) cùng tranh chỗ. | Để số nguyên dòng, chuyển vai trò xuống khi cần. Thử cả tên dài và số quốc tế. |
| [Settings trên Android](images/android-Profile-Settings.jpg) · [iOS](images/large-Profile-Settings.jpg) | Terms và Version dính nhau. [Ba nhãn cuối](../../../tradie-kite-app/src/screens/settings/SettingsScreen.tsx#L55) là chữ tĩnh. | Tách phiên bản thành hàng phụ. Xác định điểm đến cho Help, Privacy, Terms nếu muốn trình bày như liên kết. |
| [Activate Profile 320 dp mặc định](images/narrow-Auth-ABN.jpg) · [chữ lớn](images/android-Auth-ABN.jpg) | [Hai cột họ tên](../../../tradie-kite-app/src/screens/auth/ABNScreen.tsx#L289) quá hẹp, ví dụ họ bị cắt. | Xếp dọc khi cần. Thử nhập họ dài với bàn phím mở. Chưa thấy bằng chứng mất dữ liệu. |
| [Your website](images/android-Profile-Website.jpg) | [Profile mở được màn này](../../../tradie-kite-app/src/screens/profile/AccountScreen.tsx#L464). Giá sát nhãn. [Set up my website](../../../tradie-kite-app/src/screens/profile/WebsiteScreen.tsx#L49) chỉ hiện thông báo sắp ra mắt sau khi bấm. | Hiển thị trạng thái ngay trước giá và dùng nhãn đúng chức năng xem trước. |
| [Snap a docket](images/android-Invoices-SnapDocket.jpg) | Dòng giải thích chạm nét góc dưới. [ScanFrame](../../../packages/ui-native/src/components/ds/Decor.tsx#L132) cao cố định 168. Đây là bản mẫu. | Dành lề cho bốn góc, tăng chiều cao theo chữ. Xử lý khi chuẩn bị mở luồng này. |

## Kiểm tra dùng chung theo react-native-design

- **Điều hướng và vùng an toàn.** Ảnh các tab gốc và màn con thể hiện phân cấp nhất quán hơn sau ADR-0111. Các nút dài đã tách hàng như [Notifications](images/android-Today-Notifications.jpg). Dock nổi có thể phủ phần nội dung đang cuộn theo thiết kế. Cần kéo tới cuối danh sách để xác nhận thao tác cuối không bị che. [Bộ lọc ngang](../../../tradie-kite-app/src/components/shared/ActivityFilters.tsx) của Invoices có thể chỉ hiện một phần Due date. Cần thử thao tác vuốt trước khi coi đó là cắt chữ.
- **Đa ngôn ngữ.** Khởi tạo i18next bằng zh-Hans trong bộ thử. [Login](images/zh-Auth-Login.jpg) đổi sang tiếng Trung, còn [Jobs](images/zh-Jobs-JobList.jpg), [Invoices](images/zh-Invoices-InvoiceList.jpg), [Profile](images/zh-Profile-ProfileMain.jpg) và [nhãn dock](../../../tradie-kite-app/src/app/navigation/AppTabBar.tsx#L9) vẫn có tiếng Anh. Kiểm tra phạm vi bản dịch và hồ sơ lưu ngôn ngữ riêng. Đây là vấn đề xuyên màn, ngoài tám mục bố cục và nội dung ở trên.
- **Đọc và chạm.** Kiểm tra tương phản của ui-native đạt 32 cặp màu ở mỗi bảng trong 12 bảng. Kết quả chỉ áp dụng cho các cặp đã kiểm tra. [Register](../../../tradie-kite-app/src/screens/auth/RegisterScreen.tsx#L274) và [Reset password](../../../tradie-kite-app/src/screens/auth/ResetPasswordScreen.tsx#L192) lấy kích thước tối thiểu của nút hiện mật khẩu từ [token 44](../../../packages/ui-native/src/theme/tokens.ts#L64). Đo vùng bấm thực tế với TalkBack, kiểm tra 48 dp Android và 44 pt iOS. Chưa khẳng định kích thước thực từ mã.
- **Danh sách và hiệu năng.** Jobs, Invoices, Customers và Reviews có FlatList. [Expenses](../../../tradie-kite-app/src/screens/expenses/ExpensesScreen.tsx#L155) nối thêm 25 dòng mỗi lần và [dựng các hàng trong vùng cuộn](../../../tradie-kite-app/src/screens/expenses/ExpensesScreen.tsx#L298). [Notifications](../../../tradie-kite-app/src/screens/notifications/NotificationsScreen.tsx#L481) dựng nhóm ngày cùng các hàng bên trong. Đo thời gian dựng và cuộn với nhiều trang trước khi đổi cách dựng. Chưa đo được hiện tượng giật.
- **Cử chỉ.** [SlideAction](../../../packages/ui-native/src/components/ds/SlideAction.tsx#L50) xử lý từng lần di chuyển qua PanResponder trên JS, kết thúc bằng native driver. [Dock iOS](../../../tradie-kite-app/ios/TradieMate/GlassDock.swift#L41) có xử lý Reduce Motion. Cần kiểm tra trên thiết bị thật khi JS bận, nhấc ngón giữa chừng, bật giảm chuyển động và dùng VoiceOver. Chưa có cơ sở để yêu cầu đổi toàn bộ sang Reanimated.
- **Bản mẫu.** [Invite customers](../../../tradie-kite-app/src/screens/profile/InviteScreen.tsx#L21) chọn sẵn hai liên hệ và ghi Send to 2 customers nhưng chỉ xem trước. Chỉ tìm thấy lối mở trực tiếp từ [Design catalog](../../../tradie-kite-app/src/screens/dev/DesignCatalogScreen.tsx#L146). Tách màn này khỏi hành động Invite trong danh sách khách hàng. Knock-off, Deadlines và Quotes có ghi chú trạng thái mẫu hoặc sắp ra mắt.

## Độ phủ và giới hạn

Đối chiếu danh sách đăng ký của Today, Jobs, Invoices, Profile và Auth với tất cả file Screen.tsx trong thư mục màn hình. **54 đường mở, 50 component màn hình.** Trong đó có hai màn dev. Bốn trường hợp dùng lại là tạo hóa đơn, ký tên, thu tiền và tài khoản. Đăng ký trong navigator không đảm bảo có lối vào từ bản phát hành.

| Bộ ảnh | Số ảnh | Cấu hình |
| --- | ---: | --- |
| Mặc định · màn lớn | 108 | 54 đường mở trên iPhone 14 Plus Simulator (1.284 × 2.778 px, sáng) và Pixel 6 Emulator tùy chỉnh (1.236 × 2.745 px, tối), cỡ chữ 100%. |
| Kiểm tra màn hẹp | 108 | 54 đường mở trên iPhone 14 Simulator iOS 27.2, 390 pt, sáng, chữ mặc định và Pixel 6 Emulator API 37, 320 dp, tối, font_scale 1.5. Design catalog có bộ chọn theme riêng. |
| Đối chứng | 21 | Today, Integrations, Add expense, Settings, Team, Reviews, ABN trên Android 320 và 384 dp ở cỡ 100% và iOS Accessibility Medium. |
| Bổ sung | 5 | Add expense sau cuộn và bốn màn khởi tạo với zh-Hans. |

Dùng Metro đóng gói mã hiện tại, dữ liệu mẫu và điều hướng giả lập để mở từng màn riêng. Bản sao chạy trên Simulator sử dụng metadata SDK 26 cho tương thích UIScene. Các tệp build của dự án giữ nguyên. Bộ mặc định giữ nguyên số pixel của từng ảnh chụp. Bộ kiểm tra trước đó dùng ảnh thu nhỏ. Không suy ra lỗi nền tảng chỉ từ việc so sánh hai ảnh khác kích thước, theme hoặc cỡ chữ.

Chỉ đánh giá các trạng thái đã chụp và mã liên quan. Chưa kiểm thử toàn bộ modal, luồng xác thực thật, camera, bản đồ có vị trí, thanh toán, mạng yếu, trình đọc màn hình, hiệu năng và thiết bị vật lý. Mục “Theo dõi” trong thư viện chỉ có nghĩa là chưa xếp ưu tiên sửa trong lượt này.
