# ADR-0145 · Áp dụng bố cục Option B cho toàn bộ TradieKite mobile, giữ nguyên bottom dock

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Dùng **Option B** cho toàn bộ giao diện do `tradie-kite-app` quản lý. Ưu tiên việc cần làm, thông tin để quyết định và tối đa một hành động chính tại mỗi thời điểm.
- [x] **Giữ nguyên phiên bản bottom dock hiện tại** trên iOS và Android, kể cả giao diện, cử chỉ, điều hướng và khoảng trống dành cho dock. Bỏ qua thanh tab phẳng trong các ảnh mẫu.
- [x] Lấy Today làm mẫu. Ghép số trên bản đồ với lịch, làm nổi ca đang xử lý, thu gọn các ca sau và đặt hai khoản tiền cạnh nhau khi đủ chỗ. Lịch vẫn dùng được độc lập.
- [x] Theo bổ sung ngày 30/12, dùng TradieKite Blue của bản mẫu B làm mặc định trong Appearance. Giữ sáu chủ đề cũ và lựa chọn đã lưu.
- [x] Chuyển từng nhóm màn hình theo bốn đợt. Giữ quyền, luồng nghiệp vụ và các bước bảo vệ dữ liệu, kể cả khi giao diện mẫu lược bỏ chúng.

## Serious impacts

- [x] Thợ có thể đi nhầm địa chỉ khi lịch đổi, mất mạng hoặc chuyển hồ sơ. Ghép việc bằng ID trong đúng hồ sơ, bỏ ghim thiếu tin cậy và luôn cho mở việc từ lịch.
- [x] Người dùng có thể gửi sai chứng từ, ghi thu hai lần hoặc mất bản nháp. Giữ người nhận, số tiền, trạng thái đồng bộ, khóa giao dịch và xác nhận trước khi ghi tiền mặt hay bỏ dữ liệu.
- [x] Người dùng chữ lớn, trình đọc màn hình hoặc đeo găng có thể bỏ sót thao tác khi thu gọn. Tăng chiều cao, xếp dọc, tách vùng chạm và kiểm tra hàng cuối phía trên dock.

## Metadata

- **Date created:** 2026-12-30
- **Scope of impact:** `tradie-kite-app` trên iOS và Android, thành phần dùng chung trong `packages/ui-native` khi cần. TRAD-133.
- **Related spec:** [Sản phẩm](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md) · [UI native](../specs/2026-12-02-ui-native-package.md) · [Đặc tả mobile hiện hành](../specs/2026-12-25-mobile-construction-style.md) · [Xác thực](../specs/2026-11-30-auth-flow.md) · [AI khi ra mắt](../specs/2026-12-28-ai-features-first-launch.md)
- **Design references:** [Today](../design/2026-12-30-tradiekite-option-b/screens/today.webp) · [Lịch và bản đồ](../design/2026-12-30-tradiekite-option-b/schedule.jpg) · [24 bản mẫu trong 8 nhóm](../design/2026-12-30-tradiekite-option-b/README.md) · [Trình xem](../design/2026-12-30-tradiekite-option-b/index.html)
- **Dock hiện tại cần giữ:** [iOS](../design/2026-12-30-mobile-ux-audit/after/06-ios.webp) · [Android](../design/2026-12-30-mobile-ux-audit/after/06-android.webp) · [ADR-0090](2026-12-26-floating-tab-dock.md) · [ADR-0093](2026-12-26-ios-dock-scrubbing.md)

## 1. Context & Problem to Solve

Giữa hai ca, người thợ cần biết mình đang làm gì, tiếp theo đi đâu và còn bao nhiêu tiền phải thu. Trong [mẫu B](../design/2026-12-30-tradiekite-concepts/today.jpg), họ có thể đối chiếu số điểm với tên việc, giờ hẹn và khu vực trong cùng một lần nhìn. Một ca được mở rộng, hai ca sau chỉ cần hai hàng. Đây là đặc điểm cần mang sang cả những màn không có bản đồ.

Bộ demo mô phỏng một ngày làm việc, gồm cả trước và sau khi thu tiền. **24 ảnh là ví dụ về bố cục và trạng thái.** Các nút, màu, số liệu, vị trí và thao tác trong đó chỉ có giá trị minh họa. Quy tắc nghiệp vụ, quyền và dữ liệu thực tế của app quyết định nội dung được phép hiển thị.

