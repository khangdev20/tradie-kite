# AI Invoice trong bản Debug

29/12/2026 · [ADR-0130](../../decisions/2026-12-29-mobile-ai-invoice-entry.md) · TRAD-105

Ở đầu tab **Invoices**, ngay dưới tổng tiền có hàng **AI Invoice** với dòng **Draft from notes**. Khi đang tìm kiếm, đóng ô tìm kiếm trước. Nếu danh sách đang cuộn, chạm lại tab Invoices để lên đầu.

## Thử ngay trên máy

1. Mở [Invoices](ios-invoices.png) → [AI Invoice](ios-choose.png) → **Try a sample**.
2. Ở màn [Sample · No data sent](ios-sample.png), đánh dấu ghi chú mẫu. Chạm **Preview suggested line**.
3. [Kiểm tra dòng gợi ý](ios-review.png). Ba giờ công với đơn giá A$95 cho tổng A$285 trước GST. Sửa thành hai giờ, [tổng còn A$190](android-edit.png). **Close sample** đưa bạn về danh sách việc.

Ví dụ có dữ liệu cố định. Nút xem trước tính trên máy. Không gửi ghi chú, không ghi vào sổ hoá đơn, không xếp hàng đồng bộ. Màn chọn việc có thể gọi Core để tải danh sách. Thử lại được ngay cả khi [chưa có hoá đơn](ios-empty.png), [tải bị lỗi](android-error.png) hoặc [mất mạng](android-offline.png).

## Dùng với việc thử

Chọn một việc đã hoàn tất và chưa lập hoá đơn. App kiểm tra lại việc trước khi mở biểu mẫu. Chỉ dùng ghi chú giả trên hồ sơ thử được duyệt.

- Khi Core cho phép, [bước chọn ghi chú](ios-enabled.png) mở sẵn. Việc chọn ghi chú vẫn chưa gửi dữ liệu. Cần bấm **Send selected notes to OpenAI** riêng. Nếu có nhiều báo giá đã duyệt, chọn báo giá trước.
- Khi Core tắt AI, [biểu mẫu](ios-manual.png) giải thích và cho phép thêm dòng thủ công. Các điều kiện cũ về ABN, đồng bộ, hồ sơ và quyền vẫn áp dụng.
- Đã thử thêm đường **Jobs → Done → việc → Generate invoice → Draft from notes**.

## Phạm vi kiểm tra

Ảnh trong thư mục này chỉ dùng dữ liệu giả. Chạy bản Debug với trình điều hướng thật từ Today, dùng phiên thử và phản hồi Core mô phỏng trên Metro riêng. Không gọi OpenAI hoặc thay đổi cấu hình Core.

| Môi trường | Kết quả |
| --- | --- |
| iOS 27.2 Simulator, iPhone 18 Pro Max | Mở từ tab, xem và đóng mẫu, việc đủ điều kiện, Core tắt AI, danh sách rỗng, đường Jobs, quay về Invoices. [Chữ lớn](ios-large.png) hiển thị trọn mô tả. |
| Android Emulator, Pixel 9 Pro XL | Chế độ tối, [phông chữ 200%](android-large.png), tắt hoạt ảnh, bàn phím Tab và Enter, lỗi tải, chế độ máy bay, sửa số giờ và Back. Đã quan sát TalkBack đưa [tiêu điểm về AI Invoice](android-talkback.png) khi quay lại. Chưa đánh giá âm thanh đọc. |
| iPhone 13 Pro Max thật | Đã mở bản Debug hiện có và xác nhận kết nối Metro của dự án ở cổng 8081. Chưa xác nhận trực tiếp lối vào trong tab Invoices hay VoiceOver trên máy thật. |
| Kiểm tra tự động | TypeScript đạt. ESLint không có lỗi, 18 cảnh báo. Jest đạt 628/628 ca trong 64 bộ, gồm [13 ca cho lối vào](../../../tradie-kite-app/__tests__/screens/aiInvoiceEntry.test.tsx). Đã kiểm tra đổi hồ sơ, hoá đơn vừa được tạo hoặc vào hàng đợi, ghi chú chưa đồng bộ và chặn gửi tự động. |
| Bundle | Bundle JS Debug iOS của dự án có lối vào. Đã tạo và kiểm tra bundle JS với `--dev false` cho cả iOS và Android. Cả hai đều loại bỏ màn chọn thử, nhãn và dữ liệu mẫu. |
