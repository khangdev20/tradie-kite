# ADR-0158 · Giới thiệu năm cách AI có thể hỗ trợ thợ trên trang chủ

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Đặt liên kết chữ “See 5 ways AI could help” ở đầu trang `/`, dẫn đến mục riêng sau “From the call to the invoice”. Giữ “Start free” là nút chính.
- [x] Cho thợ chọn một trong năm ví dụ. Dùng vật tư, chứng từ và nét bút vàng để chỉ ra dữ kiện nào trên bản gốc được đưa vào nháp. Hiện trạng thái ngay cạnh cả năm tên.
- [x] Chỉ duyệt nội dung giới thiệu. Cả năm chưa mở công khai. Giữ nguyên quyền Free/Solo, bảng giá, luồng đăng ký và trạng thái bật/tắt AI.

## Serious impacts

- [x] Thợ có thể trả tiền vì tưởng AI đã có trong Solo. Nêu giới hạn ngay dưới tiêu đề, tách khỏi bảng giá và không hứa ngày phát hành hay mời dùng thử.
- [x] Thợ có thể hiểu nhầm AI tự tính tiền hoặc xác minh giấy phép. Dùng dữ liệu minh họa, ghi rõ ai kiểm tra từng kết quả. Không gắn nhãn AI cho hóa đơn mẫu đang có.
- [x] Người gọi có thể lo bị nghe máy tự động. Phân biệt thợ tự đọc với khách đồng ý để lại lời nhắn. Không hứa nhận mọi cuộc gọi hay tự đặt lịch.

## Metadata

- **Date created:** 2026-12-30 · TRAD-183
- **Scope of impact:** `tradie-kite-web` · Trang chủ công khai bằng tiếng Anh Úc.
- **Related spec:** [AI cho lần phát hành đầu](../specs/2026-12-28-ai-features-first-launch.md), [Feature Guide, nhóm H](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Design System v2](../web_design_system_v2_spec.md).
- **Related decisions:** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0017](2026-12-01-launch-delivery-sequence.md), [ADR-0135](2026-12-29-web-home-cta-and-app-screens.md), [ADR-0136](2026-12-29-web-landing-page-design.md), [ADR-0138](2026-12-29-web-home-scroll-reveal.md).

## 1. Context & Problem to Solve

Trên [trang chủ](../../tradie-kite-web/app/%28landing%29/page.tsx), thợ thấy cách gửi hóa đơn, đính kèm biên lai và lưu ngày gia hạn. Ở 390 và 1440 px, cả tám tiêu đề cấp hai, nội dung chính và menu đều thiếu lối tìm hiểu AI. Ảnh hóa đơn trong phần mở đầu cũng xuất hiện ở bước bốn của ví dụ năm bước. Giữ rõ nguồn gốc ảnh đó.

[ADR-0125](2026-12-29-openai-invoice-line-suggestions.md) cho thử AI-01 nội bộ. [ADR-0129](2026-12-29-openai-ocr.md) cho thử hai mục đích đọc ảnh khác nhau, gồm biên lai AI-04 và giấy tờ phục vụ xét duyệt. [QA](../qa/2026-12-29-ai-openai-verification.md) chỉ chạy OpenAI thật với ghi chú giả lập, hai luồng ảnh dùng phản hồi mô phỏng. AI-02 mới có trong đặc tả. AI-05 còn [chờ duyệt riêng](2026-12-30-openai-in-job-voice.md) và nằm ngoài phạm vi Free/Solo. Năm trường hợp này không thay đổi [thứ tự phát hành](PRIORITIES.md).

## 2. Proposed Options & Trade-offs

### Phương án A đề xuất · Cho thợ chọn việc và đối chiếu kết quả

**Bản cập nhật sau phản hồi về thiết kế, 30/12.** Đọc mô tả tĩnh chưa cho thấy vì sao thợ có thể tin vào gợi ý. Năm ví dụ mới đều trả lời hai câu hỏi của người làm việc tại chỗ. AI lấy thông tin từ đâu? Mình còn phải quyết định gì?

**Máy tính · Giờ công từ ghi chú sang hóa đơn**

![Bản ý tưởng trên máy tính với năm lựa chọn, vòi đồng và đường nối từ hai giờ trong ghi chú tới nháp hóa đơn.](../design/2026-12-30-web-ai-preview/invoice-desktop.png)

**Điện thoại · Tổng trên biên lai sang khoản chi**

![Bản ý tưởng điện thoại mở mục quét biên lai với phụ kiện đồng, ngày 14 tháng 12 và tổng 110 đô Úc được giữ nguyên.](../design/2026-12-30-web-ai-preview/receipt-mobile.png)

Hai hình do AI tạo để duyệt hướng mỹ thuật. Mọi dữ liệu đều là ví dụ. Bản web phải dựng chữ và điều khiển thật. Không dùng nguyên ảnh thiết kế làm giao diện, không đưa kích thước minh họa của vòi vào bản phát hành.

