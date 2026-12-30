# TradieKite · Xem trước chuyển động khi cuộn

[ADR-0138 A](../../decisions/2026-12-29-web-home-scroll-reveal.md) · [Kết quả triển khai](verification.md) · [Quay bản thực tế trên máy tính](verification/desktop.mp4) · [Quay bản thực tế trên điện thoại mô phỏng](verification/mobile.mp4)

## Bản mẫu đã duyệt

[Máy tính](desktop.mp4) · [Điện thoại](mobile.mp4) · [Giao diện trước thay đổi](../2026-12-29-web-home-motion/verification.md)

Hai video minh họa được dựng từ ảnh chụp trang chủ local ngày 29/12/2026. Video bắt đầu sau hiệu ứng mở trang. Tốc độ cuộn và những khoảng dừng chỉ dùng để xem thiết kế. Người xem trên web tự điều khiển thao tác cuộn.

| Mốc gần đúng | Máy tính | Điện thoại |
| --- | --- | --- |
| Ba lợi ích, công việc mẫu | 0–5 giây | 0–7 giây |
| Thanh toán, Free và Solo | 5–9 giây | 7–13 giây |
| Báo cáo và lịch công việc | 9–12 giây | 13–17 giây |
| Bốn thẻ ngành nghề | 12–14 giây | 17–19 giây |
| Câu hỏi và lời mời đăng ký | 14–19 giây | 19–24 giây |

Ở giây thứ 12 trên máy tính, nhìn từ Plumbing sang Landscaping. Bốn thẻ lần lượt hiện lên, cách nhau 90 ms. Ở giây thứ 17 trên điện thoại, các thẻ xếp dọc xuất hiện theo vị trí cuộn của từng thẻ.

Video tập trung vào chuyển động mới. Xem [kiểm thử tương tác](verification.md) cho thao tác bấm nút, đổi bước, quay lại, dùng bàn phím và bật giảm chuyển động. Tệp mẫu MP4 H.264, 30 khung hình/giây, không âm thanh. Khổ máy tính 1440 × 960 px và khổ điện thoại 390 × 844 px CSS ở mật độ điểm ảnh gấp đôi.
