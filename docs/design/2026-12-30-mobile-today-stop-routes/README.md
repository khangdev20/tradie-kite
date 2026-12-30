# Today · Đường lái xe giữa các ca

[ADR-0146 A](../../decisions/2026-12-30-mobile-today-stop-routes.md) · TRAD-136 · 30/12/2026

## Kiểm tra lại trên iPhone 13 Pro Max · TRAD-139

[Ảnh bản đồ trên iPhone sau khi cài và mở lại app](iphone-today.webp) hiển thị cả hai chặng. Bản Debug dùng lịch mẫu trên API development và dữ liệu Mapbox. Khi bắt đầu kiểm tra, đường đã hiện sau khi quay về Today. Chưa tái hiện được chính xác lần đường biến mất mà người dùng báo.

Giữ lớp đường trong bản đồ, hiển thị riêng từng chặng khi dịch vụ trả kết quả và thử lại phần lỗi khi làm mới lịch. Đã kiểm tra bản đồ sau khi quay lại từ Jobs, làm mới và khởi động lại. Kiểm thử tự động bao gồm phản hồi chậm, lỗi một chặng và thử lại.

Đo trên cùng thiết bị bằng ba lần cuộn xuống và lên với `scrollTo` từ 0 đến 138 pt, cách nhau 570 ms. Theo dõi nhịp `requestAnimationFrame` trên luồng JavaScript và số lần nội dung Dashboard cập nhật. Phép đo chỉ phản ánh bài thử tự động trên bản Debug, chưa đo tốc độ hiển thị khung hình của iOS hoặc thao tác kéo tay.

| Đợt đo | Số lần Dashboard cập nhật do cuộn | Khoảng trễ JS trên 50 ms | Khoảng dài nhất |
| --- | ---: | ---: | ---: |
| Trước sửa | 6 | 6 | 87 ms |
| Sau khi tách trạng thái thanh tiêu đề | 0 | 0 | 20 ms |
| Sau cài lại và mở mới | 0 | 0 | 31 ms |

Đợt kiểm tra này có 710 kiểm thử app đạt trong 69 bộ, TypeScript đạt, lint có 0 lỗi và 11 cảnh báo. Chưa thử công nghệ hỗ trợ trên iPhone. Các mục dưới đây ghi nhận đợt kiểm tra giả lập trước đó.

| Trước · iOS | Sau · iOS | Sau · Android |
| --- | --- | --- |
| <img src="../2026-12-30-mobile-option-b/ios-today.webp" width="215" alt="Bản cũ chỉ có ba ghim"> | <img src="ios-route.webp" width="215" alt="Đường nối ba điểm theo lịch ở Brisbane"> | <img src="and-route.webp" width="215" alt="Đường lái xe nằm bên dưới các ghim đánh số trên Android"> |

## Kiểm tra trên giả lập

| Kịch bản | iOS Simulator | Android Emulator | Kết quả |
| --- | --- | --- | --- |
| Paddington → New Farm → Windsor | [Sáng](ios-route.webp) | [Sáng](and-route.webp) | Hai chặng cho ba ca, đúng chiều, khung bản đồ chứa cả các khúc rẽ. |
| Chế độ tối | [Tối](ios-dark.webp) | [Tối](and-dark.webp) | Màu nhấn theo Appearance, có viền ngăn nét đường lẫn vào bản đồ. |
| Ca 2 ở South Brisbane | [Qua sông](ios-bridge.webp) | [Qua sông](and-bridge.webp) | Đường theo cầu qua sông Brisbane. |
| Yêu cầu 1 → 2 lỗi | [Lỗi một chặng](ios-partial.webp) | [Lỗi một chặng](and-partial.webp) | Giữ ba ghim và đường 2 → 3. |
| Ca 2 thiếu tọa độ | [Thiếu điểm](ios-gap.webp) | [Thiếu điểm](and-gap.webp) | Giữ ba hàng trong lịch, hai ghim có tọa độ và không yêu cầu tuyến 1 → 3. |

Trên Android, chạm ca 2 mở Hot water service của James Green. Sau khi quay lại Today trong vòng 5 phút, cả hai chặng còn hiển thị. Bộ đếm yêu cầu lấy đường không tăng.

Khi bật [chế độ máy bay](and-offline.webp) trên Android, bản đồ ẩn đi, giữ lịch và nút Open job. Sau khi [có mạng trở lại](and-reconnected.webp), cả hai chặng hiển thị lại.

## Dữ liệu và giới hạn

Ứng dụng dùng dữ liệu khách và lịch mô phỏng. Hai lịch thử dùng bốn chặng lấy từ Mapbox Directions với chế độ ô tô. Trên giả lập, lớp dịch vụ trả lại các đường này theo cặp điểm để kiểm tra kết quả hiển thị và chủ động tạo lỗi. Bản đồ nền dùng SDK Mapbox. Chưa chạy xuyên suốt với tài khoản và máy chủ thật.

Ứng dụng chỉ gửi các cặp tọa độ cần thiết khi bản đồ sẵn sàng và Today đang hoạt động. Tối đa hai yêu cầu cùng lúc. Lưu tạm từng chặng theo chiều đi trong bộ nhớ của bản đồ, theo hồ sơ và ngày. Chấp nhận sai lệch tối đa 250 m giữa vị trí công việc và đầu đường ô tô để xử lý lối vào nằm lệch ghim. Bỏ tuyến sai chiều hoặc sai điểm. Giữ thao tác Navigate riêng.

## Kiểm thử tự động

- App qua `npm run type-check`, `npm run lint` với 0 lỗi và 11 cảnh báo, `npm test -- --runInBand` với 707 kiểm thử trong 69 bộ.
- [Ghép chặng và kiểm tra tọa độ](../../../tradie-kite-app/__tests__/screens/dayRoute.test.ts) · [Lớp đường, bộ nhớ đệm và hủy yêu cầu](../../../tradie-kite-app/__tests__/screens/dayMapRoutes.test.tsx) · [Ghim và lỗi bản đồ nền](../../../tradie-kite-app/__tests__/screens/dayStops.test.tsx).
- Hai bộ kiểm thử API `maps.routes` và `mapbox.service` qua 13 kiểm thử. Kiểm tra tương phản của `ui-native` đạt trên 14 bảng màu.
- Chưa xác minh bằng VoiceOver, TalkBack, bàn phím ngoài hoặc thiết lập giảm chuyển động. Lớp đường tĩnh không nhận chạm và nằm trong vùng bản đồ đã ẩn khỏi trình đọc màn hình.
