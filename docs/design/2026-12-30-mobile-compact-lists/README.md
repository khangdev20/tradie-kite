# Năm danh sách TradieKite · Phương án A

[ADR-0148](../../decisions/2026-12-30-mobile-compact-lists.md) · **[Ảnh sau triển khai trên iOS và Android](verification.md)** · [Ảnh ứng dụng theo ADR-0145](../2026-12-30-mobile-option-b/README.md#đối-chiếu-các-màn-hình)

Sáu hình dưới đây là **minh họa tĩnh trước khi triển khai**. Mỗi hình chỉ thể hiện phần nội dung trên màn rộng 390 pt, cỡ chữ mặc định, chủ đề Blue. Thanh hệ thống và bottom dock nằm ngoài khung minh họa. App giữ nguyên dock ở Jobs và Invoices. Tên, số tiền AUD, thời gian và trạng thái là dữ liệu giả lập riêng cho từng tình huống. Chỉ che số điện thoại trong tài liệu.

## Invoices

| [Một khoản quá hạn · Debug](invoices.png) | [Nhiều khoản quá hạn · Release](release.png) |
| --- | --- |
| <img src="invoices.png" width="328" alt="Ba hóa đơn khác hạn. Mia Carter quá hạn 17 ngày. Mỗi dòng có mã, hạn và nút Collect. AI Invoice cạnh bộ lọc."> | <img src="release.png" width="328" alt="Hai hóa đơn quá hạn tổng 535,98 AUD và hai hóa đơn cùng đến hạn ngày 3 tháng 1. Mỗi nhóm có một tiêu đề."> |

- **Trái.** Mỗi ngày chỉ có một hóa đơn. Hạn nằm cạnh mã. Khoản $281.05 chỉ xuất hiện một lần. Người dùng vẫn thấy số ngày trễ và hạn gốc.
- **Phải.** Tổng $535.98 có ích vì gộp hai khoản. Hai hóa đơn còn lại dùng chung ngày 3/1/2027. Cả hai ví dụ có tổng cần thu $799.98.
- Số lượng quyết định cách nhóm trên cả hai bản. Riêng lối thử **AI Invoice** chỉ có ở Debug. Ở màn hẹp, ưu tiên đủ chỗ cho bộ lọc và cho AI Invoice xuống hàng riêng.

## Jobs và Quotes

| [Jobs](jobs.png) | [Quotes](quotes.png) |
| --- | --- |
| <img src="jobs.png" width="328" alt="Ba ca trong ngày, giờ căn phải. Ca đầu có Directions và Call. Bên dưới là một yêu cầu cần phản hồi."> | <img src="quotes.png" width="328" alt="Bốn báo giá. Dòng đang chờ trả lời hiển thị hạn hiệu lực. Các dòng khác ghi rõ ngày tạo."> |

**Jobs** giữ mốc ngày và nhóm Needs response. Giờ hẹn và thời lượng cùng cột. **Quotes** dùng ngày có nhãn để người đọc phân biệt ngày tạo với hạn phản hồi. Hai tổng chỉ phản ánh báo giá theo trạng thái.

## Customers và Expenses

| [Customers](customers.png) | [Expenses](expenses.png) |
| --- | --- |
| <img src="customers.png" width="328" alt="Bốn khách được thêm thủ công. Hai người tên Mia Carter có số điện thoại và khu vực khác nhau. Invite nằm riêng bên phải."> | <img src="expenses.png" width="328" alt="Hai khoản hôm nay dùng chung tiêu đề ngày. Khoản ngày 26 tháng 12 ghi ngày cạnh loại chi phí. Biên lai bên trái, xóa bên phải."> |

**Customers** đã lọc Added manually nên nguồn chỉ hiện ở bộ lọc. Khi xem All sources, từng dòng lại có nguồn. **Expenses** minh họa chủ hồ sơ có quyền ghi và đã tải đủ ba khoản trong tháng. Hàng đầu và cuối có biên lai. Hàng giữa cho đính kèm. Các nút xóa vẫn yêu cầu xác nhận.
