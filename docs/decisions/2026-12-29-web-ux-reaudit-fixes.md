# ADR-0134 · Khắc phục 10 vấn đề UI/UX sau lần rà soát lại TradieKite Web

**Status:** `STATUS: PENDING_HUMAN_APPROVAL`

## Decisions for review

- [ ] 01 · Giữ thông tin chuyến đi và nút cập nhật khi bản đồ không hoạt động.
- [ ] 02 · Khóa số sao, nhận xét và nút đăng trong khi gửi đánh giá công khai.
- [ ] 03 · Đóng menu trên máy tính khi tiêu điểm rời nhóm điều hướng đang mở.
- [ ] 04 · Ưu tiên kiểm tra trạng thái hóa đơn khi chưa rõ kết quả thanh toán.
- [ ] 05 · Khi mất tín hiệu, thay ước tính trực tiếp bằng thời điểm cập nhật vị trí gần nhất.
- [ ] 06 · Cho các cặp nhãn và số tiền trên trang chủ xuống hàng theo chiều rộng thực tế.
- [ ] 07 · Cung cấp điểm của từng bài đánh giá cho trình đọc màn hình.
- [ ] 08 · Dừng truy vấn tự động khi liên kết theo dõi trả 404 hoặc 410.
- [ ] 09 · Giữ ô chọn số sao gốc và tăng chiều cao hiển thị trên WebKit.
- [ ] 10 · Thống nhất điều hướng trang ưu đãi và đưa `/offer#fine` đến đúng điều kiện giá Solo.

## Serious impacts

- [ ] Khách có thể khởi tạo lại thanh toán khi giao dịch trước chưa rõ kết quả. Chỉ đọc lại trạng thái khi kiểm tra, chỉ hiển thị biên nhận khi Core xác nhận `PAID`.
- [ ] Khách có thể đăng công khai nội dung khác với bản đang nhìn thấy. Cố định nội dung đã gửi, chặn gửi lặp và chỉ xác nhận khi máy chủ ghi nhận thành công.
- [ ] Khách có thể dựa vào giờ đến đã cũ hoặc mất toàn bộ thông tin chuyến đi. Tách trạng thái bản đồ khỏi dữ liệu chuyến đi và thông báo mất tín hiệu cả bằng chữ lẫn vùng thông báo trợ năng.
- [ ] Thợ có thể bị lộ vị trí sau khi liên kết hết hiệu lực. Gỡ bản đồ, xóa dữ liệu chuyến đi khỏi giao diện và dừng cập nhật cho liên kết đó.
- [ ] Người dùng bàn phím có thể nhập vào trường bị che. Đóng bảng điều hướng đúng lúc và giữ tiêu điểm tại trường vừa chuyển đến.

## Metadata

- **Date created** 2026-12-29
- **Scope of impact** `tradie-kite-web` · Hồ sơ quyết định TRAD-116 · [Báo cáo TRAD-115](../design/2026-12-29-web-reaudit/README.md) · [Báo cáo trực quan](../design/2026-12-29-web-reaudit/index.html) · [Số đo và cây trợ năng](../design/2026-12-29-web-reaudit/evidence.md).
- **Related spec** [Đặc tả sản phẩm](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [thành phần giao diện](../specs/2026-11-30-ui-component-system-greenfield.md), [Design System v2](../web_design_system_v2_spec.md), [quyền truy cập](../specs/2026-11-30-auth-flow.md).
- **Related decisions** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0055](complete/2026-12-13-customer-live-tracking-completion.md), [ADR-0076](complete/2026-12-21-tradiekite-web-stitch-redesign.md), [ADR-0094](2026-12-26-isolate-customer-payment-prototypes.md), [ADR-0096](2026-12-26-customer-link-purpose-and-expiry.md), [ADR-0120](2026-12-28-quotes-and-customer-decisions.md), [ADR-0122](2026-12-28-invoice-payment-links-and-receipts.md), [ADR-0132](2026-12-29-web-ux-audit-fixes.md), [ADR-0133](2026-12-29-web-directory-retry-match-and-payment-example.md).

## 1. Context & Problem to Solve

