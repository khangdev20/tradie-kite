# TradieKite Mobile · Áp dụng phong cách Invoice cho 45 màn còn lại

**Duyệt ngày 25/12/2026** · iOS và Android · [ADR-0085 đã duyệt](../decisions/2026-12-25-mobile-construction-style-rollout.md)

> **Cập nhật 02/01/2027.** [ADR-0185](../decisions/2027-01-02-mobile-screen-grouping.md) áp dụng bố cục Sau cho 48 màn và 3 trạng thái. Gom thông tin theo việc, khách và chứng từ, giữ nguyên dock, thẻ Ready for jobs và màu của theme hiện tại. Xem [ảnh đối chiếu trên iOS và Android](../qa/2027-01-02-mobile-screen-grouping/index.html).

> **Cập nhật 30/12/2026.** [ADR-0145](../decisions/2026-12-30-mobile-option-b-app-wide.md) thay quy tắc bố cục và trang trí bên dưới bằng Option B cho 53 điểm vào thuộc 49 màn hình. Ưu tiên công việc hiện tại, thông tin để quyết định và một hành động chính. Appearance có bảy chủ đề với Blue làm mặc định, giữ lựa chọn đã lưu. Giữ nguyên bottom dock và kiểu thẻ Ready for jobs. Xem [ảnh iOS, Android và kết quả kiểm tra](../design/2026-12-30-mobile-option-b/README.md). Phần dưới lưu thiết kế ngày 25/12 để đối chiếu.

Khi mở app ở công trường, thợ cần nhìn ra ngay **việc đang làm, thông tin quan trọng và bước tiếp theo**. Ba màn Invoice đã giải quyết việc này bằng cách dành diện tích cho nội dung, thu gọn khu vực thao tác và dùng nét bản vẽ công trình ở vài vị trí có chủ đích. Spec này mô tả cách áp dụng cho các tác vụ khác.

## 1. Mẫu đã triển khai

Ảnh chụp app trên thiết bị giả lập với dữ liệu mẫu. Bấm vào ảnh để xem chi tiết. Các ảnh minh họa trạng thái độc lập, bao gồm hóa đơn đang chờ trả tiền và đã thanh toán.

| Danh sách · Invoice List | Chi tiết · Invoice Detail | Biểu mẫu · Create Invoice |
| --- | --- | --- |
| ![Danh sách sáng, tổng phải thu, bộ lọc và các thẻ hóa đơn](images/2026-12-25-mobile-construction/list.png) | ![Chi tiết sáng, hóa đơn chưa trả, lối tắt và một nút thu tiền](images/2026-12-25-mobile-construction/detail.png) | ![Tạo hóa đơn sáng với mẫu vật tư và tổng tiền](images/2026-12-25-mobile-construction/create.png) |
| ![Danh sách tối với cảnh báo quá hạn](images/2026-12-25-mobile-construction/list-dark.png) | ![Chi tiết tối, hóa đơn đã trả chỉ còn nút xem PDF](images/2026-12-25-mobile-construction/detail-dark.png) | ![Tạo hóa đơn tối, vạch thước vàng ở bảng tổng tiền](images/2026-12-25-mobile-construction/create-dark.png) |
| Tóm tắt cuộn lên. Bộ lọc còn trong tầm tay. | Trạng thái quyết định nút chính. Hành động phụ có nhãn. | Nội dung và tổng kết cuộn cùng nhau. Nút tạo luôn cho biết số tiền. |

**Phạm vi.** Kiểm kê theo [Today](../../tradie-kite-app/src/screens/dashboard/TodayNavigator.tsx), [Jobs](../../tradie-kite-app/src/screens/jobs/JobsNavigator.tsx), [Invoices](../../tradie-kite-app/src/screens/invoices/InvoicesNavigator.tsx), [Profile](../../tradie-kite-app/src/screens/profile/ProfileNavigator.tsx) và [Auth](../../tradie-kite-app/src/app/navigation/AuthNavigator.tsx). Có 52 lượt đăng ký ngoài chế độ phát triển, tương ứng 48 màn riêng biệt. Trừ ba màn mẫu còn 45 màn. Một route có thể chỉ dành cho vai trò nhất định hoặc đang ở dạng xem trước.