**Giới hạn phát hành.** Tuân thủ [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md). Giữ phạm vi Free/Solo, quyền theo hồ sơ, trạng thái xem trước, tính năng khóa và các điểm vào hiện có. Không mở Team hay tính năng đang đóng, thêm màn, gói, nhà cung cấp, quyền thiết bị, API hoặc thay đổi lưu trữ. Website, Business Panel, PDF gửi khách và giao diện do SDK bên ngoài sở hữu nằm ngoài phạm vi.

## 2. Proposed Options & Trade-offs

### Option B · Bố cục theo công việc (đề xuất)

#### Bảy nguyên tắc áp dụng cho mọi màn

| Nguyên tắc | Cách kiểm tra trên màn hình |
| --- | --- |
| 1. Mỗi chi tiết có ích | Mỗi khối trả lời một câu hỏi hoặc giúp thực hiện một việc. Bản đồ phục vụ lịch hẹn, biểu đồ phục vụ so sánh theo kỳ. Bỏ mái nhà, thước, bản vẽ kỹ thuật và hình nền chỉ để trang trí. |
| 2. Một bước chính | Chọn tối đa một nút có độ nhấn cao theo trạng thái. Hành động phụ ở gần đối tượng liên quan. Màn chỉ đọc hoặc đang chờ có thể không có nút chính. Chỉ dẫn, gọi và nhắn tin vẫn dễ tìm khi khả dụng. |
| 3. Phân cấp bằng chữ và khoảng trống | Đặt tên việc, khách hoặc tổng cần kiểm tra ở trục đọc chính. Giờ, số tiền căn cuối hàng, chữ số cùng độ rộng. Giữ font hệ thống, kiểu chữ native và lề đồng nhất từ tiêu đề tới chân màn. |
| 4. Nhóm bằng nội dung | Dùng danh sách liền mạch, khoảng cách và đường phân cách mảnh. Chỉ dùng nền riêng cho nhóm cần phân biệt. Tránh thẻ lồng, bóng lặp, nhãn hình viên thuốc cho mọi trạng thái và nút nổi cạnh tranh với dock. |
| 5. Mở dần chi tiết | Hiện ngay thông tin có thể thay đổi quyết định. Đưa ghi chú dài, lịch sử và tùy chọn ít dùng xuống dưới hoặc vào phần mở rộng có nhãn. Luôn hiện lỗi, hạn, phí, tổng phải trả, quyền bị giới hạn và tình trạng chưa lưu hoặc chưa đồng bộ. |
| 6. Chuyển động có mục đích | Giữ phản hồi nhấn, đổi trạng thái, chuyển màn và bảng trượt native. Hiện nội dung ngay khi có dữ liệu. Không chờ hiệu ứng khi cuộn, không tự chạy bản đồ hay trang trí chuyển động. |
| 7. Bố cục độc lập với màu | Dùng [token](../../packages/ui-native/src/theme/tokens.ts) và [bảng màu](../../packages/ui-native/src/theme/themes.ts) theo vai trò. Đổi chủ đề vẫn phân biệt được việc chính, trạng thái và thao tác qua vị trí, chữ và biểu tượng. |

**Quy tắc triển khai.** Dùng lại `Screen`, `NavHeader`, `AppText`, `ScreenFooter` và các hàng, trường, bảng trượt hiện có. Bắt đầu với lề 24, giảm còn 16 dưới 360, cách nội dung liên quan 8, cách nhóm 16–24 pt/dp. Cho phép hàng cao theo nội dung. Dùng `subtitle` cho tên việc chính, `body` cho nội dung và `label` cho thông tin phụ. Dùng chung cách trình bày khi có từ hai nơi cần cùng hành vi. Để từng màn tiếp tục sở hữu truy vấn, điều hướng và trạng thái nghiệp vụ. Không thay mặc định toàn thư viện để sửa một màn.

