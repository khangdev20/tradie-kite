# ADR-0164 · Dẫn người đọc từ lịch hôm nay đến báo cáo tháng trên trang chủ

**Status:** `STATUS: PENDING_HUMAN_APPROVAL`

## Decisions for review

- [ ] Chọn mẫu A. Mở đầu “Your day, at a glance.” bằng lịch ba việc. Nhấn việc tiếp theo lúc 3:30 pm và đặt “Preview trip tracking” ngay dưới việc đó.
- [ ] Gộp hai bản báo cáo trùng số thành một ví dụ tháng 12. Bỏ khung trình duyệt và menu minh họa. Đặt chi phí, Xero và nhắc gia hạn sau báo cáo.
- [ ] Xử lý riêng cách trình bày số tiền của `#business-panel` trong mục 06 của [ADR-0134](2026-12-29-web-ux-reaudit-fixes.md). Chín mục còn lại giữ nguyên trạng thái.

## Serious impacts

- [ ] Thợ có thể nhầm số mẫu là tiền thật của mình, hoặc nghĩ có cả Business Panel trong Solo. Ghi rõ “Example day” và “Example report”, không liên kết tài khoản hay hứa thêm quyền.
- [ ] Số tiền dễ bị đọc sai khi cột hẹp. Giữ đủ hai chữ số thập phân, để từng nhãn đi cùng số và xuống hàng trước khi chạm nhau.
- [ ] Người xem có thể nghĩ ứng dụng tự chia sẻ vị trí. Nêu rõ chủ động gửi liên kết riêng khi lên đường trên Solo và kết thúc theo dõi khi dừng chuyến. Hình tuyến đường hoàn toàn minh họa.

## Metadata