Giữ bố cục mở đầu và các phần nối tiếp của [ADR-0136](../design/2026-12-29-web-landing-page-design/verification.md). Thêm liên kết văn bản dưới thông tin Free trong phần mở đầu, tách khỏi chú thích ảnh. Trên di động đặt trước ảnh. Liên kết đến `#ai-preview` giữa `#benefits` và `#walkthrough`. Người muốn xem quy trình hoặc giá vẫn đi thẳng bằng “See a sample job” và “See plans”.

**Nội dung đề xuất cho trang chủ**

> **Five ways AI could help on the job.**
>
> A preview only. These tools aren’t available yet.

| Tên mục | Trạng thái hiển thị | Nguồn và kết quả mẫu bằng tiếng Anh |
| --- | --- | --- |
| Invoice drafts | Internal testing | “Replaced kitchen tap. Took 2 hours. Customer supplied tap.” → “Labour to replace kitchen tap · 2 hours” · “Add your hourly rate” |
| Receipt scanning | Internal testing | “Sample Plumbing · 14 Dec 2026 · Parts $100.00 · GST $10.00 · Total $110.00” → “Expense for review · Sample Plumbing · 14 Dec 2026 · A$110.00” |
| Licence details | Internal testing | “Sample licence · DEMO · Expires 14 Dec 2027” → “Expiry date · 14 Dec 2027” · “A reviewer checks the original.” |
| Voice to job | Under consideration | “Fit a tap in Paddington on Friday morning.” → “Fit a tap · Paddington” · “Confirm the address and time.” |
| Missed calls | Under consideration | “Caller agreed to leave a message with AI” · “Can you call me back about a leak?” → “Call back about a leak” · “No booking made.” |

**Giới hạn từng ví dụ.** Luôn hiện “Example only”. Ở hóa đơn, dùng nhãn “Draft for review”, chỉ tính công. Tách khỏi ví dụ A$485 khác trên trang. Với biên lai, chỉ lấy tổng một lần theo EXP-1, người dùng tự chọn GST. Giấy phép chỉ có dữ liệu giả, không có dấu xác minh. Tách lời thợ đọc để tạo việc khỏi tin nhắn của khách đã đồng ý khi thợ đang bận. Cả hai dùng chữ mẫu, không có mic hay nút thực hiện cuộc gọi.

**Hướng mỹ thuật.** Đặt nền xanh rừng sâu `#082E23` giữa hai phần sáng. Giữ tiêu đề Manrope và nội dung Inter theo ADR-0136. Dùng chữ ngà `#FAFAF7`, nhãn `#D5E4DC`, chữ trên giấy `#142D24` và vàng `#FFCB4B` để nhấn chỗ chọn và nối đúng dữ kiện. Khi nét vàng đi qua nền sáng, thêm viền tối hoặc chuyển sang xanh rừng `#104B38`. Cỡ chữ theo thang hiện có, nhãn tối thiểu 14 px. Vòi và cút nối bằng đồng gợi công việc mẫu. Với ba mục còn lại, dùng tờ giấy phép mẫu, lời thợ đọc và phiếu nhắn gọi lại. Giữ một điểm nhấn cho từng cảnh.

**Bố cục và thao tác.** Mở sẵn Invoice drafts. Máy tính đặt năm lựa chọn bên trái và ví dụ đang chọn bên phải. Trên điện thoại, mở ví dụ ngay dưới tên mục như bản vẽ Receipt scanning. Chỉ mở một mục mỗi lần, giữ lựa chọn khi đổi chiều máy. Chạm lại mục đang mở trên di động để thu gọn. Không tự chuyển sau một khoảng thời gian, không cần vuốt hoặc di chuột. Khi đổi mục, cho nguồn hiện trước và nét bút nối tới kết quả trong một nhịp tối đa 500 ms theo [ADR-0144](complete/2026-12-30-web-sitewide-motion-drawers-and-loading.md). Không chờ hiệu ứng mới cho đọc dữ liệu hoặc chọn mục khác.

Dựng năm ví dụ tĩnh bằng HTML trên máy chủ trong trang hiện tại, dùng [home.css](../../tradie-kite-web/app/%28landing%29/home.css) và trạng thái cục bộ cho lựa chọn. Một nguồn nội dung cho cả hai bố cục. Khi không có JavaScript, đọc được đủ năm ví dụ nối tiếp. Tách hình vật tư khỏi chữ, tải ảnh theo nhu cầu với kích thước đặt trước. Nếu ảnh lỗi, vẫn đọc được nguồn và kết quả. Không thêm thư viện, API, thu âm, tải tệp của khách lên, phân tích hành vi hay sửa metadata về quyền lợi. Theo ADR-0015 B4/B8, xin duyệt riêng việc giới thiệu ý tưởng chưa phát hành. Mọi kích hoạt AI vẫn cần quyết định sản phẩm riêng.

