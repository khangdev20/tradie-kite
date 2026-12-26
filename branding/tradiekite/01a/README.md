# TradieKite · 01A Lift

Mở Preview.png để so sánh các phiên bản. Đây là bộ tài sản độc lập, chưa cài vào app hoặc website.

## Chọn đúng file

- **01-Logos** gồm horizontal (ngang), stacked (xếp dọc), mark (cánh diều) và wordmark (chữ TradieKite). Dùng on-light trên nền sáng, on-dark trên nền tối. Đuôi mono dành cho in một màu. SVG giữ nét khi phóng lớn, PNG có nền trong suốt.
- **02-App-Icon** gồm bản gốc SVG và PNG nền xanh hình vuông từ 32 đến 1024 px. Hệ điều hành sẽ tự tạo góc bo.
- **03-iOS** chứa AppIcon.appiconset và Contents.json. Sao lưu bộ icon cũ trước khi đưa thư mục này vào Assets.xcassets. Kiểm tra tên bộ icon trong App Icons Source của target.
- **04-Android** gồm ảnh Google Play 512 px và thư mục res. Khi tích hợp, đối chiếu các tài nguyên trùng tên trong app/src/main/res. Dùng @mipmap/ic_launcher và @mipmap/ic_launcher_round. Android 26+ có lớp nền và biểu tượng riêng, Android 33+ thêm lớp đơn sắc.
- **05-Web** gồm favicon, apple-touch-icon và manifest. Mẫu head.html giả định tài sản đặt ở thư mục gốc website. Nếu website có manifest riêng, ghép các mục icons vào manifest hiện tại.
- **06-Social** gồm avatar, ảnh chia sẻ liên kết và logo cho chữ ký email. Ảnh chia sẻ dùng tradiekite.com.au. Nên hiển thị chữ ký rộng khoảng 165–220 px.
- **07-Brand** chứa màu ở định dạng CSS và JSON.

## Quy ước đề xuất

Viết TradieKite với chữ T và K hoa. Logo dùng Avenir Next Bold đã chuyển thành đường vector. Không cần cài font để hiển thị logo. Bộ này không kèm file font.

Ưu tiên logo ngang. Chừa khoảng trống xung quanh ít nhất bằng nửa chiều cao chữ T. Khi khung ngang dưới 120 px, dùng riêng cánh diều. Giữ nguyên tỷ lệ, góc nghiêng và hai mảng màu.

Dùng Forest #104B38 với Ivory #FFFDF2. Cánh diều dùng Gold #FFCB4B trên nền tối và Amber #EFAE22 trên nền sáng theo mẫu 01A. Tránh chữ vàng trên nền trắng. Dùng alt="TradieKite" nếu logo là nội dung duy nhất của liên kết về trang chủ. Để alt="" khi tên đã có bên cạnh.

Sau khi tích hợp, kiểm tra icon thật trên màn hình chính, giao diện tối, launcher Android có mặt nạ tròn và bản build phát hành.