**Màu do người dùng chọn.** Giữ [Appearance](complete/2026-12-21-vscode-style-theme-presets-and-appearance-settings.md), sáu bộ `forest`, `hivis`, `tokyo-night`, `nord`, `dracula`, `solarized` và ba chế độ Light, Dark, System. Theo yêu cầu bổ sung, thêm `blue` (TradieKite Blue) làm mặc định. Dùng nền trắng, mực xanh đen, nút xanh và nền phụ xanh nhạt theo mẫu B trong chế độ sáng. Chế độ tối có bảng màu riêng. Dùng Blue cho cài mới, mã màu không còn hợp lệ và Reset to default. Không đặt lại lựa chọn hợp lệ đã lưu. Dock tiếp tục lấy màu qua cơ chế theme hiện hành. Kiểm tra đổi ngay trong phiên và sau khi mở lại.

#### Ngoại lệ cố định · bottom dock

Giữ nguyên [AppTabBar](../../tradie-kite-app/src/app/navigation/AppTabBar.tsx), `BottomTabBar`, dock native và cách tính `useDockLayout`. Giữ hình dạng nổi, kích thước, vị trí, vật liệu, bóng, biểu tượng, nhãn dịch, phản hồi, vùng an toàn và trạng thái chọn theo theme. Bốn tab **Today · Jobs · Invoices · Profile** giữ đúng thứ tự. Dock chỉ xuất hiện ở `Dashboard`, `JobList`, `InvoiceList` và `ProfileMain`.

Giữ nhấn lại tab, quyền chặn chuyển tab, thao tác nhấn giữ và vuốt chọn trên iOS, hành vi Android cùng các chế độ giảm chuyển động và độ trong suốt hiện có. Màn mới theo B phải tự chừa đủ khoảng cuộn cuối. Không đổi token dùng chung làm dock đổi theo, không thêm thanh tab thứ hai. Khi ảnh mẫu khác app, **phiên bản dock đang chạy là chuẩn nghiệm thu**.

#### Today · Người thợ đọc được gì trước khi cuộn?

Với [ca mẫu ở Paddington](../design/2026-12-30-tradiekite-option-b/screens/today.webp) trên màn 390 × 844 ở cỡ chữ mặc định, phải thấy tên việc đang làm, trạng thái, thời gian, khu vực, nút **Open job** và nhận ra ca tiếp theo ở New Farm lúc 11 giờ. Khi thiếu chiều cao, thu bản đồ trước. Chữ lớn được cuộn. Không ghim thêm bảng kéo lên trên dock.

| Từ trên xuống | Hành vi cần giữ hoặc thay đổi |
| --- | --- |
| Ngày và trạng thái | Giữ lời chào, lịch, thông báo và dấu chưa đọc theo [ADR-0110](complete/2026-12-27-today-header-actions.md). Tách thông báo ngoại tuyến khỏi nút tạo việc. |
| Bản đồ gọn | Khi có nhiều điểm hợp lệ, đặt bản đồ phía trên phần nội dung liền mạch, các số khớp với hàng lịch. Giữ thông tin bản quyền bản đồ. Không để bản đồ giữ thao tác cuộn dọc. |
| Ca chính | Giữ quy tắc chọn việc hiện hành. Ưu tiên việc đang làm, sau đó đến lịch hẹn phù hợp. Cho tên việc nổi bật nhất, kèm khách, địa điểm, trạng thái và giờ. Chỉ ghi giờ kết thúc dự kiến khi đủ giờ hẹn và thời lượng hợp lệ. Nếu thiếu thời lượng, dùng giờ hẹn. Ghi ngày nếu khác hôm nay. |
| Nút theo trạng thái | Tại chỗ dùng **Open job**. Trước khi tới, giữ **Navigate** khi có địa chỉ. Tách gọi, nhắn và chỉ đường thành các nút phụ hợp lệ, không lặp cùng một thao tác. Giữ lối mở chi tiết cả khi thiếu số điện thoại hoặc địa chỉ. |
| Lịch tiếp theo | Mỗi hàng có số khi xác định được, tên việc, khu vực, khách và giờ căn phải. Cả hàng mở đúng chi tiết. Loại việc chính khỏi danh sách này, giữ tiến độ, **Jobs today** và **See all**. Khi lịch dài, dùng phần xem trước để tiền vẫn dễ tìm. |
| Tiền | Hai vùng chạm riêng có nhãn và dấu mở chi tiết. **Outstanding** mở Invoices chưa thu, gồm `SENT` và `OVERDUE` mọi ngày của hồ sơ. **Collected today** mở Earnings, chỉ tính số đã thu trong ngày. Xếp hai hàng nếu thiếu chỗ. Giữ AUD và độ chính xác. Thiếu dữ liệu hiện “—” kèm nhãn đọc, không suy thành 0. |

