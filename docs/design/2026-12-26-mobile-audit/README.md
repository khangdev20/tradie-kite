# TradieKite · Đối chiếu giao diện mobile ngày 26/12/2026

> **Cập nhật sau đợt đánh giá.** Đã sửa phần đầu onboarding bị che và lề dưới bị cộng hai lần. [Xem ảnh trước và sau](after-safe-area/README.md). Các ảnh và số liệu bên dưới ghi nhận tình trạng ban đầu.

[Mở thư viện so sánh](index.html) · [54 ảnh gốc](shots/) · [Spec mobile](../../specs/2026-12-25-mobile-construction-style.md)

Trong **48 màn người dùng**, có **8 màn nên sửa trước**, **18 màn cần chỉnh nhẹ** và **22 màn đã đồng bộ** ở trạng thái được chụp. Tập trung trước vào lỗi che chữ và các nút có thể khiến thợ hiểu sai việc sắp thực hiện. Không cần thiết kế lại toàn bộ app.

## Những cặp thể hiện rõ nhất vấn đề

| Chọn nghề · bước 1 | ABN · bước 2 | Xác minh giấy tờ · bước 3 |
| --- | --- | --- |
| ![Giờ đè lên nhãn bước 1](shots/Auth-TradeType.png) | ![Tiến độ nằm dưới thanh điều hướng](shots/Auth-ABN.png) | ![Số giấy tờ trùng với pin](shots/Auth-DocumentUpload.png) |

**1. Sửa phần đầu onboarding.** Trên iPhone 14, giờ và pin che nội dung bước 1 và 3. Tái hiện qua AuthNavigator. [Screen](../../../packages/ui-native/src/components/ds/Screen.tsx) mặc định không cộng lề trên khi có header. [TradeType](../../../tradie-mate-app/src/screens/auth/TradeTypeScreen.tsx) và [DocumentUpload](../../../tradie-mate-app/src/screens/onboarding/DocumentUploadScreen.tsx) tự dựng header với padding cố định. Đề xuất cùng một vùng tiến độ có tính lề an toàn. Kiểm tra cả ba bước khi chữ lớn.

| Invite customers | Your website | Snap a docket · đối chiếu |
| --- | --- | --- |
| ![Nút gửi cho hai khách](shots/Profile-Invite.png) | ![Giá và nút thiết lập website](shots/Profile-Website.png) | ![Nhãn dữ liệu mẫu có trước nút xem trước](shots/Invoices-SnapDocket.png) |

**2. Nói rõ đây là bản xem trước ngay khi mở.** [Invite](../../../tradie-mate-app/src/screens/profile/InviteScreen.tsx) chọn sẵn hai người và dùng nhãn Send. [Website](../../../tradie-mate-app/src/screens/profile/WebsiteScreen.tsx) hiển thị giá và nút thiết lập. Cả hai chỉ đổi trạng thái xem trước cục bộ. Đề xuất ghi rõ giới hạn trước khi bấm, dùng “Preview invitation” và “Website preview”, đưa tin mẫu và mô tả giá vào nội dung cuộn.

| Gói cước | Đồng bộ | Giấy tờ | Hồ sơ công khai |
| --- | --- | --- | --- |
| ![Account and Plan](shots/Profile-BillingPlan.png) | ![Offline and sync](shots/Profile-SyncHealth.png) | ![Documents](shots/Profile-Documents.png) | ![Public profile](shots/Profile-PublicProfile.png) |

**3. Bốn màn còn cảm giác thiết kế cũ nhất.** Từ [Profile](shots/Profile-ProfileMain.png), thợ thấy ngay việc phải làm tiếp theo. Các màn con lại ưu tiên menu, thông báo lặp hoặc các trường kỹ thuật. Đề xuất ưu tiên mức sử dụng gói, số thay đổi chưa đồng bộ, giấy tờ còn thiếu và trạng thái hiển thị trên Find a Tradie. Xem chi tiết từng màn ở bảng dưới.

