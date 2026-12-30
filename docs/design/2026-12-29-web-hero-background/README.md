# Nền phần mở đầu trang chủ TradieKite

[ADR-0139 A](../../decisions/2026-12-29-web-hero-background.md) · [Trước thay đổi](current-wide.jpg) · [Sau triển khai](verification/wide.jpg) · [Kết quả kiểm tra](verification.md)

Đây là hai bản thiết kế tĩnh đặt sau nội dung chụp từ trang chủ đang chạy cục bộ. Cả hai giữ nguyên chữ, ảnh thợ, hóa đơn và nút. Các ảnh dưới đây minh họa giao diện trước khi triển khai.

| Khung nhìn | A · Bản vẽ ngôi nhà | B · Nếp gấp cánh diều |
| --- | --- | --- |
| 1.728 × 848 | [Xem A](a-wide.jpg) | [Xem B](b-wide.jpg) |
| 1.440 × 850 | [Xem A](a-desktop.jpg) | [Xem B](b-desktop.jpg) |
| 390 × 1.048 | [Xem A](a-mobile.jpg) | [Xem B](b-mobile.jpg) |

## A · Bản vẽ ngôi nhà

![Mái nhà và mặt trời ở mép phải nối tiếp hình vẽ trên hóa đơn. Mép trái có một phần mặt bằng.](a-wide.jpg)

## B · Nếp gấp cánh diều

![Mảng xanh rừng và nếp gấp vàng phía sau ảnh, cánh diều nhỏ ở góc trên bên phải.](b-wide.jpg)

## Điện thoại

| A | B |
| --- | --- |
| ![Bản vẽ thu gọn, giữ vùng chữ và nút nền kem.](a-mobile.jpg) | ![Cánh diều nhỏ dưới menu và mảng xanh sau điện thoại.](b-mobile.jpg) |

## Kiểm tra bản mẫu

Đã đối chiếu nền với từng dòng chữ và vùng liên kết, nút trong phần mở đầu, tính thêm 2 px mỗi phía. Ở 320, 390, 768, 1.024, 1.440 và 1.728 px, họa tiết của cả hai mẫu nằm ngoài các vùng này. Phép kiểm tra dùng tọa độ từ trang hiện tại và lớp nền minh họa trước khi ghép ảnh. Việc kiểm tra tiêu điểm, thu phóng và tương tác trên trang thật cần thực hiện sau khi duyệt.