**Khi không có ca chính.** Với lịch trống đã xác nhận, ưu tiên tạo việc. Khi đã xong hết, hiện tiến độ hoàn tất và số tiền. Nếu tổng quan bị lỗi nhưng lịch còn dùng được, giữ nguyên các hàng và chỉ thử lại phần lỗi. Không báo “đã xong” hay “chưa có việc” khi dữ liệu chưa về.

**Đánh số một lần theo ngày và hồ sơ.** Từ lịch đã hợp nhất dữ liệu lưu cục bộ và thay đổi chờ đồng bộ, lấy các ca có giờ trong ngày, loại ca hủy, sắp theo giờ rồi theo ID ổn định khi trùng giờ. Lập bảng số theo `jobId` trước khi lọc hiển thị hoặc đưa ca chính lên đầu. Giữ chỗ cho ca đã xong trong thứ tự ngày, ẩn ca đã xong hoặc đã xuất hóa đơn khỏi lịch còn lại. Áp cùng số cho các hàng cùng ngày trong Today, Jobs và Calendar. Việc đang làm có thể là số 2. Không gán số cho việc ngoài ngày hoặc chưa có lịch. Tính lại khi đổi lịch, ngày hay hồ sơ. Giữ cách xác định ngày của từng luồng, đối chiếu theo ngày thực tế trước khi ghép.

**Ranh giới bản đồ.** `TradieMapView` hiện phục vụ một chặng. B cần lớp ghim nhiều điểm, dùng bản đồ hiện có và tọa độ khả dụng từ `/jobs`. Chỉ dùng cặp tọa độ hợp lệ, khác (0,0), còn khớp địa chỉ. Kiểm tra dữ liệu sau khi chuyển sang mô hình local. Không đòi thêm trường lưu trữ. Nếu nhiều việc cùng điểm, nhóm các số và để từng hàng mở đúng việc. Thiếu tọa độ của một ca vẫn giữ số và hàng đó. Khi còn dưới hai địa điểm tin cậy, mất mạng, thiếu cấu hình hoặc tải bản đồ lỗi, bỏ phần bản đồ, giữ lịch và thao tác. Không chờ bản đồ mới cho mở việc.

> **Cập nhật 30/12/2026.** [ADR-0146 A](2026-12-30-mobile-today-stop-routes.md) thay giới hạn về đường nối trong đoạn dưới. Today được vẽ tuyến ô tô theo thứ tự các ca còn lại. Các giới hạn khác vẫn áp dụng.

Hình đường nối trong demo là minh họa. Không tạo đường đi, ETA, tối ưu tuyến, xin GPS, theo dõi thợ hay gọi tra cứu từng địa chỉ. Chỉ mở chỉ đường qua thao tác sẵn có. Kiểm tra chi phí tải bản đồ trên màn mở thường xuyên. Nếu lớp ghim cần thêm dịch vụ hoặc thay hợp đồng dữ liệu, giữ bố cục lịch và ghi rõ phần bản đồ chưa đạt để xem xét riêng.

#### Phạm vi và thứ tự triển khai sau khi duyệt

Kiểm kê ngày 30/12 theo năm navigator. **53 lượt đăng ký ngoài chế độ phát triển, 49 component màn hình**. So với bản kiểm kê ngày 25/12, bổ sung `SettingsInfo`. Tính cả ba màn hóa đơn từng dùng làm mẫu. Một route có thể có nhiều trạng thái. Ảnh demo không xác định số màn cần triển khai.

