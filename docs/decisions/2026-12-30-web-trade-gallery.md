# ADR-0166 · Kể chuyện công việc theo nghề và tách các liên kết tìm thợ

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Dùng mẫu A cho “Built for your trade.” trên trang chủ. Bốn ảnh chụp tại nơi làm việc đi kèm bốn cách dùng TradieKite. Giữ đủ tám nghề đang giới thiệu.
- [x] Gom năm liên kết hiện có vào hàng “Find a local tradie”. Ba ảnh đầu sẽ thôi nhận bấm. Giữ nguyên địa chỉ từng bộ lọc và thao tác quay lại từ danh bạ.
- [x] Xếp lại ảnh và chữ theo chiều rộng thực tế để giữ đủ nội dung khi tăng cỡ chữ. Giữ nhịp xuất hiện theo từng hàng của ADR-0138.

## Serious impacts

- [x] Khách quen bấm vào ba ảnh đầu có thể bỏ lỡ lối đến danh bạ. Làm riêng vùng tìm thợ có tiêu đề và các liên kết gạch chân luôn hiện. Không thêm lối dẫn sai ngành cho Landscaping, Building hay General maintenance.
- [x] Chữ lớn có thể tràn khỏi màn hình và che liên kết. Cho ảnh chuyển lên trên phần chữ khi cần. Giữ đủ chữ và viền tiêu điểm, tránh che phần tràn bằng cách cắt nội dung.

## Metadata

