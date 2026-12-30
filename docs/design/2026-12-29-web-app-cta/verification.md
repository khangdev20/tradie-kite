# Trang chủ TradieKite sau ADR-0135

29/12/2026 · [Quyết định đã duyệt](../../decisions/2026-12-29-web-home-cta-and-app-screens.md) · [Năm ảnh app gốc](README.md) · [Mở ví dụ trên bản local](http://localhost:4319/#walkthrough)

[![Bước 4 trên máy tính. Hóa đơn nháp trong app, liên kết mở ảnh gốc và nút xem hóa đơn đã trả tách rời nhau.](verification/desktop-invoice.jpg)](verification/desktop-invoice.jpg)

## Đối chiếu 5 vị trí

Ảnh dưới đây chụp từ bản dựng Next.js tại máy phát triển. Bấm vào tên ảnh để xem kích thước đầy đủ.

| Vị trí | Trước trên điện thoại | Sau trên điện thoại | Sau trên máy tính |
| --- | --- | --- | --- |
| Thanh điều hướng và đầu trang | [Hai nút cạnh nhau](verification/before-hero.jpg) | [Start free và See a sample job](verification/mobile-hero.jpg) | [Sign in, Start free và liên kết ví dụ](verification/desktop-hero.jpg) |
| Ví dụ A$485 | Thẻ HTML có nút chuyển bước bên trong | [Bước 5 và nút xem lại](verification/mobile-paid.jpg) | [Bước 4 và liên kết ảnh gốc](verification/desktop-invoice.jpg) |
| Thanh toán | [Ba nhãn tách rời](verification/before-pay.jpg) | [Một dải logo dưới nút](verification/mobile-pay.jpg) | [Nút và dải logo cùng hàng](verification/desktop-pay.jpg) |
| Cuối trang | [Explore TradieKite](verification/before-end.jpg) | [See tradie features](verification/mobile-end.jpg) · [Viền tiêu điểm](verification/mobile-focus.jpg) | [Hai hành động trên nền ảnh](verification/desktop-end.jpg) |

## Kết quả kiểm tra TRAD-118

- Web qua `npm run type-check`, `npm run lint` và `npm run build`. Cảnh báo có sẵn về `metadataBase` vẫn xuất hiện khi dựng trang.
- [Bộ kiểm thử web](../../../tradie-kite-web/scripts/check-web-ux.mjs) qua 21/21 ca trên Chromium và 21/21 trên WebKit. Chỉ đọc trang local và dùng phản hồi thử. Không gửi hóa đơn, tạo tài khoản hoặc thu tiền.
- Đã so sánh 320, 390, 768, 1024, 1152 và 1440 px trên cả hai trình duyệt. Không thấy tràn ngang, lỗi JavaScript hoặc vùng bấm dưới 44 × 44 px trong năm cụm. Nút đăng ký cao 48 px ở header và 56 px trong nội dung. [Chrome ở zoom 200%](verification/zoom-200.jpg) chuyển từ 1440 sang 720 px CSS, không có cuộn ngang.
- 26 lượt kiểm tra điều hướng rồi Back ở 390 và 1440 px đều trả về vị trí cuộn và liên kết ban đầu. Bài hồi quy còn kiểm tra Back ngay sau khi mở đăng ký. Liên kết ví dụ đưa tiêu điểm xuống dưới header. Đã thử các phím mũi tên, Home, End, Enter, Space, Tab, Shift+Tab, Escape, thao tác chạm mô phỏng, rê chuột và nhấn. Khi giảm chuyển động, mũi tên đứng yên.
- Cả năm tệp PNG trên web khớp từng byte với ảnh Simulator. Ở 390 × 900 và 1440 × 900, không tải ảnh ví dụ khi vừa mở trang. Khi xem đủ năm bước, mỗi bước chỉ yêu cầu một ảnh. Liên kết mở PNG 1206 × 2622 trong tab mới. Mô phỏng ảnh tải chậm rồi lỗi HTTP 503 giữ nguyên chiều cao khung, đọc được giá, chuyển bước và tải được ảnh kế tiếp.
- axe không báo vi phạm trong 12 lượt quét. Một số kiểm tra tự động về nền ảnh và liên kết tới menu đóng cần đối chiếu thủ công. Đã kiểm tra hộp thoại khi mở và đóng, cây trợ năng [bước 4](verification/desktop-invoice.aria.txt) và [bước 5](verification/mobile-paid.aria.txt). Ở nền sáng nhất dưới hai CTA cuối trang, độ tương phản thấp nhất đo được cho chữ **See tradie features** là 11,51:1, cho viền tiêu điểm vàng là 4,84:1.

## Phần cần kiểm tra trên thiết bị

Chưa thử VoiceOver hoặc thao tác cảm ứng trên điện thoại thật. Trước khi dùng công khai, cần kiểm tra ghim Mapbox trong bản iOS phát hành do bản Debug từng báo `PointAnnotation` ở bước 3. [Ghi chú nguồn ảnh](README.md#nguồn-và-giới-hạn) mô tả dữ liệu thử và cách chụp lại.
