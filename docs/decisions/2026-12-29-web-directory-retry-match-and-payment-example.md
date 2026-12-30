# ADR-0133 · Giữ kết quả Find khi tải thêm bị lỗi và làm rõ Smart Match, thanh toán mẫu

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Giữ danh sách Find khi riêng trang tiếp theo tải thất bại. Đặt một nút thử lại đúng trang ở cuối danh sách.
- [x] Dùng một nút bắt đầu Smart Match bên cạnh mô tả công việc. Giữ lựa chọn tự tìm thợ ở mức ưu tiên thấp hơn.
- [x] Dùng nhãn số tiền theo từng bước trong ví dụ thay vòi nước, từ ước tính đến đã thanh toán.

## Serious impacts

- [x] Khách có thể thấy hồ sơ cũ sau khi thợ ngừng công khai. Chỉ giữ trang đã tải trong cùng truy vấn còn hiệu lực, kiểm tra lại hồ sơ và quyền nhận việc như hiện tại.
- [x] Khách có thể tưởng mô tả đã được gửi khi nhấn nút bắt đầu. Phân biệt bước nhập thông tin, xem kết quả và gửi yêu cầu có xác nhận.
- [x] Thợ có thể nhầm ước tính với tiền đã nhận. Giữ nhãn ví dụ và chỉ hiển thị “Amount paid” ở bước xác nhận thanh toán mẫu.

## Metadata

