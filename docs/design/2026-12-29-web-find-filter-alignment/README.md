# Căn chỉnh thanh lọc tìm thợ

29/12/2026 · TRAD-127 · [Xem trên máy cục bộ](http://localhost:4319/find?trade=PLUMBER)

| Trường hợp | Trước | Sau |
| --- | --- | --- |
| Thanh lọc trên màn hình 1.440 px | [Mũi tên sát mép](before.png) | [Hai mũi tên căn giữa](desktop.png) · [Tiêu điểm bàn phím](keyboard.png) |
| Điện thoại 390 px | | [Hai ô trên cùng một hàng](mobile.png) |
| Điện thoại 320 px | [Chữ bị cắt](narrow-before.png) | [Tên nghề và gợi ý hiện đủ](narrow.png) |

Đây là bản sửa lỗi hiển thị của [FindClient](../../../tradie-kite-web/app/find/FindClient.tsx) theo [quy cách ô chọn](../../web_design_system_v2_spec.md) và [ADR-0132 A, mục 05](../../decisions/2026-12-29-web-ux-audit-fixes.md). Ở 1.440 px, mép phải của nét mũi tên trước đây cách viền khoảng 5 px trên Chromium và 7 px trên WebKit. Sau khi sửa, khoảng cách là 16 px trên cả hai trình duyệt. Tâm mũi tên nằm ở 22 px trong ô cao 44 px.

Với cỡ chữ mặc định, hai ô đầu xuống hàng riêng khi chiều rộng màn hình dưới 374 px. Thanh lọc cao thêm 52 px ở 320 và 352 px. Thứ tự và nhãn điều khiển, cách lọc, vị trí bản đồ theo chiều cao thực của thanh và hành vi mở danh sách tùy chọn của hệ điều hành được giữ nguyên.

## Xác minh

- Chụp trên bản production cục bộ, dùng dữ liệu danh bạ mô phỏng. Kiểm tra 47 chiều rộng từ 320 đến 1.728 px ở chế độ thường và màu bắt buộc. Khi dùng màu bắt buộc, trình duyệt tự vẽ mũi tên.
- Kiểm tra Tab, Shift+Tab, chọn nghề, nhập địa điểm, sắp xếp, đổi trạng thái “Available now” và “Clear”. Cây trợ năng của thanh lọc khớp bản trước ở sáu chiều rộng trên mỗi trình duyệt. Axe không báo vi phạm trong 12 lượt quét.
- `npm run type-check`, `npm run lint` và `npm run build` thành công. Còn cảnh báo `metadataBase` có từ trước. [Bộ kiểm thử web](../../../tradie-kite-web/scripts/check-web-ux.mjs) đạt 39/39 trên Chromium và 39/39 trên WebKit. Chưa kiểm tra trên điện thoại thật.
