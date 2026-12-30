# TradieKite · Chuyển động trên trang chủ

29/12/2026 · TRAD-122 · [ADR-0137 A](../../decisions/2026-12-29-web-home-motion.md) · [Mở trang local](http://localhost:4319/) · [Bản mẫu đã duyệt](README.md)

| Video quay từ bản production local | Đầu trang | Công việc mẫu | Thanh toán, giá và câu kết |
| --- | --- | --- | --- |
| [Máy tính · 1440 × 960](verification/desktop.mp4) | 0–2 giây | 2–12 giây | 12–19 giây |
| [Điện thoại mô phỏng · 390 × 844](verification/mobile.mp4) | 0–2 giây | 2–14 giây | 14–23 giây |

Ghi trực tiếp thao tác trong Chromium. Bản điện thoại dùng mật độ điểm ảnh gấp đôi. Hai tệp MP4 không có âm thanh, chỉ lưu trong tài liệu. Trên web, người xem tự cuộn và chọn từng bước.

## Hành vi đã kiểm tra

- Mở trang từ đầu để xem nét bút vàng, ảnh thợ và hóa đơn mẫu. Hai liên kết ở đầu trang giữ nguyên vị trí. Khi đặt tiêu điểm, mở liên kết neo hoặc quay lại bằng Back, người xem có thể thao tác ngay và bỏ qua hiệu ứng mở đầu.
- Chọn “See a sample job”, đi qua cả năm bước, quay lại và bắt đầu lại. Nhãn và giá cập nhật ngay. Ảnh mới trượt theo hướng tiến hoặc lùi sau khi tải. Lỗi HTTP 503 trả về muộn từ ảnh bước 2 không thay thế ảnh bước 3.
- Khi nhảy đến ví dụ, trình duyệt đôi khi gửi cùng lúc vị trí cũ và mới của khung ảnh. Trang dùng vị trí cuối để quyết định tải ảnh. Bài kiểm tra đã tái hiện lỗi trên bản cũ. Sau khi sửa, 144 lượt mở nhanh bằng bàn phím trên Chromium đều tải được ảnh và giữ đúng tiêu điểm.
- Cuộn xuống rồi trở lên. Ảnh thanh toán, từng nhóm dấu kiểm và nét bút ở câu kết chỉ chuyển động một lần trong lượt xem. Hai gói có thể hiện ở hai thời điểm khác nhau trên điện thoại.
- Bật giảm chuyển động từ lúc tải hoặc giữa lúc hóa đơn hay ảnh đang trượt. Ảnh về trạng thái cuối ngay. Khi tắt JavaScript, tiêu đề, ảnh đầu trang và các điểm nhấn tĩnh vẫn hiện. Bảng so sánh và các câu hỏi vẫn mở được.

## Bố cục và trợ năng

- `npm run type-check`, `npm run lint` và `npm run build` thành công. [Bộ hồi quy](../../../tradie-kite-web/scripts/check-web-ux.mjs) qua 32/32 bài trên Chromium và 32/32 trên WebKit.
- Đo khi hiệu ứng đang chạy ở 320, 352, 390, 768, 1024, 1152 và 1440 px. Không phát hiện cuộn ngang hay thay đổi vị trí hai nút đầu trang sau khi tải phông. “Start free” trong nội dung vẫn bắt đầu ở 320 px trên màn 390 × 844 và 501 px trên màn 1440 × 900. Không có vùng bấm nhỏ hơn 44 × 44 px ở thanh điều hướng và nội dung chính.
- Kiểm tra phóng 200% trong Chrome, tương phản cao trong Chromium và cảm ứng mô phỏng. Mỗi trình duyệt qua 149 lần đổi bước nhanh bằng Enter và Space khi bật chuyển động. Cả 70 lượt mở liên kết bằng bàn phím rồi Back đều trả đúng vị trí và tiêu điểm.
- Dùng Playwright cục bộ với `ariaSnapshot()` vì môi trường không có Playwright MCP. Đã kiểm tra một H1, các H2 và H3, bước mở, tab được chọn và nhãn bảng. Nét bút không có trong cây trợ năng. Câu “Tools packed. Invoice sent.” chỉ xuất hiện một lần. Axe không báo vi phạm trong 16 lượt quét, gồm bốn lượt mở bảng giá và toàn bộ câu hỏi.

## Lượng tải ban đầu

Đo lại [bản ADR-0136](../2026-12-29-web-landing-page-design/verification.md) và bản mới trên cùng máy. Chromium dùng mạng mô phỏng 10 Mbps, trễ 40 ms, tắt bộ nhớ đệm. Bỏ lượt khởi động, lấy trung vị ba lượt. Tổng byte gồm cả tài nguyên Next.js tải trước.

| Màn hình | LCP trước → sau | Tổng byte trước → sau | Byte ảnh | Số yêu cầu | CLS |
| --- | ---: | ---: | ---: | ---: | ---: |
| 390 × 844, DPR 2 | 256 → 256 ms | 902.676 → 904.663 | 53.630 | 29 | 0 |
| 1440 × 900, DPR 1 | 236 → 240 ms | 944.751 → 946.737 | 44.800 | 38 | 0 |

Trang tải thêm khoảng 2 KB. Lượng ảnh, số yêu cầu và dịch chuyển bố cục đều không đổi. Ban đầu chỉ tải ảnh thợ và hóa đơn 04 trong nhóm ảnh minh họa. Các ảnh ví dụ khác tải khi khung đang mở đến gần vùng nhìn. Số đo local không dự báo tốc độ trên mạng thực tế.

## Giới hạn

Chưa thử VoiceOver và thao tác chạm trực tiếp trên điện thoại thật. Vẫn dùng [ảnh iOS có dữ liệu mẫu từ ADR-0135](../2026-12-29-web-app-cta/README.md#nguồn-và-giới-hạn). Cần kiểm tra lại ghim bản đồ ở bước 3 trên bản phát hành iOS trước khi dùng cho chiến dịch. Bản dựng vẫn có cảnh báo `metadataBase` ở các trang dùng metadata mặc định. Đường dẫn ảnh chia sẻ của trang chủ trỏ đúng về cổng 4319 trong bản local.
