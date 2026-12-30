# ADR-0136 · Giới thiệu TradieKite qua một công việc mẫu trên trang chủ

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Dùng một công việc mẫu để giới thiệu phần mềm cho thợ độc lập tại Úc. Đặt ảnh hóa đơn nháp từ app cạnh ảnh thợ thay vòi. Giữ “Start free” dẫn đến `/join`.
- [x] Tổ chức lại trang `/` theo trình tự công việc, đưa điều kiện Free và Solo lên trước các phần chuyên sâu. Giữ ví dụ 5 bước và lối tìm thợ.
- [x] Áp dụng `landing-page-design` cho bố cục, nội dung và chuyển động. Ưu tiên nhận diện TradieKite và độ tương phản đã duyệt khi quy tắc của skill khác chuẩn dự án.

## Serious impacts

- [x] Thợ có thể hiểu A$19 là giá Solo mặc định. Hiện A$29/tháng làm giá chuẩn và ghi rõ điều kiện nhận, duy trì giá sáng lập ngay bên cạnh.
- [x] Khách có thể hiểu ảnh công việc là giao dịch hoặc lời chứng thực thật. Ghi “Sample invoice”, chỉ dùng dữ liệu mẫu đã kiểm tra và không tạo nút gửi hóa đơn hoặc trả tiền trên web.
- [x] Khách tìm thợ và người dùng bàn phím có thể mất đường đi khi đổi thứ tự trang. Giữ Find, Smart Match, các liên kết neo, phím điều hướng, tiêu điểm sau Back và cấu trúc menu đã duyệt.

## Metadata

- **Date created** 2026-12-29
- **Scope of impact** `tradie-kite-web` · Trang chủ `/` · TRAD-119. Trang `/for-tradies` là đích liên kết. Không sửa trang đó, app, Core, Business Panel hay gói dùng chung.
- **Related spec** [Sản phẩm và giá](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [UI](../specs/2026-11-30-ui-component-system-greenfield.md), [Web v2](../web_design_system_v2_spec.md), [xác thực](../specs/2026-11-30-auth-flow.md).
- **Related decisions** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0056](complete/2026-12-13-web-tradie-join-wiring.md), [ADR-0075](2026-12-21-tradiekite-brand-pack-01a.md), [ADR-0076](complete/2026-12-21-tradiekite-web-stitch-redesign.md), [ADR-0094](2026-12-26-isolate-customer-payment-prototypes.md), [ADR-0118](2026-12-28-free-activation-and-job-start.md), [ADR-0132](2026-12-29-web-ux-audit-fixes.md), [ADR-0133](2026-12-29-web-directory-retry-match-and-payment-example.md), [ADR-0135](2026-12-29-web-home-cta-and-app-screens.md).
- **Phạm vi tách riêng** [ADR-0134](2026-12-29-web-ux-reaudit-fixes.md) vẫn chờ duyệt. Giữ riêng 10 mục đó, bao gồm xử lý dropdown, cách xếp các cặp số tiền trong Business insights và Business Panel, cùng trang Offer.

## 1. Context & Problem to Solve

[Đối chiếu 5 kích thước và ba bản vẽ](../design/2026-12-29-web-landing-page-design/README.md) · [Desktop](../design/2026-12-29-web-landing-page-design/desktop.jpg) · [Mobile](../design/2026-12-29-web-landing-page-design/mobile.jpg) · [Giá](../design/2026-12-29-web-landing-page-design/pricing.jpg)

Giả định người xem đến từ tìm kiếm hoặc giới thiệu và lần đầu biết TradieKite. Hành động chính là bắt đầu đăng ký Free. Hoàn tất đăng ký mới là kết quả kinh doanh. Hiện chưa có số liệu nguồn truy cập hay tỷ lệ chuyển đổi để khẳng định hiệu quả.

- [Mở đầu trước khi sửa](../design/2026-12-29-web-app-cta/verification/desktop-hero.jpg) dùng bốn dòng tiêu đề ở cả 390 và 1440 px. Thẻ HTML và thông báo “Payment received” lặp A$485. Ảnh thật của app xuất hiện ở phần ví dụ phía dưới.
- Tại 390 × 844, nút đăng ký trong nội dung bắt đầu ở 490 px. Bảng giá bắt đầu ở 11.066 px. Sáu thẻ tính năng, mục dành cho Úc và câu chuyện ngày làm việc lặp lại nhiều nội dung của ví dụ.
- Khối giá cũ làm nổi A$19 và đặt Team ngang hàng với hai gói có thể dùng. Trang có mười câu hỏi hữu ích, bảng so sánh và lối đi cho cả thợ lẫn khách. Giữ các nội dung này.

## 2. Proposed Options & Trade-offs

### A · Đề xuất nâng cấp toàn bộ trang chủ theo một công việc mẫu

Chọn bố cục A của [landing-page-design](../../.agents/skills/landing-page-design/SKILL.md). Hình app và một công việc thay vòi bếp giải thích nhanh báo giá, hóa đơn và thu tiền. Người đã biết sản phẩm có thể đăng ký hoặc xem giá ngay.

