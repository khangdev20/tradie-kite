# ADR-0137 · Chuyển động trên trang chủ TradieKite

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Chọn A. Dùng nét bút vàng và chuyển động của hóa đơn mẫu làm điểm nhấn ở đầu trang. Nhắc lại nét bút ở câu kết.
- [x] Phản hồi khi người xem đổi bước, thêm chuyển động ngắn cho ảnh thanh toán và dấu kiểm ở bảng giá. Giữ nguyên nội dung và vị trí các nút.
- [x] Dùng CSS và cơ chế quan sát vùng nhìn hiện có. Giữ trang tĩnh khi người xem yêu cầu giảm chuyển động.

## Serious impacts

- [x] Người nhạy cảm với chuyển động có thể khó chịu. Không chạy lặp, không cuộn thay người dùng, không bám theo con trỏ. Tắt ngay khi bật giảm chuyển động.
- [x] Người đăng ký có thể bấm nhầm hoặc mất tiêu điểm nếu vùng bấm dịch chuyển. Giữ nguyên khung ảnh, nút, giá và thứ tự Tab. Ưu tiên thao tác mới nhất kể cả khi hình đang chuyển.
- [x] Khách có thể hiểu nhầm đây là giao dịch đang diễn ra. Giữ nhãn dữ liệu mẫu, số tiền và trạng thái thật của mỗi ảnh. Không tự chuyển bước hay đếm tiền.

## Metadata

- **Ngày tạo** 29/12/2026 · TRAD-121
- **Phạm vi** Trang `/` của `tradie-kite-web`. Không đổi trang khác, app iOS, API, gói chung, nhận diện, định giá hay phạm vi của ADR-0134.
- **Tài liệu** [Design System v2](../web_design_system_v2_spec.md), [UI](../specs/2026-11-30-ui-component-system-greenfield.md), [Sản phẩm](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md).
- **Quyết định liên quan** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0075](2026-12-21-tradiekite-brand-pack-01a.md), [ADR-0076](complete/2026-12-21-tradiekite-web-stitch-redesign.md), [ADR-0132](2026-12-29-web-ux-audit-fixes.md), [ADR-0135](2026-12-29-web-home-cta-and-app-screens.md), [ADR-0136](2026-12-29-web-landing-page-design.md).

## 1. Context & Problem to Solve

[Bản hiện tại](../design/2026-12-29-web-landing-page-design/verification.md) giới thiệu một công việc từ lúc nhận yêu cầu đến lúc thanh toán. Khách thấy ngay ảnh thợ và hóa đơn. Khi họ chọn bước mới, màn hình app thay tức thì. Các chuyển động dễ thấy hiện chủ yếu là mũi tên khi rê chuột và câu “Tools packed. Invoice sent.” trên đường cuộn. Trên màn hình cảm ứng, phần lớn thời gian trang đứng yên.

Chủ dự án muốn trang sinh động hơn. A mở rộng mục chuyển động trong ADR-0136, giữ nguyên năm ảnh iOS và nội dung đăng ký. [Video thiết kế cho máy tính](../design/2026-12-29-web-home-motion/desktop.mp4) · [Điện thoại](../design/2026-12-29-web-home-motion/mobile.mp4).

## 2. Proposed Options & Trade-offs

### A · Đề xuất dùng nét bút và hóa đơn làm điểm nhấn

| Thời điểm | Điều người xem thấy |
| --- | --- |
| Đến đầu trang | Tiêu đề, hai liên kết và điều kiện Free hiện sẵn. Nét bút vàng lướt dưới “drive off.” trong 480 ms. Ảnh thợ thu nhẹ từ 104% về 100% trong khung. Sau 120 ms, hóa đơn nhích lên và thẳng lại bên cạnh ảnh trong 720 ms. Hành trình tối đa 48 px và 2° trên máy tính, 24 px và 1° trên điện thoại. |
| Chọn bước trong ví dụ | Cập nhật ngay bước, nhãn, giá và nút. Ảnh mới hiện rõ theo hướng tiến hoặc lùi trong 300 ms, tối đa 20 px. Vạch cạnh bước được chọn trên máy tính mở từ đầu cạnh. Điện thoại giữ hành vi mở mục và vị trí tiêu điểm đã duyệt. Không chờ hiệu ứng để chuyển tiếp. |
| Xem cách thanh toán và giá | Ảnh thanh toán thu nhẹ trong khung khi đi vào màn hình. Ba dấu kiểm của từng gói xuất hiện cách nhau 70 ms, chỉ một lượt khi nhìn thấy gói đó. Giá, điều kiện áp dụng và chữ luôn đọc được. |
| Đến cuối trang | Nét bút lặp lại một lần dưới “good stuff.” để nối với phần mở đầu. Giữ hiệu ứng câu kết công việc và phản hồi CTA đã có. |