- **Date created** 2026-12-29
- **Scope of impact** `tradie-kite-web` · TRAD-113 · đánh giá tiếp nối [ADR-0132](2026-12-29-web-ux-audit-fixes.md).
- **Related spec** [Thành phần giao diện](../specs/2026-11-30-ui-component-system-greenfield.md), [đặc tả sản phẩm](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md).
- **Related decisions** [Giới hạn phát hành](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [Brand Pack 01A](complete/2026-12-21-tradiekite-web-stitch-redesign.md), [bản đồ](complete/2026-12-22-find-map-centric-overlay-refactor.md), [danh bạ](2026-12-23-find-tradie-api-wiring.md), [quyền nhận yêu cầu](2026-12-23-find-tradie-publication-and-job-requests.md), [Smart Match](2026-12-25-smart-match-live-ranking-and-availability.md).

## 1. Context & Problem to Solve

Đánh giá bản production cục bộ sau [đợt kiểm chứng trước](../design/2026-12-29-web-ux-verification/README.md). Dùng `frontend-design` để xem thứ bậc thị giác và nhận diện, kết hợp `anti-ui-slop` để đối chiếu lời hứa trên màn hình với hành động và trạng thái thực tế. Chạy Playwright trên Chromium và WebKit ở 320 × 640, 390 × 844 và 1.440 × 900. Phân trang và lỗi máy chủ được mô phỏng trong trình duyệt. Các nhận xét về khả năng gây nhầm là đánh giá thiết kế, chưa có số liệu hành vi người dùng.

| Ưu tiên | Quan sát lặp lại trên cả hai trình duyệt | Bằng chứng |
| --- | --- | --- |
| P1 · Find | Với Plumbing, Paddington và Highest rated, trang đầu hiện 2 trong 4 hồ sơ thử. Khi trang thứ hai trả HTTP 503, cả hai thẻ đã tải biến mất. “Try again” tải lại trang đầu. “Load more tradies” vẫn hiện và có thể thử lại trang thứ hai. | [Trước lỗi](../design/2026-12-29-web-focused-review/images/list-390.jpg) · [Khi lỗi](../design/2026-12-29-web-focused-review/images/list-503-390.jpg) · [FindClient](../../tradie-kite-web/app/find/FindClient.tsx#L157) |
| P2 · Smart Match | “Find my matches” màu xanh và “Start Smart Match” màu vàng cùng mở bước “What needs doing?”. Cả hai giữ mô tả và chưa gửi truy vấn tìm thợ. Chưa thấy số liệu trong tài liệu dự án cho câu “Takes under 60 seconds”. | [Desktop](../design/2026-12-29-web-focused-review/images/match-1440.jpg) · [Điện thoại](../design/2026-12-29-web-focused-review/images/two-starts-390.jpg) · [Sau khi bấm](../design/2026-12-29-web-focused-review/images/first-step-390.jpg) · [MatchClient](../../tradie-kite-web/app/match/MatchClient.tsx#L248) |
| P2 · Ví dụ thanh toán | Bước 5 hiển thị “Paid in full” và “Card payment confirmed”, nhưng dòng A$485 vẫn ghi “Estimated total”. Thành phần dùng chung ghi cố định nhãn ấy ở cả năm bước. | [Điện thoại](../design/2026-12-29-web-focused-review/images/paid-390.jpg) · [Desktop](../design/2026-12-29-web-focused-review/images/paid-1440.jpg) · [Example](../../tradie-kite-web/components/stitch/HomepageInteractive.tsx#L146) |

## 2. Proposed Options & Trade-offs

### A · Sửa tại ba thành phần hiện có

**Find.** Phân biệt lỗi tải thêm bằng `isFetchNextPageError` của truy vấn hiện có. Chỉ giữ các trang đã tải thành công của cùng bộ lọc khi lỗi xảy ra ở trang sau. Giữ vị trí cuộn, vùng bản đồ và hồ sơ đang chọn nếu còn hợp lệ. Thay nút tải thêm bằng một thông báo ngay cuối danh sách, “Couldn’t load more tradies. Your current results are still here.”, kèm “Retry loading more”. Gọi `fetchNextPage()` một lần khi khách bấm. Không tự thử lại liên tục khi đang khôi phục trang thứ hai từ hồ sơ. Khi lỗi, cho phép khách tiếp tục xem những thẻ còn lại.

| Trạng thái | Hành vi cần giữ hoặc bổ sung |
| --- | --- |
| Lỗi ngay trang đầu hoặc truy vấn mới | Hiện lỗi và một nút thử lại. Không lấy thẻ từ bộ lọc trước. |
| Đang tải thêm | Giữ các thẻ hiện có, thông báo đang tải và chặn bấm lặp. |
| Tải thêm thành công | Nối đúng trang, không lặp thẻ. Nếu hết trang, bỏ nút tải thêm và giữ tiêu điểm tại kết quả mới. |
| Không có kết quả, từ chối vị trí hoặc mất bản đồ | Giữ lựa chọn đặt lại, tìm theo suburb và danh sách theo ADR-0132. |
| Hồ sơ bị ẩn hoặc đổi chủ | Áp dụng lại quy tắc kiểm tra của ADR-0081/0082. Không suy diễn rằng thợ đã bị ẩn chỉ vì trang tiếp theo chưa tải được. |

**Smart Match.** Giữ ô mô tả và một nút xanh “Start Smart Match” trong cùng biểu mẫu. Bỏ thẻ xanh có nút vàng lặp lại. Đưa “Browse local tradies” về dạng liên kết thứ cấp ngay bên dưới. Giữ các lối tắt chọn nghề có tác dụng điền sẵn nghề. Dùng “Four steps · No account needed” và giữ thông tin trả trực tiếp, phí nền tảng 0%. Chỉ dùng “Show matches” ở bước 4. Mô tả vẫn ở trong bộ nhớ của tab, không tự gửi yêu cầu.

**Ví dụ A$485.** Đặt nhãn số tiền theo dữ liệu của từng bước trong `WALKTHROUGH_STEPS`. Bước 1 dùng “Estimated total”, bước 2 “Quote total”, bước 3 “Agreed total”, bước 4 “Invoice total” và bước 5 “Amount paid”. Cùng một thành phần phục vụ tab desktop và mục mở rộng trên điện thoại. Giữ số tiền, GST, trạng thái mẫu và thứ tự công việc. Không thay đổi hóa đơn hay thanh toán thật.

**Đánh đổi.** Cần thêm kiểm thử khi khôi phục danh sách nhiều trang. Việc bỏ một nút bắt đầu làm giảm số vị trí có thể nhấn, đồng thời giúp khách phân biệt tìm có hướng dẫn với tự duyệt danh bạ. Giữ phông Manrope và Inter, nền ngà, xanh rừng và điểm nhấn vàng theo ADR-0076. Không thêm thư viện, route, dịch vụ, lưu trữ hay thay đổi cách xếp hạng.

### B · Chỉ thay câu chữ

Đổi nhãn thanh toán và bỏ cam kết thời gian sẽ ít ảnh hưởng bố cục hơn. Cách này vẫn để mất danh sách khi tải thêm thất bại và giữ hai nút khác nhau cho cùng bước đầu tiên.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ một `main#main`, một `h1` và thứ tự đề mục. Dùng nút để thử lại, liên kết để chuyển sang Find. Thông báo lỗi một lần, gắn lời giải thích với nút thử lại. Dùng `role="status"` cho tiến độ và số kết quả mới. Đọc nhãn cùng số tiền, không phân biệt trạng thái chỉ bằng màu.

### 3.2. Keyboard & Navigation

Giữ tiêu điểm trên nút khi lỗi, tránh trả về `body`. Khi tải thành công, đưa tiêu điểm tới thẻ đầu tiên vừa thêm, hoặc thông báo cuối danh sách nếu không có thẻ mới. Enter trong biểu mẫu và thao tác bấm nút mở cùng bước 1. Giữ phím mũi tên, Home, End cho tab và Enter, Space cho mục mở rộng. Không thêm hộp thoại hoặc bẫy tiêu điểm.

### 3.3. Visual, Cognitive & Motor

Kiểm tra chữ thường ≥ 4,5:1, chữ lớn và điều khiển ≥ 3:1, viền tiêu điểm 2 px. Vùng chạm tối thiểu 44 × 44 px, ưu tiên 48 × 48 px cho nút chính. Kiểm tra xuống dòng ở 320 px, zoom 200% và `prefers-reduced-motion`. Không che tiêu điểm bằng header hoặc bảng kết quả.

## 4. Verification Plan

[Kết quả TRAD-114 và 24 ảnh đối chiếu](../design/2026-12-29-web-focused-review/README.md) · [Trích cây trợ năng](../design/2026-12-29-web-focused-review/accessibility.md)

- [x] Trong [kiểm thử hồi quy web](../../tradie-kite-web/scripts/check-web-ux.mjs), giả lập trang đầu thành công, trang sau lỗi 503 rồi phục hồi. Yêu cầu thứ tự offset `0 → 2 → 2`, số thẻ `2 → 2 → 4`, chỉ một nút thử lại. Thử thêm khi quay về từ hồ sơ và khi đổi bộ lọc giữa chừng.
- [x] Xác nhận chỉ một nút bắt đầu chung. Thử mô tả trống và có chữ, chọn nghề, quay lại, xem kết quả rỗng, lỗi và thành công. Không tự gửi dữ liệu liên hệ.
- [x] Kiểm tra năm nhãn tiền ở cả hai bố cục. Bước cuối không còn “Estimated total”.
- [x] Chạy type-check, lint, build, Chromium, WebKit và axe. Kiểm tra chạm giả lập, bàn phím, zoom 200% và cây trợ năng. Dùng `ariaSnapshot()` vì môi trường không có Playwright MCP để chạy `browser_snapshot`.
- [ ] Kiểm tra trực tiếp với trình đọc màn hình và màn hình cảm ứng trên thiết bị thật.
- [x] Lưu ảnh sau sửa ở các kích thước gốc và đối chiếu với ADR-0132.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án, xác nhận trong cuộc trò chuyện.
- **Date approved** 2026-12-29
- **Notes / Attached conditions** “Duyệt ADR-0133 phương án A, triển khai luôn nhé.” Phạm vi gồm ba thay đổi trên web theo phương án A. Theo dõi triển khai tại TRAD-114, tiếp nối đánh giá TRAD-113.
