# Rà soát danh sách mobile · 27/12/2026

## Bổ sung đợt 4 · Edit customer

Phạm vi dự kiến gồm Account & Plan, Public profile, Documents, Ready for jobs và **Edit customer**. Đợt 2 chỉ chỉnh lịch sử trong Customer details. [Form chỉnh sửa](../../../tradie-mate-app/src/screens/customers/CustomerDetailScreen.tsx#L148) là một trạng thái riêng của màn này và dùng chung với Add customer.

| [Đầu form](edit-customer/edit.png) | [Cuối form](edit-customer/edit-bottom.png) | [Sau khi chạm Notes](edit-customer/notes-keyboard.png) |
| --- | --- | --- |
| Từng ô nằm trong một khung lớn. | State và Postcode mỗi trường chiếm một dòng. Cancel nằm dưới Notes. | Bàn phím mở, Save customer còn thấy nhưng ô Notes đang nhập ra ngoài vùng nhìn. |

**Ưu tiên xử lý việc che trường nhập.** Tái hiện trên iPhone 14 Simulator, iOS 27.2, cỡ chữ mặc định, dữ liệu mẫu. Từ Customer details, chọn Edit, cuộn cuối form rồi chạm nội dung Notes. Khi bàn phím mở xong, trường cuối còn thấy là Postcode. Chưa xác nhận trên Android hoặc máy thật.

Đề xuất giảm khung lồng nhau, đặt State và Postcode cạnh nhau khi đủ rộng, giữ nhãn và lỗi tại từng trường. Kiểm tra Notes, Save và hủy sửa với bàn phím mở, chữ lớn và màn hẹp. Kiểm tra lại Add customer vì dùng chung form. Chưa thay đổi mã ứng dụng.

## Báo cáo ban đầu

**Nên sửa Calendar và danh sách việc bên dưới Today trước.** Cùng một lịch, thợ phải tìm giờ ở hai vị trí khác nhau. Cả hai đã dùng chung ScheduleCard với Jobs. Tiếp theo là Expenses, Offline & sync và lịch sử trong Customer details.

[So sánh 30 ảnh theo nhóm](index.html) · [Ảnh gốc của đợt trước](../2026-12-26-mobile-audit/README.md) · [Quy tắc mobile](../../specs/2026-12-25-mobile-construction-style.md)

## Cùng ba việc, ba cách trình bày

| Jobs · mốc so sánh | Calendar · danh sách dưới lịch | Today · phần More jobs today |
| --- | --- | --- |
| ![Jobs có cột giờ riêng](shots/Jobs-JobList.png) | ![Calendar vẫn lặp đồng hồ và ghim vị trí](shots/Today-Calendar.png) | ![Today dùng thẻ cho các việc tiếp theo](shots/Today-Dashboard.png) |

**Phạm vi.** Đối chiếu 48 màn người dùng theo mã nguồn và bộ ảnh 26/12, loại hai màn dev, tính mỗi component một lần. Chụp lại 30 màn trên iPhone 14 simulator, giao diện sáng, dữ liệu mẫu cục bộ. ProfileMain và Account dùng chung AccountScreen. 18 màn còn lại gồm nhóm đăng nhập, onboarding, biểu mẫu, thanh toán và chi tiết hóa đơn, không chụp lại trong lần này. Dùng [ảnh Invoice Detail mới](../assets/adr-0098/light.png) và [bản sửa safe area](../2026-12-26-mobile-audit/after-safe-area/README.md) khi đối chiếu.

Ảnh ghi lại phần đầu màn hình. Dữ liệu từng màn độc lập, bản đồ và vị trí được mô phỏng. Dấu gạch ở Outstanding của Today do bộ dữ liệu không có trường này. Nhận xét về các mục dưới vùng nhìn dựa vào code. Chưa kiểm tra dark mode, Android, chữ lớn, tương tác hay API thật trong đợt rà này.

## 5 màn ưu tiên

| Màn và bằng chứng | Điều gây khó đọc | Đề xuất trong phạm vi hẹp |
| --- | --- | --- |
| 1. [Calendar](shots/Today-Calendar.png) · [code](../../../tradie-mate-app/src/screens/calendar/CalendarScreen.tsx#L243) | Sau khối lịch tháng, mỗi việc có một khung, đồng hồ, ghim và mũi tên. Giờ nằm lẫn trong dòng thời lượng. | Giữ lịch tháng và ngày chọn. Dùng biến thể agenda đã có của ScheduleCard cho các việc trong ngày, giữ trạng thái và đích chạm. |
| 2. [Today](shots/Today-Dashboard.png) · [code](../../../tradie-mate-app/src/screens/dashboard/DashboardScreen.tsx#L754) | Các việc phía dưới dùng thẻ cũ và lặp ký hiệu. | Chỉ thay danh sách Later today hoặc More jobs today. Giữ thẻ việc chính, phiếu tiền và tiến độ. Không tự thêm thao tác của Jobs. |
| 3. [Expenses](shots/Profile-Expenses.png) · [code](../../../tradie-mate-app/src/screens/expenses/ExpensesScreen.tsx#L293) | Ngày Sun 27 Dec lặp ở từng khoản. Nút xóa đỏ cạnh mọi số tiền tạo thành một cột nổi bật. | Một tiêu đề cho mỗi ngày chi, tên cửa hàng trái, số tiền và GST phải. Giữ xóa có xác nhận, giảm độ nổi khi chưa chạm. Kiểm tra trường hợp cùng ngày qua hai trang dữ liệu. |
| 4. [Offline & sync](shots/Profile-SyncHealth.png) · [code](../../../tradie-mate-app/src/screens/settings/SyncHealthScreen.tsx#L72) | Khi hàng đợi trống, hai biểu tượng đồng bộ và hai đoạn văn cùng báo đã xong. Sync now vẫn chiếm cuối màn dù bị vô hiệu. | Dùng một trạng thái gọn với hai ý riêng là kết nối và số thay đổi đang chờ. Khi có hàng đợi, giữ danh sách, thao tác thử lại và lỗi. |
| 5. [Customer details](shots/Profile-CustomerDetail.png) · [code](../../../tradie-mate-app/src/screens/customers/CustomerDetailScreen.tsx#L455) | Phần Invoices và Job history có khung riêng, cách ghi ngày và trạng thái khác hai màn gốc. Lịch sử công việc vừa có chữ trạng thái vừa có chấm đứng riêng. | Giữ liên hệ, tổng tiền và lối tắt. Đồng bộ cách căn tiền, ngày, tên việc và trạng thái trong hai danh sách. Giữ mã hóa đơn làm định danh vì đã biết khách. |

## 5 màn chỉ cần chỉnh một phần

| Màn | Nhận xét |
| --- | --- |
| [Earnings](shots/Profile-Earnings.png) | Giữ tổng và biểu đồ. [Recent](../../../tradie-mate-app/src/screens/earnings/EarningsScreen.tsx#L545) và [Payouts](../../../tradie-mate-app/src/screens/earnings/EarningsScreen.tsx#L627) dùng hai kiểu hàng tiền khác nhau. Căn cùng trục tiền, giữ rõ ngày trả, ngày dự kiến và trạng thái. |
| [Reviews](shots/Profile-Reviews.png) | Đã nhóm ngày, giờ ở phải. Thử bỏ vòng sao cạnh điểm 5/5 và thu gọn Reply. Giữ điểm, bộ lọc và phần phản hồi. |
| [Customers](shots/Profile-Customers.png) | Đã nhóm A–Z. Khách nhập tay có thêm một hàng chỉ cho nguồn và Invite. Đưa nguồn về gần thông tin phụ, giữ nút mời riêng và avatar. |
| [Nearby Supplies](shots/Profile-Supplies.png) | Khoảng cách đã thẳng hàng. Có thể bỏ viền từng cửa hàng và dùng đường phân cách, giữ chỉ đường và trạng thái mở cửa. |
| [Deadlines](shots/Jobs-Deadlines.png) | Coming up nhấn mạnh ngày và số ngày còn lại trong khi tên việc nhỏ. Nên nhấn tên việc, giữ hạn và nhãn dữ liệu mẫu. |

## Hai điểm dễ hiểu nhầm ngoài bố cục

- [Invite](shots/Profile-Invite.png) chọn sẵn hai người và ghi Send to 2 customers. [Mã hiện tại](../../../tradie-mate-app/src/screens/profile/InviteScreen.tsx#L21) chỉ bật xem trước. Nên ghi rõ trước khi bấm.
- [Your website](shots/Profile-Website.png) đặt giá cạnh Set up my website. [Thông báo coming soon](../../../tradie-mate-app/src/screens/profile/WebsiteScreen.tsx#L52) chỉ hiện sau khi bấm. Nên công bố trạng thái xem trước ngay lúc vào màn.

## Giới hạn thay đổi

Giữ các thẻ thể hiện một tác vụ chính, nhóm trường nhập hoặc lựa chọn. [Documents](shots/Profile-Documents.png), [Team](shots/Profile-Team.png), [Readiness](shots/Profile-Readiness.png) và [Tax report](shots/Profile-TaxReport.png) đã có từng hàng rõ, có thể dùng làm đối chiếu. Không sửa mặc định Card, ListRow hoặc ScheduleCard trên toàn app. Đây là báo cáo rà soát, chưa thay đổi giao diện.
