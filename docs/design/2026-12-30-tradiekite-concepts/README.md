# TradieKite · Hai hướng thiết kế cho quản lý công việc

Mở [bộ demo](index.html) trực tiếp trong trình duyệt. Chọn **So sánh** để đặt hai bản của cùng một màn cạnh nhau. Chọn **Open job** để xem chi tiết ca sửa, sau đó **Today** để quay lại. Chọn ảnh để phóng to, nhấn Esc để đóng.

[So sánh Today](today.jpg) · [So sánh chi tiết công việc](jobs.jpg)

| Hướng | Điểm khác biệt | Ảnh gốc |
| --- | --- | --- |
| A · Tại công trình | Ảnh thợ làm việc, nền trắng, vạch vàng và một nút mở việc nổi bật. Cần tính đến những ca chưa có ảnh. | [Trang chủ](a-web.webp) · [Today](a-today.webp) · [Chi tiết](a-job.webp) |
| B · Lịch di chuyển | Ghép ba điểm trên bản đồ với giờ hẹn bằng số. Bản đồ chiếm nhiều chỗ hơn khi cần đọc chi tiết ca. Màu xanh dương là lựa chọn thử nghiệm. | [Trang chủ](b-web.webp) · [Today](b-today.webp) · [Chi tiết](b-job.webp) |

## Tiêu chí so sánh

Thợ có thể nhận ra ngay ca đang làm, giờ và địa điểm của ca kế tiếp, cùng số tiền còn phải thu hay không? Ở màn chi tiết, đối chiếu ghi chú của khách và số tiền đã báo trước khi hoàn tất công việc.

## Cùng một tình huống

Lúc 9 giờ 41, thợ đang thay vòi bếp tại Paddington. Báo giá 485 AUD gồm 220 AUD vật tư, 220,91 AUD công lắp và 44,09 AUD GST. Hai việc còn lại trong ngày ở New Farm và Windsor. Phần đầu trang web A minh họa thời điểm sau khi thu tiền. Màn Today của app thể hiện lúc ca vẫn đang diễn ra.

Các hình là bản thiết kế tĩnh dùng dữ liệu mẫu. Trình xem chỉ chuyển ảnh và phóng to. Bộ demo không gọi API, định vị, đăng ký, gửi tin, đổi trạng thái công việc hay thu tiền. [Bản đồ](artwork/route.svg) chỉ minh họa thứ tự các ca. Bản web thể hiện phần đầu trang ở 1440 × 900, app ở 390 × 844. Ảnh xuất với mật độ điểm ảnh cao hơn.

## Nguồn và kiểm tra

Dùng logo và ảnh sẵn có trong [bộ nhận diện](../../../tradie-kite-web/public/brand/) và [thư viện ảnh web](../../../tradie-kite-web/public/images/stitch/). Biểu tượng theo [giấy phép Phosphor](Phosphor-LICENSE.txt). Bối cảnh dựa trên [ca mẫu trang chủ](../../decisions/2026-12-29-web-home-cta-and-app-screens.md) và [đặc tả di động](../../specs/2026-12-25-mobile-construction-style.md).

Đã thử trình xem trên Chromium và WebKit ở chiều rộng 320, 390, 820, 1024, 1366 và 1536 px. Đã kiểm tra chuyển màn, bàn phím, phóng to, thu nhỏ và các nhãn trợ năng của trình xem. Việc kiểm tra này chỉ áp dụng cho bộ demo. Chưa có thay đổi trong web hoặc ứng dụng native.

## Lưu trữ

Phương án C đã rời vòng chọn. Bản vẽ kỹ thuật làm người xem chú ý đến cấu tạo thiết bị nhiều hơn lịch làm việc và thu tiền. [Ảnh web](c-web.webp) · [Today](c-today.webp) · [Chi tiết](c-job.webp) · [Minh họa](artwork/mixer.svg)