## Một thay đổi dùng chung cho 7 màn

| New job · mốc 46 pt | Quick Job · 80 pt | Signature · 80 pt |
| --- | --- | --- |
| ![Save job](shots/Jobs-NewJob.png) | ![Add Quick Job](shots/Jobs-QuickJob.png) | ![Done](shots/Invoices-Signature.png) |

Đo từ cạnh dưới nút chính đến đáy ảnh ở tỷ lệ 3 pixel/pt. [AppTabBar](../../../tradie-mate-app/src/app/navigation/AppTabBar.tsx) thêm HomeIndicatorSpace cho một số màn đã dùng [ScreenFooter](../../../packages/ui-native/src/components/ds/Screen.tsx). Trên máy này, phần lề 34 pt được cộng hai lần. Bảy màn là **Quick Job, Signature, Documents, Customer details, AI Voice Agent, Expenses và Add expense**. Signature có hai đường vào, nên có tám ảnh cho thấy cùng vấn đề.

Đề xuất để một thành phần phụ trách vùng an toàn tại mỗi thời điểm. Giữ lề khi footer không xuất hiện, nhất là khi tải dữ liệu và khi có lỗi. Đối chiếu lại với New job, Invoice detail và Payment. Các màn này đã được tính trong phân loại bên dưới.

## Phạm vi và cách đọc

- Chụp trực tiếp giao diện React Native trên giả lập iPhone 14, iOS 27.2, 390 × 844 pt, ảnh 1170 × 2532 px, Forest sáng, tiếng Anh, chữ mặc định. Dùng AppNavigator và AuthNavigator với route ban đầu đặt riêng cho từng ảnh. Hai màn dev được dựng trực tiếp.
- 52 đường vào cho 48 màn. Các cặp dùng chung là [Invoice từ Jobs](shots/Jobs-Invoice.png) và [InvoiceBuilder](shots/Invoices-InvoiceBuilder.png), [Signature từ Jobs](shots/Jobs-Signature.png) và [Signature từ Invoices](shots/Invoices-Signature.png), [Payment từ Jobs](shots/Jobs-Payment.png) và [Payment từ Invoices](shots/Invoices-Payment.png), [ProfileMain](shots/Profile-ProfileMain.png) và [Account](shots/Profile-Account.png). [Design Catalog](shots/Profile-DesignCatalog.png) và [Offline demo](shots/Profile-Offline.png) là màn dev, được tách khỏi thống kê.
- Dùng dữ liệu mẫu cho API, quyền và trạng thái dịch vụ. Bản đồ, vị trí, camera, xác thực và thanh toán dùng dữ liệu hoặc thành phần thay thế. Không đánh giá chênh lệch tên, số tiền và dữ liệu giữa các tình huống mẫu. Không gửi lời mời, tin nhắn hoặc tạo giao dịch.
- Đánh giá vùng nhìn thấy khi mở màn, gồm bàn phím nếu tự bật. Chưa kiểm tra toàn bộ vùng cuộn, trạng thái con, chuyển màn, Android, dark mode, chữ lớn và thiết bị thật trong đợt này. “Đạt” chỉ áp dụng cho bố cục trong ảnh.
- Đối chiếu với [Invoice và quy tắc sáu đợt](../../decisions/2026-12-25-mobile-construction-style-rollout.md), [Today](../../decisions/2026-12-26-today-active-job-hierarchy.md) và [Profile](../../decisions/2026-12-26-profile-identity-and-readiness.md). Điểm nhấn thay đổi theo nhiệm vụ, ví dụ vùng ký cần rộng còn danh sách cần dễ quét. Không yêu cầu mọi màn có thẻ xanh đậm hoặc nút vàng.

## Đánh giá đủ 48 màn