**Đánh đổi.** So với bản tĩnh đầu tiên, người xem cần chọn để đọc chi tiết bốn ví dụ còn lại. Đổi lại, mỗi ví dụ đủ chỗ để đối chiếu với bản gốc. Luôn hiện tên và trạng thái. Kiểm tra chi phí ảnh, khả năng giữ vị trí khi đổi mục và khoảng cách tới giá. Giữ liên kết thẳng tới giá và kiểm tra bằng chứng trước khi đổi trạng thái.

### Phương án B · Chỉ thêm một câu hỏi vào FAQ

Ít thay đổi bố cục, nhưng khách phải tìm ở cuối trang và mở câu hỏi mới biết AI giúp được gì. Không giải quyết được yêu cầu làm nổi bật cả năm.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ một `h1`, dùng `section` có `aria-labelledby` trỏ đến `h2`, bên trong có năm `h3`. Khi có tương tác, mỗi tiêu đề chứa nút có tên, trạng thái thử, `aria-expanded` và `aria-controls` trỏ đến vùng ví dụ có nhãn ngay sau nút trong DOM. Ở chế độ luôn mở một mục trên máy tính, đánh dấu nút đang mở bằng `aria-disabled` và giữ trong thứ tự Tab. Ẩn ví dụ đã đóng khỏi cây trợ năng. Nguồn và kết quả là văn bản có nhãn. Ẩn họa tiết và đường nối khỏi trình đọc màn hình.

### 3.2. Keyboard & Navigation

Dùng liên kết neo chuẩn, giữ thứ tự Tab và vòng `:focus-visible`. Enter đưa đến tiêu đề không bị thanh đầu che. Tab và Shift+Tab đi qua năm nút. Enter hoặc Space đổi mục, giữ focus trên nút vừa chọn và giữ nút trong vùng nhìn khi phần trước thu lại. Không có lớp phủ, bẫy focus hoặc phím tắt mới.

### 3.3. Visual, Cognitive & Motor

WCAG AA tối thiểu 4.5:1 cho chữ thường, 3:1 cho chữ lớn và chỉ báo giao diện. Vùng chạm tối thiểu 44×44 px, ưu tiên 48×48 px. Kết hợp nhãn chữ, dấu chọn và dấu cộng/trừ. Cho phép xuống dòng ở 320 px và chữ 200%. Giữ cách mở neo của [HomeMotion](../../tradie-kite-web/app/%28landing%29/HomeMotion.tsx). Khi bật `prefers-reduced-motion`, hiện ngay kết quả và nét nối tĩnh. Khi chữ phóng lớn, bỏ nét nối nếu có nguy cơ chồng chữ.

## 4. Verification Plan

- [x] Sau duyệt, chạy `npm run type-check`, `npm run lint`, `npm run build` trong `tradie-kite-web`.
- [x] Kiểm tra 320, 390, 768 và 1440 px. So với hiện trạng, giữ “Start free” và điều kiện Free trên màn đầu 390 × 844. Thử liên kết AI, giá, ví dụ năm bước, tìm thợ và đăng ký.
- [x] Kiểm tra bàn phím, tương phản, chữ 200%, giảm chuyển động và không JavaScript. Đã đọc cây trợ năng từ Playwright cục bộ. Phiên này không có Playwright MCP.
- [ ] Kiểm tra VoiceOver trên iPhone và TalkBack trên Android thật.
- [x] Lần lượt mở năm ví dụ, bấm nhanh, đổi chiều máy, tải ảnh lỗi và thu gọn trên di động. Xác minh không nhảy focus, không có liên kết trỏ nhầm dữ liệu, nháp chỉ có hai giờ công và biên lai chỉ có một tổng A$110.
- [x] Đếm đủ ba mục thử nội bộ, hai ý tưởng. Xác nhận người đọc phân biệt được lời thợ đọc và lời khách nhắn. Không có lời hứa mở bán, quyền lợi AI trong giá hoặc yêu cầu tới dịch vụ AI.

[Báo cáo TRAD-186](../qa/2026-12-30-web-ai-examples/index.html) · Web tại `e149f9e` đạt 52/52 trên Chromium và 52/52 trên WebKit. Đặt dữ kiện được nối ở cuối lời đọc hoặc ghi chú để đường bút không che chữ. Khi tăng cỡ chữ gốc lên 200%, mục AI vừa chiều rộng 320 px. Thanh điều hướng chung vẫn có thể tràn ở màn hẹp.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ dự án qua hội thoại
- **Date approved:** 2026-12-30
- **Notes / Attached conditions:** Duyệt phương án A theo hai bản thiết kế của TRAD-183, triển khai cả năm ví dụ trên landing page với chuyển động có điểm nhấn, tiết chế, tránh giao diện AI rập khuôn. TRAD-186 chỉ thay đổi trang giới thiệu. Giữ nguyên quyền dùng AI.
