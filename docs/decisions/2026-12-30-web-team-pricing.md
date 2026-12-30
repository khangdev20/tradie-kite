# ADR-0165 · Cột Team trong bảng giá trang chủ

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Chuyển thông báo về Team ở dưới bảng thành cột thứ ba ở màn hình rộng. Trên màn hình nhỏ, đặt một hàng gọn sau Solo.
- [x] Dùng “Team”, “Coming soon” và một câu về đội thợ nhỏ. Không thêm giá, lịch ra mắt, danh sách quyền lợi, nút mua hay biểu mẫu liên hệ.
- [x] Chỉ thay đổi vị trí thông báo trong `#pricing`. Giữ hai gói mở đăng ký, bảy quyền lợi trên mỗi thẻ và bảng so sánh 14 dòng cho Free và Solo.

## Serious impacts

- [x] Người xem có thể hiểu nhầm Team đã bán hoặc có thể nâng cấp ngay. Đặt “Coming soon” ngay vị trí giá, không dùng dấu kiểm, trạng thái rê chuột hoặc nút giả.
- [x] Cột mới có thể ép chữ, che giá hoặc tách điều kiện ưu đãi A$19 khỏi giá chuẩn A$29. Dành nhiều chiều rộng hơn cho hai gói hiện có, chuyển Team xuống dưới trước khi thiếu chỗ.

## Metadata