| Màn và ảnh gốc | Ưu tiên | Quan sát và đề xuất |
| --- | --- | --- |
| [Account & Plan](shots/Profile-BillingPlan.png) | Cao | Trang gói cước lại trông như menu Profile thứ hai. Online và Features chiếm chỗ của hạn mức, mức dùng và kỳ gói. Đưa dữ liệu gói lên ngay dưới Team. |
| [Offline & sync](shots/Profile-SyncHealth.png) | Cao | Connected và All caught up dùng hai biểu tượng và hai khối lớn cho cùng trạng thái ổn định. Gộp thành một tóm tắt có số mục chờ, hạ độ nổi của Sync now khi bị khóa. |
| [Documents](shots/Profile-Documents.png) | Cao | Police Check chưa nộp nằm cuối và nhạt hơn ba dòng đã xong. Đưa hồ sơ thiếu lên đầu, gắn hành động vào đúng giấy tờ. Đáy dư 34 pt. |
| [Invite customers](shots/Profile-Invite.png) | Cao | Đã chọn sẵn hai khách và nút ghi Send to 2 customers dù chỉ xem trước. Gắn nhãn Preview ngay đầu, đổi tên nút và đưa tin mẫu vào vùng cuộn. |
| [Public profile](shots/Profile-PublicProfile.png) | Cao | Trạng thái đã đăng nằm trên một biểu mẫu dài. Slug đứng trước tên doanh nghiệp, tọa độ xuất hiện ngang cấp thông tin kinh doanh. Chia thành nhóm hồ sơ, khu vực, giá và Smart Match. |
| [Your website](shots/Profile-Website.png) | Cao | Giá $15 mỗi tháng và nút Set up my website tạo cảm giác có thể đăng ký ngay. Màn chỉ báo sắp ra mắt sau khi bấm. Hiển thị trạng thái từ đầu và dùng nút xem trước. |
| [Trade type](shots/Auth-TradeType.png) | Cao | Nhãn bước 1 bị giờ và pin che. Đặt phần tiến độ dưới vùng an toàn như bước ABN, giữ nguyên lưới nghề. |
| [Document Verification](shots/Auth-DocumentUpload.png) | Cao | Bước 3 và số giấy tờ đã tải trùng với thanh trạng thái. Dùng cùng phần đầu an toàn như bước 2, giảm độ nổi của các nút quét lặp lại. |
| [Quick Job](shots/Jobs-QuickJob.png) | Nhẹ | Nút nằm cao hơn New job 34 pt. Bỏ phần đệm đáy trùng và thống nhất cách viết Customer name, Phone, Address với New job. |
| [Customer Signature](shots/Jobs-Signature.png) | Nhẹ | Phần ký cần diện tích. Nút Done kết thúc cách đáy 80 pt thay vì 46 pt như Payment. Thu hồi 34 pt cho vùng ký. |
| [Knock-off](shots/Jobs-Knockoff.png) | Nhẹ | Sáu ô ngày xanh đậm tranh sự chú ý với giờ nghỉ. Dùng nền nhạt cùng dấu chọn cho các ngày và giữ giờ là điểm nhấn. |
| [Quotes](shots/Invoices-Quote.png) | Nhẹ | Thông báo sắp ra mắt rõ nhưng hai đoạn chữ đứng rời trên một màn gần trống. Gom thành một khối trạng thái, giữ hướng dẫn tạo invoice. |
| [Team](shots/Profile-Team.png) | Nhẹ | Tên và vai trò dễ đọc nhưng hàng nằm trực tiếp trên nền ngà. Dùng nhóm trắng và khoảng cách như Customers, giữ mật độ hiện tại. |
| [Customer details](shots/Profile-CustomerDetail.png) | Nhẹ | Thẻ khách và ba lối tắt dễ nhận ra. Nút New job for customer nằm cao hơn nút của Invoice detail 34 pt, làm giảm vùng xem hóa đơn. |
| [Reviews](shots/Profile-Reviews.png) | Nhẹ | Điểm trung bình tốt, nhưng từng nhận xét là sao và đoạn văn trên nền trống. Gom các hàng như Notifications, bổ sung điểm bằng số và tên khi có dữ liệu. |
| [Integrations](shots/Profile-Integrations.png) | Nhẹ | Nhãn Not connected bị ép sát mô tả Xero, hai đoạn giới thiệu lặp ý. Ưu tiên tên kết nối và trạng thái, rút gọn mô tả. |
| [AI Voice Agent](shots/Profile-VoiceAgent.png) | Nhẹ | Phần giới thiệu lặp ý của công tắc. Nội dung mẫu nằm trong nhiều lớp nền và nút lưu dư 34 pt ở đáy. Rút gọn để thấy phần thông báo ghi âm. |
| [Expenses](shots/Profile-Expenses.png) | Nhẹ | Tổng tiền và danh sách đã cùng phong cách Earnings. Chỉ cần đưa Add expense về mốc đáy chuẩn để thấy thêm giao dịch. |
| [Add expense](shots/Profile-AddExpense.png) | Nhẹ | Thứ tự số tiền, GST và thông tin mua hàng hợp lý. Nút Save expense cách đáy 80 pt, lệch so với Save job. |
| [Tax report](shots/Profile-TaxReport.png) | Nhẹ | Các dòng tiền cân cột nhưng GST to pay gần bằng các dòng thành phần. Tăng độ nổi của kết quả, vẫn giữ kỳ và ghi chú ước tính. |
| [Ready for jobs](shots/Profile-Readiness.png) | Nhẹ | Profile nhấn Police check còn màn này nhấn 4 of 5 và đẩy việc chưa xong xuống cuối. Ưu tiên bước tiếp theo, giữ số đã xong ở vai trò phụ. |
| [Settings](shots/Profile-Settings.png) | Nhẹ | Các dòng trên nền ngà ít phân nhóm hơn Profile. Gom thành nhóm trắng, hiển thị trạng thái Xero và đồng bộ bên phải khi có. |
| [Appearance](shots/Profile-Appearance.png) | Nhẹ | Chế độ và dấu chọn rõ nhưng mô tả Forest bị cắt ở “def…”. Rút gọn mô tả hoặc cho xuống dòng. |
| [Activate Profile](shots/Auth-ABN.png) | Nhẹ | Bước 2 nằm đúng dưới thanh điều hướng. Dòng liệt kê nhiều yêu cầu còn thiếu ghim trên nút khá dày, nên đưa lỗi về từng trường. |
| [Register](shots/Auth-Register.png) | Nhẹ | Khi bàn phím mở, mép dưới Continue bị cắt nhẹ. Kiểm tra khoảng cuộn và chừa khoảng thở như Forgot Password. |
| [New password](shots/Auth-ResetPassword.png) | Nhẹ | Thanh gợi ý mật khẩu chạm mép dưới nút Save password khi mới mở. Chừa khoảng cuộn tránh bàn phím và giữ hướng dẫn gần trường. |
| [Today](shots/Today-Dashboard.png) | Đạt | Tên việc dẫn mắt, giờ kết thúc và nút vàng rất dễ tìm. Giữ vàng cho hành động nổi bật trên nền tối. |
| [Notifications](shots/Today-Notifications.png) | Đạt | Nhóm theo ngày và chấm Unread giúp quét nhanh. Cặp Accept và Decline nằm đúng trong yêu cầu cần xử lý. |
| [Schedule](shots/Today-Calendar.png) | Đạt | Lịch riêng phía trên. Các thẻ việc bên dưới lặp lại đúng thứ tự giờ, trạng thái, tên và địa điểm của Jobs. |
| [Jobs](shots/Jobs-JobList.png) | Đạt | Việc đang làm có nền nhạt và thao tác tại chỗ. Những việc còn lại dùng thẻ trắng. Nhãn thời gian phân biệt việc tiếp theo. |
| [Job detail](shots/Jobs-JobDetail.png) | Đạt | Tên việc và địa chỉ dẫn vào thẻ khách hàng. Nút trượt dành cho thao tác hoàn thành. Không chấm phần bản đồ mô phỏng. |
| [New job](shots/Jobs-NewJob.png) | Đạt | Các nhóm thông tin rõ, nhãn luôn hiện. Mép dưới nút Save job cách đáy 46 pt, dùng làm mốc cho biểu mẫu. |
| [Create invoice](shots/Jobs-Invoice.png) | Đạt | Bảng tổng tiền tối tách khỏi danh sách và các mẫu vật tư. Nút tạo nằm đúng trục lề. Cùng bố cục khi mở từ Invoices. |
| [Collect payment](shots/Jobs-Payment.png) | Đạt | Số tiền dẫn mắt. Record cash payment đặt ngay dưới Tap to Pay, riêng với nút chính ở đáy. |
| [Deadlines](shots/Jobs-Deadlines.png) | Đạt | Hạn gần nhất tách khỏi chi tiết. Nhãn dữ liệu mẫu hiện trước thao tác. Nút thêm nằm cùng trục với New job. |
| [Invoices](shots/Invoices-InvoiceList.png) | Đạt | Khoản cần thu nổi nhất, công nợ quá hạn tách rõ bằng cả màu và chữ. Đây là mốc so sánh cho các danh sách tiền. |
| [Invoice detail](shots/Invoices-InvoiceDetail.png) | Đạt | Số tiền, trạng thái và khách hàng theo thứ tự dễ đọc. Ba lối tắt gọn và một hành động chính. |
| [Snap a docket](shots/Invoices-SnapDocket.png) | Đạt | Khung xem trước, nhãn dữ liệu mẫu và Preview invoice nói rõ phạm vi. Đây là mẫu cho các tính năng chưa chạy thật. |
| [Profile](shots/Profile-ProfileMain.png) | Đạt | Tên, doanh nghiệp và việc cần làm đã tách rõ. Nền xanh xám là ngoại lệ so với nền ngà các tab khác. Giữ phân cấp này khi sửa các màn con. |
| [Earnings](shots/Profile-Earnings.png) | Đạt | Kỳ, doanh thu và biểu đồ được chia tầng rõ. Các lối tắt nhỏ hơn chỉ số chính. |
| [Customers](shots/Profile-Customers.png) | Đạt | Tên, trạng thái và hành động mời nằm trong cùng thẻ. Lọc và tìm kiếm ở ngay phía trên danh sách. |
| [Nearby Supplies](shots/Profile-Supplies.png) | Đạt | Khoảng cách thẳng cột, có trạng thái bằng chữ và bộ lọc gọn. Vị trí và kết quả trong ảnh là mẫu. |
| [Language](shots/Profile-Language.png) | Đạt | Một lựa chọn mỗi hàng, có dấu chọn rõ. Ít nội dung ở đây phù hợp với tác vụ đơn giản. |
| [Get paid](shots/Profile-PayoutSetup.png) | Đạt | Bước tiếp theo được gọi tên ở đầu, các trạng thái căn phải. Một nút tiếp tục ở đáy. |
| [Login](shots/Auth-Login.png) | Đạt | Nhận diện công trình tập trung ở phần đầu. Phương thức đang chọn và nút xác thực rõ. |
| [Enter your code](shots/Auth-OTP.png) | Đạt | Số nhận mã, ô nhập và thời gian chờ hiển thị cùng lúc với bàn phím. Phù hợp với tác vụ OTP. |
| [Verify your mobile](shots/Auth-VerifyMobile.png) | Đạt | Tiền tố +61 và hành động gửi mã khớp Login. Lối đổi tài khoản tách riêng. |
| [Forgot password](shots/Auth-ForgotPassword.png) | Đạt | Nút gửi và cách đăng nhập khác đều nhìn thấy phía trên bàn phím. Dùng làm mốc cho màn khôi phục. |