- `Invoice` và `InvoiceBuilder` dùng chung `InvoiceScreen`. `Signature` và `Payment` đều có hai đường vào từ Jobs và Invoices. `ProfileMain` và `Account` cùng hiển thị `AccountScreen`. Kiểm tra từng đường vào và nút quay lại.
- Giữ bốn tab, điều hướng sâu, khởi động phiên, các bước nghiệp vụ, điều kiện hiển thị, quyền, bản dịch và cách đồng bộ hiện tại. Bao gồm hộp thoại, bảng chọn và trạng thái con thuộc từng màn. Không mở thêm tính năng từ các bản thiết kế cũ.
- Ngoài phạm vi có hai màn phát triển `DesignCatalogScreen`, `OfflineScreen`, ba màn mẫu, web, Business Panel, PDF, API, cơ sở dữ liệu và giao diện do hệ điều hành hoặc nhà cung cấp quản lý. **Offline & sync** của người dùng vẫn thuộc phạm vi.

## 2. Quy tắc thiết kế

### 2.1. Một điểm nhấn cho mỗi tác vụ

| Khi người dùng cần… | Bố cục từ trên xuống | Chi tiết nhận diện |
| --- | --- | --- |
| Biết việc nào cần làm ngay | Tiêu đề và trạng thái → việc đang làm hoặc kế tiếp → số liệu phụ → lịch còn lại | Một thẻ đậm cho việc quan trọng nhất. Giờ hẹn nổi bật, địa chỉ đọc được. |
| Tìm trong danh sách | Tiêu đề và tìm kiếm → tóm tắt nếu hữu ích → bộ lọc → kết quả | Tách các việc bằng khoảng trắng. Dùng chấm kèm chữ cho trạng thái, vạch cạnh khi thật sự khẩn cấp. |
| Ra quyết định trên một hồ sơ | Tên, trạng thái → thông tin quyết định → nội dung chi tiết → lối tắt | Nhấn vào giờ, tiền hoặc danh tính. Chỉ chọn một. Liên hệ đặt cạnh đúng người. |
| Nhập liệu | Tiêu đề → nhóm trường → lựa chọn nhanh gần trường liên quan → tổng kết nếu có → hành động | Bắt đầu bằng trường cần nhập. Dùng biểu tượng dụng cụ khi giúp phân biệt lựa chọn. |
| Kiểm tra hoặc thay đổi thiết lập | Ngữ cảnh tài khoản → nhóm hàng theo mục đích → thao tác nhạy cảm tách riêng | Nền phẳng, hàng ngăn bằng đường mảnh, giá trị hiện tại căn cuối. |
| Chọn ngày, ký, xác thực hoặc thao tác trong SDK | Hướng dẫn ngắn → vùng thao tác → phản hồi và nút tiếp tục | Nhường diện tích cho lịch, bàn phím, nét ký hoặc nội dung nhúng. |

Nét công trình đến từ **khung mái, vạch thước và biểu tượng dụng cụ**. Mỗi màn dùng tối đa một họa tiết trang trí tĩnh trên thẻ điểm nhấn hoặc bảng tổng. Chỉ dùng khung mái khi có đủ chỗ bên phải. Dùng vạch thước nhỏ cho khối tổng kết. Không lặp hình ở từng hàng, không dùng vạch thước làm thanh tiến độ. Khi thiếu chỗ, bỏ hình trước, cho chữ xuống dòng rồi chuyển bố cục một cột. Không đặt nét vẽ sau chữ, ảnh khách, bản đồ hoặc vùng ký.

### 2.2. Kích thước, màu và chữ

Dùng [token native](../../packages/ui-native/src/theme/tokens.ts) và [theme đang chọn](../../packages/ui-native/src/theme/themes.ts). Các số sau là pt trên iOS, dp trên Android ở cỡ chữ mặc định. Dùng thuộc tính kích thước tối thiểu để nội dung có thể cao thêm.

