# ADR-0139 · Nền minh họa cho phần mở đầu trang chủ TradieKite

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Chọn A với bản vẽ ngôi nhà trên giấy kẻ ô.
- [x] Chỉ đổi nền phần mở đầu trang chủ. Giữ nguyên ảnh thợ, ảnh hóa đơn, nội dung, vị trí các nút và chuyển động đã duyệt.
- [x] Đặt hình minh họa tĩnh ở mép trang. Trên màn hình hẹp, thu gọn hình vào góc trên bên phải và phía sau cụm ảnh.

## Serious impacts

- [x] Người thị lực kém có thể khó đọc chữ nhỏ khi đường kẻ hoặc mảng màu đi qua liên kết. Giữ nền kem dưới toàn bộ chữ và vùng bấm, ẩn họa tiết khi thiếu chỗ hoặc khi dùng chế độ màu bắt buộc.
- [x] Người dùng bàn phím và cảm ứng có thể mất dấu tiêu điểm hoặc bị chặn thao tác nếu lớp nền chồng lên nội dung. Đặt trang trí sau nội dung, bỏ qua sự kiện con trỏ và chỉ cắt phần tràn của lớp nền.

## Metadata

- **Ngày tạo** 29/12/2026 · TRAD-125
- **Phạm vi** Phần đầu trang `/` của `tradie-kite-web`, kết thúc trước `#benefits`. Giữ nguyên header dùng chung, các phần bên dưới, ứng dụng di động và API.
- **Bản mẫu** [Hiện tại](../design/2026-12-29-web-hero-background/current-wide.jpg) · [A](../design/2026-12-29-web-hero-background/a-wide.jpg) · [B](../design/2026-12-29-web-hero-background/b-wide.jpg) · [So sánh máy tính và điện thoại](../design/2026-12-29-web-hero-background/README.md)
- **Tài liệu** [Hệ thống UI](../specs/2026-11-30-ui-component-system-greenfield.md), [Design System v2](../web_design_system_v2_spec.md), [Hướng dẫn sản phẩm](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md).
- **Quyết định liên quan** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0076](complete/2026-12-21-tradiekite-web-stitch-redesign.md), [ADR-0135](2026-12-29-web-home-cta-and-app-screens.md), [ADR-0136](2026-12-29-web-landing-page-design.md), [ADR-0137](2026-12-29-web-home-motion.md), [ADR-0138](2026-12-29-web-home-scroll-reveal.md).

## 1. Context & Problem to Solve

Chủ dự án nhận xét nền phần đầu trang còn đơn điệu. Ở khung nhìn 1.728 px gần với ảnh phản hồi, từ mép trái đến tiêu đề và từ hóa đơn đến mép phải đều có khoảng 248 px nền kem. Có thể dùng hai khoảng này để gợi không gian làm việc của người thợ. Ở 1.024 px, mỗi bên chỉ còn 24 px nên cần điều chỉnh hình theo chỗ trống thực tế.

## 2. Proposed Options & Trade-offs

### A · Đề xuất dùng bản vẽ ngôi nhà

Đặt lưới giấy xanh nhạt, mặt trời vàng và nét vẽ mặt đứng ngôi nhà phía sau hóa đơn. Ở màn hình rộng, một phần bản vẽ mặt bằng nghiêng nhẹ đi vào từ mép trái. Mái nhà gợi lại hình nhỏ cạnh số tiền trên hóa đơn. Cách này bám theo gợi ý giấy kẻ ô và biên nhận trong hướng dẫn sản phẩm.

Giữ vùng chữ nền kem. Khi khoảng lề thu hẹp, bỏ dần phần mặt bằng. Với bố cục một cột, giữ một phần mái nhà và mặt trời ở góc trên, đặt phần lưới còn lại sau ảnh, tránh chú thích “Kitchen tap replacement” và liên kết “Find one”. Nét vẽ cần căn theo khung ảnh để khi thay đổi cỡ chữ, bố cục vẫn dễ đọc.

