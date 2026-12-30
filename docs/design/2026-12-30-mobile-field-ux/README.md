# TradieKite · Kiểm tra thao tác tại công trình

[ADR-0149 · Phương án A](../../decisions/2026-12-30-mobile-field-ux.md) · [16 tình huống ban đầu](../2026-12-30-mobile-field-audit/README.md)

Ảnh chụp trong quá trình triển khai trên iPhone SE thế hệ 3 mô phỏng và Android 360 dp. Các màn React Native chạy trong ứng dụng với tài khoản, dữ liệu API, hàng đợi và phản hồi ghi mô phỏng. Các ảnh minh họa những bước đã kiểm tra, không phải 16 lần thử đầu cuối. Bản đồ tắt trong bộ dữ liệu này.

| Thao tác | Kết quả quan sát |
| --- | --- |
| [02–03 · Tạo việc từ dữ liệu điền sẵn](ios-linked.png) | Nút đổi khách tách khỏi địa chỉ. Ngày 10/01/2030 và khoảng giờ nằm ngay trên Save job. |
| [04 · Đã thu tiền mặt](ios-cash-locked.png) | Hàng của James hiện trạng thái chờ đồng bộ. Hai hóa đơn khác vẫn có Collect. |
| [05 · Trước khi khởi hành](and-closed.png) | Đọc được tên và bốn số cuối, mục đích chia sẻ vị trí và lựa chọn bắt đầu làm tại chỗ. |
| [09–10 · Dời giờ](and-moving.png) | Chọn 14 giờ thay 11 giờ. Nút xác nhận hiện cùng giờ mới. Hủy trả về [chi tiết việc](and-closed.png) và giữ giờ cũ. |
| [14 · Kiểm tra đồng bộ](ios-paused.png) | Hai ghi chú có tên công việc và giờ riêng. Một mục đã dừng tự thử. |
| [15 · Thông báo](and-paid.png) → [Hóa đơn](and-receipt.png) | Chạm View invoice mở đúng INV-0042 đã trả. Back về Notifications. |
| 16 · [iOS](ios-chooser.png) và [Android](and-picksteady.png) | Mỗi nhóm có một hóa đơn. Chọn Drafts trên Android mở [đúng danh sách nháp](and-drafts.png). Back đóng bảng chọn. |

Đã đọc nhãn thao tác trong cây trợ năng Android và thử thêm New job ở chế độ tối, chữ 200%, tiếng Trung giản thể. Cần kiểm tra thủ công VoiceOver, TalkBack, bàn phím ngoài và các tổ hợp màn hình còn lại trên thiết bị thật. Các lần thử dùng dữ liệu mẫu, không thực hiện giao dịch, gửi SMS hoặc chia sẻ vị trí thật.
