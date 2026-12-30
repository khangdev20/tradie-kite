# Kiểm chứng ADR-0133 · Find, Smart Match và ví dụ thanh toán

Ngày 29/12/2026 · TRAD-114 · [Quyết định A](../../decisions/2026-12-29-web-directory-retry-match-and-payment-example.md) · [Cây trợ năng](accessibility.md) · [Kiểm thử hồi quy](../../../tradie-kite-web/scripts/check-web-ux.mjs)

## Kết quả

| Tình huống | Hành vi đã kiểm tra | Trước khi sửa |
| --- | --- | --- |
| Find trả 503 ở trang hai | Giữ hai hồ sơ đã tải, bộ lọc và ghim đang chọn. Chỉ hiện một nút “Retry loading more”. Khi thử lại, số hồ sơ đi từ 2 → 2 → 4 và offset đi từ 0 → 2 → 2. | [Hai thẻ biến mất](images/list-503-390.jpg) |
| Smart Match | Một nút “Start Smart Match” mở bước 1 bằng chạm hoặc Enter. Mô tả được giữ khi quay lại. “Browse local tradies” mở danh bạ. Tìm thợ chỉ chạy sau “Show matches” ở bước 4. | [Hai nút bắt đầu](images/match-1440.jpg) |
| Ví dụ thay vòi nước | Giữ A$485 và GST ở cả năm bước. Nhãn lần lượt là “Estimated total”, “Quote total”, “Agreed total”, “Invoice total” và “Amount paid”. | [Nhãn ước tính khi đã trả tiền](images/paid-390.jpg) |

## Ảnh sau khi sửa

Ảnh Chromium theo cùng ba kích thước của đợt đánh giá TRAD-113. Ảnh ban đầu nằm trong thư mục `images`.

| Trạng thái | 320 × 640 | 390 × 844 | 1.440 × 900 |
| --- | --- | --- | --- |
| Find trước khi tải thêm | [320 px](after/list-320.jpg) | [390 px](after/list-390.jpg) | [1440 px](after/list-1440.jpg) |
| Giữ kết quả khi lỗi 503 | [320 px](after/list-503-320.jpg) | [390 px](after/list-503-390.jpg) | [1440 px](after/list-503-1440.jpg) |
| Tiêu điểm tại thẻ mới | [320 px](after/list-recovered-320.jpg) | [390 px](after/list-recovered-390.jpg) | [1440 px](after/list-recovered-1440.jpg) |
| Bắt đầu Smart Match | [320 px](after/match-320.jpg) | [390 px](after/match-390.jpg) | [1440 px](after/match-1440.jpg) |
| Mô tả tại bước 1 | [320 px](after/first-step-320.jpg) | [390 px](after/first-step-390.jpg) | [1440 px](after/first-step-1440.jpg) |
| Xác nhận thanh toán mẫu | [320 px](after/paid-320.jpg) | [390 px](after/paid-390.jpg) | [1440 px](after/paid-1440.jpg) |

## Trạng thái và khả năng truy cập

- **Find** giữ kết quả của đúng truy vấn khi gặp lỗi mạng tạm thời, HTTP 408, 429 hoặc 5xx ở trang kế tiếp. Đổi bộ lọc, lỗi trang đầu và 403 đều không hiện lại thẻ cũ. Thử thêm trang có hồ sơ trùng, trang cuối rỗng, phản hồi cũ đến muộn, từ chối vị trí và trường hợp bản đồ không tải được.
- Khi chờ, nút báo “Loading more tradies…” và chặn nhấn lặp. Khi lỗi, một thông báo `alert` giải thích tình trạng cho nút thử lại qua `aria-describedby`. Khi thành công, vùng `status` thông báo số thẻ mới. Tiêu điểm tới tên thợ đầu tiên vừa thêm hoặc thông báo hết kết quả.
- [Ghim được chọn khi lỗi](after/pin-chromium-320-503.jpg) · [Sau khi phục hồi trên WebKit](after/pin-webkit-320-ok.jpg) · [Quay lại từ hồ sơ với bảng thu gọn](after/pin-chromium-390-return.jpg). Nếu bước khôi phục trang hai thất bại, danh sách mở để người dùng chủ động thử lại. Chuỗi offset 0 → 2 → 0 → 2 → 2 gồm cả lần mở danh sách đầu và lần quay lại. Tiêu điểm cuối cùng về hồ sơ đã mở. Ở 320 px, các ghim có tọa độ gần nhau vẫn có thể chồng lên nhau. Từng hồ sơ luôn có đường dẫn riêng trong danh sách.
- **Smart Match** đã kiểm tra mô tả trống, có chữ, chọn nghề từ lối tắt, Back, danh sách rỗng, lỗi và kết quả thành công. Nút bắt đầu cao 48 px, liên kết duyệt danh bạ cao 44 px. Ô chọn nghề cao 44 px trên Find và 48 px trong Smart Match. Mô tả không có trong nội dung tìm thợ, URL hay bộ nhớ lưu trữ của trình duyệt. Không tạo yêu cầu hay giao dịch thật.
- **Ví dụ thanh toán** dùng phím mũi tên, Home và End trên desktop, Enter và Space trên điện thoại. Đã đối chiếu đủ năm nhãn và quay lại bước đầu trên cả Chromium và WebKit.

## Môi trường và giới hạn

- `npm run type-check`, `npm run lint` và `npm run build` đều thành công trong `tradie-kite-web`. Next.js còn cảnh báo `metadataBase` cho ảnh chia sẻ mạng xã hội.
- Bộ hồi quy gồm 16 ca trên mỗi trình duyệt, đạt 32/32 lượt. Tám ca mới bổ sung cho [đợt kiểm tra ADR-0132](../2026-12-29-web-ux-verification/README.md). Chạy trên máy có Playwright và trình duyệt tương ứng bằng `WEB_TEST_ORIGIN=http://127.0.0.1:4319 BROWSER=chromium node --test scripts/check-web-ux.mjs`, đổi `BROWSER=webkit` cho lượt thứ hai.
- Dùng Playwright chặn yêu cầu API để mô phỏng dữ liệu phân trang, lỗi và độ trễ. Kiểm tra Mapbox GL với lớp nền thử, bổ sung 768 × 1.024 và 1.024 × 768 cho thao tác thu gọn và mở rộng. Kiểm tra riêng với API cục bộ thật trên Chromium cho thấy `/`, `/match` và `/find` trả 200. Danh bạ hiển thị một hồ sơ công khai và một ghim.
- Đã phóng to 200% trong một phiên Chrome for Testing riêng. Chiều rộng hiển thị giảm từ 1.440 còn 720 CSS px, không có thanh cuộn ngang trong các trạng thái đã thử. [Thử lại](after/zoom-retry.jpg) · [Smart Match](after/zoom-match.jpg) · [Đã thanh toán](after/zoom-paid.jpg).
- 48 lượt axe gồm 36 lượt cho sáu trạng thái trong bảng, tám lượt cho bản đồ và bốn lượt ở mức zoom 200%. Không ghi nhận vi phạm tự động. Một số kiểm tra ARIA và độ tương phản cần đánh giá thủ công. Đã kiểm tra cây trợ năng bằng Playwright `ariaSnapshot()`, bàn phím, chạm giả lập và chế độ giảm chuyển động. Môi trường không có Playwright MCP. Chưa thử VoiceOver hay cảm ứng trên thiết bị thật.