| Hạng mục | Hướng dẫn |
| --- | --- |
| Nền và thẻ | `bg` cho trang, `surface` cho thẻ, `hairline` khi cần phân cách. Nền ngà và thẻ trắng theo Forest sáng. Thẻ bo 16, nút và trường bo 12. Không thêm bóng, chuyển sắc hoặc thẻ lồng thẻ. |
| Lề và nhịp | Lề chuẩn 24 mỗi bên, dùng 16 khi màn hẹp. Đệm thẻ 12–16, cách các hàng liên quan 8, cách thẻ 12, cách nhóm 16–24. Căn thẳng tiêu đề, nội dung và nút đáy. |
| Màu nhấn | Theo Forest sáng, dùng `inverse/onInverse` cho thẻ đậm, `accent/onAccent` cho nút chính, nền xanh nhạt cho lối tắt. Trong chế độ tối, thẻ dùng `surface/text`. Dùng màu vàng Brand 01A cho nét trang trí, giữ cặp màu của từng preset. |
| Chữ | `title` 28/34 cho màn gốc, `navTitle` 17/22 cho màn con, `headline` 18/24 cho nhóm, `body` 16/24, `label` 14/20, `caption` 13/18. Dùng `hero` 40/46 nếu đủ chỗ. Giữ font hệ thống và mức đậm 400–600. |
| Số liệu | Căn phải các cột tiền, dùng chữ số cùng độ rộng. Giữ đơn vị, kỳ báo cáo, ngày, múi giờ và định dạng của màn. Không cắt số tiền, làm tròn thêm hoặc đổi giá trị thiếu thành 0. |
| Biểu tượng và trạng thái | Nét tròn, kích thước thường 20–24. Dùng tên thao tác khi ý nghĩa dễ nhầm. Dùng `warnText` và `dangerText` cho chữ, màu chấm dành riêng cho chấm. Trạng thái có nhãn kể cả khi tắt màu. |

### 2.3. Giới hạn diện tích thao tác

1. **Màn gốc** giữ `LargeTitle`, thanh tab và hành động sẵn có. Không thêm thanh nút thứ hai ngay trên tab. Danh sách dài giữ cơ chế ảo hóa, kéo làm mới và vị trí cuộn. Khi tìm kiếm, thu gọn tóm tắt để thấy kết quả ngay trên bàn phím.
2. **Màn con** dùng `NavHeader` và vùng an toàn hiện tại. Chỉ ghim tối đa **một hành động chính** trong `ScreenFooter` khi người dùng cần hoàn tất một việc. Nút thường cao tối thiểu 48, tăng theo nhãn. Giữ chiều cao an toàn cho `SlideAction` và điều khiển chuyên biệt. Màn chỉ đọc có thể không có footer.
3. **Thao tác phụ** đặt sát dữ liệu liên quan hoặc cuối nội dung cuộn, tối đa bốn lối tắt một hàng. Thu còn hai rồi một cột theo không gian thực. Thao tác thay thế quan trọng như ghi tiền mặt phải thấy ngay cạnh lựa chọn thanh toán. Cặp quyết định như Accept và Decline nằm cùng ngữ cảnh trong nội dung.
4. **Chạm đúng đích.** Phần mở bản ghi và nút phụ là hai vùng bấm độc lập. Hủy, xóa, ngắt kết nối và bỏ dữ liệu chờ đồng bộ phải tách khỏi thao tác chính. Giữ mọi bước xác nhận hiện có và chặn nhấn lặp khi đang xử lý.
5. **Biểu mẫu** có nhãn luôn hiện, lỗi ngay tại trường và cách sửa. Khi mở bàn phím, cuộn trường đang nhập, lỗi và mục cuối khỏi vùng bị che. Giữ dữ liệu nếu gửi thất bại. Khi chữ lớn làm vùng ghim che nội dung, chuyển phần giải thích hoặc tóm tắt vào nội dung cuộn.

## 3. Ma trận áp dụng theo sáu đợt

Thứ tự đề xuất ưu tiên các màn dùng hàng ngày, tiếp theo là phần liền kề Invoice. Mỗi dòng tương ứng một thành phần màn hình. Cột cuối là điều kiện phải kiểm tra khi so sánh trước và sau.

### Đợt 1 · Lịch và công việc (6)

