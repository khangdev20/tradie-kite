# ADR-0132 · Khắc phục 10 vấn đề UI/UX trên TradieKite Web

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Khôi phục đầy đủ menu di động và giữ tiêu điểm trong menu khi mở.
- [x] Dùng danh mục nghề hiện có của Core cho mọi liên kết tìm thợ. Giữ các nghề chưa có bộ lọc riêng dưới dạng nội dung giới thiệu.
- [x] Khôi phục đúng danh sách Find hoặc Smart Match khi quay lại từ hồ sơ trong cùng tab.
- [x] Trên màn hình hẹp, đưa biểu mẫu đăng ký và đăng nhập lên trước nội dung quảng bá.
- [x] Cho bộ lọc thích ứng với chiều rộng và chiều cao khả dụng. Ưu tiên danh sách khi bản đồ thiếu chỗ hoặc không tải được.
- [x] Đưa thao tác so sánh và gửi yêu cầu đến gần thông tin khách vừa chọn.
- [x] Hiển thị ví dụ ngay dưới bước đang chọn trên điện thoại và bỏ các nút chuyển ảnh chỉ làm đổi màu viền.
- [x] So sánh Free và Solo trên màn hình hẹp, tách Team đang chờ phát hành và liên kết trực tiếp đến điều kiện ưu đãi.
- [x] Sửa liên kết bỏ qua điều hướng và logo trên trang khôi phục mật khẩu, bổ sung tiêu đề khi không tìm thấy hồ sơ và tăng độ tương phản của trạng thái chuyến đi.
- [x] Ẩn liên kết nội bộ khỏi chân trang công khai và tăng vùng chạm cho các liên kết còn lại.

## Serious impacts

- [x] Khách có thể chọn nhầm thợ từ kết quả cũ. Kiểm tra lại ID, slug và quyền nhận việc trước khi chuyển yêu cầu. Đổi người nhận phải xóa nháp gắn với người cũ và yêu cầu đồng ý lại.
- [x] Người khác trên cùng thiết bị có thể đọc thông tin công việc. Chỉ giữ dữ liệu cần thiết trong bộ nhớ của tab, giới hạn theo hành trình và xóa khi kết thúc. Không ghi thêm dữ liệu khách vào URL, lịch sử trình duyệt, nhật ký hay lưu trữ bền vững.
- [x] Người dùng bàn phím hoặc trình đọc màn hình có thể mắc kẹt trong menu hoặc mất dấu tiêu điểm sau khi quay lại. Quản lý tiêu điểm, hỗ trợ Escape và kiểm tra bằng cả bàn phím lẫn cảm ứng.
- [x] Thợ có thể hiểu sai điều kiện kích hoạt hoặc giá Solo nếu rút gọn quá mức. Giữ yêu cầu xác minh trước bước nhập, giá chuẩn cạnh giá ưu đãi và trạng thái chưa mở bán của Team.

## Metadata

