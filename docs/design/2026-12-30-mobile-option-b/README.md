# TradieKite mobile · Option B trên iOS và Android

[ADR-0145](../../decisions/2026-12-30-mobile-option-b-app-wide.md) · TRAD-134 · 30/12/2026

Ảnh chụp ứng dụng React Native trên iOS Simulator và Android Emulator với dữ liệu mẫu. Mỗi cột bên dưới mở ảnh của một trạng thái độc lập. Các bản đồ hiển thị ghim Mapbox theo tọa độ thử ở Brisbane.

## Thẻ Ready for jobs

| Trước · Forest | Sau · Forest | Sau · Blue |
| --- | --- | --- |
| <img src="ios-pre-Profile.webp" width="226" alt="Hồ sơ cũ và vòng tiến độ 3 trên 3"> | <img src="ios-profile-forest.webp" width="226" alt="Hồ sơ mới vẫn dùng thẻ Forest và vòng tiến độ"> | <img src="ios-profile.webp" width="226" alt="Thẻ cũ theo chủ đề Blue với liên kết View checklist"> |

Giữ nguyên thành phần `ProfileReadinessCard`. Khi đủ chỗ, thẻ hiển thị tiêu đề Job readiness, vòng tiến độ và View checklist. Khi tăng chữ, số mục hoàn thành chuyển thành dòng riêng theo cách cũ. Trên Android, chạm thẻ đã mở đúng [checklist 3/3](and-check.webp). Xem thêm [Profile ở 320 dp, chữ 200%](and-200.webp).

## Bốn đợt triển khai

1. **Today và lịch.** Số trên ghim khớp với ca. Luôn mở được việc từ danh sách khi thiếu tọa độ hoặc bản đồ không tải được. Khi thử trên Android, ca 2 mở [Hot water service của James Green](passed-2.webp), See all mở [đủ sáu ca](more.webp) và Outstanding mở [hóa đơn chưa thanh toán](passed-unpaid.webp).
2. **Công việc và khách hàng.** Tách nút liên hệ khỏi vùng mở việc. Khi có đúng một báo giá đã chấp nhận hợp lệ cho việc và hồ sơ đang xem, chi tiết có thể hiển thị giá từ bản đã lưu, kèm nhãn nguồn.
3. **Báo giá, hóa đơn và tiền.** Giữ số tiền, khách và trạng thái gần hành động chính. Đã mở [hộp xác nhận thu tiền mặt](and-cash.webp) rồi hủy trên Android. Không phát sinh giao dịch thật.
4. **Hồ sơ, thiết lập và xác thực.** Blue là mặc định cho cài đặt mới và khi khôi phục mặc định. Sáu chủ đề cũ và lựa chọn hợp lệ đã lưu vẫn dùng được. Giữ thiết kế và cử chỉ của dock hiện hành.

## Đối chiếu các màn hình

| Màn hình | iOS | Android |
| --- | --- | --- |
| Today · ba ca có tọa độ | [iOS](ios-today.webp) | [Android](and-today.webp) |
| Jobs · lịch hẹn | [iOS](ios-jobs.webp) | [Android](and-jobs.webp) |
| Lịch theo ngày | [iOS](ios-calendar.webp) | [Android](and-calendar.webp) |
| Chi tiết công việc | [iOS](ios-job.webp) | [Android](and-job.webp) |
| Tạo việc | [iOS](ios-newjob.webp) | [Android](and-newjob.webp) |
| Khách hàng | [iOS](ios-customers.webp) | [Android](and-customers.webp) |
| Báo giá | [iOS](ios-quotes.webp) | [Android](and-quotes.webp) |
| Hóa đơn | [iOS](ios-invoices.webp) | [Android](and-invoices.webp) |
| Chi tiết hóa đơn | [iOS](ios-invoice.webp) | [Android](and-invoice.webp) |
| Thu tiền | [iOS](ios-payment.webp) | [Android](and-payment.webp) |
| Profile · Ready for jobs | [iOS](ios-profile.webp) | [Android](and-profile.webp) |
| Settings | [iOS](ios-settings.webp) | [Android](and-settings.webp) |
| Appearance · bảy chủ đề | [iOS](ios-appearance.webp) | [Android](and-appearance.webp) |
| Profile · Forest | [iOS](ios-profile-forest.webp) | [Android](and-profile-forest.webp) |
| Today · chế độ tối | [iOS](ios-dark.webp) | [Android](and-dark.webp) |
| Profile · chế độ tối | [iOS](ios-profile-dark.webp) | [Android](and-profile-dark.webp) |
| Chưa có ca | [iOS](ios-empty.webp) | [Android](and-empty.webp) |
| Không tải được lịch | [iOS](ios-fail.webp) | [Android](and-fail.webp) |
| Thiếu tọa độ | [iOS](ios-nosignal.webp) | [Android](and-nosignal.webp) |
| Đăng nhập | [iOS](ios-auth.webp) | [Android](and-auth.webp) |

### So sánh cùng chủ đề Forest

| Màn hình | iOS | Android |
| --- | --- | --- |
| Today | [Trước](ios-pre.webp) · [Sau](ios-forest.webp) | [Trước](pre-and.webp) · [Sau](and-forest.webp) |
| Profile | [Trước](ios-pre-Profile.webp) · [Sau](ios-profile-forest.webp) | [Sau](and-profile-forest.webp) |

Các ảnh gốc khác để so bố cục gồm Jobs [iOS](ios-pre-Jobs.webp) và [Android](pre-jobs.webp), Invoices [iOS](ios-pre-Invoices.webp) và [Android](pre-invoices.webp), [chi tiết công việc](ios-pre-job.webp) và [Settings](ios-pre-settings.webp) trên iOS. Nội dung mẫu có thể khác giữa các lần chụp.

Thử thêm Today trên Android ở [360 dp](and-360.webp) và [320 dp với chữ 200% bằng tiếng Trung giản thể](and-zh.webp). Tên việc do khách nhập vẫn giữ nguyên ngôn ngữ gốc.

## Kết quả và phạm vi kiểm tra

- Đối chiếu 53 điểm vào với 49 màn hình riêng trong mã nguồn. Các ảnh trên là mẫu đại diện. Ba tệp `AppTabBar.tsx`, `BottomTabBar.tsx` và `useDockLayout.ts` có cùng mã băm trước và sau. Thẻ Profile khớp phiên bản gốc trong Git.
- `tradie-kite-app` qua `npm run type-check` và `npm test -- --runInBand` với 693 kiểm thử thuộc 67 bộ. `npm run lint` có 0 lỗi và 18 cảnh báo.
- `packages/ui-native` qua `npm run type-check`, 448 kiểm thử thuộc 45 bộ và `npm run check:contrast` trên 14 bảng màu sáng và tối.
- Dữ liệu đọc và thao tác ghi dùng dịch vụ mô phỏng. Để hiển thị bản đồ trong bản dựng thật, cần cấu hình token công khai Mapbox và dựng lại ứng dụng. Không lưu token trong tài liệu hoặc ảnh.
- Chưa kiểm tra toàn bộ ma trận thiết bị và trạng thái trong ADR. Còn cần xác minh trên máy thật với VoiceOver, TalkBack, bàn phím ngoài, cử chỉ dock, hiệu năng, chuyển hồ sơ, mất mạng và đồng bộ lại. Chuỗi báo giá đến biên nhận và Tap to Pay cần môi trường kiểm thử tích hợp riêng.
