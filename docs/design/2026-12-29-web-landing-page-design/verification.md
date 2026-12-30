# TradieKite · Kết quả triển khai trang chủ

29/12/2026 · TRAD-120 · [ADR-0136 A](../../decisions/2026-12-29-web-landing-page-design.md) · [Đối chiếu bản vẽ](README.md) · [Mở local](http://localhost:4319/)

Ở 390 × 844 px, màn đầu đã có nút đăng ký, giới hạn 30 việc mỗi tháng, điều kiện không cần thẻ và phần đầu hóa đơn mẫu. Bảng giá bắt đầu ở 4.518 px, sớm hơn 6.548 px so với bản trước. Trang ngắn hơn khoảng 34%. Các phép đo này phản ánh bố cục, chưa cho biết tỷ lệ đăng ký.

| Ảnh chụp bản production local | Máy tính | Điện thoại |
| --- | --- | --- |
| Toàn trang | [1440 px](verification/desktop-full.jpg) | [390 px](verification/mobile-full.jpg) |
| Đầu trang | [Bố cục hai cột](verification/desktop.jpg) | [Màn đầu 390 × 844](verification/chromium-390-hero.jpg) · [Cả ảnh và lối tìm thợ](verification/mobile.jpg) |
| Free và Solo | [Đặt cạnh nhau](verification/pricing.jpg) | [Xếp dọc](verification/mobile-plans.jpg) |
| Tương tác | [Ví dụ năm bước](verification/chromium-1440-step.jpg) · [Zoom 200%](verification/zoomed.jpg) | [Tương phản cao](verification/chromium-390-forced.jpg) |

## Bố cục

Đo từ đầu tài liệu bằng px CSS sau khi tải phông chữ. Ví dụ ở bước 1, bảng so sánh và 10 câu hỏi đóng. Ba cột vị trí cho cùng kết quả trên Chromium và WebKit sau làm tròn. Chiều cao trang bên dưới lấy từ Chromium.

| Màn hình | Nút Start free trong nội dung | Ảnh hóa đơn | Bảng giá | Chiều cao trang |
| --- | ---: | ---: | ---: | ---: |
| 320 × 640 | 328 | 592 | 4.660 | 11.600 |
| 390 × 844 | 320 | 584 | 4.518 | 10.977 |
| 768 × 1024 | 400 | 664 | 4.618 | 9.389 |
| 1024 × 768 | 435 | 184 | 3.053 | 7.625 |
| 1152 × 720 | 460 | 184 | 2.961 | 7.498 |
| 1440 × 900 | 501 | 184 | 3.102 | 7.638 |

Tiêu đề chính có hai dòng trên cả sáu màn hình. Tại 390 px, nút chính chuyển từ 490 xuống 320 px tính từ đỉnh trang. Khi thu hẹp màn hình, các điều kiện nhận và duy trì giá A$19 nằm trong chính thẻ Solo, ngay dưới giá chuẩn A$29. Thẻ minh họa lịch hẹn lặp lại ở góc bảng điều hành đã được bỏ để lộ đủ cột tiền vừa thu. Lưới số tiền và các thay đổi khác của ADR-0134 vẫn tách riêng.

## Kiểm thử

- `npm run type-check`, `npm run lint` và `npm run build` thành công. [Bộ hồi quy](../../../tradie-kite-web/scripts/check-web-ux.mjs) qua 27/27 ca trên Chromium và 27/27 ca trên WebKit. Kiểm tra bằng dữ liệu mẫu, không tạo tài khoản, gửi hóa đơn hoặc thu tiền.
- Kiểm tra 29 đích liên kết từ trang chủ, menu và footer. Các liên kết có fragment đều có phần tử đích. Kiểm tra riêng header trên `/for-tradies`, `/offer`, `/find` và `/match`. Chỉ trang chủ dùng thanh điều hướng nổi có lề trên.
- 70 lượt mở liên kết bằng bàn phím rồi Back trả lại đúng tiêu điểm và vị trí cuộn. Kiểm tra thêm chuỗi bỏ qua menu, mở ví dụ và Back ở 320, 352 và 1152 px. Escape trả tiêu điểm về nút mở menu. Khi quay lại từ đăng ký qua menu điện thoại, nút “Start free” trên thanh điều hướng nhận tiêu điểm. Chuyển nhanh 149 lần trên mỗi trình duyệt bằng Enter và Space đều đến đúng bước.
- Không có cuộn ngang hoặc đích chạm dưới 44 × 44 px trong header và nội dung ở các bề rộng thử. Chrome ở mức phóng 200% chuyển từ 1440 xuống 720 px CSS và vẫn chuyển được bước. Đã thử giữ tĩnh khi giảm chuyển động. Khi tắt JavaScript, câu kết vẫn hiện đầy đủ, bảng so sánh và các câu hỏi vẫn mở được.
- Dùng `ariaSnapshot()` của Playwright cục bộ vì môi trường không có Playwright MCP. Cây trợ năng có một H1, các nhóm H2 và H3, trạng thái mở của từng bước trên mobile, tab được chọn trên desktop, nhãn bảng và một lần đọc câu “Tools packed. Invoice sent.”
- Axe không báo vi phạm trong 12 lượt ở sáu kích thước và bốn lượt mở bảng giá cùng toàn bộ câu hỏi. Kiểm tra thêm các mục axe chưa tự kết luận. Nút menu trỏ đến một hộp thoại duy nhất và cập nhật `aria-expanded`. Chữ ở lối tìm thợ đạt tối thiểu 5,95:1 trên nền ngà. Chữ ngà cuối trang đạt ít nhất 6,5:1 ngay cả khi ảnh bên dưới có điểm trắng ở độ mờ 25%.
- Open Graph và Twitter của `/` dùng chung tiêu đề, mô tả và [ảnh thương hiệu](http://localhost:4319/og-image.png) trả HTTP 200. Cảnh báo `metadataBase` khi build còn ở các trang dùng metadata gốc của dự án, ví dụ `/for-tradies`.

## Lượng tải ban đầu

Đo Chromium trên cùng máy, cùng bản dựng production local trước và sau thay đổi. Giả lập tải xuống 10 Mbps với độ trễ 40 ms, tắt bộ nhớ đệm trình duyệt. Bỏ lượt khởi động và lấy trung vị ba lần tải mới. Tổng byte gồm tài nguyên Next.js tải trước. LCP là thời điểm phần tử nội dung lớn nhất xuất hiện. CLS đo dịch chuyển bố cục khi tải.

| Màn hình | LCP trước → sau | Byte ảnh trước → sau | Tổng byte trước → sau | CLS |
| --- | ---: | ---: | ---: | ---: |
| 390 × 844, DPR 2 | 260 → 252 ms | 106.562 → 53.630 | 961.279 → 902.678 | 0 → 0 |
| 1440 × 900, DPR 1 | 384 → 236 ms | 89.752 → 44.800 | 995.143 → 944.749 | 0 → 0 |

Trang tải sớm ảnh thợ và ảnh 04. Tổng lượng ảnh nhỏ hơn ảnh mở đầu cũ ở cả hai kích thước. Ảnh của các bước khác tải khi bước đó được mở gần màn hình. Đã mô phỏng lỗi HTTP 503 với ảnh đầu trang và ảnh ví dụ, kiểm tra tên mẫu, phần diện tích giữ chỗ và các nút chuyển bước. Kết quả local không đại diện cho lưu lượng thực tế.

## Giới hạn

Cảm ứng được mô phỏng bằng Playwright. Chưa xác minh trực tiếp VoiceOver và cảm ứng trên điện thoại thật. Ảnh lấy từ [bản iOS với dữ liệu mẫu](../2026-12-29-web-app-cta/README.md#nguồn-và-giới-hạn). Trước khi dùng cho chiến dịch công khai, cần xem lại ghim Mapbox ở bước 3 trên bản iOS phát hành.
