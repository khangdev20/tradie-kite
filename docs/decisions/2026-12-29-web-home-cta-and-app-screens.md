# ADR-0135 · Dùng ảnh app thật và làm rõ hành động chính trên trang chủ TradieKite

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Thay thẻ HTML mô phỏng điện thoại bằng năm ảnh chụp màn hình app iOS. Giữ nội dung và điều khiển từng bước ở ngoài ảnh.
- [x] Thống nhất nút đăng ký tại thanh điều hướng, đầu trang, khối thanh toán và cuối trang. Giữ các hành động phụ dễ tìm và ít nổi bật hơn.
- [x] Giữ nguyên điểm đến, điều hướng bàn phím và năm nhãn giá A$485 đã duyệt. Chỉ áp dụng giao diện mới trên trang chủ.

## Serious impacts

- [x] Khách có thể tưởng đã tạo hóa đơn hay nhận được tiền. Luôn ghi rõ công việc mẫu, dùng dữ liệu thử và tách nút xem bước tiếp theo khỏi nút bên trong ảnh. Không liên kết tới luồng trả tiền mẫu.
- [x] Ảnh chụp có thể lộ dữ liệu khách. Dùng hồ sơ minh họa đã che số điện thoại từ dữ liệu đầu vào. Chỉ dùng vị trí đại diện cho khu vực Paddington, không có địa chỉ nhà, mã đăng nhập, mã QR hoặc URL riêng.
- [x] Người dùng màn hình nhỏ hoặc trình đọc màn hình có thể không đọc được chữ trong ảnh. Giữ toàn bộ nội dung cần thiết ở dạng văn bản, có tên cho từng ảnh và đường dẫn xem ảnh gốc.

## Metadata

- **Date created** 2026-12-29
- **Scope of impact** `tradie-kite-web` · Trang chủ `/` và ảnh minh họa · TRAD-117 và TRAD-118. Không sửa ứng dụng di động, API hay `packages/ui`.
- **Related spec** [Sản phẩm](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [UI](../specs/2026-11-30-ui-component-system-greenfield.md), [Design System v2](../web_design_system_v2_spec.md).
- **Related decisions** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0076](complete/2026-12-21-tradiekite-web-stitch-redesign.md), [ADR-0094](2026-12-26-isolate-customer-payment-prototypes.md), [ADR-0132](2026-12-29-web-ux-audit-fixes.md), [ADR-0133](2026-12-29-web-directory-retry-match-and-payment-example.md). [ADR-0134](2026-12-29-web-ux-reaudit-fixes.md) là đề xuất độc lập, vẫn chờ duyệt.

## 1. Context & Problem to Solve