| Màn | Bố cục đề xuất | Kiểm tra bắt buộc |
| --- | --- | --- |
| `DashboardScreen` | Today giữ ngày, đồng bộ, lịch và thông báo. Thẻ đậm cho việc đang làm, nếu không có thì việc tiếp theo. Chỉ số và tiến độ gọn trên nền sáng, tiếp đến là lịch trong ngày. | Không có việc thì bỏ thẻ đậm. Khi chỉ lỗi thống kê vẫn dùng được lịch và ngược lại. Giữ lối tắt từ chỉ số. |
| `JobListScreen` | Nhóm theo ngày, giờ và trạng thái ở đầu thẻ, tiêu đề toàn chiều ngang, khách và địa điểm bên dưới. Nhấn nhẹ việc đang làm và việc kế tiếp. | Tìm, lọc, mở việc, thao tác nhanh và tạo việc vẫn đến đúng đích. Không lặp thẻ Today trên danh sách. |
| `JobDetailScreen` | Tên việc, trạng thái, địa chỉ và khách trước bản đồ. Đặt gọi, nhắn và chia sẻ cạnh thông tin liên quan. Giữ yêu cầu khách gần đầu và một thao tác theo trạng thái ở đáy. | DRAFT từ khách vẫn có Accept và Decline. Giữ thao tác trượt, theo dõi hành trình, ghi chú, trạng thái chưa đồng bộ và tạo Invoice theo đúng jobId. |
| `NewJobScreen` | Nhóm khách, nơi làm, nội dung và lịch. Đặt mốc giờ nhanh và thời lượng dự kiến sát trường chọn giờ. | Giữ bảng chọn ngày giờ, kiểm tra dữ liệu, cách lưu hiện tại và vị trí lỗi khi bàn phím mở. |
| `QuickJobScreen` | Ưu tiên khách, địa điểm và giờ. Giữ các mốc đặt nhanh và một nút Add Quick Job. | Không thêm trường của New Job. Kiểm tra giờ kết thúc sau khi đổi ngày và bấm lưu liên tiếp. |
| `CalendarScreen` | Ưu tiên lịch, ngày được chọn và lối về Today. Dùng cùng thứ tự thông tin với Jobs cho các việc trong ngày. | Phân biệt hôm nay và ngày chọn bằng nhãn. Giữ thứ tự giờ, ngày trống có Add job và lỗi có thử lại. |

**Ví dụ nghiệm thu Today ở 390 pt.** Khi có một việc đang làm và một việc sắp tới, chỉ việc đang làm có nền đậm. Trên lần mở đầu với chữ mặc định phải đọc được tên việc, thời điểm nếu có và khu vực trước khi cuộn. Khi mất mạng, trạng thái đồng bộ vẫn nhìn thấy. Với chữ lớn, ưu tiên đọc đủ nội dung và cho phép cuộn.

### Đợt 2 · Ký, thu tiền và sổ sách (8)

| Màn | Bố cục đề xuất | Kiểm tra bắt buộc |
| --- | --- | --- |
| `SignatureScreen` | Tóm tắt hóa đơn gọn, ưu tiên vùng ký. Giữ xóa nét sát vùng ký và Done tách riêng. | Cuộn không làm mất nét. Kiểm tra chữ ký trống, lỗi lưu, lưu ngoại tuyến và đi tiếp đúng hóa đơn từ cả hai stack. |
| `PaymentScreen` | Số cần thu nổi bật. Đặt lựa chọn tiền mặt hoặc tiếp tục giao dịch cạnh trạng thái hiện tại. Dùng ma trận bên dưới cho nút đáy. | Giữ điều kiện thiết bị, mạng, hồ sơ và trạng thái thanh toán. Không để thao tác phụ kích hoạt thanh toán ngoài ý muốn. |
| `EarningsScreen` | Thẻ tổng theo kỳ, bộ chọn kỳ, biểu đồ và phân tích tiền, các khoản gần đây và lối tắt. | Đổi kỳ liên tục không hiện số kỳ cũ. Đọc được từng cột, không tự suy ra GST hoặc net khi thiếu. Giữ quyền xem payout. |
| `ExpensesScreen` | Hàng chi phí nhấn nhà cung cấp và số tiền, ngày và nhóm chi phí ở dòng phụ. Tách nút xóa khỏi hàng. | Giữ bộ lọc hiện có, xác nhận đúng khoản, thử lại khi lỗi và liên kết báo cáo theo quyền. |
| `AddExpenseScreen` | Tiền và thông tin mua hàng theo nhóm, chọn nhanh ngày cạnh trường ngày. Một nút lưu. | Giữ định dạng tiền, chọn ngày, quy tắc bắt buộc và nội dung khi lưu lỗi. |
| `TaxReportScreen` | Giữ `ListGroup` phẳng, cột số căn phải, kỳ báo cáo dễ đọc và Share trên header. | Khi có dữ liệu vẫn có **0 Card** theo ADR-0068. Nội dung chia sẻ khớp kỳ và đúng quyền. |
| `PayoutSetupScreen` | Nhấn trạng thái tài khoản và việc phải hoàn thành, nhóm lịch trả tiền và quản lý riêng. Chỉ chỉnh phần bao ngoài của app. | Giữ quyền chủ tài khoản, lịch thực, phiên Stripe, cách đóng và làm mới sau khi quay lại. |
| `SnapDocketScreen` | Giữ khung xem trước, đặt số cần kiểm tra và GST cạnh nhau. Hiện rõ kết quả xem thử của từng lựa chọn. | Không mô tả bản xem thử như đã lưu, đã quét bằng OCR hay đã phát hành hóa đơn. |