- **Ngày tạo** 30/12/2026 · TRAD-196
- **Phạm vi** Riêng [BusinessPanel trên trang chủ](../../tradie-kite-web/app/%28landing%29/page.tsx#L262), giữ `#business-panel` sau bảng giá và trước danh sách ngành nghề.
- **Tài liệu** [Product Specification](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [mục Tổng quan](../specs/2026-12-02-business-panel-modules.md#3-module-1-home), [phạm vi Business](../specs/2026-11-28-business-website-and-panel.md), [UI](../specs/2026-11-30-ui-component-system-greenfield.md), [Web v2](../web_design_system_v2_spec.md).
- **Quyết định liên quan** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0136](2026-12-29-web-landing-page-design.md), [ADR-0138](2026-12-29-web-home-scroll-reveal.md), [ADR-0156](2026-12-30-business-panel-operations.md).

## 1. Bối cảnh

Người xem khó biết đọc từ đâu. Phần mở đầu hứa minh họa một buổi chiều, nhưng trên bản cục bộ ở 390 px, lịch bắt đầu sau khoảng 1.435 px tính từ đầu phần này. Trước đó có ba đoạn về tính năng và hai lần hiện cùng cặp số $14,820.00 và $1,240.00. Tại 320 px, khoảng cách đo giữa hai vùng chữ của báo cáo đầu là 7 px. Đây là số đo bố cục, chưa có nghiên cứu theo dõi ánh mắt.

[ADR-0136](2026-12-29-web-landing-page-design.md) yêu cầu giữ ví dụ báo cáo và tách mục 06 của ADR-0134 để chờ duyệt. Nếu duyệt ADR này, dùng một báo cáo đáp ứng tiêu chí của mục 06 thay cho việc sửa hai bản song song. Phạm vi khác của ADR-0134 vẫn chờ quyết định riêng.

## 2. Phương án và đánh đổi

### A · Đề xuất lịch trước, báo cáo sau

[Bản vẽ máy tính](../design/2026-12-30-web-business-reading/desktop.png) · [Bản vẽ điện thoại](../design/2026-12-30-web-business-reading/mobile.png)

![Lịch mẫu trên nền xanh, việc tiếp theo có mốc vàng. Báo cáo tháng nằm bên phải.](../design/2026-12-30-web-business-reading/desktop.png)

1. Nối tiếp công việc thay vòi ở Paddington. Hai mốc đầu cho thấy việc lúc 8:30 am đã xong và Sarah đã trả tiền lúc 1:30 pm. Nổi bật lịch 3:30 pm bằng chữ “Up next”, cỡ chữ lớn hơn và điểm vàng. Giữ đường dẫn `/track/demo-tk-4821` và khóa `data-home-action="tracking"`.
2. Báo cáo tháng 12 ở bên phải trên màn hình rộng, bên dưới trên điện thoại. Chỉ ghi mỗi tổng một lần. Giữ bốn yêu cầu đặt việc và ba khoản thu mẫu, gồm INV-0148 của Sarah. Không nội suy doanh thu theo ngày hoặc thêm biểu đồ không có dữ liệu.
3. Hai đoạn ngắn cuối nêu điều kiện Solo cho hóa đơn chi phí, ước tính BAS, đồng bộ Xero và nhắc ngày gia hạn. Hình biên lai, giấy tờ và đường đi dùng nét vẽ cùng bảng màu với phần giá.

Đổi lại, người muốn xem tiền trước trên điện thoại phải cuộn qua lịch và sẽ không còn thấy thanh bên của Panel. Bản tĩnh giữ nguyên dữ liệu mẫu và luồng xem chuyến đi, không cần trạng thái mới, vị trí, bản đồ thật, thư viện, API hay thay đổi app, gói cước và Business Panel vận hành.

### B · Giữ ba đoạn giới thiệu trước

Có thể thêm biểu tượng, thay đổi cỡ chữ và màu cho hai báo cáo cũ. Ít xáo trộn hơn nhưng lịch vẫn ở cuối và hai con số tiếp tục xuất hiện hai lần.

## 3. Rà soát khả năng tiếp cận trước quyết định

### 3.1. Ngữ nghĩa và trình đọc màn hình

Giữ section được đặt tên qua `panel-heading`, một h2 và các h3 theo thứ tự lịch, báo cáo, chi phí, gia hạn. Dùng danh sách có thứ tự cho lịch, nhãn trạng thái bằng chữ, cặp nhãn và giá trị cho tổng, danh sách cho khoản thu. Tên, giờ, mã hóa đơn và số tiền là văn bản. Ẩn hình trang trí khỏi cây trợ năng. Không thêm menu, bản đồ hay nút giả.

### 3.2. Bàn phím và điều hướng

Thứ tự DOM cũng là thứ tự nhìn. Dùng Tab và Shift+Tab qua liên kết xem chuyến đi, viền sáng rõ trên nền xanh. Enter mở đúng ví dụ, Back trả tiêu điểm theo cơ chế hiện có. Không thêm điểm Tab cho lịch và báo cáo, phím tắt hoặc lớp phủ.

### 3.3. Thị giác, nhận thức và vận động

Đảm bảo độ tương phản tối thiểu 4,5:1 với chữ thường, 3:1 với chữ lớn và thành phần giao diện. Vùng bấm tối thiểu 44 × 44 px, ưu tiên cao 48 px. Ở khung hẹp hoặc chữ lớn, ưu tiên chữ, ẩn nét đường đi nếu thiếu chỗ. Giữ trạng thái bằng chữ khi dùng màu hệ thống. Giữ hiệu ứng xuất hiện một lần theo ADR-0138, không cho số chạy, không tự chuyển việc. Hiện đủ nội dung khi tắt JavaScript hay bật giảm chuyển động.

## 4. Kiểm tra sau khi duyệt

- [ ] Chạy type-check, lint, build và bộ kiểm thử web trên Chromium và WebKit.
- [ ] Đo tại 320, 360, 390, 768, 1024 và 1440 px và chữ 200%. Giữ các vùng chữ số cách nhau tối thiểu 8 px hoặc xuống hàng riêng. Không để đường kẻ, phần thập phân hoặc minh họa đè chữ.
- [ ] Kiểm tra bàn phím, chạm, Back, thứ tự đọc và cây trợ năng, dùng browser_snapshot nếu có Playwright MCP. Kiểm tra tắt JavaScript, giảm chuyển động, màu hệ thống và chụp lại bản chạy thật.

## 5. Human Sign-off

- **Decision** `PENDING_HUMAN_APPROVAL`
- **Approver** Chờ chủ dự án
- **Date approved** Chưa có
- **Phạm vi chờ duyệt** Mẫu A và riêng phần số tiền trong mục 06 nêu trên.
