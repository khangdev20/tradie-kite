# TRAD-156 · Thời gian tải Today trên iPhone

Đo ngày 30/12/2026 trên iPhone 13 Pro Max thật, app iOS Debug tải JavaScript từ Metro qua Wi-Fi, API phát triển trên Mac và PostgreSQL qua mạng. Dùng cùng tài khoản và lịch làm việc. Mỗi lượt đóng tiến trình rồi mở lại app. Lượt 1 của mỗi nhóm là lần đầu sau khi API khởi động lại. Lượt 2 và 3 dùng lại các kết nối của API. Cả sáu lượt đều nhận HTTP 200 cho các yêu cầu của app.

## Số đo

Ba API chính gồm `/jobs`, `/tradies/dashboard` và `/notifications`. Mốc kết thúc là lúc Fastify trả xong phản hồi cuối cùng trong nhóm, kể cả yêu cầu trùng. Hai cột thời gian dùng hai mốc bắt đầu khác nhau. Cột đầu tính từ lúc Core nhận yêu cầu đầu tiên của app. Cột sau tính từ lúc công cụ chạy iOS xác nhận app đã mở. Các số này không đo lúc màn hình vẽ xong, bản đồ tải xong hay hiệu năng bản Release.

| Phiên bản | Lượt | Từ yêu cầu đầu tiên (ms) | Từ xác nhận mở app (ms) | Lượt gọi ba API | Câu lệnh Drizzle | Byte phản hồi |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Trước | 1 | 1.450 | 3.074 | 6 | 38 | 78.702 |
| Trước | 2 | 1.081 | 2.832 | 6 | 38 | 78.702 |
| Trước | 3 | 1.019 | 2.483 | 6 | 38 | 78.702 |
| Sau | 1 | 1.572 | 3.373 | 3 | 15 | 35.294 |
| Sau | 2 | 844 | 2.606 | 3 | 15 | 35.294 |
| Sau | 3 | 881 | 2.492 | 3 | 15 | 35.294 |

Số câu lệnh tính cả các lần kiểm tra phiên và quyền trong ba API, loại trừ lệnh điều khiển giao dịch của driver. Dung lượng là tổng Content-Length, chưa gồm header. Các lần gọi bản đồ, đồng bộ, thanh toán và phân tích được tính riêng. Toàn bộ lượt mở app có 13 yêu cầu trước và 10 sau.

Trung vị từ yêu cầu đầu tiên đến phản hồi Today cuối giảm từ 1.081 xuống 881 ms. Hai lượt dùng lại kết nối giảm trung bình từ 1.050 xuống khoảng 863 ms. Lần đầu sau khi khởi động lại API chậm hơn 122 ms. Ở lần đó, khoảng chờ từ truy vấn phiên đầu đến truy vấn người dùng trên ba API là khoảng 550 ms, so với 54–73 ms khi dùng lại kết nối. Mẫu nhỏ và thời gian qua mạng biến động, chưa thể kết luận nguyên nhân của toàn bộ chênh lệch hoặc mức cải thiện lần mở đầu.

## Kiểm tra lại

- Đăng nhập bằng tài khoản thử đã có việc trong ngày. Dùng cùng bộ dữ liệu và mạng ở cả hai lần đo. Ghi thời điểm bắt đầu, đường dẫn mẫu, trạng thái, thời gian phản hồi, Content-Length và số câu lệnh Drizzle theo từng yêu cầu. Không ghi token, giá trị SQL, tọa độ hay nội dung khách hàng. Đã gỡ bộ đo tạm sau khi kiểm tra.
- Mở Today rồi chuyển sang Jobs và quay lại. Mỗi lần thực sự quay lại cần lấy dữ liệu mới. Sự kiện focus ngay khi khởi tạo không được tải lại lần hai. Kiểm tra thêm thao tác kéo để làm mới, đổi ngày và hồ sơ, phản hồi cũ về muộn và mất mạng.
- So sánh số việc, việc tiếp theo, tổng tiền và số thông báo chưa đọc với hai tài khoản độc lập. Kiểm tra trang trống, con trỏ cuối trang và các việc có cùng thời gian tạo. App vẫn tải đủ lịch để giữ dữ liệu ngoại tuyến.