**Kỹ thuật.** Giới hạn trong `.tk-home`, ưu tiên `transform` và `opacity` với đường cong `cubic-bezier(0.22,1,0.36,1)`. Chỉ thay đổi lớp ảnh hoặc trang trí bên trong khung cố định. Dùng `IntersectionObserver` cho các điểm nhấn khi cuộn và ngừng theo dõi sau lần đầu. Không thêm thư viện, bộ đếm thời gian tự chuyển bước, trình nghe cuộn từng khung hình, tệp video trên web hoặc yêu cầu mạng. Chỉ một ảnh của bước đang mở được tải khi tới gần màn hình, ngoài ảnh 04 đã dùng ở đầu trang.

**Đánh đổi.** Trang có điểm nhấn ngay lần đầu và phản hồi rõ hơn khi chuyển bước. Cần kiểm tra chi phí dựng ảnh lớn, chữ xuống dòng và thao tác dồn dập. Không để thời điểm tải ảnh hoặc kết thúc hiệu ứng quyết định thời điểm hiển thị nội dung. Khi mở trực tiếp qua liên kết neo, trở về bằng Back hoặc đặt tiêu điểm bằng bàn phím, ưu tiên nội dung đích và bỏ qua chuyển động mở màn.

### B · Chỉ chuyển động khi người xem thao tác

Giữ hiệu ứng đổi bước của A và phản hồi CTA hiện tại. Ảnh đầu trang, thanh toán và dấu kiểm đứng yên, không thêm nét bút. Dễ kiểm tra hơn nhưng ấn tượng ban đầu trên điện thoại gần như giữ nguyên.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ một H1, các H2 và H3, văn bản, alt, tab, bảng và các nút mở mục hiện có. Nét bút và vạch bước là trang trí, không nhận sự kiện hoặc tiêu điểm. Chỉ thông báo một lần trạng thái đang chọn. Không giữ hai bản nội dung của hai bước trong cây trợ năng.

### 3.2. Keyboard & Navigation

Giữ skip link, Tab, Shift+Tab, mũi tên, Home, End, Enter, Space, Escape và trả tiêu điểm sau Back. Không thêm phím tắt hoặc lớp chặn. Không di chuyển viền tiêu điểm, không chờ ảnh trước khi cho phép dùng nút. Bỏ qua chuyển động cũ khi người dùng chọn bước mới.

### 3.3. Visual, Cognitive & Motor

Đảm bảo tương phản chữ thường từ 4,5:1, chữ lớn và điều khiển từ 3:1, viền tiêu điểm ít nhất 2 px và vùng chạm từ 44 × 44 px, ưu tiên 48–56 px. Nét vàng nằm bên dưới chữ, không truyền đạt trạng thái. Giữ thông báo bằng chữ khi lỗi ảnh. Hỗ trợ phóng to, màu tương phản cao và thay đổi `prefers-reduced-motion` ngay khi trang đang mở. Khi giảm chuyển động hoặc không có JavaScript, hiển thị nội dung ở trạng thái cuối.

## 4. Verification Plan

[Kết quả TRAD-122](../design/2026-12-29-web-home-motion/verification.md) · [Quay màn hình máy tính](../design/2026-12-29-web-home-motion/verification/desktop.mp4) · [Quay màn hình điện thoại mô phỏng](../design/2026-12-29-web-home-motion/verification/mobile.mp4)

- [x] Chạy `npm run type-check`, `npm run lint`, `npm run build` và [bộ hồi quy web](../../tradie-kite-web/scripts/check-web-ux.mjs) trên Chromium và WebKit. Mỗi trình duyệt qua 32/32 bài.
- [x] So sánh 320, 352, 390, 768, 1024, 1152 và 1440 px, phóng 200%, mở liên kết neo trực tiếp, Back, cuộn hai chiều, ảnh chậm hoặc lỗi. Hai nút đầu trang không dịch chuyển và không có thanh cuộn ngang giữa hiệu ứng.
- [x] Kiểm tra thao tác nhanh, cảm ứng mô phỏng, bàn phím, cây trợ năng, tương phản cao, giảm chuyển động từ khi tải và giữa chừng. Dùng `ariaSnapshot()` cục bộ và axe vì môi trường không có Playwright MCP.
- [x] So sánh thời điểm nội dung lớn nhất hiển thị, dịch chuyển bố cục, tài nguyên và số lượt tải ảnh với ADR-0136 trên cùng cấu hình.
- [ ] Kiểm tra VoiceOver và thao tác chạm trên điện thoại thật.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án xác nhận trong cuộc trò chuyện.
- **Date approved** 2026-12-29
- **Notes / Attached conditions** “Duyệt A, triển khai toàn trang chủ”. Triển khai trong TRAD-122 theo hai video minh họa từ bản ADR-0136.
