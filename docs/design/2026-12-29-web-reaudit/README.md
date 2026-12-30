# Rà soát lại trải nghiệm TradieKite Web

29/12/2026 · TRAD-115 · [Xem báo cáo trực quan](index.html) · [Xem số đo và cây trợ năng](evidence.md)

**Nên xử lý ba tình huống trước.** Khách cần xem được giờ đến dù bản đồ hỏng, biết chính xác mình vừa đăng đánh giá nào và nhìn thấy ô đang gõ khi dùng bàn phím. Cả ba đều tái hiện được trên Chromium và WebKit.

[ADR-0132](../../decisions/2026-12-29-web-ux-audit-fixes.md) và [ADR-0133](../../decisions/2026-12-29-web-directory-retry-match-and-payment-example.md) vẫn đạt **32/32 lượt kiểm thử hồi quy**. Đợt này kiểm tra thêm các trình duyệt thiếu WebGL, biểu mẫu phản hồi chậm, hồ sơ đã có đánh giá và menu trên máy tính. Báo cáo gồm 33 ảnh. Chưa sửa ứng dụng.

## Thứ tự xử lý đề xuất

P1 cản trở thao tác chính hoặc làm khách hiểu sai nội dung vừa công khai. P2 ảnh hưởng đến quyết định, độ dễ đọc hay khả năng tiếp cận. P3 gây bất tiện cục bộ hoặc lặp yêu cầu. Xếp hạng dựa trên tác động quan sát được. Chưa có dữ liệu về tần suất gặp lỗi ngoài thực tế.

