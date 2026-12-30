# Business Panel · Kiểm tra ba đợt ADR-0156

Ngày 30/12/2026 · [ADR-0156](../decisions/2026-12-30-business-panel-operations.md) · TRAD-179

Đã triển khai và kiểm tra cục bộ cả ba đợt. Chủ dự án duyệt trong cuộc trò chuyện, ghi nhận ở `fcda655`. Phần xây dựng và xuất bản website được giữ nguyên.

## Kết quả theo đợt

| Phạm vi | Commit | Core | API Panel | Worker nghiệp vụ | Giao diện Panel | HTTP Worker Panel |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Điều hướng, khách hàng và lịch | `5e573b2` | 481 | 93 | 13 | 133 | 1 |
| Báo giá | `64f541e` | 488 | 96 | 13 | 144 | 1 |
| Hóa đơn và báo cáo | `d8674bb` | 508 | 102 | 13 | 165 | 1 |

Các cột là số ca đạt trong từng lần chạy, có bao gồm các ca hồi quy từ đợt trước. Không cộng dồn các đợt. Bộ kiểm thử cơ sở dữ liệu không bỏ qua ca nào. Các số liệu phản ánh mã có sẵn trong từng bản sao kiểm thử, kể cả những thay đổi Core đã được tích hợp giữa các đợt.

- Chạy `npm run ci:db-tests` trên PostgreSQL 17, Redis và các vai trò giới hạn của fixture CI. Dùng cụm tạm riêng trên loopback và chạy migration trước khi thử. Lần cuối kiểm tra thêm 54 ca liên quan Panel và thanh toán sau khi đồng bộ thay đổi hợp đồng dùng chung.
- Type-check Core, contracts, UI, Panel và web đều đạt. Build contracts, UI, Next.js, OpenNext và web đều đạt. Lint Panel còn hai cảnh báo có sẵn tại `app/edit-site/Editor.tsx` và `server/routes/sites.ts`, không có lỗi. Lint web đạt.
- Web đạt 45/45 ca Chromium trong `scripts/check-web-ux.mjs`, gồm đích mặc định, đường dẫn cho phép, đích không hợp lệ và Solo.

## Những tình huống đã kiểm tra

1. **Khách hàng và lịch.** Mở Tổng quan khi chưa có website, giữ đường dẫn trực tiếp tới `/sites` và Solo tới `/billing`. Kiểm tra quyền và đổi hồ sơ, khách ngoài trang đầu, khách không tồn tại, tìm theo tên, điện thoại hoặc khu vực, thêm khách, ghi chú và lập việc từ ba điểm vào. Kiểm tra cấp phép, hạn mức, ngày đổi giờ, chuyển tuần và phân công bằng bàn phím. Các ca hồi quy bao gồm nhận yêu cầu và trả lời đánh giá.
2. **Báo giá.** Tạo, mở lại và sửa nháp, từ chối bản sửa cũ, tạo lại liên kết mà giữ nguyên hạn, nhận quyết định thử và xem việc liên kết. Nhắc dựa trên lần gửi đầu tiên, loại nháp cũ vừa gửi, thiếu mốc gửi, hết hạn, đã trả lời và mới nhắc. Thử nhóm 20 báo giá, đổi số điện thoại mà giữ nguyên số lượng, hai tab đồng thời, giờ yên tĩnh và lỗi chưa rõ kết quả gửi.
3. **Hóa đơn.** Thử quyền ở cả Panel và Core. Kiểm tra khách, ABN, GST bật/tắt, số lượng lẻ, chọn báo giá đã chấp thuận, dòng phát sinh, xem trước và xác nhận tổng tiền trước khi cấp số. Thử cấp số đồng thời, thử lại cùng khóa, đổi nội dung, mở hóa đơn có sẵn, phát hành, liên kết riêng, số dư bằng 0 và chứng từ đã hủy. Đối chiếu khoản còn nợ trên Tổng quan, Khách hàng, Payments và tin nhắc. Hóa đơn 110 AUD đã trả 10 AUD chỉ nhắc 100 AUD. Đổi số dư sau khi mở xác nhận thì phải xem lại. Kiểm tra kỳ tháng, quý, năm tài chính và thời điểm nửa đêm Sydney khi chuyển giờ mùa hè.

Các ca tích hợp chính nằm trong [panel-operations](../../tradie-kite-api/tests/integration/panel-operations.test.ts), [panel-gaps-b0](../../tradie-kite-api/tests/integration/panel-gaps-b0.test.ts), [panel-money-b2](../../tradie-kite-api/tests/integration/panel-money-b2.test.ts) và [operations phía Panel](../../tradie-kite-business/panel/server/test/operations.test.ts).

## Giao diện và giới hạn kiểm tra

- Dùng Playwright với Chromium trên bản build Next.js cục bộ, dữ liệu phiên và phản hồi `/v1` giả lập. Kiểm tra nghiệp vụ máy chủ riêng với cơ sở dữ liệu thật trong môi trường tạm. Không gửi SMS thật, tạo giao dịch thật hoặc dùng dữ liệu production.
- Kiểm tra 17 trạng thái ở mỗi chiều rộng 320, 390, 720 và 1440 px với giảm chuyển động. Dùng bàn phím để gõ liên tục, chuyển giữa các điều khiển và xác nhận phân công. Kiểm tra cây truy cập qua `ariaSnapshot()`. Không ghi nhận lỗi axe-core theo nhóm WCAG 2.0/2.1 A và AA ở 68 lần kiểm tra cuối. Không có Playwright MCP trong phiên.
- Chưa kiểm tra thủ công bằng VoiceOver, mức thu phóng thực 200% của trình duyệt hoặc thiết bị cảm ứng thật. Kiểm thử tự động không chứng nhận toàn bộ WCAG. Chưa chạy một phiên đăng nhập xuyên suốt với nhà cung cấp thật.

## Khi phát hành

Chưa push hoặc triển khai. Phối hợp cập nhật Core và API Panel để các yêu cầu tài chính có mã hồ sơ và các lệnh nhắc có xác nhận hợp lệ. Nếu chỉ cập nhật Core, bản Panel cũ có thể bị từ chối ở các thao tác này. Kiểm tra trên staging trước khi chuyển lưu lượng sang bản mới. Nếu phải lùi giao diện, giữ nguyên chứng từ và các mã chống ghi lặp ở Core.