| Đợt | Stack và route | Tiêu chí riêng để nghiệm thu |
| --- | --- | --- |
| 1 · Ngày làm việc | [Today](../../tradie-kite-app/src/screens/dashboard/TodayNavigator.tsx) · `Dashboard`, `Calendar`, `Notifications` | Đối chiếu lịch, ghim, ca chính và tiền như trên. Giữ lịch tháng, ngày được chọn, giờ, chưa đọc và thử lại từng phần. |
| 1 · Danh sách việc | [Jobs](../../tradie-kite-app/src/screens/jobs/JobsNavigator.tsx) · `JobList` | Dùng cùng hàng lịch. Giữ bộ lọc, tìm kiếm, phân biệt yêu cầu chờ phản hồi với nháp. Đặt yêu cầu sau lịch hôm nay và trước lịch tương lai. |
| 2 · Thực hiện việc | Jobs · `JobDetail`, `NewJob`, `QuickJob`, `Knockoff`, `Deadlines` | Chi tiết đưa trạng thái, nơi đến, khách, lưu ý quan trọng và giá đã báo lên trước. Giữ bước bắt đầu, hoàn tất, điều kiện tạo hóa đơn, hẹn giờ và cảnh báo hạn. Không đổi cử chỉ hoàn tất thành một lần chạm như demo. |
| 2 · Khách hàng | [Profile](../../tradie-kite-app/src/screens/profile/ProfileNavigator.tsx) · `Customers`, `CustomerDetail`, `Invite` | Tìm khách theo hàng, liên hệ độc lập. Đối chiếu công nợ với lịch sử việc và giữ đúng khách khi tạo việc. |
| 2 · Báo giá | [Invoices](../../tradie-kite-app/src/screens/invoices/InvoicesNavigator.tsx) · `Quote` | Kiểm tra cả danh sách, tạo và chi tiết. Giữ phiên bản, hạng mục, GST, quyết định của khách và điều kiện chuyển báo giá đã nhận sang hóa đơn. |
| 3 · Lập và thu | Jobs · `Invoice`, `Signature`, `Payment`. Invoices · `InvoiceList`, `InvoiceDetail`, `InvoiceBuilder`, `Signature`, `Payment`, `SnapDocket` | Danh sách căn tiền phải. Chi tiết như biên nhận. Luôn thấy số tiền, khách, mã và trạng thái trước khi gửi hoặc thu. Thử nhập tay, AI khi có quyền, kiểm tra kết quả quét, ký, thu, chờ, lỗi và quay về từ cả hai stack. |
| 3 · Sổ sách | Profile · `Earnings`, `Expenses`, `AddExpense`, `TaxReport`, `PayoutSetup` | Tổng và kỳ đứng trước chi tiết. Giữ chọn cột, xem ngày, GST, nguồn số liệu, chứng từ, trạng thái chi trả và lối xử lý lỗi. |
| 4 · Hồ sơ và thiết lập | Profile · `ProfileMain`, `Account`, `BillingPlan`, `Settings`, `SettingsInfo`, `Appearance`, `Language`, `SyncHealth` | Nhóm theo tác vụ, hiện giá trị đang dùng ở cuối hàng. Kiểm tra đổi hồ sơ, gói, hạn mức, đồng bộ, chủ đề, ngôn ngữ, Help, Terms, Privacy và Community. |
| 4 · Hoạt động kinh doanh | Profile · `Team`, `Documents`, `Reviews`, `Supplies`, `Integrations`, `VoiceAgent`, `Readiness`, `PublicProfile`, `Website` | Giữ thông tin nhận diện, quyền, kết nối, việc còn thiếu, trạng thái khóa, sắp ra mắt hay dữ liệu mẫu ngay cạnh mục tương ứng. Chỉ chỉnh bề mặt đã có. |
| 4 · Vào ứng dụng | [Auth](../../tradie-kite-app/src/app/navigation/AuthNavigator.tsx) · `Login`, `OTP`, `TradeType`, `ABN`, `DocumentUpload`, `Register`, `VerifyMobile`, `ForgotPassword`, `ResetPassword` | Mỗi bước có mục tiêu, nhãn luôn hiện, yêu cầu, lỗi và cách sửa. Giữ xác minh, gửi lại, chọn tài liệu, điều kiện tiếp tục và đường quay về. |