- **Ngày tạo** 30/12/2026 · TRAD-202
- **Phạm vi** [IndustriesGallery](../../tradie-kite-web/app/%28landing%29/IndustriesGallery.tsx) ở `/#industries`, giữa ví dụ một ngày và FAQ. Giữ nguyên header, trang Find, API, gói cước và app.
- **Sản phẩm và thiết kế** [Feature Guide, nhóm B, C, E và H](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Hồ sơ công khai](../specs/2026-11-28-business-website-and-panel.md), [UI](../specs/2026-11-30-ui-component-system-greenfield.md), [Web v2](../web_design_system_v2_spec.md).
- **Quyết định liên quan** [Giới hạn ra mắt](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [Brand Pack](complete/2026-12-21-tradiekite-web-stitch-redesign.md), [Danh bạ](2026-12-23-find-tradie-api-wiring.md), [Trang chủ](2026-12-29-web-landing-page-design.md), [Chuyển động](2026-12-29-web-home-scroll-reveal.md), [Lịch ví dụ](2026-12-30-web-business-reading.md).

## 1. Bối cảnh

Mục này nói với thợ nhưng hiện chỉ kể tên các dịch vụ. Ba ảnh dẫn tới trang tìm thợ, ảnh cảnh quan đứng yên. Hai liên kết còn lại lẫn với chữ thường ở hàng cuối. Thợ khó thấy phần mềm giúp được việc gì. Khách hàng phải tìm ở hai chỗ để xem các nghề có thể lọc.

Trên Chromium và WebKit khi tăng chữ gốc lên 200%, phần này rộng 492 px ở màn hình 390 px, 915 px ở 768 px và 1.063 px ở 1.024 px. Ảnh cạnh chữ giữ kích thước tối thiểu quá lớn cho hàng. Đã đo riêng phần này. Thanh đầu trang còn gây tràn ngang ở một số độ rộng và nằm ngoài phạm vi.

## 2. Phương án và đánh đổi

### A · Ảnh minh họa cho thợ, một hàng tìm kiếm cho khách

[Bản vẽ desktop](../design/2026-12-30-web-trade-gallery/desktop.png) · [Bản vẽ mobile](../design/2026-12-30-web-trade-gallery/mobile.png)

![Bốn ảnh công việc nối thành một dải, dưới mỗi ảnh là một ví dụ và bên dưới là năm liên kết tìm thợ.](../design/2026-12-30-web-trade-gallery/desktop.png)

1. Giữ “Built for your trade.” và bốn ảnh cục bộ theo đúng thứ tự Plumbing, Electrical, Carpentry, Landscaping. Dùng nét cắt xiên giữa các ảnh gợi hình cánh diều và minh họa thước cuộn bên tiêu đề. Mỗi chú thích kể một việc riêng, từ tách vật tư và công trên báo giá đến lưu ảnh, ghi kích thước ngoại tuyến và lập hóa đơn. Không đặt chữ lên ảnh. Ghi bốn nghề còn lại trong một dòng văn bản riêng, cho phép xuống hàng.
2. Hàng tìm thợ dùng lại [nhãn và hàm tạo đường dẫn](../../tradie-kite-web/lib/public-tradies.ts). Giữ năm mã `PLUMBER`, `ELECTRICIAN`, `CARPENTER`, `HVAC`, `PAINTER` và từng khóa `data-home-action` để khôi phục tiêu điểm. Ví dụ nghề chỉ mô tả công việc, không đại diện hồ sơ đã xác minh hay cam kết có thợ gần đó.
3. Dùng Manrope cho tiêu đề và Inter cho nội dung theo ADR-0076. Giữ nền ngà, xanh rừng, nền xanh nhạt và vàng của trang. Ảnh dùng Next Image với khung giữ chỗ, tải độc lập. Xếp thành bốn, hai hoặc một cột. Khi chật, thu gọn hoặc ẩn hình thước trang trí. Tận dụng HomeMotion, không thêm thư viện, trạng thái, gọi dữ liệu hay ảnh từ bên ngoài.

Khách tìm thợ phải đi qua các ví dụ để đến hàng liên kết. Đổi lại, cả năm liên kết nằm cùng một chỗ với đích đến rõ ràng. Giữ lối Find a Tradie trên đầu trang.

### B · Giữ liên kết trên ba ảnh

Có thể tăng cỡ chữ, thêm ví dụ và ghi rõ “Find a plumber” dưới từng ảnh có bộ lọc. Ba lối tắt giữ nguyên vị trí nhưng hàng Landscaping sẽ thiếu thao tác và hai nghề còn lại vẫn tách khỏi nhóm tìm thợ.

## 3. Rà soát khả năng tiếp cận trước quyết định

### 3.1. Ngữ nghĩa và trình đọc màn hình

Giữ section được đặt tên qua h2, bốn h3 theo nghề, mô tả ảnh phù hợp và vùng điều hướng có tên “Find a local tradie”. Ảnh và ví dụ đọc liền nhau. Ẩn hình thước và chi tiết trang trí khỏi cây trợ năng. Giữ nội dung kể cả khi ảnh tải lỗi.

### 3.2. Bàn phím và điều hướng

Chỉ năm liên kết thật nhận Tab theo thứ tự nhìn, Shift+Tab theo hướng ngược. Gạch chân, con trỏ tay và viền tiêu điểm xanh rừng 2 px. Enter mở đúng nghề, Back về đúng liên kết. Không thêm hộp thoại, phím tắt hay thao tác kéo ngang.

### 3.3. Thị giác, nhận thức và vận động

Chữ thường đạt tối thiểu 4,5:1, chữ lớn và điều khiển đạt 3:1. Mỗi liên kết ít nhất 44 × 44 px, ưu tiên cao 48 px. Không dựa vào màu để chỉ khả năng bấm. Kiểm tra chế độ màu hệ thống và chữ 200%. Hiện ảnh và chú thích cùng nhịp một lần, tính lại độ trễ theo hàng, không dịch chuyển vùng bấm. Tắt hiệu ứng khi giảm chuyển động. Hiển thị đủ khi không có JavaScript.

## 4. Xác minh sau khi duyệt

- [x] Type-check, lint và build thành công. Chromium và WebKit đều đạt 60/60 bài UX. Đo 42 độ rộng từ 320 đến 1440 px và 5 cỡ chữ từ 100% đến 200%. Phần ngành nghề không tràn ngang.
- [x] Thử Tab, Shift+Tab, Enter, chạm mô phỏng, Back và năm bộ lọc. Kiểm tra cây trợ năng bằng Playwright `ariaSnapshot()` cục bộ vì không có Playwright MCP. axe-core không phát hiện vi phạm ở 5 độ rộng trên mỗi trình duyệt.
- [x] Thử khi tắt JavaScript và chặn các ảnh, giảm chuyển động, màu hệ thống và hiệu ứng một lần theo hàng. [Báo cáo và ảnh bản dựng](../qa/2026-12-30-web-trade-gallery/index.html) ghi nhận giới hạn còn lại ở thanh đầu trang khi tăng chữ.

Trên Chromium, khi đi từ địa chỉ có phần neo, Back có thể cuộn về đầu phần đó dù liên kết đã có tiêu điểm. Trong hàm khôi phục tiêu điểm của trang chủ, cho phép trình duyệt cuộn đến liên kết khi quay lại riêng nhóm `#industries` từ địa chỉ có phần neo. Đã kiểm tra cả khi đi từ bảng giá và FAQ. Không thay đổi bố cục hay thao tác của thanh đầu trang.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án trong cuộc trò chuyện TRAD-202
- **Date approved** 2026-12-31
- **Phạm vi đã duyệt** “Duyệt A · Gom 5 liên kết dưới dải ảnh”. Triển khai mẫu desktop và mobile, chuyển ba vùng bấm trên ảnh xuống nhóm liên kết, xử lý tràn chữ trong `#industries` và giữ năm bộ lọc hiện có.
