# TradieKite · Nền bản vẽ ngôi nhà

29/12/2026 · TRAD-126 · [ADR-0139 A](../../decisions/2026-12-29-web-hero-background.md) · [Mở trang chủ cục bộ](http://localhost:4319/)

| Khung nhìn | Mẫu đã duyệt | Ảnh chụp bản production cục bộ |
| --- | --- | --- |
| Màn hình rộng 1.728 × 848 | [Bản A](a-wide.jpg) | [Xem ảnh](verification/wide.jpg) |
| Máy tính 1.440 × 850 | [Bản A](a-desktop.jpg) | [Xem ảnh](verification/desktop.jpg) |
| Điện thoại mô phỏng 390 × 1.048 | [Bản A](a-mobile.jpg) | [Xem ảnh ở mật độ 2×](verification/mobile.jpg) |

Ảnh chụp từ Chromium ở trạng thái tĩnh. [CSS trang chủ](../../../tradie-kite-web/app/%28landing%29/home.css) đặt [mặt đứng ngôi nhà](../../../tradie-kite-web/public/images/hero/elevation.svg) sau ảnh thợ và hóa đơn. [Mặt bằng](../../../tradie-kite-web/public/images/hero/floor-plan.svg) chỉ tải khi chiều rộng đạt 88 rem. Trên điện thoại, hai phần hình dùng chung một tệp và mặt trời chỉ xuất hiện ở góc trên. Không thêm mã JavaScript cho hình nền.

## Bố cục và khả năng tiếp cận

- So sánh ảnh trang khi bật và ẩn riêng nền ở 33 chiều rộng từ 320 đến 3.440 px trên cả Chromium và WebKit. Nền không đi vào khung chữ hoặc liên kết trong phần mở đầu, kể cả khoảng đệm 2 px. Không tràn ngang và không có điểm ảnh thay đổi từ phần lợi ích trở xuống trong vùng đo.
- Ở 320, 352, 390, 768, 1.024, 1.152 và 1.440 px, vị trí ảnh thật, nút “Start free”, các phần tiếp theo và chiều cao tài liệu khớp bản ADR-0138 trên cùng trình duyệt. Vùng chạm đạt ít nhất 44 × 44 px. Đã thử thu phóng 200% trong Chrome.
- Cây trợ năng Playwright `ariaSnapshot()` ở 390 và 1.440 px khớp bản trước trên cả hai trình duyệt. Giữ một H1, tám H2 và hai ảnh có mô tả trong phần mở đầu. Axe không báo vi phạm trong 16 lượt quét. Trên nền kem, chữ xanh phụ có tương phản 5,95:1 và xanh rừng 9,87:1.
- Mô phỏng chế độ in và màu bắt buộc đều ẩn nền. Khi tắt JavaScript và cho SVG trả HTTP 503, các liên kết vẫn bấm được và “See plans” mở đúng bảng giá. Đã kiểm tra ở sáu chiều rộng trên mỗi trình duyệt. Chưa thử VoiceOver và điện thoại thật.

## Hồi quy và tải trang

`npm run type-check`, `npm run lint` và `npm run build` đều thành công. Bản dựng còn cảnh báo `metadataBase` có từ trước. [Bộ kiểm thử web](../../../tradie-kite-web/scripts/check-web-ux.mjs) đạt 38/38 bài trên từng trình duyệt, gồm kiểm tra hình nền, menu, liên kết neo, chuyển động một lần khi cuộn và chế độ giảm chuyển động. Đã thử thêm 70 lượt mở liên kết rồi quay lại bằng bàn phím.

| Khung nhìn | LCP trước → sau | CLS trước → sau | Số yêu cầu trước → sau | Dữ liệu tăng |
| --- | --- | --- | --- | --- |
| 390 × 844 | 252 → 248 ms | 0 → 0 | 29 → 30 | 1.948 byte |
| 1.440 × 900 | 240 → 240 ms | 0 → 0 | 38 → 40 | 2.938 byte |

Trung vị ba lần tải trong Chromium cục bộ, sau một lượt khởi động, tắt bộ nhớ đệm và mô phỏng độ trễ 40 ms, tải xuống 10 Mbps. Ở 390 px, phần tử được ghi nhận cho LCP đổi từ ảnh thợ sang khung ảnh. Ở 1.440 px vẫn là ảnh thợ. Chênh lệch vài mili giây không đủ để kết luận trang tải nhanh hơn.
