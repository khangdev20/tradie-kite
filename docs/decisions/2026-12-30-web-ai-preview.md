# ADR-0158 · Giới thiệu năm cách AI có thể hỗ trợ thợ trên trang chủ

**Status:** `STATUS: PENDING_HUMAN_APPROVAL`

## Decisions for review

- [ ] Đặt liên kết chữ “See 5 ways AI could help” ở đầu trang `/`, dẫn đến mục riêng sau “From the call to the invoice”. Giữ “Start free” là nút chính.
- [ ] Dẫn bằng ví dụ từ ghi chú tới nháp hóa đơn. Hiển thị đủ năm trường hợp và trạng thái ngay cạnh từng tên, kể cả trên điện thoại.
- [ ] Chỉ duyệt nội dung giới thiệu. Cả năm chưa mở công khai. Giữ nguyên quyền Free/Solo, bảng giá, luồng đăng ký và trạng thái bật/tắt AI.

## Serious impacts

- [ ] Thợ có thể trả tiền vì tưởng AI đã có trong Solo. Nêu giới hạn ngay dưới tiêu đề, tách khỏi bảng giá và không hứa ngày phát hành hay mời dùng thử.
- [ ] Thợ có thể hiểu nhầm AI tự tính tiền hoặc xác minh giấy phép. Dùng dữ liệu minh họa, ghi rõ ai kiểm tra từng kết quả. Không gắn nhãn AI cho hóa đơn mẫu đang có.
- [ ] Người gọi có thể lo bị nghe máy tự động. Phân biệt thợ tự đọc với khách đồng ý để lại lời nhắn. Không hứa nhận mọi cuộc gọi hay tự đặt lịch.

## Metadata

- **Date created:** 2026-12-30 · TRAD-183
- **Scope of impact:** `tradie-kite-web` · Trang chủ công khai bằng tiếng Anh Úc.
- **Related spec:** [AI cho lần phát hành đầu](../specs/2026-12-28-ai-features-first-launch.md), [Feature Guide, nhóm H](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Design System v2](../web_design_system_v2_spec.md).
- **Related decisions:** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0017](2026-12-01-launch-delivery-sequence.md), [ADR-0135](2026-12-29-web-home-cta-and-app-screens.md), [ADR-0136](2026-12-29-web-landing-page-design.md), [ADR-0138](2026-12-29-web-home-scroll-reveal.md).

## 1. Context & Problem to Solve

Trên [trang chủ](../../tradie-kite-web/app/%28landing%29/page.tsx), thợ thấy cách gửi hóa đơn, đính kèm biên lai và lưu ngày gia hạn. Ở 390 và 1440 px, cả tám tiêu đề cấp hai, nội dung chính và menu đều thiếu lối tìm hiểu AI. Ảnh hóa đơn trong phần mở đầu cũng xuất hiện ở bước bốn của ví dụ năm bước. Giữ rõ nguồn gốc ảnh đó.

[ADR-0125](2026-12-29-openai-invoice-line-suggestions.md) cho thử AI-01 nội bộ. [ADR-0129](2026-12-29-openai-ocr.md) cho thử hai mục đích đọc ảnh khác nhau, gồm biên lai AI-04 và giấy tờ phục vụ xét duyệt. [QA](../qa/2026-12-29-ai-openai-verification.md) chỉ chạy OpenAI thật với ghi chú giả lập, hai luồng ảnh dùng phản hồi mô phỏng. AI-02 mới có trong đặc tả. AI-05 còn [chờ duyệt riêng](2026-12-30-openai-in-job-voice.md) và nằm ngoài phạm vi Free/Solo. Năm trường hợp này không thay đổi [thứ tự phát hành](PRIORITIES.md).

## 2. Proposed Options & Trade-offs

### Phương án A đề xuất · Một ví dụ cụ thể và bốn ứng dụng liên quan

Giữ bố cục mở đầu và các phần nối tiếp của [ADR-0136](../design/2026-12-29-web-landing-page-design/verification.md). Thêm liên kết văn bản dưới thông tin Free trong phần mở đầu, tách khỏi chú thích ảnh. Trên di động đặt trước ảnh. Liên kết đến `#ai-preview` giữa `#benefits` và `#walkthrough`. Người muốn xem quy trình hoặc giá vẫn đi thẳng bằng “See a sample job” và “See plans”.

**Nội dung đề xuất cho trang chủ**

> **Five ways AI could help on the job**
>
> We’re testing three ideas internally and exploring two more. None are available in the app yet.

| Tiêu đề | Trạng thái hiển thị | Nội dung tiếng Anh |
| --- | --- | --- |
| Draft an invoice from job notes | Internal testing | Turn the notes you choose into draft invoice lines. Check quantities and prices before you add them. |
| Scan a supplier receipt | Internal testing | Check the suggested supplier, date and total against the photo before you save an expense. |
| Read a trade licence | Internal testing | AI picks out the licence number and expiry date. A reviewer checks both against the original and makes the decision. |
| Draft a job by voice | Under consideration | Dictate the job details, then check the customer, address and time before saving. |
| Get a message after a missed call | Under consideration | If you miss a call on site, the caller could choose to leave a message with AI. You decide whether to book the job. |