| Thứ tự | Quyết định nội dung và bố cục |
| --- | --- |
| 1 · Đầu trang | Dùng “For Australian tradies”, H1 “Send the invoice before you drive off.” và câu “Quote the job, send a GST invoice and share a payment link from your phone.” Giữ [HomeActions](../../tradie-kite-web/components/stitch/HomeActions.tsx) với “Start free” và “See a sample job”. Đặt “Up to 30 jobs a month on Free. No credit card required.” sát hành động chính, giữ “See plans” và liên kết tìm thợ. |
| 2 · Sản phẩm | Thay thẻ HTML và thông báo thanh toán ở đầu trang bằng [ảnh thợ](../../tradie-kite-web/public/images/stitch/trade_plumbing.jpg) và [hóa đơn nháp](../design/2026-12-29-web-app-cta/screens/04-invoice-draft.png). Ở màn nhỏ, đặt chữ và nút trước ảnh. Không cắt ảnh app hay phủ thao tác lên ảnh. |
| 3 · Lợi ích | Tại `#benefits` dùng ba mục “Keep the job details together”, “Agree on the price”, “Send the invoice on site”. Mỗi mục giải thích một kết quả với chi tiết cụ thể về ghi chú ngoại tuyến, khách duyệt báo giá và kiểm tra GST. Dùng hàng văn bản và khoảng trắng. Đưa phần chi tiết về chi phí, tracking và báo cáo xuống cùng nội dung quản lý. |
| 4 · Ví dụ | Giữ [`#walkthrough`](../../tradie-kite-web/components/stitch/HomepageInteractive.tsx#L191), 5 ảnh, nhãn tiền theo bước, GST, nút chuyển bước, xem ảnh gốc và bắt đầu lại. Đưa câu chuyện “A Tuesday…” vào chính ví dụ thay vì kể lại sau giá. Kết bằng câu hai dòng “Tools packed. / Invoice sent.” trong bối cảnh mẫu. |
| 5 · Thanh toán và giá | Giữ `#payments`, CTA vàng, dải logo, Tap to Pay trên Solo với thiết bị đủ điều kiện, phí Stripe và mức thu 0% của TradieKite. Đưa `#pricing` ngay sau phần này. Free A$0, tối đa 30 việc mỗi tháng. Solo A$29/tháng, giá sáng lập A$19/tháng khi bắt đầu Solo trong 3 tháng đầu sau ra mắt và duy trì đăng ký. Giá AUD đã gồm GST. Giữ `/offer#fine` và bảng “Compare all plan features”. Team chỉ hiện trạng thái đang phát triển. |
| 6 · Nội dung chuyên sâu | Giữ `#business-panel`, ví dụ báo cáo, liên kết xem tracking, Xero và nhắc giấy tờ, phân biệt rõ Free và Solo. Rút gọn `#industries`, giữ đúng các nghề và URL bộ lọc hiện có. Không biến nghề chưa có bộ lọc thành liên kết mới. |
| 7 · Câu hỏi và kết trang | Giữ mười câu hỏi và câu trả lời ở `#faq`. Đưa giới hạn Free, thẻ, hủy Solo, thanh toán và ngoại tuyến lên trước. Giữ `details/summary` và trình tự đọc tự nhiên. Kết bằng “Start free” cùng “See tradie features”. |

**Thiết kế.** Áp dụng thang chữ và khoảng cách của skill trong phạm vi trang. Heading 1 ở desktop 60/60, Heading 3 ở mobile 36/40, chiều rộng chữ tối đa 680 px. Dùng Button-md 16/24 và Button-sm 14/20. Ưu tiên 16, 24, 32, 48 và 64 px cho khoảng cách. Thanh điều hướng gọn, có lề trên, giữ nguyên chức năng. Màu xanh rừng, vàng, nền ngà và xanh nhạt theo Brand Pack 01A. Giữ Manrope 700 cho tiêu đề, Inter cho nội dung và SVG của dự án theo ADR-0076 và ADR-0135. Đây là ngoại lệ có chủ đích đối với yêu cầu một phông chữ, chữ chuyển sắc và bộ icon mới của skill.

**Chuyển động.** Chỉ nhấn từng từ của câu kết ví dụ một lần khi cuộn đến. Dùng `IntersectionObserver`, đường cong `cubic-bezier(0.22,1,0.36,1)` và chuyển độ đậm bằng lớp màu có tương phản đạt chuẩn. Câu vẫn đọc đủ trước khi chạy hiệu ứng. Ưu tiên nội dung tĩnh khi JavaScript bị tắt hoặc người dùng giảm chuyển động.

**Kỹ thuật.** Giữ Next.js, Tailwind v4 và các thành phần tương tác hiện có. Dùng `next/image` với kích thước và `sizes` cụ thể. Ảnh số 04 được phép xuất hiện trước trong phần mở đầu. Các ảnh khác chỉ tải khi bước tương ứng đến gần màn hình. Dùng chung tệp gốc. Không thêm API, phụ thuộc chạy thật, dịch vụ theo dõi, route hay lưu trữ. Giữ điều kiện ADR-0015 và các đường dẫn của ADR-0094.

**Tìm kiếm.** Giữ trang chính có thể lập chỉ mục. Dùng tiêu đề “Job management and GST invoices for Australian tradies | TradieKite” và mô tả “Quote jobs, send GST invoices and share payment links from your phone. Start free with up to 30 jobs a month. No credit card required.” Đồng bộ Open Graph và Twitter của riêng `/`, giữ ảnh thương hiệu. Xác minh URL ảnh trên đúng môi trường. Giữ câu hỏi và câu trả lời dạng văn bản. Không tạo lời chứng thực, số khách, đánh giá, trang pháp lý hoặc đường dẫn chưa có nguồn đã duyệt.

**Đánh đổi.** Ảnh app ở đầu trang làm tăng lượng ảnh tải ban đầu. Cần kiểm tra chi phí trên mạng chậm và cập nhật khi app thay đổi. Bảng giá dễ tìm hơn nhưng khách quan tâm báo cáo cần cuộn thêm. Giữ các liên kết neo để họ đi thẳng đến mục cần xem.

### B · Chỉ đổi phần mở đầu

Ít thay đổi, giảm công kiểm thử. Giữ nguyên thứ tự và độ dài các đoạn lặp, vị trí bảng giá và cách giới thiệu Team. Chọn B khi chỉ muốn thử thông điệp chính trước.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ skip link, `header`, `nav`, một `main`, một `h1` cùng các `h2`, `h3` đúng cấp. Tách ảnh minh họa và ảnh có thông tin. Ghi “Sample invoice” bằng văn bản, dùng alt ngắn cho hóa đơn. Ẩn lớp chữ hiệu ứng khỏi cây trợ năng để câu chỉ được đọc một lần. Giữ tên, trạng thái mở, chọn, nhãn giá, caption và tiêu đề bảng.

### 3.2. Keyboard & Navigation

Tab và Shift+Tab theo thứ tự hiển thị. Giữ Escape và trả tiêu điểm khi đóng menu. Back quay về CTA trước đó. Giữ phím mũi tên, Home, End, Enter và Space của ví dụ. Điều chỉnh khoảng bù cuộn cho thanh điều hướng mới để tiêu đề và viền tiêu điểm không bị che. Không tự chuyển bước hoặc thêm phím tắt.

### 3.3. Visual, Cognitive & Motor

Tối thiểu 4,5:1 cho chữ thường, 3:1 cho chữ lớn, điều khiển và viền tiêu điểm 2 px. Đích chạm tối thiểu 44 × 44 px, ưu tiên 48–56 px. Kiểm tra zoom 200%, ảnh lỗi, kết nối chậm, chế độ tương phản cao và `prefers-reduced-motion`. Link đăng ký, điều kiện giá, nội dung mẫu và điều khiển vẫn dùng được khi ảnh không tải.

## 4. Verification Plan

[Kết quả TRAD-120 và ảnh chụp bản chạy thật](../design/2026-12-29-web-landing-page-design/verification.md) · [Trang chủ](../../tradie-kite-web/app/%28landing%29/page.tsx) · [Bảng giá](../../tradie-kite-web/app/%28landing%29/Pricing.tsx)

- [x] Chạy `npm run type-check`, `npm run lint`, `npm run build` và [bộ hồi quy web](../../tradie-kite-web/scripts/check-web-ux.mjs) trên Chromium và WebKit. Bổ sung kiểm tra ảnh mẫu, liên kết neo, trình tự, điều kiện hai gói và tiêu điểm khi chuyển bước nhanh.
- [x] Đối chiếu 320, 390, 768, 1024, 1152 và 1440 px. Ở 390 × 844, nút chính bắt đầu ở 320 px và ảnh hóa đơn ở 584 px. Bảng giá đóng bắt đầu ở 4.518 px, đạt mục tiêu trước 6.000 px.
- [x] Kiểm tra bàn phím, Back, cảm ứng mô phỏng, zoom 200%, tương phản và giảm chuyển động. Dùng Playwright `ariaSnapshot()` cục bộ và axe.
- [x] So sánh LCP, lượng tải ban đầu và dịch chuyển bố cục cùng cấu hình mạng. Kiểm tra metadata, ảnh lỗi, từng mức giá, nhãn ví dụ, đích điều hướng và các trang dùng chung header.
- [ ] Kiểm tra VoiceOver và thao tác chạm trên điện thoại thật. Kiểm tra ghim bản đồ trong ảnh 03 trên bản phát hành iOS trước khi dùng công khai theo ADR-0135.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án xác nhận trong cuộc trò chuyện.
- **Date approved** 2026-12-29
- **Notes / Attached conditions** “Duyệt A, nâng cấp toàn trang chủ”. Triển khai phương án A trong TRAD-120, giữ ADR-0134 riêng.
