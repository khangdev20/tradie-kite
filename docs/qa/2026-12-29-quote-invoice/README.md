# Đợt 6 · Từ báo giá đến thu tiền

Ngày 29/12/2026, Brisbane · [ADR-0124](../../decisions/2026-12-28-accepted-quote-to-payment.md) · TRAD-93

## Đối chiếu trên điện thoại giả lập

Mở màn lập hóa đơn với báo giá thử gồm 1,5 giờ công × 50 AUD và 2 van × 12,50 AUD. Thêm 0,5 giờ công × 95 AUD bằng bàn phím số. Kiểm tra lại ba dòng trên màn ký.

| Bước | Kết quả | iPhone 14 Plus | Pixel 9 |
| --- | --- | --- | --- |
| Báo giá đã duyệt | 110,00 AUD gồm 10,00 AUD GST | [Ảnh](ios-accepted.png) | [Ảnh](android-accepted.png) |
| Thêm 47,50 AUD trước thuế | 147,50 AUD + 14,75 AUD GST | [Ảnh](ios-extra.png) | [Ảnh](android-extra.png) |
| Khách kiểm tra trước khi ký | 162,25 AUD | [Ảnh](ios-signature.png) | [Ảnh](android-signature.png) |

Màn hình thật của app chạy với phản hồi API mô phỏng cục bộ. Maestro đã kiểm tra số tiền trên iOS. Android sử dụng bàn phím của máy giả lập. Ở [cỡ chữ trợ năng trên iOS](ios-large.png), tên hạng mục được dùng trọn chiều ngang và giá nằm bên dưới.

## Kiểm thử tự động

- Core đạt 371/371 trong 70 bộ kiểm thử trên PostgreSQL và Redis tách biệt. Ca tích hợp đi từ duyệt báo giá đến lên lịch, hoàn thành việc, phát hành hóa đơn, ghi nhận tiền mặt và kiểm tra biên nhận đã thanh toán. Gửi lại bản nháp có số lượng 1,005 vẫn trả về cùng hóa đơn 111,11 AUD.
- Mobile đạt 581/581 trong 59 bộ kiểm thử. Có kiểm tra chọn một trong nhiều báo giá, thay đổi GST, chặn sai số tiền trước khi ký, chuyển sang thu tiền và khôi phục ngoại tuyến đúng công việc, quyền và doanh nghiệp. Bài kiểm thử Today phụ thuộc giờ địa phương từng lỗi trước 00:15. Chạy lại toàn bộ sau 00:15 đã đạt.
- Kiểm tra kiểu dữ liệu của Core, contracts và app đều đạt. Đã tạo lại OpenAPI. Lint app có 0 lỗi, 18 cảnh báo.

Chưa kiểm tra trên máy thật với VoiceOver hoặc TalkBack. Không thu tiền qua nhà cung cấp, không chạy migration hay phát hành lên môi trường từ xa.