- **Ngày tạo** 30/12/2026 · TRAD-198
- **Phạm vi** [Bảng giá trang chủ](../../tradie-kite-web/app/%28landing%29/Pricing.tsx) trên `tradie-kite-web`. Không thay đổi app, Core, Business Panel, quyền tài khoản hoặc thanh toán.
- **Căn cứ** [Product Specification, mục H](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md#group-h-website-and-pricing), [phạm vi Business](../specs/2026-11-28-business-website-and-panel.md), [quy tắc giao diện](../specs/2026-11-30-ui-component-system-greenfield.md), [Web v2](../web_design_system_v2_spec.md), [phạm vi ra mắt](../first-launch.md).

## 1. Bối cảnh

[Màn hình hiện tại](../qa/2026-12-30-web-plan-benefits/new-plans.png) giới thiệu Free và Solo. Câu “Team is in development for small trade crews” nằm sau bảng so sánh. Người xem phải cuộn qua cả hai gói mới biết sản phẩm có kế hoạch cho đội thợ.

[ADR-0015, B4 và B6](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) giữ Team ngoài phạm vi lần phát hành đầu. [ADR-0132, mục 08](2026-12-29-web-ux-audit-fixes.md) tách Team khỏi hai gói mở bán trên màn hình hẹp. [ADR-0136, mục 5](2026-12-29-web-landing-page-design.md) giới hạn Team ở thông báo đang phát triển. Xin duyệt riêng việc trình bày thông báo này cạnh hai gói khi đủ rộng. Không mở giao diện quản lý đội, gói thuê bao Team, phí theo thành viên, hoặc dịch vụ mới. Giữ luồng Solo theo [ADR-0155](2026-12-30-solo-web-stripe-and-native-iap.md).

## 2. Phương án và đánh đổi

### A · Team với trạng thái Coming soon

[Bản vẽ màn hình rộng](../design/2026-12-30-web-team-pricing/desktop.png) · [Bản vẽ điện thoại](../design/2026-12-30-web-team-pricing/mobile.png)

- Dùng tên Team như trong tài liệu sản phẩm, với “For tradies who run a small crew.” Nền sáng, viền mảnh và bản vẽ hai bộ đồ bảo hộ phân biệt đội thợ với hộp đồ nghề của Free và xe của Solo. Giữ Solo ở giữa trên nền xanh đậm.
- Từ khoảng 1152 px, dành cột hẹp hơn bên phải cho Team. Ở cỡ vừa, giữ Free và Solo cạnh nhau, Team chiếm một hàng bên dưới. Trên điện thoại, xếp Free, Solo, Team. Rút gọn hình minh hoạ khi thiếu chỗ. Bỏ câu cũ để trình đọc màn hình chỉ đọc một thông báo.
- Đặt Team ngoài dữ liệu gói bán. Bảng mở rộng vẫn chỉ so sánh hai gói có quyền cụ thể. Giữ phí Stripe, ghi chú 0%, liên kết điều kiện và các đường dẫn đăng ký. Không thêm mã phía trình duyệt hay yêu cầu mạng cho dữ liệu Team.
- Đánh đổi chính là phần giá cao hơn và có thể thêm một vài dòng chữ cho Solo. Người xem nhận ra định hướng cho đội nhỏ ngay khi đọc giá trên máy tính.

### B · Liên hệ

Một đường dẫn thật có thể giúp thu nhận nhu cầu, nhưng chưa có kênh tiếp nhận riêng cho Team. Hộp thư hỗ trợ và cổng Enterprise phục vụ mục đích khác. Liên hệ còn có thể khiến người xem tưởng đã có báo giá. Chưa đề xuất thêm đường dẫn này.

### C · Giữ thông báo ở cuối bảng

Đây là thay đổi nhỏ nhất trong giới hạn hiện tại. Giữ nguyên chiều cao nhưng chưa đáp ứng yêu cầu đặt Team cạnh hai gói đang bán.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ một tiêu đề cấp 2 cho phần giá. Dùng tiêu đề cấp 3 “Team”, trạng thái và mô tả bằng văn bản theo thứ tự đọc. Hình trang trí có alt rỗng. Không dùng vai trò nút, vùng thông báo động hoặc tiêu điểm giả. Bảng giữ caption, tiêu đề hàng và cột cho Free và Solo.

### 3.2. Keyboard & Navigation

Thứ tự Tab và Shift+Tab vẫn đi qua Start free, Check offer terms, Review Solo và Compare all plan features. Giữ viền tiêu điểm 2 px, Enter và Space mở bảng, liên kết neo và nút Back. Team tĩnh, không có điểm dừng, hộp thoại hoặc phím tắt mới.

### 3.3. Visual, Cognitive & Motor

Chữ thường đạt ít nhất 4,5:1, chữ lớn và thành phần giao diện đạt 3:1 theo WCAG AA. Đích chạm hiện có tối thiểu 44 × 44 px, ưu tiên 48 × 48 px. Trạng thái vẫn rõ khi màu hệ thống thay đổi, hình không tải, phóng chữ 200% hoặc tắt JavaScript. Không thêm chuyển động cho hình, giữ hành vi giảm chuyển động theo [ADR-0137](2026-12-29-web-home-motion.md) và [ADR-0138](2026-12-29-web-home-scroll-reveal.md).

## 4. Kiểm tra sau khi duyệt

- [x] Type-check, lint, build và 56/56 bài kiểm thử web trên từng trình duyệt Chromium và WebKit đều đạt.
- [x] Đã đo 24 độ rộng từ 320 đến 1440 px ở năm cỡ chữ gốc từ 100% đến 200%, gồm 1151 và 1152 px. Hình tủ đồ dùng nền trang trí ẩn khỏi cây trợ năng để không hiện biểu tượng ảnh vỡ khi tải lỗi. Đã thử màu hệ thống và giảm chuyển động.
- [x] Đã thử bàn phím, chạm, liên kết, trạng thái tĩnh của Team và cây trợ năng bằng Playwright ariaSnapshot. Bảng chỉ có Free và Solo, mỗi thẻ bảy quyền lợi. Chỉ có một thông báo Team.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án, xác nhận trong cuộc trò chuyện TRAD-198
- **Date approved** 2026-12-30
- **Phạm vi đã duyệt** “Duyệt A · Team — Coming soon”, chỉ thông báo Team trên trang chủ.