| Trạng thái Payment | Hành động nổi bật | Điều kiện bảo vệ |
| --- | --- | --- |
| `ready` | Start Tap to Pay nếu khả dụng. Record cash payment là nút có nhãn trong nội dung ngay bên số tiền. | Khi thẻ không dùng được, nêu lý do và giữ tiền mặt dễ thấy nếu được phép. Không tự chuyển phương thức. |
| `working` | Tiến trình của phương thức đã chọn | Chặn gửi lặp và đổi phương thức. Đọc tiến trình cho trình đọc màn hình. |
| `pending` | Check payment status, đặt Resume Tap to Pay trong nội dung | Không hiện ghi tiền mặt. Giữ điều kiện kết nối cho từng thao tác. |
| `cashQueued` hoặc `paid` | Done | Phân biệt đang chờ đồng bộ với đã nhận xác nhận. Không cho thu lần nữa. |

### Đợt 3 · Khách hàng và tiện ích hàng ngày (6)

| Màn | Bố cục đề xuất | Kiểm tra bắt buộc |
| --- | --- | --- |
| `CustomersScreen` | Tìm kiếm và lọc ở đầu, hàng khách có chữ cái đại diện, tên, thông tin liên hệ và thao tác nhanh. | Chọn đúng người kể cả khi trùng tên. Phân biệt danh sách trống, không khớp tìm kiếm và lỗi tải. |
| `CustomerDetailScreen` | Khi xem, ưu tiên tên và liên hệ, sau đó lịch sử. Khi thêm hoặc sửa, nhóm trường và giữ Save customer nổi bật. | Gọi, nhắn và mở việc hoặc hóa đơn đúng người. Hủy sửa, lỗi trường bắt buộc và email sai không ghi đè dữ liệu. |
| `NotificationsScreen` | Danh sách phẳng, tiêu đề, thời gian và dấu chưa đọc kèm nhãn. | Giữ hành vi đánh dấu đã đọc và điều hướng yêu cầu đúng tổ chức khi mở thông báo. |
| `KnockoffScreen` | Ưu tiên giờ kết thúc, ngày làm việc, công tắc và nội dung trả lời. | Đọc được giá trị bật tắt. Giữ phạm vi trạng thái cục bộ, không ngụ ý tin đã gửi cho khách. |
| `DeadlinesScreen` | Ngày đến hạn và trạng thái trước số liệu phụ. Đặt biểu mẫu thêm hạn tại chỗ, giữ liên kết Tax report theo quyền. | Phân biệt dữ liệu minh họa với dữ liệu thật. Thử thêm, hủy, ngày dài và màn hẹp. |
| `SuppliesScreen` | Bộ lọc gần vị trí, tên nhà cung cấp, khoảng cách, địa chỉ và giờ mở cửa nếu có. | Tách lỗi quyền vị trí, không tìm thấy địa điểm và không khớp bộ lọc. Không suy đoán cửa hàng đang mở. |

### Đợt 4 · Hồ sơ, quyền và cài đặt (9)

