# TradieKite Web · Kiểm chứng ADR-0132

Ngày 29/12/2026 · TRAD-112 · [Quyết định và phạm vi](../../decisions/2026-12-29-web-ux-audit-fixes.md) · [Báo cáo gốc và 38 ảnh trước khi sửa](../2026-12-29-web-audit/index.html)

Cả 10 mục đã được triển khai trên web và kiểm tra trên bản production cục bộ. Chromium và WebKit đều đạt 8/8 bài kiểm thử hồi quy. Các số đo dưới đây dùng pixel CSS. Các vị trí trên hồ sơ thay đổi theo nội dung thợ công khai.

## Đợt 1 · Tìm thợ và quay lại

| Mục | Kết quả kiểm tra | Bằng chứng |
| --- | --- | --- |
| 01 · Menu | Ở 390 × 844, hộp thoại cao 844 px, vùng danh sách cao 674 px so với 0 px trước đây. Ở 320 px, nút mở rộng 44 px. Cả tám liên kết mở đúng đích ở 320, 390 và 768 px trên cả hai trình duyệt. Tab và Shift + Tab ở trong menu, Escape trả tiêu điểm về nút mở. | [Trước](../2026-12-29-web-audit/images/menu-chromium-390.jpg) · [Sau](images/menu-390.jpg) |
| 02 · Nghề | Cả tám mã và tám nhãn cũ đều được ánh xạ đúng. Air conditioning dùng HVAC. Link Landscaping cho chọn lại và không tìm General trade. Lưới ảnh nghề chỉ đặt liên kết cho nghề có mã. | [Trước](../2026-12-29-web-audit/images/landscaping-stable.jpg) · [Sau](images/unsupported-390.jpg) |
| 03 · Quay lại | Xem ba hồ sơ liên tiếp bằng cả nút trong trang và Back của trình duyệt. Find giữ Plumbing, Paddington và Highest rated. Smart Match giữ câu trả lời và lựa chọn so sánh. Với hồ sơ thứ hai ở 390 px, vị trí liên kết trước và sau đều ở y ≈ 506 px trên Find và y ≈ 382 px trên Smart Match. Khi hồ sơ biến mất hoặc đổi chủ, loại lựa chọn cũ và chuyển tiêu điểm về tiêu đề. | [Trước](../2026-12-29-web-audit/images/search-after.jpg) · [Find](images/returned-find-1440.jpg) · [Smart Match](images/returned-match-390.jpg) |

Bản nháp gửi tới một người và trạng thái quay về danh sách chỉ tồn tại trong bộ nhớ của tab. Tải lại trang có thể làm mất câu trả lời Smart Match. Thử đổi người nhận, hủy, mở trực tiếp, tải lại, quay về trang kết quả thứ hai, đổi bộ lọc khi phản hồi cũ chưa về và tải lại sau lỗi mạng. Không phát sinh yêu cầu công việc khi khôi phục.

## Đợt 2 · Bố cục và trợ năng