`Invoice` và `InvoiceBuilder` dùng chung `InvoiceScreen`. `Signature` và `Payment` đều có ở hai stack. `ProfileMain` và `Account` dùng chung `AccountScreen`, còn `BillingPlan` dùng `ProfileScreen`. Kiểm tra từng điểm vào, kể cả cùng component khi có hoặc không có dock.

**Xuyên suốt từng đợt.** Bao gồm khởi động, khôi phục và lỗi phiên, `ProfileStatus`, biểu mẫu, bộ lọc, `ActionSheet`, `SchedulePickerSheet`, hộp thoại, thông báo, màn trống, tải, lỗi, ngoại tuyến và thử lại. Đợt 1 chuẩn hóa thành phần cần cho Today trước. Mỗi đợt tiếp theo áp dụng cho lớp phủ của chính luồng đó. Đợt 4 kiểm tra lại phần dùng chung từ lúc khởi động đến đăng xuất. Loại bốn route phát triển `DesignCatalog`, `Offline`, `AIInvoice`, `AIInvoiceSample`. Luồng AI thực trong trình lập hóa đơn vẫn thuộc đợt 3.

#### Quan hệ với quyết định trước và đánh đổi

- **Chỉ thay các quy tắc thị giác xung đột sau khi duyệt.** Bỏ yêu cầu trang trí và thẻ tổng đậm của [0083](2026-12-25-invoice-detail-construction-style.md), [0084](2026-12-25-invoice-list-and-create-construction-style.md), [0085](2026-12-25-mobile-construction-style-rollout.md), [0086](2026-12-26-today-active-job-hierarchy.md) và [0098](2026-12-27-invoice-detail-receipt.md). Giữ trình tự đọc hóa đơn, [lề](complete/2026-12-27-today-active-job-alignment.md) và [cỡ chữ ca chính](complete/2026-12-27-today-active-job-type.md). Today đổi vị trí lịch và cho phép hai cột tiền thay cho hai hàng cố định ở [0102](2026-12-27-today-money-summary.md). Thứ tự đọc đi theo bố cục mới. Giữ cách tính và đích đến theo [0099](complete/2026-12-27-today-work-and-money.md).
- **Giữ tương tác hiện hành** của [sổ hóa đơn](2026-12-27-invoices-ledger.md), [lịch](complete/2026-12-27-calendar-today-agenda.md), [danh sách](complete/2026-12-27-mobile-list-polish.md), [tiêu đề và Back](2026-12-27-mobile-header-navigation-consistency.md), [hồ sơ](complete/2026-12-28-mobile-profile-and-ui-polish.md), [biểu mẫu](complete/2026-12-28-mobile-form-inputs.md), [cử chỉ](complete/2026-12-28-mobile-interaction-polish.md), [ngôn ngữ](complete/2026-12-28-mobile-settings-localisation.md) và [biểu đồ](2026-12-29-mobile-earnings-chart.md). [ADR-0143 mobile](2026-12-30-mobile-ux-audit-fixes.md) tiếp tục áp dụng đầy đủ.
- **Giữ quy tắc tiền và chứng từ** từ [0119](2026-12-28-invoice-correctness-and-customer-ledger.md), [0120](2026-12-28-quotes-and-customer-decisions.md), [0122](2026-12-28-invoice-payment-links-and-receipts.md), [0124](2026-12-28-accepted-quote-to-payment.md) và [0131](2026-12-29-tap-to-pay-recovery.md). Không gộp báo giá, tự thay đổi cách tính GST, ghi nhận thanh toán từ thao tác chia sẻ link hay mở lại lần thu chưa xác định kết quả.
- **Đánh đổi.** Hàng gọn giúp đối chiếu nhiều ca hơn nhưng dễ làm mờ ranh giới chạm. Dùng nhãn và đường phân cách, thử với găng và chữ lớn. Bản đồ giúp định hướng nhưng tốn diện tích và lượt tải. Đo cả lúc mở lạnh lẫn khi đổi tab. Chia đợt giảm phạm vi lỗi, đổi lại giao diện cũ và mới cùng tồn tại trong thời gian chuyển đổi.

### Option A · Tại công trình (đã cân nhắc)

