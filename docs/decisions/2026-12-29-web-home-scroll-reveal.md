# ADR-0138 · Hiện dần từng phần và từng thẻ khi cuộn trang chủ

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Chọn A. Tám phần nội dung sau hero hiện dần và đi lên một lần khi cuộn tới. Giữ hiệu ứng mở đầu của ADR-0137.
- [x] Các thẻ cùng hàng xuất hiện cách nhau 90 ms theo thứ tự đọc, trễ tối đa 270 ms. Thẻ xếp dọc bắt đầu riêng khi vào màn hình.
- [x] Hiện ngay nội dung đích khi dùng bàn phím, mở liên kết neo, quay lại, cuộn nhanh hoặc bật giảm chuyển động. Giữ cố định thanh điều hướng, nút và liên kết ở chân trang.

## Serious impacts

- [x] Người đọc có thể gặp khoảng trống nếu mã tải chậm hoặc gặp lỗi. HTML ban đầu hiển thị đầy đủ. Chỉ thêm hiệu ứng khi trình duyệt đã xác định phần tử đi vào màn hình.
- [x] Người dùng bàn phím và cảm ứng có thể mất dấu hoặc bấm nhầm khi nội dung di chuyển. Giữ vị trí thực của vùng bấm. Khi có tương tác, kết thúc hiệu ứng liên quan ngay, kể cả thời gian chờ.
- [x] Chuyển động liên tục có thể gây khó chịu. Không chạy lặp khi cuộn ngược. Không tự cuộn, phóng nền theo tốc độ cuộn hoặc làm chậm thao tác để đợi hiệu ứng.

## Metadata

- **Ngày tạo** 29/12/2026 · TRAD-123
- **Phạm vi** Trang `/` của `tradie-kite-web`. Giữ nội dung, giá, ảnh, đích liên kết và bố cục. Không thay đổi các trang dùng chung header, footer, app di động, API hoặc phạm vi ADR-0134.
- **Thiết kế** [Máy tính · 19 giây](../design/2026-12-29-web-home-scroll-reveal/desktop.mp4) · [Điện thoại · 24 giây](../design/2026-12-29-web-home-scroll-reveal/mobile.mp4) · [Các mốc để xem](../design/2026-12-29-web-home-scroll-reveal/README.md)
- **Tài liệu** [UI](../specs/2026-11-30-ui-component-system-greenfield.md), [Design System v2](../web_design_system_v2_spec.md), [Sản phẩm](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md).
- **Quyết định liên quan** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0076](complete/2026-12-21-tradiekite-web-stitch-redesign.md), [ADR-0135](2026-12-29-web-home-cta-and-app-screens.md), [ADR-0136](2026-12-29-web-landing-page-design.md), [ADR-0137](2026-12-29-web-home-motion.md).

## 1. Context & Problem to Solve

Ở [bản ADR-0137](../design/2026-12-29-web-home-motion/verification.md), chuyển động tập trung ở hóa đơn, ảnh minh họa, dấu kiểm và nét bút. Chủ dự án muốn thấy từng phần hiện dần từ dưới lên và các thẻ lần lượt đi vào màn hình. Ở 390 px, phần ví dụ cao khoảng 1.819 px và bảng giá cao 1.410 px. Nếu bắt đầu mọi hiệu ứng khi tiêu đề vừa hiện, người xem sẽ bỏ lỡ các thẻ bên dưới.

## 2. Proposed Options & Trade-offs

### A · Đề xuất hiện theo từng nhóm trong vùng nhìn

Tiêu đề và lời dẫn đi lên tối đa 32 px trong 680 ms trên máy tính, 24 px trong 600 ms trên điện thoại. Nội dung chuyển từ trong suốt đến rõ hoàn toàn theo `cubic-bezier(0.22,1,0.36,1)`. Mỗi nhóm chỉ hiện một lần. Các thẻ cùng hàng bắt đầu sau 0, 90, 180 và 270 ms. Mỗi hàng tính lại từ đầu. Ở bố cục một cột, mỗi thẻ tự hiện khi cuộn tới.

| Khu vực | Thứ tự khi cuộn bình thường |
| --- | --- |
| Lợi ích | Tiêu đề, sau đó ba mục từ nhận việc đến gửi hóa đơn. |
| Công việc mẫu | Lời dẫn, danh sách bước và khung ảnh. Khi chọn bước, chỉ áp dụng chuyển ảnh của ADR-0137. Giữ nguyên câu “Tools packed. Invoice sent.” |
| Thanh toán | Tiêu đề và mô tả, các phương thức theo từng hàng, ảnh trong khung. Nút “Start free” luôn sẵn sàng. |
| Bảng giá | Tiêu đề, Free rồi Solo. Trên điện thoại, Solo đợi tới lượt cuộn của chính nó. Giá và điều kiện đi cùng nhau. Giữ dấu kiểm của ADR-0137. |
| Business Panel | Lời dẫn, các tính năng, báo cáo mẫu và bảng điều hành theo vị trí thực. Số tiền giữ nguyên. |
| Ngành nghề | Plumbing, Electrical, Carpentry, Landscaping. Bắt đầu lại độ trễ từ đầu mỗi hàng ở lưới hai cột. |
| FAQ | Tiêu đề và nhóm câu hỏi. Mười hàng mở được ngay, không xếp hàng chờ và không phát lại khi mở câu trả lời. |
| Lời mời cuối | Tiêu đề và lời dẫn đi lên cùng nhau. Giữ nét bút vàng dưới “good stuff.” và vị trí hai liên kết. |