| Mục | Kết quả kiểm tra | Bằng chứng |
| --- | --- | --- |
| 04 · Tài khoản | Ở 390 × 844, ô First name từ y = 1.030 lên 407, ô điện thoại từ 870 lên 347. Nút Send code nằm trọn từ y = 407 đến 451. Đã thử lỗi từng trường, đổi phương thức, nhận mã giả lập và tiếp tục đăng ký ở bước 3. | [Trước](../2026-12-29-web-audit/images/join-390.jpg) · [Đăng ký](images/join-390.jpg) · [Đăng nhập](images/signin-390.jpg) |
| 05 · Bộ lọc | Smart Match và viền tiêu điểm nằm trọn trong khung ở 1.024, 1.080, 1.120 và 1.280 px, có và không có Clear. Ở 720 × 450 có thể mở Filters, lọc, xóa và mở hồ sơ. Khi bản đồ lỗi hoặc thiếu tọa độ, danh sách vẫn dùng được và không có nút ghim. | [Trước](../2026-12-29-web-audit/images/find-filtered-1024.jpg) · [1.024 px](images/clear-1024.jpg) · [720 px](images/clear-720.jpg) · [Lỗi bản đồ](images/list-failure-390.jpg) |
| 06 · So sánh và gửi yêu cầu | Chọn hai hoặc ba thợ để thấy Compare và số lượng. Khi đủ ba, ô thứ tư bị vô hiệu hóa kèm hướng dẫn. Ở 390 px, Request a job từ y = 1.619 lên 506. Thử giá ẩn, phí bằng 0, thợ ngừng nhận việc, sửa nội dung, đồng ý lại, bấm gửi hai lần và thử lại sau lỗi với cùng khóa chống gửi trùng. | [Trước](../2026-12-29-web-audit/images/selected-390.jpg) · [So sánh](images/selected-390.jpg) · [Hồ sơ](images/profile-390.jpg) · [Chờ phản hồi](images/sent-390.jpg) |
| 07 · Ví dụ công việc | Ở 390 px, sau khi chọn Share a quote, đầu thẻ hiển thị ở y ≈ 240 thay cho 1.042. Mở được cả năm bước bằng Enter và Space. Trên desktop đã thử các phím mũi tên, Home và End. | [Trước](../2026-12-29-web-audit/images/after-click-390.jpg) · [Sau](images/walk-390.jpg) |
| 08 · Gói dịch vụ | See plans dẫn tới bảng giá. Bảng Free và Solo không cuộn ngang ở 320, 390 và 430 px. Free tối đa 30 việc/tháng. Solo có giá ưu đãi A$19/tháng cho người đủ điều kiện và giá chuẩn A$29/tháng. Một lần bấm mở điều kiện ưu đãi. Team hiển thị Coming soon. | [Trước](../2026-12-29-web-audit/images/table-320.jpg) · [320 px](images/plans-320.jpg) · [Điều kiện](images/fine-390.jpg) |
| 09 · Trợ năng | Liên kết bỏ qua đưa tiêu điểm vào main trên cả hai trang mật khẩu. Có h1 khi không tìm thấy hồ sơ. Tương phản ba nhãn chuyến đi tăng từ 4,17 lên khoảng 6,9 trên nền xanh. Nút Refresh status nằm ngoài dl. Đã thử chuyển từ chuyến đi còn hiệu lực sang HTTP 410. | [Trước](../2026-12-29-web-audit/images/track-390.jpg) · [Theo dõi](images/trip-active-chromium.jpg) · [Mật khẩu](images/forgot-390.jpg) · [Hồ sơ bị ẩn](images/missingprofile-390.jpg) |
| 10 · Chân trang | Chiều cao tối thiểu của liên kết tăng từ khoảng 17 lên 44 px. Kiểm tra 26 đích liên kết và neo công khai của trang chủ, menu và chân trang. Production ẩn Design tokens và trả 404 khi mở trực tiếp /design. | [Trước](../2026-12-29-web-audit/images/footer-390.jpg) · [Sau](images/footer-390.jpg) |

## Phạm vi và cách lặp lại

- Chạy thành công `npm run type-check`, `npm run lint` và `npm run build` trong `tradie-kite-web` sau mỗi đợt. Next.js vẫn cảnh báo thiếu `metadataBase` cho ảnh chia sẻ trên bản local.
- Kiểm tra trên Chromium và WebKit ở 320 × 640, 390 × 844, 430 × 932, 720 × 450, 768 × 1.024, 1.024 × 768, 1.080 × 768, 1.120 × 768, 1.280 × 800 và 1.440 × 900. Các chiều rộng bổ sung 1.080, 1.120 và 1.280 dành cho thanh lọc. Đã thử bàn phím, chạm giả lập, chuyển động bình thường và giảm chuyển động. Với cấu hình WebKit trên macOS, dùng Option + Tab để tới liên kết bỏ qua.
- Mapbox GL chạy với lớp nền và nguồn dữ liệu thử cục bộ. Đã đo vùng hiển thị ở các mức Min, Half, Full, kiểm tra chọn ghim, đóng mở danh sách, Fit all pins, nút thu phóng, logo và nguồn bản đồ. Xem [điện thoại](images/map-chromium390.jpg) và [desktop](images/map-chromium1024.jpg). Không kiểm tra dữ liệu bản đồ trực tuyến.
- 80 lượt quét axe không ghi nhận vi phạm tự động. Một số trường hợp ARIA và tương phản vẫn cần đánh giá bằng tay. Đã xem [các đoạn cây trợ năng](accessibility.md) lấy bằng Playwright cục bộ. Phiên làm việc không có Playwright MCP. Chưa thử VoiceOver hoặc NVDA, thiết bị cảm ứng thật hay thao tác zoom trực tiếp trên trình duyệt. Đã kiểm tra bố cục tương đương 200% ở 640 × 450 CSS px với tỉ lệ điểm ảnh 2.
- API, tài khoản, OTP và dữ liệu khách đều được mô phỏng. Không gửi SMS, yêu cầu việc hoặc thanh toán thật. Không thay đổi hợp đồng API, gói phụ thuộc hay cấu hình sản xuất.

[Bộ kiểm thử hồi quy](../../../tradie-kite-web/scripts/check-web-ux.mjs) chạy với bản production cục bộ và Playwright có sẵn bên ngoài dự án. Đặt `PLAYWRIGHT_MODULE` tới thư mục mô-đun và `BROWSER_PATH` tới tệp thực thi nếu môi trường không tự tìm được. Điều chỉnh cổng theo máy kiểm thử.

```sh
cd tradie-kite-web
WEB_TEST_ORIGIN=http://127.0.0.1:3000 BROWSER=chromium node --test scripts/check-web-ux.mjs
WEB_TEST_ORIGIN=http://127.0.0.1:3000 BROWSER=webkit node --test scripts/check-web-ux.mjs
```
