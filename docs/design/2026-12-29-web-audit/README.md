# Đánh giá UI/UX của TradieKite Web ngày 29/12/2026

[Mở báo cáo trực quan với 38 ảnh](index.html) · [Skill frontend-design](../../../.agents/skills/frontend-design/SKILL.md) · [Quyết định về giao diện web](../../decisions/complete/2026-12-21-tradiekite-web-stitch-redesign.md)

**Nên sửa menu di động trước.** Tám liên kết có trong cây trợ năng nhưng vùng hiển thị cao 0 px trên Chromium và WebKit. Tiếp theo, chỉnh các liên kết chọn sai nghề và giữ lại kết quả khi khách xem hồ sơ rồi quay lại. Bảng dưới đây xếp theo mức ảnh hưởng dự kiến đến thao tác. Chưa có dữ liệu để định lượng tỷ lệ bỏ cuộc.

## Các phát hiện

P1 làm gián đoạn thao tác hoặc mất lựa chọn. P2 ảnh hưởng đến mức dễ hiểu, khả năng tiếp cận hoặc quãng đường đến thao tác tiếp theo. Các thay đổi được đề xuất đều chưa triển khai.

| Ưu tiên | Tình huống | Ảnh kiểm chứng | Vị trí chính |
| --- | --- | --- | --- |
| P1 | [Menu trên điện thoại](index.html#menu) | [Ảnh 1](images/menu-chromium-390.jpg) · [Ảnh 2](images/menu-webkit-390.jpg) | [StitchHeader.tsx dòng 73](../../../tradie-kite-web/components/stitch/StitchHeader.tsx#L73) |
| P1 | [Nhãn nghề và truy vấn](index.html#nganh) | [Ảnh 1](images/nav-industries.jpg) · [Ảnh 2](images/landscaping-stable.jpg) | [FindClient.tsx dòng 24–30](../../../tradie-kite-web/app/find/FindClient.tsx#L24-L30) |
| P1 | [Quay lại từ hồ sơ](index.html#quay-lai) | [Ảnh 1](images/search-before.jpg) · [Ảnh 2](images/search-after.jpg) | [PublicProfilePage.tsx dòng 83–93](../../../tradie-kite-web/screens/PublicProfilePage.tsx#L83-L93) |
| P2 | [Đăng ký và đăng nhập](index.html#tai-khoan) | [Ảnh 1](images/join-390.jpg) · [Ảnh 2](images/signin-390.jpg) | [page.tsx dòng 21–81](../../../tradie-kite-web/app/join/page.tsx#L21-L81) |
| P2 | [Thanh lọc trên màn hẹp](index.html#bo-loc) | [Ảnh 1](images/find-filtered-1024.jpg) · [Ảnh 2](images/find-short.jpg) | [FindClient.tsx dòng 245–308](../../../tradie-kite-web/app/find/FindClient.tsx#L245-L308) |
| P2 | [So sánh và gửi yêu cầu](index.html#hanh-dong) | [Ảnh 1](images/results-390.jpg) · [Ảnh 2](images/selected-390.jpg) | [MatchResults.tsx dòng 233–258](../../../tradie-kite-web/app/match/MatchResults.tsx#L233-L258) |
| P2 | [Ví dụ trên trang chủ](index.html#trang-chu) | [Ảnh 1](images/after-click-390.jpg) · [Ảnh 2](images/highlight-390.jpg) | [HomepageInteractive.tsx dòng 109–172](../../../tradie-kite-web/components/stitch/HomepageInteractive.tsx#L109-L172) |
| P2 | [Bảng so sánh gói](index.html#gia) | [Ảnh 1](images/plans-390.jpg) · [Ảnh 2](images/table-320.jpg) | [page.tsx dòng 799–850](../../../tradie-kite-web/app/%28landing%29/page.tsx#L799-L850) |
| P2 | [Bàn phím và trạng thái](index.html#tro-nang) | [Ảnh 1](images/forgot-390.jpg) · [Ảnh 2](images/track-390.jpg) | [layout.tsx dòng 69–74](../../../tradie-kite-web/app/layout.tsx#L69-L74) |
| P2 | [Liên kết chân trang](index.html#chan-trang) | [Ảnh 1](images/footer-390.jpg) · [Ảnh 2](images/tokens-390.jpg) | [StitchFooter.tsx dòng 15–60](../../../tradie-kite-web/components/stitch/StitchFooter.tsx#L15-L60) |

## Số đo trên giao diện

Các vị trí dưới đây tính từ đầu trang, làm tròn theo pixel CSS. “Request a job” được đo trên hồ sơ thử có giới thiệu ngắn, vùng phục vụ, chưa có đánh giá và khung bản đồ dự phòng. Số đo sẽ thay đổi theo nội dung hồ sơ.

| Khung nhìn | First name ở /join | Số điện thoại ở /sign-in | Request a job trên hồ sơ | Tiêu đề bảng giá trên trang chủ |
| --- | ---: | ---: | ---: | ---: |
| 320 × 640 | 1089 | 908 | 1739 | 12453 |
| 390 × 844 | 1030 | 870 | 1619 | 11187 |
| 768 × 1024 | 829 | 854 | 1456 | 9023 |
| 1024 × 768 | 287 | 852 | 740 | 7189 |
| 1440 × 900 | 293 | 406 | 740 | 6867 |

## Cách tái hiện ba vấn đề ưu tiên

1. Ở 390 × 844, mở trang chủ và bấm **Open navigation menu**. Hộp thoại cao 80 px, danh sách cao 0 px. Tab có thể ra khỏi hộp thoại. Khi tạm bỏ hiệu ứng làm mờ nền trên header trong trình duyệt, hai chiều cao trở thành 844 và 578 px. Không thay đổi CSS trong repo.
2. Mở **Industries** và chọn Landscaping, Building hoặc General maintenance. Bộ lọc hiển thị General trade và truy vấn gửi `trade=OTHER`. Năm nghề còn lại trong nhóm này có mã riêng. Số kết quả tìm kiếm trong ảnh chỉ minh họa giao diện với dữ liệu thử.
3. Tìm Plumbing tại Paddington và sắp xếp theo Highest rated. Chọn View profile rồi **Back to Find a Tradie**. Cả ba lựa chọn bị đặt lại. Nút Back của trình duyệt giữ chúng trên luồng Find. Riêng với Smart Match, đi hết bốn bước, chọn View profile rồi dùng Back của trình duyệt sẽ trở lại màn mở đầu và mất mô tả đã nhập.

## Điểm nên giữ

- Hình người thợ bên xe bán tải và một việc thay vòi nước trị giá $485 xuyên suốt ví dụ giúp người dùng hiểu sản phẩm. Giữ màu xanh, nền ngà và nút vàng có chữ đậm. Có thể thử gộp hai thông báo cùng số tiền ở phần đầu.
- Khi người dùng gửi biểu mẫu đăng ký trống, tiêu điểm trở về ô đầu tiên bị thiếu. Bàn phím đổi được phương thức đăng nhập, các bước ví dụ và mở mục hỏi đáp. Chế độ giảm chuyển động tắt cuộn mượt.
- Luồng Smart Match chuyển mô tả, khu vực và thời gian sang biểu mẫu cho đúng thợ. Biên nhận nói rõ đang chờ phản hồi. Báo giá cần một bước xác nhận nữa, tách riêng khỏi thanh toán hóa đơn.

## Phạm vi kiểm tra

- Bản production cục bộ của `tradie-kite-web` tại `4002086`. Chạy thành công `npm run type-check`, `npm run lint` và `npm run build`. Build cảnh báo thiếu `metadataBase` cho ảnh chia sẻ khi chạy cục bộ.
- 84 lượt kiểm tra bố cục ban đầu trên Chromium. Mỗi khung 390 × 844 và 1440 × 900 có 24 trạng thái. Mỗi khung 320 × 640, 768 × 1024 và 1024 × 768 có 12 trạng thái. Kiểm tra bổ sung ở khung thấp và một số chiều rộng trung gian. Dùng WebKit để đối chiếu menu và một số thao tác biểu mẫu.
- 69 lượt quét axe-core 4.13.0 gồm 48 trạng thái ban đầu trên hai khung chính, 20 lượt trong luồng Smart Match, yêu cầu việc và báo giá, cùng một lượt kiểm tra lỗi đăng ký. Các vấn đề tự động ghi nhận nằm ở khôi phục mật khẩu, hồ sơ không tồn tại và trang theo dõi mẫu. Đã xem cây trợ năng Playwright và thử bàn phím. Chưa kiểm thử bằng trình đọc màn hình trên thiết bị thật.
- Dùng dữ liệu giả lập trong trình duyệt cho các tác vụ phụ thuộc API. Không gửi yêu cầu việc, mã xác minh hay thanh toán thật. Bản đồ dùng trạng thái dự phòng khi không có khóa Mapbox. Kết quả không xác minh GPS, dữ liệu thực tế, thuật toán ghép thợ hay xử lý phía máy chủ.

Đối chiếu với [phạm vi phát hành](../../decisions/2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [đăng nhập](../../decisions/2026-12-01-web-sign-in-design-system.md), [Brand Pack 01A](../../decisions/2026-12-21-tradiekite-brand-pack-01a.md), [danh bạ](../../decisions/2026-12-23-find-tradie-api-wiring.md), [yêu cầu việc](../../decisions/2026-12-23-find-tradie-publication-and-job-requests.md), [Smart Match](../../decisions/2026-12-25-smart-match-live-ranking-and-availability.md), [báo giá](../../decisions/2026-12-28-quotes-and-customer-decisions.md) và [thanh toán](../../decisions/2026-12-28-invoice-payment-links-and-receipts.md).