| Màn | Bố cục đề xuất | Kiểm tra bắt buộc |
| --- | --- | --- |
| `AccountScreen` | Danh tính và tổ chức hiện hành trước trạng thái sẵn sàng, sau đó nhóm công cụ. Dùng ảnh đại diện làm điểm nhấn. | Vào từ ProfileMain và Account, đổi hồ sơ và kiểm tra quyền sau khi đổi. Không hiển thị công cụ của tổ chức trước. |
| `ReadinessScreen` | Tiến độ có nhãn và việc cấp thiết nhất trước danh sách kiểm tra. Đặt lối mở quản lý sát từng mục. | Thiếu dữ liệu không được hiện hoàn thành. Kiểm tra giấy tờ hết hạn và quyền quản lý payout. |
| `DocumentsScreen` | Mỗi hàng có loại giấy tờ, trạng thái bằng chữ, hạn và cách bổ sung. | Thử tệp sai loại, quá cỡ, tải lên lỗi và gửi lại. Phân biệt đã tải lên với được xác minh. |
| `PublicProfileScreen` | Nêu rõ trạng thái công khai. Chia thông tin doanh nghiệp, khu vực, giá và Smart Match thành nhóm. Tách lưu nháp, công khai và gỡ công khai. | Không bật sẵn chia sẻ giá hoặc lịch. Giữ xác nhận múi giờ, xem trước, quyền sửa và đường gỡ công khai khi bản nháp có lỗi. |
| `ProfileScreen` | Route BillingPlan ưu tiên gói hiện tại, giới hạn sử dụng, điều kiện và hành động quản lý gói. | Phân biệt gói đang dùng và lựa chọn nâng cấp. Giữ quyền truy cập, checkout và đường trở về. |
| `SettingsScreen` | Nhóm hàng theo chức năng, giá trị hiện tại căn cuối. Tách đăng xuất và thao tác nhạy cảm. | Từng hàng chỉ mở đúng đích hoặc đổi một giá trị. Không ẩn chức năng theo màu. |
| `AppearanceScreen` | Đặt chế độ sáng, tối, hệ thống trước các mẫu theme. Dùng dấu chọn và tên cạnh mẫu màu. | Đổi theme cập nhật ngay, giữ lựa chọn khi mở lại. Mẫu màu vẫn thể hiện đúng preset. |
| `LanguageScreen` | Danh sách tên ngôn ngữ và lựa chọn theo hệ thống, mỗi hàng là một vùng bấm. | Trình đọc nhận biết mục được chọn. Kiểm tra tên dài và đổi ngôn ngữ khi đang ở màn này. |
| `SyncHealthScreen` | Nhấn số mục chờ và trạng thái mạng. Danh sách chờ có giờ. Tách Sync now khỏi Discard unsent changes. | Kiểm tra hàng đợi trống, có mục, đang gửi và mất mạng. Giữ xác nhận hủy, không báo đã gửi khi chỉ lưu cục bộ. |

### Đợt 5 · Công cụ chuyên biệt và màn xem trước (7)

| Màn | Bố cục đề xuất | Kiểm tra bắt buộc |
| --- | --- | --- |
| `TeamScreen` | Tên và vai trò theo hàng. Giữ lời mời thành viên trong bảng nhập riêng. | Kiểm tra quyền, số điện thoại, lỗi gửi và hủy. Không nhầm với mời khách. |
| `ReviewsScreen` | Tên, điểm bằng số kèm sao, nội dung và phản hồi theo thứ tự đọc. Đặt Reply cạnh đánh giá. | Mở trình soạn đúng đánh giá, giữ nội dung khi gửi lỗi, không gửi lặp. |
| `IntegrationsScreen` | Trạng thái Xero, tổ chức và lần đồng bộ gần nhất trong cùng nhóm. Tách ngắt kết nối. | Phân biệt thiếu quyền, chưa kết nối và không kiểm tra được. Giữ xác nhận và đường quay lại. |
| `VoiceAgentScreen` | Công tắc nhận cuộc gọi trước kịch bản và thông báo ghi âm. Nút lưu theo quyền. | Không che nội dung thông báo ghi âm. Giữ giới hạn theo gói, trạng thái đang lưu và lỗi. |
| `QuoteScreen` | Một thông báo sắp ra mắt, tiêu đề và nút quay lại. | Không thêm nút tạo, gửi hay dữ liệu báo giá giả. |
| `WebsiteScreen` | Phân biệt mẫu website, lợi ích và thông báo tính năng sắp ra mắt. | Không ngụ ý đã tạo website, đăng ký tên miền hoặc xuất bản. |
| `InviteScreen` | Hiển thị rõ đây là bản xem trước. Đặt danh sách chọn, số người nhận và nội dung mẫu cùng luồng cuộn. | Nhãn hiển thị và nhãn trợ năng đều nói rõ xem thử. Không gửi tin và không báo đã gửi. |

### Đợt 6 · Đăng nhập và bắt đầu sử dụng (9)