Bộ hồi quy sau ADR-0132 và ADR-0133 đạt 16/16 ca trên từng trình duyệt Chromium và WebKit. Khi mở rộng sang mạng chậm, lỗi bản đồ, điều hướng bằng bàn phím và hồ sơ có đánh giá, TRAD-115 ghi nhận thêm 3 vấn đề P1, 4 P2 và 3 P3. Dùng `frontend-design` để đánh giá thứ bậc thông tin và khả năng đọc, kết hợp `anti-ui-slop` để kiểm tra hành động chính khi chờ, lỗi và phục hồi.

Kết quả đến từ bản production cục bộ với dữ liệu mẫu và phản hồi API giả lập. Trong 176 lượt quét axe, 12 lượt cùng phát hiện một lỗi ở số sao từng bài. Mức ưu tiên dựa trên ảnh hưởng đến thao tác. Chưa đo tần suất ngoài thực tế, chưa xác minh trên thiết bị và trình đọc màn hình thật. Không có bằng chứng khách bị thu tiền hai lần.

**Giới hạn.** Giữ nguyên các API, phân quyền và thời hạn của từng loại liên kết, cách tính phí, giá, dữ liệu mẫu và quy trình Stripe Connect. Giữ thanh toán trực tiếp cho thợ, phí nền tảng 0%. Không mở lại trang thanh toán mẫu, thêm dịch vụ, thư viện, bảng, route hay lưu trữ bền vững. Không sửa app, Core, Business Panel hoặc gói dùng chung. Không đưa mã liên kết, tọa độ thật hoặc nội dung khách nhập vào nhật ký hay ảnh kiểm thử.

## 2. Proposed Options & Trade-offs

### A · Đề xuất sửa tại các thành phần web hiện có trong hai đợt

Tách theo mức ảnh hưởng. Mỗi hàng liên kết về đúng phát hiện trong TRAD-115. Kiểm tra từng đợt riêng và chạy lại cả hai sau khi tích hợp.

#### Đợt 1 · Ba vấn đề P1