[Phương án A](../design/2026-12-30-tradiekite-concepts/a-today.webp) dùng ảnh để nhận diện nơi làm việc. Ca mới thường chưa có ảnh và ảnh chiếm chỗ của lịch hẹn. Giữ ảnh khách cung cấp ở nơi cần xem hiện trạng hoặc chứng từ. Hướng C đã loại vì bản vẽ kỹ thuật không giúp thợ quyết định việc tiếp theo.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Đặt `accessibilityRole` cho tiêu đề, nút và ô điều khiển, dùng `accessibilityLabel`, `accessibilityState` và `accessibilityHint` khi cần. Ví dụ, đọc “Việc 2, Hot water service, New Farm, 11 giờ” theo ngôn ngữ đang dùng. Đọc đủ tiền, đơn vị, ngày, kỳ, trạng thái được chọn, đang bận và lý do bị khóa.
- Bản đồ chỉ bổ trợ. Với ghim tĩnh, ẩn lớp hình khỏi thứ tự đọc để tránh lặp. Mọi điểm có hàng tương đương trong lịch đầy đủ. Tách nút liên hệ khỏi vùng mở việc. Báo lỗi tại trường, thông báo thay đổi trạng thái một lần qua cơ chế native. Tránh đọc lại toàn danh sách khi đồng bộ.

### 3.2. Keyboard & Navigation

- Thứ tự VoiceOver, TalkBack, bàn phím ngoài và điều khiển công tắc theo thứ tự nhìn. Cho thấy tiêu điểm, cho phép kích hoạt bằng phím và có cách thay thế cho vuốt, kéo hoặc nhấn giữ với cùng xác nhận và khóa chống lặp. Không thêm phím tắt.
- Bảng trượt và hộp thoại giữ tiêu điểm bên trong, hỗ trợ Back, Escape và thao tác thoát trợ năng khi được phép. Trả tiêu điểm về nơi mở. Bảo vệ dữ liệu chưa lưu cả khi vuốt về. Bàn phím, footer và dock không che trường, lỗi hoặc nút cuối.

### 3.3. Visual, Cognitive & Motor

- WCAG AA theo [quy tắc thiết kế](../web_design_system_v2_spec.md). Tương phản tối thiểu 4.5:1 cho chữ thường, 3:1 cho chữ lớn và thành phần tương tác thiết yếu. Vùng chạm tối thiểu 44 × 44 pt trên iOS, 48 × 48 dp trên Android. Ưu tiên 48 × 48 cả hai khi thao tác ngoài hiện trường. Không chồng vùng nhấn.
- Không truyền đạt chỉ bằng màu. Kết hợp số, chữ, biểu tượng và trạng thái. Khi phóng chữ đến 200%, cho xuống dòng hoặc xếp dọc, giữ nguyên tiền và nút. Tôn trọng Reduce Motion của hệ điều hành, bỏ hiệu ứng không cần thiết, giữ phản hồi tĩnh và chế độ giảm độ trong suốt.

## 4. Verification Plan

Các bước sau dành cho triển khai sau khi duyệt. Ảnh demo chưa phải bằng chứng kiểm thử ứng dụng.