| Màn | Bố cục đề xuất | Kiểm tra bắt buộc |
| --- | --- | --- |
| `LoginScreen` | Giữ nhận diện TradieKite gọn. Ưu tiên phương thức đang chọn và đặt các cách đăng nhập khác trong nội dung cuộn. | Giữ nút nhà cung cấp, nhãn thật, tiền tố +61 tĩnh khi cố định và lỗi đọc được bằng trình đọc màn hình. |
| `RegisterScreen` | Nhóm dữ liệu đăng ký, giải thích yêu cầu sát trường và một hành động tiếp tục. | Giữ ràng buộc đăng ký, bàn phím, tự điền và lối quay lại đăng nhập. |
| `VerifyMobileScreen` | Hiển thị mục đích xác minh, số điện thoại, nút gửi mã và lối đổi tài khoản riêng. | Giữ chế độ gắn số vào tài khoản, không lẫn với đăng nhập mới. |
| `OTPScreen` | Đích nhận mã, vùng điền mã, xác minh, thời gian chờ và gửi lại. Không thêm thẻ trang trí chiếm chỗ bàn phím. | Không đọc đếm ngược mỗi giây. Kiểm tra nhập, xóa, mã sai, hết hạn và gửi lại đúng thời điểm. |
| `ForgotPasswordScreen` | Hướng dẫn ngắn cạnh trường liên hệ. Hiện phản hồi gửi yêu cầu ngay trong ngữ cảnh. | Giữ nội dung bảo mật của phản hồi và đường quay lại. |
| `ResetPasswordScreen` | Đặt quy tắc và độ mạnh sát trường mật khẩu mới, sau đó đến nút lưu. | Kiểm tra liên kết khôi phục không hợp lệ, mật khẩu chưa đạt yêu cầu và nhãn nút hiện hoặc ẩn mật khẩu. |
| `TradeTypeScreen` | Bước 1/3, lựa chọn nghề có tên và dấu chọn, Continue sau lựa chọn. | Giữ lựa chọn khi quay lại và thông tin truyền sang ABN. |
| `ABNScreen` | Bước 2/3, nhóm thông tin cá nhân và doanh nghiệp, phản hồi kiểm tra ngay cạnh ABN. | Giữ luồng kích hoạt, xác thực thất bại, trạng thái đang kiểm tra và dữ liệu đã nhập. |
| `DocumentUploadScreen` | Bước 3/3, mỗi giấy tờ có trạng thái và hành động riêng. Khi chờ xét duyệt, ưu tiên kiểm tra trạng thái. | Kiểm tra thiếu giấy tờ, gửi lại, chờ duyệt và quay lại phiên dang dở. Giữ lối đăng xuất. |

## 4. Trạng thái dùng chung và khả năng tiếp cận

| Tình huống | Kết quả có thể quan sát |
| --- | --- |
| Tải lần đầu | Khung chờ theo cấu trúc nội dung, một thông báo đang tải. Không cho tương tác với dữ liệu giả. |
| Có dữ liệu cũ, làm mới lỗi | Giữ phần có thể xem, ghi rõ dữ liệu cũ và cung cấp thử lại. Lỗi một phần không che phần khác vẫn hợp lệ. |
| Kết quả trống | Chỉ hiện sau phản hồi hợp lệ. Phân biệt chưa có dữ liệu và không khớp bộ lọc. Chỉ mời tạo mới khi có quyền. |
| Mất mạng hoặc chờ đồng bộ | Nêu thao tác nào cần mạng và lý do. Chỉ hiển thị đã xếp hàng khi lưu hàng đợi thành công. Không bổ sung cơ chế ngoại tuyến mới. |
| Chưa đủ quyền hoặc đang chờ duyệt | Giữ điều kiện quyền và gói. Chỉ hiện hướng xử lý hợp lệ. Không cho chạm xuyên qua lớp chờ. |
| Gửi lỗi hoặc thành công | Nêu kết quả bằng chữ, giữ dữ liệu có thể sửa khi lỗi. Không tự chuyển tiêu điểm sang hành động nguy hiểm mới xuất hiện. |

- **Đọc và điều hướng.** Tiêu đề màn rồi tiêu đề nhóm theo thứ tự nhìn thấy. Dùng vai trò, nhãn và trạng thái native cho nút, tab, ô nhập, mục chọn và công tắc. Nêu đối tượng trong nhãn nút lặp lại. Ẩn SVG trang trí. Thông báo lỗi, thay đổi trạng thái và kết quả một lần.
- **Thao tác.** Vùng chạm mới hoặc được bố trí lại tối thiểu 48 × 48, không chồng lấn. Giữ các thành phần chung hiện có đạt ít nhất 44 × 44. Thao tác trượt cần đường kích hoạt tương đương bằng trợ năng, vẫn giữ mức xác nhận. Không dùng màu hay cử chỉ làm dấu hiệu duy nhất.
- **Tiêu điểm.** Hỗ trợ bàn phím ngoài, VoiceOver, TalkBack và Switch Control. Cho thấy mục đang được chọn. Bảng chọn giữ tiêu điểm bên trong, hỗ trợ Back hoặc Escape khi được hủy và trả tiêu điểm về nút mở. Không tạo phím tắt mới.
- **Khả năng đọc.** WCAG AA từ 4,5:1 cho chữ thường, 3:1 cho chữ lớn, viền tiêu điểm và biểu tượng chức năng. Tôn trọng Dynamic Type, cỡ chữ Android và Reduce Motion. Khi tắt chuyển động, giữ nguyên thông tin và bỏ hoạt ảnh trang trí, kể cả hiệu ứng của khung chờ.

