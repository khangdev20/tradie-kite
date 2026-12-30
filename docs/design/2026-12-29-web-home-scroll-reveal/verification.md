# TradieKite · Hiện dần nội dung khi cuộn

29/12/2026 · TRAD-124 · [ADR-0138 A](../../decisions/2026-12-29-web-home-scroll-reveal.md) · [Mở local](http://localhost:4319/) · [Đối chiếu bản mẫu](README.md)

| Bản ghi từ trang chủ đang chạy | Xem bốn thẻ ngành nghề |
| --- | --- |
| [Máy tính · 1440 × 960 · 20 giây](verification/desktop.mp4) | Từ giây 13, Plumbing, Electrical, Carpentry và Landscaping xuất hiện từ trái sang phải, cách nhau 90 ms. |
| [Điện thoại mô phỏng · 390 × 844 · 25 giây](verification/mobile.mp4) | Từ giây 18, mỗi thẻ hiện khi cuộn tới. Một hàng mới bắt đầu ngay. |

Quay trong Chromium từ bản dựng production local. Bản điện thoại ghi ở mật độ điểm ảnh gấp đôi. Video MP4 H.264, 60 khung hình/giây, không âm thanh. Thao tác cuộn được mô phỏng để xem lại, trang thực tế do người xem điều khiển. Trang không tải hai tệp này.

## Hành vi

Tải lại từ đầu trang và cuộn xuống để thấy hiệu ứng ở phần lợi ích, công việc mẫu, thanh toán, bảng giá, Business Panel, ngành nghề, FAQ và lời mời cuối trang. Các nhóm chữ và ảnh đi lên tối đa 32 px trong 680 ms trên máy tính, 24 px trong 600 ms trên điện thoại. Nhãn trong các hàng tương tác chỉ đi 12 px để nằm trong vùng bấm. Tiêu đề đã ở trong màn hình lúc tải vẫn hiện. Khi cuộn ngược, các phần đã xem giữ nguyên.

- Ở 390 px, bốn thẻ ngành nghề có độ trễ 0 ms. Ở 768 px, hai hàng có cùng nhịp 0 và 90 ms. Ở 1440 px, bốn thẻ lần lượt có độ trễ 0, 90, 180 và 270 ms.
- Các nút đăng ký và liên kết giữ nguyên vị trí. Chuyển tiêu điểm vào bảng giá giữa hiệu ứng làm hiện ngay nội dung. Mở trực tiếp `#walkthrough`, `#pricing` và `#faq` đưa thẳng tới nội dung đích. Mở câu hỏi hoặc đổi bước không phát lại hiệu ứng của phần đó.
- Khi cuộn nhanh qua nhiều phần, các mục đã đến vùng đọc hiện ngay. Bật giảm chuyển động giữa chừng kết thúc cả hiệu ứng đang chạy và lượt chờ. Đã kiểm tra nội dung tĩnh khi tắt JavaScript, thiếu `IntersectionObserver`, in trang và bật chế độ tương phản cao.

## Kiểm thử

- `npm run type-check`, `npm run lint` và `npm run build` thành công. [Hồi quy web](../../../tradie-kite-web/scripts/check-web-ux.mjs) đạt 37/37 bài trên Chromium và 37/37 trên WebKit. Năm bài mới kiểm tra cả ba cách xếp thẻ, tiêu điểm giữa hiệu ứng, mở FAQ bằng liên kết và thay đổi cài đặt giảm chuyển động.
- Cuộn xuống và ngược lên ở 320, 352, 390, 768, 1024, 1152 và 1440 px trên cả hai trình duyệt. Không bỏ sót nhóm, không chạy lặp hay phát sinh cuộn ngang. Vị trí từng phần, nút chính và chiều cao tài liệu đều khớp số đo ADR-0137 ở cùng kích thước và trình duyệt. Đã kiểm tra đổi hướng màn hình và zoom 200% trong Chrome.
- 70 lần mở liên kết bằng bàn phím rồi Back khôi phục đúng vị trí và tiêu điểm. Mỗi trình duyệt qua 149 lần chuyển bước nhanh. Đã kiểm tra ảnh tải chậm, lỗi HTTP 503 và chuyển bước khi yêu cầu ảnh cũ còn chờ.
- Cây trợ năng Playwright `ariaSnapshot()` ở 390 và 1440 px trên hai trình duyệt khớp bản trước. Giữ một H1, tám H2, tên các thẻ, bước đang mở, tab được chọn và nhãn nút. Axe không báo vi phạm trong 16 lượt quét, gồm bốn lượt mở bảng so sánh và cả mười câu hỏi.

## Lượng tải đầu trang

Đo lại [ADR-0137](../2026-12-29-web-home-motion/verification.md) và bản mới trên cùng máy. Chromium giả lập 10 Mbps, trễ 40 ms, tắt bộ nhớ đệm. Bỏ lần khởi động và lấy trung vị ba lượt. Tổng byte gồm tài nguyên Next.js tải trước.

| Màn hình | LCP trước → sau | Tổng byte trước → sau | Số yêu cầu | CLS |
| --- | ---: | ---: | ---: | ---: |
| 390 × 844, DPR 2 | 256 → 252 ms | 904.664 → 906.213 | 29 → 29 | 0 → 0 |
| 1440 × 900, DPR 1 | 240 → 240 ms | 946.738 → 948.295 | 38 → 38 | 0 → 0 |

Lượng tải tăng khoảng 1,55 KB. Dung lượng ảnh ban đầu giữ nguyên. Chênh lệch vài mili giây trên máy local chưa đủ để kết luận tốc độ thực tế thay đổi.

## Giới hạn

Chưa kiểm tra VoiceOver và thao tác chạm trên thiết bị thật. Môi trường không có Playwright MCP nên dùng Playwright cục bộ. Build vẫn có cảnh báo `metadataBase` ở các trang dùng metadata mặc định. Ảnh chia sẻ của trang chủ dùng đúng cổng 4319 trong bản local.