| Vấn đề và bằng chứng | Thay đổi đề xuất | Tiêu chí nghiệm thu |
| --- | --- | --- |
| [01 · Bản đồ làm mất trang](../design/2026-12-29-web-reaudit/index.html#ban-do) | Trong [TrackPage](../../tradie-kite-web/screens/TrackPage.tsx#L166), xử lý lỗi khởi tạo WebGL và lỗi khiến bản đồ không tải được nền ngay tại vùng bản đồ. Chỉ hiện ghim khi có nền dùng được. Thay vùng lỗi bằng “Map unavailable. You can still check the visit status.” Giữ chế độ chỉ có chữ khi thiếu cấu hình. | Với API trả 200, thử riêng WebGL bị tắt và nền bản đồ bị chặn. Cả hai trường hợp đều giữ tên, tiến độ, thông tin xe, giờ đến hợp lệ và nút “Refresh status”. Không có màn lỗi toàn trang, ghim trên nền trống hay chú thích ghim không tồn tại. Khi hoạt động bình thường, cập nhật ghim trên cùng bản đồ. |
| [02 · Đánh giá đang gửi](../design/2026-12-29-web-reaudit/index.html#dang-bai) | [ReviewForm](../../tradie-kite-web/app/review/ReviewForm.tsx#L18) lấy dữ liệu trước khi khóa biểu mẫu, chặn gửi lặp và phân biệt đang đăng, thành công, lỗi có thể thử lại và liên kết không còn dùng được. Chỉ giữ bản đang gửi trong bộ nhớ của biểu mẫu. | Giữ phản hồi POST sau khi gửi 5 sao. Trong lúc chờ, không thể đổi thành 2 sao, sửa nội dung hay gửi lần hai. Chỉ xác nhận số sao đã gửi khi nhận 201 kèm mã đánh giá. Nếu mất phản hồi, nói rõ chưa xác nhận, mở lại đúng bản để khách quyết định. Không tự gửi lại. Giữ trạng thái kết thúc với 401, 404 hoặc 409. |
| [03 · Menu che ô nhập](../design/2026-12-29-web-reaudit/index.html#ban-phim) | [StitchHeader](../../tradie-kite-web/components/stitch/StitchHeader.tsx#L65) xem nút mở và bảng liên kết tương ứng là một nhóm. Đóng khi tiêu điểm ra khỏi nhóm theo cả hai chiều. Giữ thao tác bấm bên ngoài và Escape. Dùng chung quy tắc cho Product và Industries. | Mở Product bằng Enter rồi Tab tới ô khu vực trên Find hoặc ô mô tả trên Smart Match. Tại 1152 và 1440 px, toàn bộ trường, chữ đang nhập và nút chính đều nhìn thấy. Shift+Tab giữ đúng đích. Escape trong bảng trả về nút mở. Chuyển giữa các liên kết trong bảng không làm bảng đóng sớm. |

#### Đợt 2 · Bốn vấn đề P2 và ba vấn đề P3

| Vấn đề và bằng chứng | Thay đổi đề xuất | Tiêu chí nghiệm thu |
| --- | --- | --- |
| [04 · P2 · Hóa đơn](../design/2026-12-29-web-reaudit/index.html#hoa-don) | [CustomerInvoice](../../tradie-kite-web/app/invoice/CustomerInvoice.tsx#L52) tách trạng thái kiểm tra khỏi tạo phiên thanh toán. Khi chưa rõ kết quả, dùng “Check payment status” làm nút chính, theo [luồng báo giá](../../tradie-kite-web/app/quote/QuoteDecision.tsx#L147). | Với chuỗi 409 → SENT → kiểm tra chậm → 503 → PAID, chỉ có một lần kiểm tra đang chạy. Nút hiện “Checking…”, bấm lặp không tạo GET mới. Sau 503 còn đường kiểm tra lại. Khi PAID chỉ còn xác nhận và in hoặc lưu biên nhận. Không tự tạo thêm phiên. |
| [05 · P2 · Vị trí cũ](../design/2026-12-29-web-reaudit/index.html#tin-hieu) | [TrackPage](../../tradie-kite-web/screens/TrackPage.tsx#L345) dùng cùng điều kiện cho thông tin nhìn thấy và vùng `status`. Khi `isStale=true`, thay giờ đến và khoảng cách hiện tại bằng “Signal lost” và thời gian kể từ lần cập nhật vị trí cuối theo `updatedAt`, kể cả khi thiếu bản đồ. Nếu còn ghim, ghi rõ đó là vị trí gần nhất đã biết. | Với dữ liệu cũ 600 giây và ETA 720 giây, khách thấy “Location last updated 10 minutes ago”. Không đọc hoặc hiển thị “12 minutes away” hay 2,4 km như dữ liệu hiện tại. Thiếu thời điểm hợp lệ thì bỏ số phút. Chỉ hiện lại ước tính hợp lệ khi nhận được vị trí mới. Giữ riêng trạng thái chờ vị trí đầu tiên. |
| [06 · P2 · Số tiền](../design/2026-12-29-web-reaudit/index.html#so-tien) | Điều chỉnh lưới của [Business insights](../../tradie-kite-web/app/%28landing%29/page.tsx#L308) và [Business Panel](../../tradie-kite-web/app/%28landing%29/page.tsx#L367) theo chỗ trống trong khối. Cho cả cặp nhãn và giá trị xuống hàng trước khi chữ chạm nhau. Chỉ kẻ đường phân cách giữa các cột còn cùng hàng. | Kiểm tra cả hai số `$14,820.00` và `$1,240.00` bằng vùng chữ thực tế. Tại 320 và 360 px, mức chồng lấn phải từ 29 và 9 px về 0 px. Tại 390 px, giữ khoảng cách ít nhất 8 px giữa hai vùng chữ hoặc xếp thành hai hàng. Tại 768 px không có đường kẻ cắt số 0. Giữ chữ số thẳng cột và hiển thị đủ giá trị, kể cả phần thập phân. |
| [07 · P2 · Điểm từng bài](../design/2026-12-29-web-reaudit/index.html#so-sao) | Ở [cả hai cách hiển thị hồ sơ](../../tradie-kite-web/screens/PublicProfilePage.tsx#L309), đặt văn bản như “5 out of 5 stars” trong từng `article`, ẩn trực quan nếu cần. Ẩn nhóm biểu tượng trang trí khỏi cây trợ năng, bỏ `aria-label` trên `span` không có vai trò phù hợp. | Hồ sơ thử đọc riêng 5/5 và 2/5, đúng một lần mỗi bài. Hồ sơ mẫu đọc đủ ba bài. Giữ điểm trung bình riêng và trạng thái chưa có đánh giá. Không còn `aria-prohibited-attr` ở cả hai cách hiển thị. |
| [08 · P3 · Liên kết hết hạn](../design/2026-12-29-web-reaudit/index.html#het-han) | [TrackingView](../../tradie-kite-web/screens/TrackPage.tsx#L286) kiểm tra lỗi trước khi tính `refetchInterval`. Sau 404 hoặc 410, dừng thử lại và cập nhật định kỳ cho liên kết đó. Không gọi lại khi quay về tab hoặc khi có mạng trở lại. Bỏ dữ liệu cũ và hướng dẫn xin liên kết mới. | Mỗi mã lỗi chỉ phát sinh một GET trong 21 giây nếu lỗi ngay lần đầu. Nếu đã có dữ liệu rồi mới hết hạn, không còn ghim hoặc dữ liệu chuyến đi sau lỗi. Liên kết mới hoạt động độc lập. Lỗi tạm thời vẫn cho thử lại. Giữ chu kỳ 10 giây khi đang đi, 30 giây khi đã đến hoặc đang làm và dừng khi kết thúc. |
| [09 · P3 · Chọn số sao](../design/2026-12-29-web-reaudit/index.html#chon-sao) | Giữ [select gốc và nhãn](../../tradie-kite-web/app/review/ReviewForm.tsx#L46). Chỉnh chiều cao, khoảng đệm và cách hiển thị riêng của điều khiển WebKit, vẫn cho phép tăng kích thước theo chữ. | Đo chính ô chọn tại 320, 390, 768 và 1440 px. WebKit hiện chỉ cao 25 px dù có nhãn bao ngoài. Mục tiêu 48 px như Chromium, tối thiểu 44 px. Kiểm tra chọn, thông báo bắt buộc nhập, phóng to chữ và khóa trong lúc gửi theo mục 02. |
| [10 · P3 · Điều kiện ưu đãi](../design/2026-12-29-web-reaudit/index.html#uu-dai) | [Trang Offer](../../tradie-kite-web/app/offer/page.tsx#L32) dùng lại `StitchHeader` và một liên kết bỏ qua từ [layout](../../tradie-kite-web/app/layout.tsx#L71). Giữ lối tới trang chủ, điều kiện ưu đãi và đăng ký. Dùng Manrope cho tiêu đề. Dùng `h2#fine` với tiêu đề “Offer terms” ngay trước điều kiện, tách danh sách quyền lợi thành mục riêng. | Tab đầu tới “Skip to main content” duy nhất. Từ bảng giá hoặc “Read offer terms”, tiêu đề hiện dưới thanh cố định. Khách thấy ngay điều kiện đăng ký Solo mới trong 3 tháng đầu sau khi ra mắt, A$19/tháng khi duy trì thuê bao và giá chuẩn A$29/tháng. Giữ URL cũ, giá đã gồm GST và đường dẫn đăng ký. |

#### Quy tắc phục hồi hóa đơn cho mục 04

[Core tính `canPay`](../../tradie-kite-api/src/routes/public/invoice.ts#L37) theo trạng thái hóa đơn, dư nợ và khả năng nhận thẻ. Trường này không phản ánh riêng một giao dịch đang chờ. Đọc [`error.code`](../../tradie-kite-api/src/utils/errors.ts#L30) của [lỗi tạo phiên](../../tradie-kite-api/src/services/invoice-checkout.service.ts#L15). Sau 409, đọc lại hóa đơn một lần. Xử lý kết quả theo thứ tự sau.

| Kết quả | Hành động trên web |
| --- | --- |
| Liên kết không còn hiệu lực | Ẩn chi tiết và hướng dẫn xin lại liên kết. |
| Core trả `PAID` | Bỏ lỗi cũ và mọi nút thanh toán. Hiện xác nhận và biên nhận. Trở về từ Stripe chưa đủ để xác nhận. |
| Không đọc được trạng thái mới, kể cả 503 | Giữ thông báo chưa xác nhận, cho kiểm tra lại. Không dùng `canPay` hoặc đường dẫn thanh toán từ lần đọc trước để mở lại Pay. |
| `CHECKOUT_EXPIRED` và đã đọc lại thành công | Giải thích phiên cũ đã hết hạn. Chỉ cho khách chủ động bắt đầu lại khi còn dư nợ, hóa đơn ở trạng thái `SENT` hoặc `OVERDUE` và `canPay=true`. Các trường hợp còn lại hướng dẫn liên hệ thợ. |
| `PAYMENT_IN_PROGRESS`, `INVOICE_NOT_PAYABLE` hoặc 409 thiếu mã rõ ràng mà chưa thấy `PAID` | Ẩn nút Pay và đường dẫn thanh toán cũ. Giữ “Check payment status” làm nút chính và hướng dẫn liên hệ thợ nếu kết quả vẫn chưa rõ. Không tự suy ra phiên trước đã kết thúc từ `SENT` hoặc `canPay=true`. |

Gộp yêu cầu kiểm tra thủ công và tự động trùng thời điểm cho cùng hóa đơn. Bỏ qua phản hồi cũ khi đổi liên kết. Giữ kiểm tra tên miền Stripe cho phiên hợp lệ và thời hạn tự cập nhật hiện có. Không gửi POST khi khách chỉ bấm kiểm tra.

**Đánh đổi của A.** Có thể kiểm tra và phát hành riêng ba sửa đổi P1 và dùng lại các thành phần hiện có. Cần kiểm thử lại TrackPage, ReviewForm và điều hướng ở cả hai đợt. Khi Core chưa trả kết quả dứt khoát, khách có thể phải liên hệ thợ. Trạng thái chờ chỉ tồn tại trên trang hiện tại. Core tiếp tục kiểm soát việc tạo phiên khi khách tải lại trang hoặc mở tab khác.

### B · Mở rộng API hóa đơn và triển khai cả mười mục cùng lúc

Bổ sung trạng thái giao dịch đang xử lý và khả năng mở lại phiên vào phản hồi Core. Cách này phân biệt được nhiều tình huống sau khi tải lại trang và giảm số lần kiểm tra tích hợp. Đổi lại, cần thống nhất hợp đồng API, kiểm thử đối soát và chờ cả phần thanh toán trước khi khắc phục ba lỗi P1 độc lập. Đề xuất A để xử lý trong phạm vi web hiện tại. Nếu cần phân biệt giao dịch chờ giữa nhiều phiên, xem xét riêng thay đổi hợp đồng Core.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Giữ một `main#main` và một `h1` trên mỗi trang, tiếp đến `h2`, `h3` đúng cấp. Dùng liên kết để đi tới nội dung và nút cho hành động. Mỗi trường có nhãn gắn trực tiếp, chỉ dẫn và lỗi gắn với trường tương ứng.
- Thông báo tiến độ qua `role="status"` đặt ngoài vùng bị khóa hoặc đang bận. Khi thay cả biểu mẫu, đưa tiêu điểm đến thông báo kết quả có thể nhận tiêu điểm bằng chương trình. Dùng `role="alert"` cho lỗi cần xử lý. Tránh đọc cùng thông báo hai lần.
- Vùng thông báo theo dõi chỉ đọc thay đổi có ý nghĩa, gồm mất và khôi phục tín hiệu. Không đọc bộ đếm mỗi giây. Bản đồ hoạt động có tên, chú thích và thông tin dạng chữ tương đương. Đọc được số sao và số tiền cùng ngữ cảnh.

### 3.2. Keyboard & Navigation

- Trên máy tính, điều hướng là nhóm liên kết mở rộng bằng nút có `aria-expanded`. Tab và Shift+Tab đi theo thứ tự tài liệu. Khi rời nhóm, đóng bảng ngay và để tiêu điểm đi tiếp. Escape khi còn trong bảng đóng bảng và đưa tiêu điểm về nút mở.
- Trên điện thoại, giữ tiêu điểm trong hộp thoại menu đang mở. Escape hoặc nút đóng đưa tiêu điểm về nút mở. Chọn liên kết chuyển đến đích. Giữ viền `:focus-visible` 2 px và chừa khoảng cuộn cho thanh cố định tại `#main` và `#fine`.
- Không thêm phím tắt. Dùng Enter, Space và phím mũi tên theo hành vi gốc của từng điều khiển. Không làm mất tiêu điểm về `body` khi đang gửi, kiểm tra hóa đơn hoặc thay bản đồ lỗi. Trạng thái khóa phải chặn cả bàn phím lẫn thao tác chạm.

### 3.3. Visual, Cognitive & Motor

Giữ nền ngà, xanh rừng, vàng nhấn, Manrope cho tiêu đề và Inter cho nội dung theo ADR-0076. Kiểm tra tương phản WCAG AA tối thiểu 4,5:1 cho chữ thường và 3:1 cho chữ lớn, điều khiển và viền tiêu điểm. Vùng chạm tối thiểu 44 × 44 px, ưu tiên 48 × 48 px cho trường nhập và nút chính. Dùng chữ để giải thích lỗi và hành động tiếp theo. Phóng to 200% vẫn đọc đủ nhãn, số tiền và điều kiện giá. Với `prefers-reduced-motion: reduce`, tắt cuộn mượt, chuyển động camera và hiệu ứng không cần thiết.

## 4. Verification Plan

- [ ] Sau khi duyệt, mở rộng [bộ hồi quy web](../../tradie-kite-web/scripts/check-web-ux.mjs) theo các hàng 01–10. Chạy lại 16 ca cũ trên mỗi trình duyệt. Giữ kết quả Find khi lỗi tải thêm, một nút bắt đầu Smart Match, năm nhãn A$485, menu di động và các trang mẫu đã cách ly.
- [ ] Đợt 1 kiểm tra lỗi WebGL và lỗi nền riêng biệt, bản đồ bình thường, gửi đánh giá chậm rồi trả 201 hoặc lỗi, gửi lặp, và Tab hai chiều qua cả hai menu. Đối chiếu tiêu điểm thực với phần tử nhìn thấy trên màn hình.
- [ ] Đợt 2 kiểm tra từng nhánh 409, 503, phản hồi đến muộn, mất và có lại tín hiệu, 404 và 410 trước và sau khi có dữ liệu. Ghi số lần GET và POST. Dùng liên kết thử, chặn thao tác ghi ra dịch vụ thật.
- [ ] Kiểm tra hai bố cục số tiền, hồ sơ trống, hồ sơ thử và mẫu, ô chọn WebKit và liên kết ưu đãi. Chạy Chromium và WebKit ở 320, 360, 375, 390, 430, 768, 1024, 1152 và 1440 px theo từng tình huống. Đo lại các bề rộng trung gian trong [phụ lục TRAD-115](../design/2026-12-29-web-reaudit/evidence.md).
- [ ] Sau mỗi đợt, chạy `npm run type-check`, `npm run lint`, `npm run build` trong `tradie-kite-web`. Kiểm tra trên bản production cục bộ và chạy lại toàn bộ sau tích hợp.
- [ ] Chạy axe, kiểm tra cây trợ năng khi chờ, lỗi và thành công bằng `browser_snapshot` nếu có Playwright MCP, dùng `ariaSnapshot()` khi chỉ có Playwright cục bộ. Thử bàn phím, cảm ứng, zoom 200%, giảm chuyển động, VoiceOver trên iPhone và trình đọc màn hình trên máy tính. Ghi rõ phần chưa xác minh trực tiếp.
- [ ] Lưu ảnh trước và sau, số đo, trạng thái và kết quả từng mục ở hồ sơ kiểm chứng mới. Giữ nguyên bằng chứng TRAD-115. Nếu tiêu chí của một đợt chưa đạt, giữ lại đợt đó để sửa và kiểm tra lại trước khi phát hành.

## 5. Human Sign-off

- **Decision** `PENDING_HUMAN_APPROVAL`
- **Approver** Chờ xác nhận
- **Date approved** Chưa duyệt
- **Notes / Attached conditions** Đề xuất duyệt phương án A cho cả hai đợt, mục 01–03 trước và 04–10 sau.
