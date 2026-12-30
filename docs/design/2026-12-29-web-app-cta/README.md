# Ảnh chụp app TradieKite và đề xuất CTA trang chủ

29/12/2026 · TRAD-117 · [TRAD-118 và ảnh sau triển khai](verification.md) · [ADR-0135](../../decisions/2026-12-29-web-home-cta-and-app-screens.md)

[![Phương án A cho năm cụm hành động. Ảnh hóa đơn nháp trong app ở bên phải, nút xem bước tiếp theo nằm ngoài ảnh.](proposal.png)](proposal.png)

Đây là bản minh họa tĩnh cho năm vị trí chủ dự án chọn. Các cụm được xếp cạnh nhau để so sánh trên một trang. Nút đăng ký giữ cùng nhãn “Start free” ở bốn vị trí. “See a sample job” đi tới ví dụ, “See tradie features” đi tới nội dung dành cho thợ. Chữ số và nhãn tiếng Việt trên bản minh họa chỉ để đối chiếu với thứ tự ảnh gửi.

## Năm ảnh iOS gốc

Mỗi ảnh mở được ở kích thước gốc 1206 × 2622 px. Bấm vào ảnh để kiểm tra nội dung trước khi dùng.

| [01 · Yêu cầu](screens/01-request.png) | [02 · Báo giá](screens/02-quote.png) | [03 · Đã làm xong](screens/03-completed.png) | [04 · Hóa đơn nháp](screens/04-invoice-draft.png) | [05 · Đã thanh toán](screens/05-paid.png) |
| --- | --- | --- | --- | --- |
| [![Yêu cầu thay vòi nước của Sarah tại Paddington](screens/01-request.png)](screens/01-request.png) | [![Báo giá A$485 đang chờ trả lời](screens/02-quote.png)](screens/02-quote.png) | [![Công việc hoàn tất với nút lập hóa đơn](screens/03-completed.png)](screens/03-completed.png) | [![Hóa đơn INV-0148 đang ở dạng nháp](screens/04-invoice-draft.png)](screens/04-invoice-draft.png) | [![Hóa đơn INV-0148 đã có trạng thái Paid](screens/05-paid.png)](screens/05-paid.png) |

| Bước | Màn hình trong app | Nhãn số tiền trên web | Điểm cần giữ khi trình bày |
| --- | --- | --- | --- |
| 01 | [JobDetailScreen](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx) · Draft | Estimated total | Chưa có báo giá trong app. A$485 là số ước tính của ví dụ trên web. |
| 02 | [QuoteScreen](../../../tradie-kite-app/src/screens/invoices/QuoteScreen.tsx) · Awaiting reply | Quote total | Khách chưa chấp thuận. Không dùng nút trong ảnh để gửi lại báo giá. |
| 03 | [JobDetailScreen](../../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx) · Done | Agreed total | Thợ đã hoàn thành việc thay vòi. Bước tiếp theo là lập hóa đơn. |
| 04 | [InvoiceDetailScreen](../../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx) · Draft | Invoice total | Hóa đơn đang chờ thợ kiểm tra và gửi. |
| 05 | [InvoiceDetailScreen](../../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx) · Paid | Amount paid | Hóa đơn trong ví dụ đã thanh toán. Chỉ cho xem lại ví dụ. |

## Nguồn và giới hạn

- Chụp trực tiếp bằng `xcrun simctl io screenshot` trên Simulator iPhone 17 chạy iOS 27.2, giao diện sáng, tiếng Anh. Dùng bản native Debug hiện có của dự án và Metro để mở từng màn hình React Native với theme mặc định, điều hướng và phản hồi thử. Không thay đổi các thành phần hiển thị. Thanh trạng thái mô phỏng đặt cùng giờ 9:41.
- Dùng hồ sơ minh họa Sarah Mitchell từ ví dụ trang chủ. Số điện thoại được che trong dữ liệu thử trước khi hiển thị. Vị trí là một điểm minh họa ở Paddington, QLD. Vòi A$220, công A$220,91 và GST A$44,09 cho tổng A$485. Không giao dịch, liên lạc với khách hoặc gửi hóa đơn thật.
- Ở ảnh 03, bản Debug báo cảnh báo Mapbox `PointAnnotation` khi hiển thị ghim. Đã đóng cảnh báo trên Simulator, đợi bản đồ tải rồi chụp. Ghim hiện thành vòng tròn. Giữ nguyên nội dung và ghi công bản đồ trong ảnh. Cần kiểm tra lại trên bản phát hành nếu muốn dùng cho chiến dịch công khai.
- Năm tệp trong `screens/` là ảnh gốc toàn màn hình. Không vẽ lại UI hoặc chỉnh sửa điểm ảnh. Đây là năm trạng thái được mở riêng với dữ liệu thử, không phải bằng chứng cho một giao dịch xuyên suốt.