**Ví dụ minh họa cho mục đầu** · “Example only” · “Your notes” → “Replaced a kitchen tap. Took two hours. Customer supplied the tap.” · “Draft for review” → “Labour to replace kitchen tap · 2 hours” và “Add your rate”. Không suy ra giá, tính tiền vòi hay cho phép phát hành. Tách ví dụ này khỏi công việc mẫu A$485 bằng nhãn và bố cục.

Máy tính đặt ghi chú và kết quả cạnh nhau trong một khối nền giấy, bốn nội dung còn lại thành hai cột. Điện thoại đọc theo một cột, nguồn trước kết quả. Giữ xanh rừng, nền ngà, Manrope và Inter theo ADR-0136. Dùng nhãn chữ sát tên, không ẩn nội dung trong tab hay hiệu ứng di chuột.

Dùng HTML tĩnh do máy chủ dựng trong trang hiện tại và kiểu cục bộ ở [home.css](../../tradie-kite-web/app/%28landing%29/home.css). Không thêm thư viện, API, thu âm, tải ảnh, phân tích hành vi hay sửa metadata về quyền lợi. Theo ADR-0015 B4/B8, xin duyệt riêng việc giới thiệu ý tưởng chưa phát hành. Mọi kích hoạt AI vẫn cần quyết định sản phẩm riêng.

**Đánh đổi.** Khách đọc được cả năm trường hợp mà không phải bấm mở từng mục. Trang dài hơn trước bảng giá. Giữ liên kết thẳng tới giá và đo lại vị trí các nút trên màn hình nhỏ. Khi đổi trạng thái một mục, rà lại cả câu dẫn và bằng chứng phát hành.

### Phương án B · Chỉ thêm một câu hỏi vào FAQ

Ít thay đổi bố cục, nhưng khách phải tìm ở cuối trang và mở câu hỏi mới biết AI giúp được gì. Không giải quyết được yêu cầu làm nổi bật cả năm.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ một `h1`, dùng `section` có `aria-labelledby` trỏ đến `h2`, bên trong có năm `h3`. Đọc tên, trạng thái và mô tả theo thứ tự DOM. Ghi chú và nháp là văn bản có nhãn. Ẩn nét trang trí khỏi trình đọc màn hình. Tránh nút giả hoặc thông báo động cho ví dụ tĩnh.

### 3.2. Keyboard & Navigation

Dùng liên kết neo chuẩn, giữ thứ tự Tab và vòng `:focus-visible`. Enter đưa đến tiêu đề không bị thanh đầu che. Thử Tab tiếp, Shift+Tab, mở URL có neo và quay lại. Không có lớp phủ, bẫy focus hoặc phím tắt mới.

### 3.3. Visual, Cognitive & Motor

WCAG AA tối thiểu 4.5:1 cho chữ thường, 3:1 cho chữ lớn và chỉ báo giao diện. Vùng chạm tối thiểu 44×44 px, ưu tiên 48×48 px. Không dùng màu riêng lẻ để thể hiện trạng thái. Cho phép xuống dòng ở 320 px và chữ 200%. Dùng [HomeMotion](../../tradie-kite-web/app/%28landing%29/HomeMotion.tsx) hiện có, hiện đủ nội dung khi mở neo, tắt JavaScript hoặc bật `prefers-reduced-motion`. Không có trạng thái nhập, tải hoặc lỗi mới.

## 4. Verification Plan

- [ ] Sau duyệt, chạy `npm run type-check`, `npm run lint`, `npm run build` trong `tradie-kite-web`.
- [ ] Kiểm tra 320, 390, 768 và 1440 px. So với hiện trạng, giữ “Start free” và điều kiện Free trên màn đầu 390 × 844. Thử liên kết AI, giá, ví dụ năm bước, tìm thợ và đăng ký.
- [ ] Kiểm tra bàn phím, VoiceOver, tương phản, chữ 200%, giảm chuyển động và không JavaScript. Chụp cây trợ năng với `browser_snapshot` khi có Playwright MCP và kiểm tra tên, nhãn, thứ tự đọc.
- [ ] Đếm đủ ba mục thử nội bộ, hai ý tưởng. Xác nhận người đọc phân biệt được lời thợ đọc và lời khách nhắn. Không có lời hứa mở bán, quyền lợi AI trong giá hoặc yêu cầu tới dịch vụ AI.

## 5. Human Sign-off

- **Decision:** `PENDING_HUMAN_APPROVAL`
- **Approver:** Chờ chủ dự án
- **Date approved:** Chưa duyệt
- **Notes / Attached conditions:** Chỉ đề nghị duyệt thay đổi nội dung và bố cục trang chủ theo phương án A.