## 5. Nghiệm thu từng đợt

- [ ] Đối chiếu từng dòng của đợt với bản trước thay đổi. Giữ route, dữ liệu, quyền, xác nhận và số bước của tác vụ chính. Màn đã đạt tiêu chí có thể giữ nguyên với bằng chứng đối chiếu.
- [ ] Chụp trước và sau bằng dữ liệu mẫu trên iOS và Android, gồm chiều rộng 390 pt và 320 dp, sáng và tối. Thử chữ mặc định và phóng lớn, tên dài, tiền lớn, bàn phím mở và danh sách dài. Mục cuối cuộn được hoàn toàn, không mất nội dung dưới thanh tab hoặc nút đáy.
- [ ] Kiểm tra sáu preset ở cả hai chế độ, gồm màu khi chọn, khóa, lỗi và tiêu điểm. Chạy `npm run check:contrast` trong `packages/ui-native`. Kiểm tra trực tiếp các cặp màu ghép trên từng màn.
- [ ] Dùng VoiceOver và TalkBack trên luồng chính và một luồng lỗi. Thử bàn phím ngoài, đóng bảng chọn, chế độ giảm chuyển động và đo vùng chạm. Ghi rõ nền tảng chưa kiểm tra.
- [ ] Chạy `npm run type-check`, `npm run lint`, `npm test -- --runInBand` trong `tradie-kite-app`. Giữ kiểm thử nghiệp vụ và thêm kiểm thử các chuyển trạng thái, nhãn, quyền và đích điều hướng bị ảnh hưởng.
- [ ] Đính kèm ảnh và kết quả theo từng màn. Kiểm tra lại luồng Today → Jobs → Invoice → Signature → Payment khi thay đổi điểm giao giữa các đợt. Dùng dữ liệu thử, không phát hành hóa đơn, thu tiền, gửi lời mời hoặc công khai hồ sơ thật để đánh giá giao diện.

## 6. Tài liệu đối chiếu

- [Phạm vi ra mắt](../decisions/2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) · [Hướng dẫn sản phẩm](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md) · [UI native](2026-12-02-ui-native-package.md) · [Quy tắc thiết kế](../design/design-rules.json) · [Brand Pack 01A](../decisions/2026-12-21-tradiekite-brand-pack-01a.md)
- [Invoice Detail](../decisions/2026-12-25-invoice-detail-construction-style.md) · [Invoice List và Create](../decisions/2026-12-25-invoice-list-and-create-construction-style.md) · [Theme](../decisions/complete/2026-12-21-vscode-style-theme-presets-and-appearance-settings.md) · [Trạng thái dữ liệu](../decisions/2026-12-19-mobile-data-states-and-sign-in-accessibility.md) · [Header](../decisions/2026-12-21-mobile-header-and-ux-optimization.md)
- [Today](../decisions/complete/2026-12-21-today-dashboard-comprehensive-upgrade.md) · [Jobs](../decisions/complete/2026-12-21-jobs-list-card-redesign.md) · [New Job](../decisions/complete/2026-12-21-new-job-screen-and-datetime-selector.md) · [Calendar, Quick Job và chi phí](../decisions/complete/2026-12-21-daily-core-screens-upgrade.md) · [Earnings](../decisions/complete/2026-12-21-earnings-screen-optimization.md) · [Payout](../decisions/complete/2026-12-21-in-app-payout-schedule-and-embedded-payouts.md)
- [Hồ sơ và yêu cầu khách](../decisions/2026-12-23-find-tradie-publication-and-job-requests.md) · [Smart Match](../decisions/2026-12-25-smart-match-live-ranking-and-availability.md) · [Công cụ tài khoản](../decisions/complete/2026-12-21-profile-tools-and-subscreens-upgrade.md) · [Onboarding](../decisions/complete/2026-12-21-onboarding-and-auth-upgrade.md)