### B · Nếp gấp cánh diều

Dùng các mảng xanh rừng, một đường gấp vàng và cánh diều có đuôi nét đứt ở mép phải. Cách này làm nổi đường viền điện thoại và dùng ít nét hơn. Mảng tối chiếm nhiều diện tích trên màn hình rộng, dễ thu hút mắt trước tiêu đề và nút “Start free”.

### Cách triển khai chung sau khi duyệt

Dùng CSS và hình vector tĩnh cục bộ. Đặt lớp nền độc lập với luồng bố cục và giới hạn trong phần mở đầu. Giữ nguyên ưu tiên tải ảnh thật, nét bút vàng, hiệu ứng hóa đơn và thứ tự hiện khi cuộn. Không thêm JavaScript, thư viện, chuyển động theo cuộn hoặc ảnh nền toàn màn hình. Nếu hình không tải, nền kem vẫn đủ để đọc và thao tác.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Hình trang trí không chứa thông tin mới. Dùng nền CSS hoặc SVG với `aria-hidden="true"` và `focusable="false"`. Giữ một H1, thứ tự tiêu đề, mô tả ảnh thật, chú thích, tên và đích của liên kết. Không thêm thông báo cho trình đọc màn hình.

### 3.2. Keyboard & Navigation

Giữ skip link, Tab, Shift+Tab, Enter, Escape, menu và điều hướng đến `#walkthrough`, `#pricing` và trang tìm thợ. Đặt `pointer-events: none` cho lớp nền. Không cắt viền tiêu điểm, đổi vị trí cuộn hay mở rộng chiều ngang trang.

### 3.3. Visual, Cognitive & Motor

Giữ tương phản chữ thường từ 4,5:1, chữ lớn và điều khiển từ 3:1, viền tiêu điểm ít nhất 2 px và vùng chạm tối thiểu 44 × 44 px, ưu tiên 48 px trở lên. Nền luôn đứng yên. Giữ hành vi `prefers-reduced-motion` của ADR-0137 và ADR-0138. Ẩn trang trí khi in và khi bật `forced-colors`.

## 4. Verification Plan

[Kết quả TRAD-126](../design/2026-12-29-web-hero-background/verification.md) · [Màn hình rộng](../design/2026-12-29-web-hero-background/verification/wide.jpg) · [Máy tính](../design/2026-12-29-web-hero-background/verification/desktop.jpg) · [Điện thoại mô phỏng](../design/2026-12-29-web-hero-background/verification/mobile.jpg)

- [x] Kiểm tra bản mẫu tĩnh trên bố cục thật ở 320, 390, 768, 1.024, 1.440 và 1.728 px. [Ghi chú về phép kiểm tra](../design/2026-12-29-web-hero-background/README.md).
- [x] Chạy `npm run type-check`, `npm run lint`, `npm run build` và bộ kiểm thử web. Chromium và WebKit đều đạt 38/38 bài.
- [x] Kiểm tra cây trợ năng, tương phản, Tab, menu, liên kết neo, vùng chạm và chuyển động cũ. Thử thu phóng 200%, giảm chuyển động, màu bắt buộc, in, tắt JavaScript và lỗi tải SVG.
- [x] Đối chiếu ảnh thực với bản đã chọn. Kiểm tra tràn ngang và ranh giới trước `#benefits` ở 33 chiều rộng trên hai trình duyệt. So sánh vị trí CTA, LCP và CLS với bản trước.
- [ ] Kiểm tra riêng VoiceOver và thao tác trên điện thoại thật.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án xác nhận trong cuộc trò chuyện.
- **Date approved** 29/12/2026
- **Notes / Attached conditions** “Duyệt A · Bản vẽ ngôi nhà”. Triển khai và xác minh trong TRAD-126 theo thiết kế TRAD-125.