- **Date created** 2026-12-29
- **Scope of impact** `tradie-kite-web` · TRAD-111 · tiếp nối [báo cáo TRAD-110](../design/2026-12-29-web-audit/README.md) và [38 ảnh đối chiếu](../design/2026-12-29-web-audit/index.html).
- **Related spec** [Luồng xác thực](../specs/2026-11-30-auth-flow.md), [thành phần giao diện](../specs/2026-11-30-ui-component-system-greenfield.md), [thiết kế web v2](../web_design_system_v2_spec.md), [đặc tả sản phẩm, nhóm A, E và H](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md).
- **Related decisions** [Phạm vi phát hành](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [đăng nhập](2026-12-01-web-sign-in-design-system.md), [đăng ký](complete/2026-12-13-web-tradie-join-wiring.md), [Brand Pack 01A](2026-12-21-tradiekite-brand-pack-01a.md), [giao diện web](complete/2026-12-21-tradiekite-web-stitch-redesign.md), [bản đồ](complete/2026-12-22-find-map-centric-overlay-refactor.md), [danh bạ](2026-12-23-find-tradie-api-wiring.md), [yêu cầu việc](2026-12-23-find-tradie-publication-and-job-requests.md), [Smart Match](2026-12-25-smart-match-live-ranking-and-availability.md), [tracking](complete/2026-12-13-customer-live-tracking-completion.md), [link riêng](2026-12-26-customer-link-purpose-and-expiry.md), [kích hoạt và giá](2026-12-28-free-activation-and-job-start.md).

## 1. Context & Problem to Solve

Báo cáo tại `4002086` ghi nhận ba vấn đề P1 làm gián đoạn hành trình chọn thợ và bảy vấn đề P2 về bố cục, nội dung và trợ năng. Các số đo đến từ bản production chạy cục bộ. Dữ liệu phụ thuộc API được mô phỏng, bản đồ ở trạng thái dự phòng. Mức ưu tiên phản ánh ảnh hưởng tới thao tác, chưa có số liệu về tỷ lệ bỏ cuộc.

Giữ Brand Pack 01A theo ADR-0075/0076, gồm nền ngà, xanh rừng, vàng nhấn, Manrope cho tiêu đề và Inter cho nội dung. Giữ ví dụ thay vòi nước trị giá A$485, các trường được chuyển từ Smart Match và biên nhận ghi rõ đang chờ thợ phản hồi.

**Giới hạn theo ADR-0015.** Chỉ điều chỉnh giao diện và trạng thái điều hướng trong web. Giữ nguyên API, dữ liệu, cách xếp hạng, quyền hồ sơ, quy trình xác thực, thời hạn link, giá và thanh toán trực tiếp với mức thu của nền tảng 0%. Không thêm gói phụ thuộc, dịch vụ, bảng, nhóm route hay tính năng Team. Không sửa app, Business Panel hoặc thư viện dùng chung.

## 2. Proposed Options & Trade-offs

### Option A · Đề xuất sửa theo hai đợt trong cùng một ADR

Mỗi hàng tương ứng với một mục trong báo cáo. Liên kết ở cột đầu dẫn đến bằng chứng trước khi sửa.

#### Đợt 1 · Khôi phục điều hướng và lựa chọn của khách

| Mục | Thay đổi đề xuất | Tiêu chí nghiệm thu |
| --- | --- | --- |
| [01 · P1 · Menu](../design/2026-12-29-web-audit/index.html#menu) | Tách hộp thoại di động của `StitchHeader` khỏi phần đầu trang có hiệu ứng làm mờ, dùng hộp thoại toàn màn hình theo chiều cao khả dụng. Cho danh sách cuộn riêng và khóa cuộn nền khi mở. | Ở 320, 390 và 768 px, chọn được cả tám liên kết. Ở 390 × 844 khung phủ đủ màn hình, danh sách không còn co về 0 px. Nút mở rộng tối thiểu 44 px thay cho 31 px ở màn 320 px. |
| [02 · P1 · Nghề](../design/2026-12-29-web-audit/index.html#nganh) | Dùng `tradeLabels` làm nguồn chung cho header, thẻ nghề, footer và `FindClient`. Chỉ tạo liên kết khi có mã hợp lệ. Landscaping, Building và General maintenance có thể xuất hiện trong nội dung giới thiệu. Chỉ gán `OTHER` khi khách chọn General trade. | Nhãn, bộ lọc và mã truy vấn khớp nhau, kể cả Air conditioning → `HVAC`. Link cũ có nghề chưa hỗ trợ phải báo rõ và cho chọn lại, không âm thầm trả kết quả nghề khác. Giữ các URL cũ có nhãn hợp lệ. |
| [03 · P1 · Quay lại](../design/2026-12-29-web-audit/index.html#quay-lai) | Hồ sơ hiển thị “Back to Find a Tradie” hoặc “Back to matches” theo nơi khách đến. Khôi phục tiêu chí, kết quả còn hợp lệ, lựa chọn so sánh, vị trí cuộn và tiêu điểm khi quay lại. | Thử cả nút trong trang và Back của trình duyệt. Xem lần lượt ba hồ sơ mà vẫn giữ Plumbing, Paddington, Highest rated hoặc bốn câu trả lời và danh sách Smart Match. Link trực tiếp không có ngữ cảnh vẫn mở được danh bạ. |

**Vòng đời dữ liệu ở mục 03.** Dùng bộ lọc công khai đã có trong URL của `/find`. Tận dụng `MatchDraftProvider` để tách trạng thái quay lại danh sách khỏi bản nháp chỉ dành cho một người nhận. Giữ câu trả lời Smart Match trong bộ nhớ của tab. Thông tin liên hệ chỉ nằm trong biểu mẫu gửi yêu cầu. Không đưa mô tả, tọa độ, thông tin liên hệ hoặc token vào địa chỉ trang hay Web Storage. Chỉ dùng đích nội bộ đã biết. Tải lại trang hoặc mở tab mới có thể cần nhập lại Smart Match.

Khi quay lại, đối chiếu danh sách với dữ liệu công khai hiện hành. Bỏ lựa chọn đã mất quyền, thông báo thay đổi và đưa tiêu điểm về tiêu đề kết quả nếu thẻ cũ biến mất. Tìm mới xóa lựa chọn so sánh cũ. Đổi thợ xóa nháp riêng và đồng ý của người nhận trước. Hủy, gửi thành công hoặc rời hành trình thì xóa trạng thái tạm. Không tự gửi khi khôi phục. Giữ kiểm tra `id` và `slug`, xác nhận chia sẻ và cơ chế chống gửi trùng theo ADR-0081/0082.

#### Đợt 2 · Đưa nội dung và thao tác chính vào tầm nhìn

| Mục | Thay đổi đề xuất | Tiêu chí nghiệm thu |
| --- | --- | --- |
| [04 · P2 · Tài khoản](../design/2026-12-29-web-audit/index.html#tai-khoan) | Điều chỉnh thứ tự xếp dọc của ADR-0019. Trên màn hẹp, giữ logo, tiêu đề và điều kiện cần chuẩn bị, sau đó đến tiến độ và biểu mẫu. Chuyển lợi ích và hình biên lai xuống dưới. Giữ hai cột trên màn rộng. | Ở 390 × 844, thấy trọn nhãn và ô đầu tiên của `/join` và `/sign-in` cùng nút gửi mã đăng nhập mà không cuộn. Trước đây hai ô bắt đầu tại 1.030 và 870 px. Giữ OTP, chuyển phương thức, lỗi theo trường và tiếp tục đăng ký. |
| [05 · P2 · Bộ lọc](../design/2026-12-29-web-audit/index.html#bo-loc) | Cho thanh tìm kiếm xuống hàng theo chỗ trống, thu gọn bộ lọc phụ dưới nút “Filters” khi thiếu chiều cao. Tính vùng hiển thị bản đồ theo kích thước thực của các lớp phủ. Khi bản đồ lỗi, dùng danh sách và ẩn nút ghim, căn bản đồ, lời nhắc chạm ghim. | Ở 1.024–1.280 px, Smart Match và viền tiêu điểm hiện trọn khi có hoặc không có Clear. Ở 720 × 450 vẫn lọc, đặt lại và mở hồ sơ được. Khi bản đồ hoạt động, giữ các mức Min, Half, Full, nút thu phóng và thông tin nguồn bản đồ theo ADR-0077. |
| [06 · P2 · So sánh và yêu cầu](../design/2026-12-29-web-audit/index.html#hanh-dong) | Đặt “Compare” kèm số người chọn gần thao tác chọn gần nhất. Trên hồ sơ nhận việc, đặt “Request a job” cạnh giá và vùng phục vụ, trước đánh giá và bản đồ. Giảm độ nổi của “Start free” ở trang dành cho khách. Dùng chữ cái tên khi thiếu ảnh thật trên thẻ thợ. | Chọn hai hoặc ba thợ và so sánh ngay mà không cuộn ngược. Báo giới hạn khi chọn người thứ tư. Phân biệt giá ẩn với phí bằng 0. Chỉ cho gửi tới một thợ còn nhận việc. Giữ nội dung khi sửa, bước đồng ý và thông báo đang chờ phản hồi. |
| [07 · P2 · Ví dụ công việc](../design/2026-12-29-web-audit/index.html#trang-chu) | Trên màn hẹp, cho mở từng bước ngay dưới tiêu đề của bước đó. Giữ tab cạnh ví dụ trên desktop. Dùng lưới ảnh nghề tĩnh, bỏ các mũi tên chỉ đổi đường viền ngoài khung nhìn. | Ở 320, 390 và 430 px, chọn “Share a quote” thấy ngay đầu ví dụ tương ứng. Ở 390 px nội dung cũ bắt đầu tại y = 1.042 px trong khung cao 844 px. Cả năm bước đều dùng được bằng bàn phím. |
| [08 · P2 · Bảng giá](../design/2026-12-29-web-audit/index.html#gia) | Thêm “See plans” gần thông tin 30 việc trên trang chủ. Trên màn hẹp, so sánh Free và Solo theo từng tính năng, tách Team thành “Coming soon”. Thêm khoảng đệm giữa cột. Đặt liên kết đến `/offer#fine` cạnh giá Solo. | Ở 320–430 px không có chữ dính nhau hoặc phải cuộn ngang. Free tối đa 30 việc/tháng. Solo A$19/tháng cho người đủ điều kiện, giá chuẩn A$29/tháng. Mở được điều kiện ưu đãi trong một lần bấm. Team không có nút đăng ký. |
| [09 · P2 · Trợ năng](../design/2026-12-29-web-audit/index.html#tro-nang) | Dùng logo cánh diều và `main#main` cho `/forgot-password` và `/reset-password`. Thêm `h1` khi không tìm thấy hồ sơ. Tăng tương phản ba nhãn trạng thái trên `TrackPage`, đưa nhóm thao tác ra ngoài `dl`. | Tab rồi Enter ở liên kết bỏ qua đưa người dùng tới nội dung chính. Arrived, Working và Complete đạt ít nhất 4,5:1 thay cho 4,17:1. Kiểm tra cây trợ năng khi link còn hiệu lực, hết hạn và hồ sơ không tồn tại. |
| [10 · P2 · Chân trang](../design/2026-12-29-web-audit/index.html#chan-trang) | Ẩn “Design tokens” trên bản production, giữ giới hạn truy cập `/design` của môi trường phát triển. Tăng vùng chạm của liên kết văn bản trong `StitchFooter`. | Mọi liên kết công khai và đích neo còn lại đều dùng được. Truy cập thẳng `/design` trên production vẫn trả 404. Vùng chạm cao tối thiểu 44 px thay cho khoảng 17 px. |

**Điều chỉnh các quyết định trước.** Mục 04 rút gọn phần giới thiệu trên màn hẹp của ADR-0019. Mục 05 giữ bố cục bản đồ của ADR-0077 khi đủ chỗ. Mục 06 thay ảnh nghề mặc định trong ADR-0080 bằng chữ cái đầu của tên trên thẻ kết quả để khách tránh nhầm ảnh minh họa với chân dung thợ. Ảnh nghề vẫn dùng ở phần giới thiệu trên trang chủ.

**Đánh đổi.** Tách hai đợt giúp kiểm tra luồng chọn thợ trước khi đổi bố cục dùng chung. Cần kiểm tra lại menu và đường quay về sau đợt hai. Việc giữ dữ liệu trong bộ nhớ giới hạn khả năng tiếp tục sau khi tải lại. Thu gọn bộ lọc phụ có thể thêm một thao tác trên màn thấp. Hiện số bộ lọc đang bật và giữ nút đặt lại dễ tìm.

### Option B · Chỉ điều chỉnh CSS và ẩn các liên kết lỗi

Phương án này ít thay đổi hơn, đủ để giải quyết một phần lỗi kích thước. Nó vẫn để mất kết quả Smart Match, không xử lý các liên kết nghề cũ và không ngăn tiêu điểm đi ra sau menu. Do đó đề xuất phương án A.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Dùng một `main#main` và một `h1` cho mỗi trang, tiếp theo là `h2` và `h3` theo thứ tự. Dùng liên kết để điều hướng, nút để đổi trạng thái, nhãn rõ cho từng trường và nút chỉ có biểu tượng.
- Hộp thoại menu có tên, nút mở thể hiện trạng thái mở. Nhóm bước thu gọn có `aria-expanded` và `aria-controls`. Tab desktop giữ `aria-selected` và liên kết đúng vùng nội dung. Chỉ một phiên bản xuất hiện trong cây trợ năng tại mỗi kích thước.
- Thông báo số kết quả, số thợ đã chọn và thay đổi khả dụng qua vùng trạng thái lịch sự. Lỗi nhập gắn với trường, có cách khắc phục. Bảng giá giữ tiêu đề hàng và cột rõ cho trình đọc màn hình.

### 3.2. Keyboard & Navigation

- Thứ tự DOM khớp thứ tự đọc và thao tác. Giữ viền `:focus-visible` 2 px tương phản, tránh che tiêu điểm dưới thanh cố định. Không thêm phím tắt toàn trang.
- Khi mở menu, đưa tiêu điểm vào nút đóng. Tab và Shift + Tab ở trong hộp thoại. Escape hoặc nút đóng trả tiêu điểm về nút mở. Chọn liên kết đóng menu và chuyển đến nội dung đích. Không khóa tiêu điểm trong danh sách kết quả thông thường.
- Giữ phím mũi tên, Home và End cho tab. Enter và Space mở mục thu gọn. Khi quay về danh sách, khôi phục tiêu điểm sau khi dựng xong mục đã chọn, tránh nhảy về đầu trang.

### 3.3. Visual, Cognitive & Motor

- Áp dụng WCAG AA với tương phản ít nhất 4,5:1 cho chữ thường, 3:1 cho chữ lớn, viền và trạng thái điều khiển. Kiểm tra màu sau khi áp dụng độ trong suốt. Kèm chữ hoặc biểu tượng để phân biệt trạng thái.
- Vùng chạm tối thiểu 44 × 44 px, ưu tiên 48 × 48 px cho thao tác chính. Kiểm tra ở 320 px và khi phóng to 200%. Không bắt buộc kéo, vuốt hoặc thao tác trên bản đồ.
- Tôn trọng `prefers-reduced-motion: reduce`. Tắt cuộn mượt, chuyển cảnh không cần thiết và chuyển động camera khi người dùng yêu cầu giảm chuyển động.

## 4. Verification Plan

[Kết quả TRAD-112, 21 ảnh sau khi sửa và cây trợ năng](../design/2026-12-29-web-ux-verification/README.md) · [Bộ kiểm thử hồi quy](../../tradie-kite-web/scripts/check-web-ux.mjs)

- [x] Sau khi duyệt, kiểm tra từng hàng 01–10 bằng cùng tình huống ban đầu. Lưu ảnh trước và sau, kích thước khung nhìn và kết quả từng tiêu chí trong hồ sơ kiểm thử. Giữ nguyên bộ ảnh gốc TRAD-110.
- [x] Trong `tradie-kite-web`, chạy `npm run type-check`, `npm run lint`, `npm run build` và kiểm tra các liên kết trên bản production cục bộ sau mỗi đợt.
- [x] Kiểm thử ánh xạ nghề, link cũ, mở hồ sơ trực tiếp, quay lại bằng cả hai cách, tải lại, đổi thợ, hủy và hồ sơ bị ẩn hoặc đổi chủ. Giả lập lỗi mạng và phản hồi đến muộn. Xác nhận không gửi trùng, không lộ dữ liệu khách và không tạo giao dịch thật.
- [x] Dùng Chromium và WebKit với các khung 320 × 640, 390 × 844, 430 × 932, 720 × 450, 768 × 1.024, 1.024 × 768 và 1.440 × 900. Thử thêm chiều rộng 1.080, 1.120 và 1.280 px cho bộ lọc. Đối chiếu bản đồ hoạt động, lỗi tải và hồ sơ không có tọa độ.
- [ ] Thử bàn phím, cảm ứng, trình đọc màn hình, mức phóng to 200% và chế độ giảm chuyển động. Chạy lại axe. Khi có Playwright MCP, dùng `browser_snapshot` để kiểm tra cây trợ năng ở trạng thái mở, đóng, chọn, lỗi và quay lại. Ghi rõ phần nào chỉ kiểm tra bằng dữ liệu mô phỏng.

Đã thử bàn phím, chạm giả lập, giảm chuyển động, bố cục tương đương 200%, Playwright `ariaSnapshot()` và axe. Chưa kiểm tra trực tiếp bằng trình đọc màn hình, cảm ứng trên thiết bị thật và mức zoom của trình duyệt. Chi tiết môi trường và các giới hạn được ghi trong báo cáo TRAD-112.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án, xác nhận trong cuộc trò chuyện.
- **Date approved** 2026-12-29
- **Notes / Attached conditions** “Duyệt ADR-0132 phương án A, triển khai cả 2 đợt luôn nhé.” Phạm vi gồm 10 mục trong hai đợt trên web, theo dõi triển khai tại TRAD-112.