Tận dụng `IntersectionObserver` của [HomeMotion](../../tradie-kite-web/app/%28landing%29/HomeMotion.tsx) và [CSS trang chủ](../../tradie-kite-web/app/%28landing%29/home.css). Dùng vị trí của khung tĩnh để nhận biết khi phần đầu đi vào khoảng 10% cuối màn hình. Chỉ chuyển `opacity` và `transform` trên lớp nội dung. Không cộng dồn chuyển động ở cả khối cha lẫn thẻ con. Giữ cơ chế tải ảnh độc lập. Không thêm thư viện, video, yêu cầu mạng hay trình nghe từng sự kiện cuộn.

Phần đã nằm trong màn hình khi tải phải giữ nguyên. Nếu trình duyệt báo nhiều vị trí trong một lượt, dùng vị trí cuối của từng phần tử. Khi nhảy qua nhiều phần, đưa các mục đã vượt vùng bắt đầu về trạng thái cuối. Dừng theo dõi sau lần hiện đầu. Phương án này cần kiểm tra kỹ hàng đổi số cột, ảnh chậm và chuyển động cũ khi người xem cuộn nhanh.

### B · Nhịp ngắn hơn

Giữ đủ tám phần và cùng thứ tự, giảm hành trình còn 16 px trong 400 ms, các thẻ cách nhau 50 ms. Đọc nhanh hơn khi lướt, nhưng khó thấy thứ tự của ba mục lợi ích và bốn thẻ ngành nghề.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ một H1, thứ tự H2 và H3, danh sách, tab, bảng, `details`, alt và nhãn lỗi ảnh. Mỗi nội dung có một bản duy nhất trong cây trợ năng, kể cả khi đang chờ hiệu ứng. Không thêm `aria-hidden` hoặc thông báo đọc màn hình khi cuộn. Không trì hoãn văn bản theo thời điểm tải ảnh.

### 3.2. Keyboard & Navigation

Giữ skip link, Tab, Shift+Tab, Enter, Space, Escape và điều hướng tab hiện có. Đích neo, phần có tiêu điểm và vị trí khôi phục sau Back hiện ngay dưới header. Không đổi tiêu điểm, thứ tự DOM hay vị trí cuộn. Hủy chuyển động khi tương tác để không có nút trong suốt vẫn nhận thao tác.

### 3.3. Visual, Cognitive & Motor

Giữ tương phản chữ thường từ 4,5:1, chữ lớn và điều khiển từ 3:1, viền tiêu điểm ít nhất 2 px, vùng chạm từ 44 × 44 px và ưu tiên 48–56 px. Không làm mờ nhãn đang được thao tác. Khi bật `prefers-reduced-motion` hoặc `forced-colors`, bỏ cả độ trễ lẫn chuyển động đang chạy. Khi in, tắt JavaScript hoặc thiếu bộ quan sát, giữ nội dung ở trạng thái cuối.

## 4. Verification Plan

[Kết quả TRAD-124](../design/2026-12-29-web-home-scroll-reveal/verification.md) · [Máy tính](../design/2026-12-29-web-home-scroll-reveal/verification/desktop.mp4) · [Điện thoại mô phỏng](../design/2026-12-29-web-home-scroll-reveal/verification/mobile.mp4)

- [x] Chạy `npm run type-check`, `npm run lint`, `npm run build` và [bộ hồi quy web](../../tradie-kite-web/scripts/check-web-ux.mjs) trên Chromium và WebKit. Cả hai qua 37/37 bài.
- [x] Kiểm tra tám phần ở 320, 352, 390, 768, 1024, 1152 và 1440 px, thu phóng 200%, lưới 1/2/4 cột, cuộn nhanh, cuộn ngược, ảnh lỗi, xoay màn hình và thay đổi giảm chuyển động giữa chừng.
- [x] Kiểm tra Tab, chạm mô phỏng, Back, `#walkthrough`, `#pricing`, `#faq`, mở FAQ và bảng so sánh. Dùng `ariaSnapshot()` cục bộ và axe vì không có Playwright MCP.
- [x] Đo vị trí CTA, số yêu cầu, LCP và CLS cùng cấu hình ADR-0137. Quay bản chạy thật để so sánh với hai video thiết kế.
- [ ] Kiểm tra riêng VoiceOver và thao tác trên điện thoại thật.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án xác nhận trong cuộc trò chuyện.
- **Date approved** 29/12/2026
- **Notes / Attached conditions** “Duyệt A, triển khai toàn trang chủ”. Triển khai và xác minh trong TRAD-124 theo bản mẫu TRAD-123.