Năm ảnh chủ dự án gửi chỉ ra bốn cụm hành động và một thẻ minh họa công việc. Ở đầu trang, hai nút có diện tích gần bằng nhau. Tại phần thanh toán, ba nhãn hiệu nằm trong ba hộp giống nút. Cuối trang, “Explore TradieKite” không nói rõ nội dung tiếp theo. Trong [WalkthroughSection](../../tradie-kite-web/components/stitch/HomepageInteractive.tsx#L191), thẻ mô phỏng lặp cùng bố cục qua năm bước và trộn lẫn nội dung app với nút chuyển bước của web.

[Ảnh chụp và nguồn dữ liệu](../design/2026-12-29-web-app-cta/README.md) dùng màn hình React Native hiện tại trên Simulator iPhone 17, dữ liệu thử cùng một việc thay vòi bếp. Bản Debug đã hiện cảnh báo Mapbox về `PointAnnotation`. Ảnh hoàn tất được chụp sau khi đóng cảnh báo. Kiểm tra riêng ghim trên bản phát hành trước khi dùng công khai. Không sửa ảnh để che lỗi.

## 2. Proposed Options & Trade-offs

### A · Đề xuất dùng ảnh nguyên bản và một kiểu nút đăng ký

[Xem bản minh họa tĩnh của cả 5 vị trí](../design/2026-12-29-web-app-cta/proposal.png) · [Mở năm ảnh chụp iOS gốc](../design/2026-12-29-web-app-cta/README.md)

Kiểu chữ Manrope cho tiêu đề, Inter cho thao tác. Nút chính nền xanh rừng, chữ ngà và một mũi tên vàng hướng sang phải. Trên nền tối dùng nút vàng, chữ và mũi tên xanh đậm. Nút bo 12 px, nhãn 16 px đậm vừa, cao 54–56 px trong nội dung và 48 px ở thanh đầu trang. Mũi tên nằm cùng vùng bấm. Hành động phụ dùng liên kết có gạch chân và dấu chỉ hướng. Giữ phần trống giữa các đích bấm, cho xuống hàng khi thiếu chỗ.

| Vị trí theo ảnh | Đề xuất | Kết quả cần kiểm tra |
| --- | --- | --- |
| 01 · [Thanh điều hướng](../../tradie-kite-web/components/stitch/StitchHeader.tsx#L328) | “Sign in” là liên kết gọn, “Start free” là nút chính. Chỉ bật biến thể mới trên trang chủ. | Giữ `/sign-in` và `/join`. Ở 320 px, logo, nút đăng ký và nút menu vẫn vừa hàng. Không đổi thứ bậc của Find và Smart Match. |
| 02 · [Đầu trang](../../tradie-kite-web/app/%28landing%29/page.tsx#L104) | “Start free” tới `/join`. “See a sample job” có mũi tên xuống, thay nút trắng “See how it works”. | Cuộn đến `#walkthrough` dưới thanh cố định. Giữ thông tin 30 việc/tháng, không cần thẻ, liên kết bảng giá và lối tìm thợ. |
| 03 · [Ví dụ A$485](../../tradie-kite-web/components/stitch/HomepageInteractive.tsx#L145) | Mỗi bước có một ảnh app đúng trạng thái, caption “Sample job”, số tiền và nút chuyển bước nằm ngoài ảnh. Dùng [yêu cầu](../design/2026-12-29-web-app-cta/screens/01-request.png), [báo giá đã gửi](../design/2026-12-29-web-app-cta/screens/02-quote.png), [việc đã xong](../design/2026-12-29-web-app-cta/screens/03-completed.png), [hóa đơn nháp](../design/2026-12-29-web-app-cta/screens/04-invoice-draft.png) và [hóa đơn đã trả](../design/2026-12-29-web-app-cta/screens/05-paid.png). | Nút lần lượt là “View quote”, “See completed job”, “View draft invoice”, “See paid invoice”, “Restart walkthrough”. Không thao tác được với nút trong ảnh. Mỗi bước giữ đúng nhãn tiền của ADR-0133, GST và xác nhận thanh toán mẫu ở bước 5. |
| 04 · [Thanh toán](../../tradie-kite-web/app/%28landing%29/page.tsx#L443) | Một nút vàng “Start free” dẫn tới `/join`. Gom Visa, Mastercard và Powered by Stripe vào một dải nhận diện gọn, không tạo ba nút giả. | Giữ nguyên tỉ lệ logo, phí xử lý Stripe, mức thu 0% của TradieKite và điều kiện Solo cho Tap to Pay. Không đổi nhóm logo ở nơi khác. |
| 05 · [Cuối trang](../../tradie-kite-web/app/%28landing%29/page.tsx#L943) | Dùng “Start free” nhất quán và liên kết phụ “See tradie features” trên nền ảnh tối. | Giữ `/join` và `/for-tradies`. Nhãn và viền tiêu điểm đọc được ở vùng nền sáng nhất, không xô lệch khi đổi trạng thái. |

**Ảnh và hiệu năng.** Dùng `next/image` với kích thước nguồn 1206 × 2622, `sizes` đúng chiều rộng hiển thị và giữ nguyên tỉ lệ. Không cắt nội dung, chồng nút, thêm tai thỏ hoặc ghép màn hình mới. Giữ chỗ trước khi ảnh tải, chỉ yêu cầu ảnh của bước đang mở khi đến gần khung nhìn. Khi ảnh lỗi, người dùng vẫn đọc được các bước và chuyển tiếp. Dùng một bộ ảnh cho cả bố cục điện thoại và máy tính.

**Đánh đổi.** Ảnh phản ánh đúng sản phẩm và có thể lỗi thời khi app đổi giao diện. Cần chụp lại khi nội dung chính thay đổi. Trên điện thoại, ưu tiên mô tả và nút chuyển bước gần nhau để người dùng không phải cuộn qua hết chiều cao ảnh mỗi lần chuyển.

### B · Giữ thẻ HTML, chỉ cập nhật nút và thêm liên kết xem ảnh

Giảm dung lượng trang và có thể chỉnh từng dòng minh họa trực tiếp. Người xem vẫn phải mở thêm một trang để biết giao diện app thật. Thẻ HTML tiếp tục cần bảo trì riêng nên không đề xuất cách này.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Dùng liên kết cho chuyển trang hoặc tới mục, nút cho chuyển bước. Mũi tên trang trí ẩn khỏi cây trợ năng. Giữ một `h1` và thứ tự `h2`, `h3`. Dùng mô tả ảnh ngắn theo trạng thái. Chỉ có một bước đang mở trong cây trợ năng, không đọc trùng nội dung hoặc biến chữ trong ảnh thành điều khiển.

### 3.2. Keyboard & Navigation

Giữ Tab, Shift+Tab, mũi tên, Home, End cho nhóm tab desktop và Enter, Space cho mục mở rộng di động. Chuyển bước đưa tiêu điểm tới tiêu đề điều khiển tương ứng. Giữ Escape và hoàn trả tiêu điểm cho hộp thoại menu. Liên kết ảnh gốc ghi rõ nếu mở tab mới. Không thêm hộp thoại, phím tắt hoặc bước tự chuyển.

### 3.3. Visual, Cognitive & Motor

Mục tiêu chạm tối thiểu 44 × 44 px, ưu tiên 48 px trở lên. Viền tiêu điểm 2 px, tương phản tối thiểu 3:1 cho viền và điều khiển, 4,5:1 cho chữ thường. Thử zoom 200%. Dấu gạch chân giúp nhận biết liên kết. Chỉ đổi màu và dịch mũi tên nhẹ khi rê chuột. Tắt chuyển động và cuộn mượt với `prefers-reduced-motion: reduce`.

## 4. Verification Plan

[Ảnh trước và sau cùng kết quả kiểm tra TRAD-118](../design/2026-12-29-web-app-cta/verification.md) · [Thành phần CTA](../../tradie-kite-web/components/stitch/HomeActions.tsx)

- [x] `npm run type-check`, `npm run lint` và `npm run build` đều đạt. [Bộ hồi quy](../../tradie-kite-web/scripts/check-web-ux.mjs) đạt 21/21 ca trên từng trình duyệt Chromium và WebKit.
- [x] Kiểm tra 5 cụm ở 320, 390, 768, 1024, 1152 và 1440 px, trạng thái bấm, rê chuột, bàn phím, zoom 200%, giảm chuyển động và cảm ứng mô phỏng.
- [x] Kiểm tra đích đến, Back và tiêu điểm, cả khi Back ngay sau khi mở đăng ký. Đối chiếu 5 ảnh, 5 nhãn A$485, GST, tải chậm, ảnh lỗi và chuyển lại bước đầu. Không gửi thông tin hoặc thu tiền.
- [x] Đối chiếu cây trợ năng bằng `ariaSnapshot()` cục bộ, chạy axe và đo tương phản trên nền ảnh. Kiểm tra tải ảnh theo bước, giữ chỗ và đối chiếu với ảnh chụp từ dữ liệu thử.
- [ ] Kiểm tra trên điện thoại thật với VoiceOver và cảm ứng. Kiểm tra ghim ở bước 3 trên bản phát hành iOS trước khi dùng ảnh công khai.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án, xác nhận trong cuộc trò chuyện.
- **Date approved** 2026-12-29
- **Notes / Attached conditions** “Duyệt ADR-0135 A, triển khai luôn”. Triển khai 5 vị trí trên trang chủ trong TRAD-118. ADR-0134 vẫn chờ duyệt riêng.