| Mức | Màn hình | Phát hiện và ảnh | Kết quả mong muốn |
| --- | --- | --- | --- |
| P1 · 01 | /track/live | [Bản đồ lỗi làm mất cả trang theo dõi](index.html#ban-do) | Giữ giờ đến và thông tin xe khi bản đồ gặp lỗi. |
| P1 · 02 | /review | [Khách vẫn sửa được đánh giá đang gửi](index.html#dang-bai) | Khóa nội dung đánh giá trong lúc gửi. |
| P1 · 03 | /find · /match | [Menu Product che ô đang nhận bàn phím](index.html#ban-phim) | Đóng menu khi tiêu điểm chuyển sang biểu mẫu. |
| P2 · 04 | /invoice | [Hóa đơn khuyên kiểm tra nhưng vẫn nhấn mạnh nút trả tiền](index.html#hoa-don) | Ưu tiên kiểm tra trạng thái nếu chưa xác nhận được thanh toán. |
| P2 · 05 | /track/live | [Giờ đến cũ vẫn được thông báo như dữ liệu mới](index.html#tin-hieu) | Nêu thời điểm ghi nhận gần nhất khi tín hiệu bị mất. |
| P2 · 06 | / · Business insights | [Hai số tiền chồng lên nhau trên màn hẹp](index.html#so-tien) | Xếp từng số tiền cùng nhãn khi cột không đủ rộng. |
| P2 · 07 | /p/[slug] | [Điểm từng bài bị thiếu trong cây trợ năng](index.html#so-sao) | Đọc được số sao của từng đánh giá, kể cả trong hồ sơ mẫu. |
| P3 · 08 | /track/live | [Trang vẫn hỏi lại sau khi liên kết hết hạn](index.html#het-han) | Dừng tự cập nhật khi máy chủ xác nhận liên kết đã hết hạn. |
| P3 · 09 | /review | [Ô chọn số sao thấp hơn dự kiến trên WebKit](index.html#chon-sao) | Giữ chiều cao ô chọn ổn định trên hai trình duyệt. |
| P3 · 10 | /offer · /offer#fine | [Trang ưu đãi có hai lối bỏ qua và tiêu đề chưa khớp](index.html#uu-dai) | Giữ một đường tới nội dung chính và dẫn thẳng đến điều kiện giá Solo. |

## Điểm nên giữ

- **Tìm thợ.** Find giữ kết quả khi tải thêm thất bại. Nút thử lại chỉ tải trang còn thiếu và đưa tiêu điểm về kết quả. Smart Match có một nút bắt đầu, chấp nhận Enter và giữ nội dung khi quay lại.
- **Nội dung và nhận diện.** Tiêu đề Manrope trên nền ngà, chữ xanh đậm và các ví dụ về việc thay vòi nước và thu tiền tạo nhịp đọc rõ. Ví dụ thay vòi nước giữ A$485 và đổi nhãn đúng ở cả năm bước. Giữ độ nổi bật này cho số tiền, dành đủ chiều rộng cho từng giá trị.
- **Trạng thái chưa rõ kết quả.** Khi chưa xác minh được lựa chọn của khách, [báo giá chỉ yêu cầu kiểm tra](images/quote-503-chromium-390.jpg). [Trạng thái sau khi kiểm tra](images/quote-resolved-chromium-390.jpg) không cần gửi quyết định lần hai. Đây là mẫu sẵn có cho hóa đơn.

## Cách tái hiện và tiêu chí kiểm tra lại

### 01 · Bản đồ lỗi làm mất cả trang theo dõi

API trả 200 với chuyến đi đang hoạt động. Khi WebGL không khởi tạo được, khách chỉ còn “This page couldn’t load”, Reload và Back. Trong phép thử khác, WebGL hoạt động nhưng dữ liệu nền bản đồ bị chặn. Hai ghim nổi trên nền trống, chú thích vẫn mô tả vị trí như thường lệ.

**Cách thử** — Mở liên kết thử khi thợ đang di chuyển, có tọa độ và giờ đến. Chặn WebGL, sau đó thử riêng trường hợp chỉ chặn tài nguyên bản đồ. Đối chiếu với /find trên cùng trình duyệt.

**Tiêu chí** — Cô lập lỗi trong vùng bản đồ. Trong cả hai trường hợp, giữ tên, trạng thái, thông tin xe, giờ đến và nút Refresh status. Thay bản đồ lỗi bằng lời giải thích ngắn. Khi đã có bản đồ, thao tác cập nhật vẫn giữ nguyên tiêu điểm.

[Thông tin chuyến đi với dữ liệu mới · Chromium 390 px](images/track-fresh-chromium-390.jpg) · [Cùng trạng thái khi tắt WebGL · Chromium 390 px](images/no-webgl-chromium-390.jpg) · [Hai ghim khi mất nền bản đồ · Chromium 390 px](images/track-active-map-chromium-390.jpg)

[screens/TrackPage.tsx · L166–176](../../../tradie-kite-web/screens/TrackPage.tsx#L166-L176) · [screens/TrackPage.tsx · L507–525](../../../tradie-kite-web/screens/TrackPage.tsx#L507-L525) · [components/stitch/TradieMapbox.tsx · L108–129](../../../tradie-kite-web/components/stitch/TradieMapbox.tsx#L108-L129)

### 02 · Khách vẫn sửa được đánh giá đang gửi

Khi nút hiện “Publishing…”, nội dung và số sao vẫn sửa được. Yêu cầu đã gửi chứa 5 sao và lời khen, trong khi biểu mẫu chuyển sang 2 sao và lời phàn nàn. Sau HTTP 201, thông báo chung thay cả biểu mẫu. Khách không biết bản nào vừa được đăng công khai.

**Cách thử** — Chọn 5 sao và nhập “The tap was installed on time.” Nhấn Publish review, giữ phản hồi POST. Đổi sang 2 sao và nhập “The tap is still leaking.” Sau đó trả về 201. Đối chiếu dữ liệu gửi với màn hình.

**Tiêu chí** — Khóa cả hai trường và nút gửi trong lúc chờ, thông báo đang đăng qua vùng trạng thái. Nếu có thể thử lại sau lỗi, mở đúng bản đã gửi để khách chỉnh sửa. Khi thành công, xác nhận đúng số sao. Kiểm tra cả thao tác chạm và bàn phím.

[Lúc gửi, 5 sao · Chromium 390 px](images/review-send-chromium-390.jpg) · [Trong lúc chờ, màn hình đã là 2 sao · Chromium 390 px](images/review-edited-chromium-390.jpg) · [Sau phản hồi 201 · Chromium 390 px](images/review-done-chromium-390.jpg)

[app/review/ReviewForm.tsx · L18–41](../../../tradie-kite-web/app/review/ReviewForm.tsx#L18-L41) · [app/review/ReviewForm.tsx · L44–60](../../../tradie-kite-web/app/review/ReviewForm.tsx#L44-L60)

### 03 · Menu Product che ô đang nhận bàn phím

Ở 1152 px, bảng Product che toàn bộ ô nhập khu vực trên Find. Trên Smart Match ở 1440 px, bảng che 73% diện tích ô mô tả và 40% nút bắt đầu. Chữ gõ vẫn được nhận. Escape đóng menu nhưng đưa tiêu điểm ngược về Product.

**Cách thử** — Trên màn hình máy tính, đưa tiêu điểm tới Product, nhấn Enter rồi Tab qua các liên kết vào biểu mẫu. Gõ “Kitchen tap is leaking” trên Smart Match. Không dùng chuột. Thử cả 1152 và 1440 px.

**Tiêu chí** — Đóng bảng khi tiêu điểm rời cả nút mở lẫn nội dung bảng. Giữ tiêu điểm tại đích khi Tab hoặc Shift+Tab. Riêng Escape trong bảng vẫn quay về nút mở. Thử cả hai menu và kiểm tra lại hộp thoại di động.

[Find đang nhận nhập liệu ở ô khu vực · WebKit 1152 px](images/menu-find-webkit-1152.jpg) · [Smart Match đã nhận chữ khi menu còn mở · Chromium 1440 px](images/menu-focus-chromium-1440.jpg) · [Cùng nội dung sau khi nhấn Escape · Chromium 1440 px](images/menu-closed-chromium-1440.jpg)

[components/stitch/StitchHeader.tsx · L23–43](../../../tradie-kite-web/components/stitch/StitchHeader.tsx#L23-L43) · [components/stitch/StitchHeader.tsx · L73–99](../../../tradie-kite-web/components/stitch/StitchHeader.tsx#L73-L99)

### 04 · Hóa đơn khuyên kiểm tra nhưng vẫn nhấn mạnh nút trả tiền

Sau HTTP 409, lần đọc lại vẫn trả về SENT và canPay=true. Lời nhắc yêu cầu kiểm tra trước khi thử lại, nhưng “Pay $264.00 online” vẫn là nút chính. Nút kiểm tra không báo đang tải, cho phép bấm lặp và nút Pay vẫn bật sau 503. Đây là nguy cơ nhầm thao tác. Không có bằng chứng thu tiền hai lần.

**Cách thử** — Mô phỏng phiên thanh toán trả 409. Để lần tải lại trả SENT, sau đó giữ phản hồi khi nhấn Check payment status. Bấm kiểm tra lần hai, trả 503 rồi thử lại với PAID.

**Tiêu chí** — Khi giao dịch chưa rõ kết quả, dành nút chính cho Check payment status như luồng báo giá. Hiện “Checking…” và chặn lần kiểm tra lặp. Phân biệt lý do 409 để có thể mở lại thanh toán nếu an toàn. Khi PAID chỉ còn xác nhận và biên nhận.

[Cảnh báo sau 409 và nút Pay · Chromium 390 px](images/invoice-409-chromium-390.jpg) · [Kiểm tra thất bại, Pay vẫn bật · Chromium 390 px](images/invoice-503-chromium-390.jpg) · [Đối chiếu báo giá khi chưa rõ kết quả · Chromium 390 px](images/quote-503-chromium-390.jpg) · [Biên nhận sau khi đã xác nhận · Chromium 390 px](images/invoice-paid-chromium-390.jpg)

[app/invoice/CustomerInvoice.tsx · L52–71](../../../tradie-kite-web/app/invoice/CustomerInvoice.tsx#L52-L71) · [app/invoice/CustomerInvoice.tsx · L102–105](../../../tradie-kite-web/app/invoice/CustomerInvoice.tsx#L102-L105) · [app/invoice/CustomerInvoice.tsx · L154–165](../../../tradie-kite-web/app/invoice/CustomerInvoice.tsx#L154-L165)

### 05 · Giờ đến cũ vẫn được thông báo như dữ liệu mới

Lần cập nhật vị trí gần nhất cách đây 10 phút. Nhãn “Signal lost” và lời cảnh báo có mặt, nhưng con số nổi bật vẫn là “~12 min” và 2,4 km. Vùng thông báo cho công nghệ hỗ trợ chỉ có câu “Alex is about 12 minutes away.” Chú thích bản đồ mới cho thấy vị trí đã cũ 600 giây.

**Cách thử** — Trả về một chuyến COMMUTING có isStale=true, etaSeconds=720, updatedAt cách hiện tại 600 giây. Đọc vùng status, rồi cập nhật lại với vị trí mới.

**Tiêu chí** — Đặt tình trạng mất tín hiệu và tuổi dữ liệu ngay cạnh ước tính. Ghi rõ đây là ước tính lần cuối hoặc ẩn số phút nếu đã hết giá trị. Vùng status phải nói rõ sự thay đổi khi mất và có lại tín hiệu, tránh đọc lại mỗi giây.

[Mất tín hiệu nhưng vẫn hiện 12 phút · Chromium 390 px](images/track-stale-chromium-390.jpg) · [Thời gian cập nhật nằm dưới bản đồ · Chromium 390 px](images/track-no-tiles-chromium-390.jpg) · [Sau khi có lại tín hiệu · Chromium 390 px](images/track-fresh-chromium-390.jpg)

[screens/TrackPage.tsx · L345–374](../../../tradie-kite-web/screens/TrackPage.tsx#L345-L374) · [screens/TrackPage.tsx · L403–412](../../../tradie-kite-web/screens/TrackPage.tsx#L403-L412) · [screens/TrackPage.tsx · L493–498](../../../tradie-kite-web/screens/TrackPage.tsx#L493-L498)

### 06 · Hai số tiền chồng lên nhau trên màn hẹp

Trong ví dụ kinh doanh, “Paid this month” và “Outstanding” vẫn chia đôi hàng ở 320 px. Hai vùng chữ $14,820.00 và $1,240.00 chồng 29 px ở 320 px, 9 px ở 360 px. Tại 390 px chỉ còn 6 px trống. Ở minh họa Business Panel trên màn 768 px, đường chia cột cắt qua chữ số cuối.

**Cách thử** — Mở trang chủ, cuộn tới Business insights và Business Panel. Sau khi phông chữ tải xong, đo vùng chữ từng giá trị ở các chiều rộng trong phụ lục. Cuộn ngang toàn trang không phát hiện được chồng lấn trong cột.

**Tiêu chí** — Cho mỗi cặp nhãn và số xuống hàng khi thiếu chỗ trong khối. Giữ chữ số có độ rộng đều và độ đậm hiện tại. Tại 320–430 px và 768 px, cả hai số phải nằm trọn trong cột, có khoảng cách và không chạm đường phân cách.

[Chồng 29 px trên màn 320 px · Chromium 320 px](images/insights-chromium-320.jpg) · [Chồng 9 px trên màn 360 px · WebKit 360 px](images/money-webkit-360.jpg) · [Cách nhau 6 px trên màn 390 px · Chromium 390 px](images/insights-chromium-390.jpg) · [Đường chia cột cắt số 0 · Chromium 768 px](images/dashboard-chromium-768.jpg)

[app/(landing)/page.tsx · L368–392](../../../tradie-kite-web/app/%28landing%29/page.tsx#L368-L392) · [app/(landing)/page.tsx · L539–553](../../../tradie-kite-web/app/%28landing%29/page.tsx#L539-L553)

### 07 · Điểm từng bài bị thiếu trong cây trợ năng

Màn hình có hai bài 5 sao và 2 sao. Cây trợ năng có điểm trung bình 3,5, ngày và lời nhận xét nhưng không có số sao từng bài. Cả hồ sơ mẫu lẫn hồ sơ có dữ liệu thử đều đặt aria-label trên span không có vai trò phù hợp. axe đánh dấu aria-prohibited-attr.

**Cách thử** — Mở mục Verified customer reviews của hồ sơ có bài đánh giá và hồ sơ mẫu Dave. So sánh các biểu tượng với từng article trong cây trợ năng. Chạy lại với hồ sơ trống để xác nhận sự khác biệt.

**Tiêu chí** — Thêm nội dung văn bản có thể đọc như “5 out of 5 stars” cho từng bài và ẩn các biểu tượng trang trí khỏi cây trợ năng. Kiểm tra điểm từng bài xuất hiện đúng một lần, điểm trung bình vẫn riêng và không còn lỗi axe tương ứng.

[Hồ sơ thử với hai điểm khác nhau · WebKit 390 px](images/profile-stars-webkit-390.jpg) · [Ba bài trên hồ sơ mẫu có sẵn · Chromium 390 px](images/sample-stars-chromium-390.jpg)

[screens/PublicProfilePage.tsx · L309–311](../../../tradie-kite-web/screens/PublicProfilePage.tsx#L309-L311) · [screens/PublicProfilePage.tsx · L337–340](../../../tradie-kite-web/screens/PublicProfilePage.tsx#L337-L340)

### 08 · Trang vẫn hỏi lại sau khi liên kết hết hạn

Khách đã được hướng dẫn xin liên kết mới nhưng trình duyệt tiếp tục gửi yêu cầu sau 10 và 20 giây. Cả 404 lẫn 410 đều lặp lại. Cấu hình retry loại lỗi này, còn refetchInterval vẫn trả 10 giây nếu chưa có dữ liệu.

**Cách thử** — Dùng liên kết thử đúng định dạng, lần lượt mô phỏng 404 rồi 410 trong hai lần mở độc lập. Giữ tab ở phía trước 21 giây, chỉ đếm GET tới /public/track/live.

**Tiêu chí** — Tắt cập nhật định kỳ khi kết quả là 404 hoặc 410 theo ADR-0055. Trong 21 giây giữ nguyên trang, mỗi liên kết chỉ được đọc một lần. Lỗi tạm thời vẫn có đường thử lại và chuyến đi đang hoạt động vẫn tự cập nhật.

[Màn hình hết hạn đã hướng dẫn đúng · Chromium 390 px](images/track-gone-chromium-390.jpg)

[screens/TrackPage.tsx · L80–86](../../../tradie-kite-web/screens/TrackPage.tsx#L80-L86) · [screens/TrackPage.tsx · L286–296](../../../tradie-kite-web/screens/TrackPage.tsx#L286-L296) · [screens/TrackPage.tsx · L313–334](../../../tradie-kite-web/screens/TrackPage.tsx#L313-L334)

### 09 · Ô chọn số sao thấp hơn dự kiến trên WebKit

Phần chọn số sao cao 25 px trong WebKit và 48 px trong Chromium. Nhãn bao ngoài lớn hơn, nên riêng số đo này chưa đủ kết luận về toàn bộ vùng chạm. Ô nhìn thấy thấp hơn mức 44 px của dự án và dễ bị bỏ qua khi đặt cạnh ô nhận xét.

**Cách thử** — Mở biểu mẫu trống ở 320, 390, 768 và 1440 px. Đo riêng select bằng getBoundingClientRect và đối chiếu nhãn bao quanh trên cả hai trình duyệt.

**Tiêu chí** — Giữ điều khiển chọn gốc và nhãn liên kết. Bảo đảm phần chọn nhìn thấy cao ít nhất 44 px, hướng tới 48 px như thiết kế. Kiểm tra lại trên iPhone thật, với bàn phím và khi phóng to chữ.

[WebKit, ô chọn cao 25 px · WebKit 390 px](images/rating-webkit-390.jpg) · [Chromium, ô chọn cao 48 px · Chromium 390 px](images/rating-chromium-390.jpg)

[app/review/ReviewForm.tsx · L46–52](../../../tradie-kite-web/app/review/ReviewForm.tsx#L46-L52)

### 10 · Trang ưu đãi có hai lối bỏ qua và tiêu đề chưa khớp

Hai lần Tab đầu lần lượt tới “Skip to main content” và “Skip to content”, cùng đích #main. Từ bảng giá, “Check offer terms” đưa đến “Everything in Solo”. Điều kiện giá nằm dưới năm tính năng. Đầu trang cũng đổi từ menu ba gạch sang dấu ba chấm và tiêu đề từ Manrope sang Inter.

**Cách thử** — Mở /offer rồi Tab hai lần. Sau đó đi từ bảng giá trang chủ qua Check offer terms ở 390 px và đối chiếu nội dung đầu tiên tại #fine. Liên kết hoạt động và giá vẫn đúng.

**Tiêu chí** — Dùng một liên kết bỏ qua ở cấp bố cục. Giữ tên và cách mở menu quen thuộc. Đặt tiêu đề riêng cho điều kiện giá và cho #fine trỏ tới tiêu đề đó. Khi mở từ bảng giá, khách phải thấy ngay giá ưu đãi, thời hạn và giá chuẩn.

[Lần Tab đầu · Chromium 390 px](images/offer-skip-0-chromium-390.jpg) · [Lần Tab thứ hai, cùng điểm đến · Chromium 390 px](images/offer-skip-1-chromium-390.jpg) · [Vị trí mở từ bảng giá · Chromium 390 px](images/offer-arrival-chromium-390.jpg)

[app/layout.tsx · L71–74](../../../tradie-kite-web/app/layout.tsx#L71-L74) · [components/ds/SiteHeader.tsx · L49–56](../../../tradie-kite-web/components/ds/SiteHeader.tsx#L49-L56) · [app/offer/page.tsx · L24–40](../../../tradie-kite-web/app/offer/page.tsx#L24-L40) · [app/offer/page.tsx · L92–118](../../../tradie-kite-web/app/offer/page.tsx#L92-L118)

## Phạm vi và giới hạn

Áp dụng [frontend-design](../../../.agents/skills/frontend-design/SKILL.md) cho thứ bậc thông tin, kiểu chữ, độ rộng và tính nhất quán theo [ADR-0076](../../decisions/complete/2026-12-21-tradiekite-web-stitch-redesign.md). Áp dụng [anti-ui-slop](../../../.agents/skills/anti-ui-slop/SKILL.md) để đối chiếu nhiệm vụ của thợ và khách với nút chính, trạng thái trống, chờ, lỗi, phục hồi và thành công.

Bản production chạy cục bộ. Dùng dữ liệu mẫu của trang và phản hồi API giả lập, không đăng đánh giá, gửi yêu cầu dịch vụ, đổi báo giá hay thanh toán thật. Kiểm tra bằng Playwright, ảnh, cây trợ năng và axe. Chưa thử trình đọc màn hình hay thiết bị di động vật lý. Chưa kiểm tra bên trong Business Panel sau chuyển hướng đăng nhập.

[Phụ lục đo kiểm](evidence.md) · [Đợt đánh giá đầu](../2026-12-29-web-audit/README.md) · [Xác minh ADR-0132](../2026-12-29-web-ux-verification/README.md) · [Xác minh ADR-0133](../2026-12-29-web-focused-review/README.md)
