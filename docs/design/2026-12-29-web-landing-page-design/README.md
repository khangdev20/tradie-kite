# TradieKite · Từ báo giá đến hóa đơn tại chỗ

[ADR-0136](../../decisions/2026-12-29-web-landing-page-design.md) · TRAD-119 và TRAD-120 · 29/12/2026

Phương án A đã được duyệt và triển khai trên [trang chủ local](http://localhost:4319/). [Kết quả kiểm thử](verification.md) kèm ảnh toàn trang trên [máy tính](verification/desktop-full.jpg) và [điện thoại](verification/mobile-full.jpg).

| Khu vực | Trước khi sửa | Bản vẽ được duyệt | Bản chạy thật |
| --- | --- | --- | --- |
| Mở đầu, 1440 px | [Ảnh trước](../2026-12-29-web-app-cta/verification/desktop-hero.jpg) | [Ảnh công việc và hóa đơn nháp](desktop.jpg) | [Máy tính](verification/desktop.jpg) |
| Mở đầu, 390 px | [Ảnh trước](../2026-12-29-web-app-cta/verification/mobile-hero.jpg) | [Nội dung, hành động và ảnh app](mobile.jpg) | [Điện thoại](verification/mobile.jpg) |
| Bảng giá | Ba gói trên cùng một hàng | [So sánh Free và Solo](pricing.jpg) | [Máy tính](verification/pricing.jpg) · [Điện thoại](verification/mobile-plans.jpg) |

[![Hình minh họa phần mở đầu với ảnh thợ thay vòi và màn hình hóa đơn nháp từ app iOS](desktop.jpg)](desktop.jpg)

Ảnh thợ dùng [tư liệu sẵn có](../../../tradie-kite-web/public/images/stitch/trade_plumbing.jpg). [Hóa đơn INV-0148](../2026-12-29-web-app-cta/screens/04-invoice-draft.png) là ảnh chụp thật của màn hình iOS với dữ liệu minh họa. Ảnh app hiển thị nguyên khung. Nút trong ảnh không phải thao tác trên web.

## Đo trước khi sửa

Vị trí tính theo px CSS từ đầu tài liệu tại mức thu phóng 100%, khi phông chữ đã tải, FAQ và bảng so sánh đóng, ví dụ ở bước 1. Playwright chạy bản production local trên Chromium và WebKit. Hai trình duyệt cho cùng kết quả sau làm tròn.

| Màn hình | Dòng H1 | Mép trên nút chính trong nội dung | Mép trên ảnh nghề | Mép trên bảng giá | Chiều dài trang |
| --- | ---: | ---: | ---: | ---: | ---: |
| 320 × 640 | 4 | 519 | 827 | 12.109 | 18.134 |
| 390 × 844 | 4 | 490 | 734 | 11.066 | 16.568 |
| 768 × 1024 | 2 | 371 | 559 | 8.970 | 13.948 |
| 1024 × 768 | 4 | 628 | 214 | 7.077 | 11.223 |
| 1440 × 900 | 4 | 628 | 214 | 6.817 | 10.901 |

Trước khi sửa, trên màn 390 px, khối lợi ích cao 2.687 px và khối ngành nghề cao 1.925 px. Cả hai nằm trước bảng giá. Bản mới giữ liên kết “See plans” để người đã biết mình cần gì có thể bỏ qua phần giới thiệu.

Trong bản vẽ 390 px, nút chính bắt đầu ở 320 px và hình thợ ở 556 px. Đây là mục tiêu bố cục để thử trên mã thật. Chưa có dữ liệu cho thấy tỷ lệ đăng ký thay đổi.

## Định hướng bảng giá

[![Free có giới hạn 30 việc mỗi tháng. Solo hiển thị giá chuẩn và điều kiện áp dụng giá sáng lập. Team vẫn đang phát triển.](pricing.jpg)](pricing.jpg)

Ở màn hình hẹp, Free đứng trước Solo. Giá giới thiệu và giới hạn thời gian phải đứng cạnh nhau khi xếp dọc. Chữ về Stripe, bảng so sánh và trạng thái Team vẫn đọc được khi phóng to.