- [ ] Trước mỗi đợt, chụp cùng dữ liệu thử và đối chiếu từng điểm vào trong bảng trên iOS, Android. Kiểm tra tải, rỗng, lỗi, thử lại, dữ liệu cũ, mất mạng, quyền và thay hồ sơ. Ghi rõ trạng thái chưa thử. Khi kết thúc, đối chiếu lại tổng route thực tế.
- [ ] Kiểm tra bốn màn gốc và màn con trước và sau. So sánh ảnh dock cùng thiết bị, theme và cỡ chữ. Thử đổi tab, chạm lại, hủy vuốt, nhấn giữ trên iOS, cuộn hàng cuối lên khỏi dock, quay về đúng bộ lọc. Không chấp nhận thay đổi dock do thành phần dùng chung.
- [ ] Thử lịch 0, 1, 3 và nhiều ca, việc chính số 2, trùng giờ hoặc địa chỉ, chuyển ngày, đổi múi giờ và giờ mùa hè. Đối chiếu số sau lọc, sửa địa chỉ ngoại tuyến, đồng bộ, thiếu tọa độ, mất bản đồ và lỗi riêng của nguồn tổng quan. Đo lượt tải, thời gian mở việc và cuộn danh sách theo [ADR-0116](complete/2026-12-28-mobile-list-performance.md). Không phát sinh truy vấn theo từng hàng hay ghi địa chỉ vào log.
- [ ] Dùng [báo giá mẫu](../design/2026-12-30-tradiekite-option-b/billing.jpg) Q0148 → hoàn tất việc → nháp INV-0043 → gửi → [thu và xem biên nhận](../design/2026-12-30-tradiekite-option-b/payment.jpg). Đối chiếu 220.00 + 220.91 + 44.09 GST = 485.00 AUD. Khi gửi, Outstanding tăng từ 572.00 lên 1,057.00 AUD. Sau xác nhận thu, Outstanding về 572.00, Collected today tăng từ 286.00 lên 771.00 AUD.
- [ ] Thử hủy, bấm lặp, mất mạng, Tap to Pay gián đoạn và hóa đơn hủy chỉ đọc. Xác nhận đúng khách, mã và số tiền trước cả khi xếp hàng chờ thu tiền mặt. Phân biệt chờ đồng bộ với đã thanh toán, chỉ mở biên nhận sau khi sổ xác nhận. Không thu tiền thật.
- [ ] Kiểm tra iOS và Android ở chiều rộng 320, 360, 390 và màn lớn, chữ thường và 200%, nội dung dài bằng tiếng Anh Úc và Trung giản thể. Kiểm tra cả bảy chủ đề sáng/tối, chuyển System, giảm chuyển động, VoiceOver, TalkBack, bàn phím và vùng chạm. Tách bằng chứng thiết bị thật, giả lập và tự động theo [ADR-0117](complete/2026-12-28-mobile-accessibility-device-qa.md).
- [ ] Mỗi đợt chạy `npm run type-check`, `npm run lint` (0 lỗi) và `npm test -- --runInBand` trong `tradie-kite-app`. Kiểm thử thành phần dùng chung nếu có thay đổi. Lưu ảnh và kết quả bằng dữ liệu giả. Cập nhật đặc tả mobile theo phạm vi đã nghiệm thu.

**Quay lui.** Tách thay đổi từng nhóm để có thể hoàn nguyên phần trình bày của đợt lỗi. Nếu ghim sai, gỡ lớp bản đồ và giữ lịch. Nếu sai tiền, mất thao tác, thay đổi dock hoặc không truy cập được, dừng phát hành đợt đó và khôi phục bố cục đã kiểm chứng. Giữ nguyên bản nháp, giao dịch, hàng đợi và lựa chọn người dùng.

### Kết quả triển khai ngày 30/12/2026

Đã triển khai bốn đợt tại TRAD-134 và đối chiếu 53 điểm vào thuộc 49 màn hình. [Ảnh trước và sau cùng kết quả kiểm tra](../design/2026-12-30-mobile-option-b/README.md) ghi nhận 1.141 kiểm thử đạt, lint không có lỗi, 18 cảnh báo và 14 bảng màu đạt kiểm tra tương phản. Các bước trên còn mở khi chưa đủ bằng chứng từ thiết bị thật, trình đọc màn hình hoặc dịch vụ tích hợp.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ sản phẩm, xác nhận trực tiếp trong cuộc trò chuyện
- **Date approved:** 2026-12-30
- **Notes / Attached conditions:** “Duyệt ADR-0145 Option B, triển khai cả 4 đợt luôn nhé.” Giữ nguyên phiên bản bottom dock hiện tại trên iOS và Android. Theo dõi triển khai tại TRAD-134.
- **Bổ sung đã xác nhận ngày 2026-12-30** — “sẵn update appearance default sang màu xanh như demo nhé”. Mặc định Blue thay Forest, không đổi nhận diện logo và thiết kế dock. Bổ sung kiểm thử khởi động, khôi phục, đổi chủ đề và tương phản trên 14 bảng màu.
- **Ngoại lệ đã xác nhận ngày 2026-12-30** — Giữ nguyên thành phần Ready for jobs của Profile, gồm tiêu đề Job readiness, vòng tiến độ, nút View checklist và cách hiển thị khi thiếu dữ liệu, chưa hoàn tất hoặc tăng cỡ chữ. Màu vẫn theo chủ đề của người dùng.
