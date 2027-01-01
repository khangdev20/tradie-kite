# ADR-0179 · Dashboard sáng với lưới thẻ KPI, tìm kiếm và biểu đồ doanh thu

**Status:** `STATUS: REJECTED` *(Archived — superseded by [ADR-0182](../2027-01-01-business-panel-stitch-field-clarity.md))*

## Decisions for review

- [ ] Bổ sung cho ADR-0178 một giao diện sáng với sidebar trái, thanh tìm kiếm phía trên, nền trắng ngà, thẻ trắng bo tròn, bóng nhẹ, icon pastel và điểm nhấn xanh ngọc. Giữ shadcn/ui, Radix và Lucide.
- [ ] Trên Overview của Owner, đặt bốn KPI theo kỳ ở hàng đầu. Đặt biểu đồ vùng doanh thu cạnh các việc cần xử lý, sau đó là lịch hôm nay. Manager giữ lịch và công việc theo quyền hiện có.
- [ ] Tìm kiếm nhanh các trang và thao tác được phép. Dùng dữ liệu Overview và Reports sẵn có, giữ đăng nhập qua Web, không mở Website Add-on hay thay API.
- [ ] Áp dụng cùng thông số desktop 1440 × 900 cho tám màn Work và Money. Giữ hai cột cho Enquiries và Customers, phân quyền và nội dung hiện tại.

## Serious impacts

- [ ] Người dùng có thể bỏ sót việc gấp khi biểu đồ chiếm chỗ. Giữ lối tới lịch và việc cần xử lý bằng bàn phím. Ưu tiên hai nhóm này trên điện thoại.
- [ ] Người đổi hồ sơ có thể thấy doanh thu của tổ chức cũ. Chỉ tải Reports cho Owner, xóa nội dung cũ ngay khi chuyển hồ sơ và lọc cả kết quả tìm kiếm.
- [ ] Màu nhạt hoặc đường cong có thể làm người đọc hiểu sai số liệu. Hiện giá trị, kỳ so sánh và đơn vị bằng chữ. Giữ bảng số liệu theo tuần cho mọi phương thức nhập.

## Metadata

- **Date created:** 2027-01-01
- **Ticket:** TRAD-228, TRAD-229
- **Scope of impact:** Khung điều hướng và tám màn Work và Money của Business Panel độc lập. Mốc khảo sát `1e8b7f1`.
- **Related specs:** [Mô-đun](../../specs/2026-12-02-business-panel-modules.md), [API](../../specs/2026-12-02-business-panel-api.md), [Design System v2](../../web_design_system_v2_spec.md).
- **Related decisions:** [0015](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [0042](../2026-12-05-panel-api-gaps-v2.md), [0156](../2026-12-30-business-panel-operations.md), [0169](../2026-12-31-business-panel-production-ux.md), [0173](../2027-01-01-business-panel-growth-and-dispatch-features.md), [0177](../2027-01-01-business-panel-cloud-run-and-web-sign-in.md), [0178](../2027-01-01-business-panel-default-shadcn-ui.md).

---

## 1. Context & Problem to Solve

ADR-0178 đã duyệt giao diện trung tính, đặt lịch và việc cần xử lý lên trước chỉ số. Hai hình tham chiếu mới bổ sung màu pastel, thẻ có chiều sâu, biểu đồ vùng chuyển sắc và tìm kiếm ở thanh trên. Hình đầu gợi ý phân cấp số liệu. Hình thứ hai gợi ý sidebar và cách chia lưới. Nội dung dùng nghiệp vụ TradieKite, không dùng tên người, thương hiệu hoặc dữ liệu trong các ảnh tham chiếu.

![Mockup minh họa trang Overview của Owner, với bốn chỉ số, biểu đồ doanh thu theo tuần, việc cần xử lý và lịch hôm nay](../../design/business-panel-light-dashboard/desktop/overview.png)

*Bản thiết kế, dữ liệu mô phỏng. [Bản phác thảo ban đầu](../../design/business-panel-light-dashboard/overview-owner.png) dùng để đối chiếu. Khi triển khai, số liệu và kỳ so sánh phải khớp với Reports.*

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed) · Giữ nền tảng shadcn/ui, thay bố cục Overview và bổ sung tìm kiếm

**Phạm vi thay đổi.** Khi được duyệt, quyết định này điều chỉnh phần màu nhấn, bóng thẻ, thanh trên và thứ tự Overview của ADR-0169 và ADR-0178. Giữ luồng Web sign-in, quyền, URL, hộp thoại xác nhận và dữ liệu thật. Giữ nguyên giao diện website chính, app di động, DB và hạ tầng. [Website Add-on tiếp tục hoãn](../../../AGENTS.md#business-panel-and-mobile-app-first).

### Bản desktop 1440 × 900 · TRAD-229

[Xem cả tám màn và phóng to 100%](../../design/business-panel-light-dashboard/desktop/index.html). Đây là các bản thiết kế tĩnh dùng dữ liệu minh họa cùng một hồ sơ Owner. Bộ này là chuẩn về tỷ lệ và bố cục khi duyệt, thay cho ảnh Overview ban đầu. Mỗi ảnh là bản chụp phẳng, không kèm khung trình duyệt.

| Màn hình | Điểm cần giữ khi triển khai |
| --- | --- |
| [Overview](../../design/business-panel-light-dashboard/desktop/overview.png) | Bốn KPI, doanh thu tuần, việc cần xử lý và lịch. |
| [Enquiries](../../design/business-panel-light-dashboard/desktop/enquiries.png) | Hai cột, yêu cầu đang chọn và nội dung tương ứng. Giữ bước xác nhận trước khi gửi SMS hay đóng yêu cầu. |
| [Customers](../../design/business-panel-light-dashboard/desktop/customers.png) | Danh bạ, bộ lọc, hồ sơ Harbour Cafe, ghi chú và lịch sử. Ẩn số tiền khi không đủ quyền. |
| [Schedule](../../design/business-panel-light-dashboard/desktop/schedule.png) | Lịch ngày và tuần, giờ địa phương, việc chưa phân công. Có cách giao việc không yêu cầu kéo thả. |
| [Quotes](../../design/business-panel-light-dashboard/desktop/quotes.png) | Phân biệt bản gửi và bản nháp. Kiểm tra người nhận trước khi nhắc. Chỉ dùng đường xu hướng khi nguồn có dữ liệu thật. |
| [Reviews](../../design/business-panel-light-dashboard/desktop/reviews.png) | Điểm số, phân bố sao, lọc và kiểm tra phản hồi công khai trước khi đăng. |
| [Payments](../../design/business-panel-light-dashboard/desktop/payments.png) | Chỉ Owner. Khoản quá hạn là một phần của tổng công nợ. Mở đúng hóa đơn. |
| [Reports](../../design/business-panel-light-dashboard/desktop/reports.png) | Chỉ Owner. Ghi kỳ, tiền tệ, doanh thu chưa GST và phần ước tính BAS riêng. |

**Thông số desktop.** Theo lưới cơ sở 8 px, ưu tiên các kích thước cụ thể dưới đây khi có khác biệt. Bộ ảnh dùng Inter, logo chính thức và biểu tượng Lucide.

- Sidebar 230 px, header 56 px, nền trắng và viền 1 px `#E5E7EB`. Mục menu và nút cao 36 px, bo 8 px, chữ 13 px Medium, icon 16 px nét 1.5 px. Mục hiện tại dùng `#E6F7F1` và `#0F5142`. Chỉ nút New job có nền đặc `#0F5142`, chữ trắng. Nút cấp trang nền trắng, viền `#D1D5DB`.
- Nền `#F6F8F9`, lề ngoài 24 px. Thẻ cách nhau 20 px, đệm 20 px, nền trắng, bo 14 px, viền 1 px `#E5E7EB` và bóng `0 1px 3px rgba(0,0,0,0.04)`. Hàng danh sách cao 52 px, phân cách `#F1F5F9`. Avatar tròn 34 px. Hàng được chọn nền `#ECFDF5`, bo 10 px. Chi tiết dùng khoảng cách nhóm 16 px và nhãn trạng thái cao 22 px.
- Tiêu đề trang 22 px SemiBold xanh rừng, tiêu đề thẻ 15 px SemiBold, chữ chính 13.5 px Medium `#111827`, chữ phụ 12 px Regular `#6B7280`, nhãn 11 px Medium. Đầu cột 11 px SemiBold viết hoa, giãn chữ. Giữ `#9CA3AF` theo yêu cầu trong bản thiết kế. Màu này trên trắng chỉ đạt khoảng 2.54:1. Trước khi phát hành, cần xác minh màu đậm hơn đạt 4.5:1. Hình dáng 36 px ở desktop phải đi với vùng bấm đủ lớn, không chồng nhau. Mở rộng khoảng cách và điều khiển khi dùng cảm ứng hoặc phóng to.

### Bố cục và hành vi chung

**Bố cục.** Sidebar trắng rộng 230 px, có thể thu gọn. Giữ Work, Money và menu tài khoản theo [quyền hiện có](../../../tradie-kite-business/panel/app/dashboard/DashboardShell.tsx). Thanh trên có tìm kiếm và nút New job khi được phép. Nền `#F6F8F9`, thẻ `#FFFFFF`, bo góc 14 px, đường viền mảnh, bóng nhẹ, khoảng cách 20 px. Dùng Inter, chữ tối, số có độ rộng cố định, icon Lucide trên nền mint, xanh nhạt, cam nhạt và tím nhạt. Đặt màu trên biến giao diện của Panel. Chỉ vùng dưới đường biểu đồ dùng gradient. Không thêm banner quảng cáo.

| Kích thước | Thứ tự và cách bố trí |
| --- | --- |
| Từ 1280 px | Lưới 12 cột. Bốn KPI mỗi thẻ 3 cột. Weekly revenue chiếm 8 cột, Needs attention chiếm 4. Lịch chiếm cả hàng dưới. Giữ Money và Recent payments hiện có ở phần sau của trang, ghi rõ kỳ riêng. |
| 768–1279 px | Sidebar thu gọn, KPI chia hai cột. Khi không đủ chỗ, tách biểu đồ và việc cần xử lý thành hai hàng. |
| Dưới 768 px | Điều hướng và tìm kiếm mở trong Sheet hoặc Dialog. Hiện việc cần xử lý và lịch trước, tiếp theo KPI và biểu đồ. KPI một cột khi không đủ chỗ cho số lớn, sau đó hai cột. Giữ ngày và mọi thao tác truy cập được từ 320 px. |

**Tìm kiếm.** Tên hiển thị `Search pages and actions…`. Mở bằng click, Ctrl+K hoặc ⌘K khi không nhập trong trường khác. Tìm trong tên trang và lệnh sẵn có cho hồ sơ hiện tại, kể cả tạo việc. Chọn lệnh mở luồng xác nhận tương ứng, không tự gửi dữ liệu. Không tìm trong thông tin cá nhân, không lộ lệnh Owner, màn mẫu hoặc chức năng website chưa bật. Có trạng thái không có kết quả.

**KPI theo quyền.** Với Owner, dùng [useReports](../../../tradie-kite-business/panel/lib/queries/facade.ts) theo tổ chức, hồ sơ và kỳ. Mặc định This quarter, thêm This month và Financial year như [Reports](../../../tradie-kite-business/panel/app/dashboard/reports/page.tsx). Bộ chọn chỉ đổi bốn thẻ và biểu đồ. Dùng [hợp đồng Core](../../../packages/contracts/src/core-internal.ts) và [bộ định dạng Panel](../../../tradie-kite-business/panel/lib/adapters/wave23.ts).

| Chỉ số | Nguồn và cách trình bày |
| --- | --- |
| Revenue | `revenueCents`, AUD chưa gồm GST, cùng cơ sở với biểu đồ. |
| Jobs completed | `jobsCount`, số việc hoàn tất trong kỳ. |
| Avg. job value | `averageJobCents`, giải thích là doanh thu trên mỗi việc hoàn tất. Không hiện giá trị trung bình khi chưa có việc. |
| Repeat rate | `repeatRate` nhân 100 để hiển thị %. Chênh lệch giữa hai tỷ lệ tính bằng điểm phần trăm, ví dụ 40% xuống 38% là giảm 2 điểm. |

Ba chỉ số đầu so với `previous` của kỳ trước có số ngày tương ứng. Khi giá trị trước dương, tính tỷ lệ thay đổi trên số gốc rồi làm tròn. Giá trị trước bằng 0, thiếu dữ liệu hoặc không cùng cơ sở thì bỏ tỷ lệ, giải thích ngắn. Khi tỷ lệ khách quay lại bằng `null`, hiển thị chưa đủ dữ liệu. Không dùng số 0 thay dữ liệu lỗi. Hiện nhãn kỳ và khoảng ngày thực của cả hai kỳ khi xem chi tiết.

**Biểu đồ.** Vẽ `weeklyRevenueCents` theo đúng thứ tự tuần bằng SVG đáp ứng kích thước. Dùng đường cong đơn điệu qua các điểm thực để không tạo đỉnh giả, tô xanh ngọc mờ dần xuống đường cơ sở. Hiển thị trục AUD, khoảng tuần, số từng điểm và bảng thay thế. Một tuần chỉ có một điểm. Xử lý dữ liệu trống, toàn số 0 và số âm. Khi tải Reports lỗi, chỉ khu vực phân tích báo lỗi và cho thử lại. Không chặn [lịch và việc cần xử lý](../../../tradie-kite-business/panel/app/dashboard/page.tsx).

**Phiên và dữ liệu.** Manager không gọi Reports và không có KPI tài chính, biểu đồ doanh thu, liên kết Money hay công nợ trái quyền. Dùng [Overview](../../../packages/contracts/src/panel-api.ts) để hiện lịch và việc theo quyền. Giữ lối mở từng việc, hóa đơn và yêu cầu. Chỉ hiện tổng nhóm khi nguồn có số đếm đầy đủ. Không suy ra tổng từ danh sách cắt ngắn. Giữ giờ theo múi giờ tổ chức và tên trạng thái bằng chữ.

**Đánh đổi và quay lui.** Overview của Owner có thêm truy vấn đọc và lịch nằm thấp hơn trên desktop. Dùng bộ nhớ đệm theo kỳ của Reports và liên kết nhảy đến lịch. Duy trì phần điều phối khi báo cáo lỗi. Nếu có hồi quy, khôi phục khung và Overview đã duyệt theo ADR-0178, không đổi dữ liệu.

### Option B (Alternative considered) · Chỉ đổi màu trên trang hiện tại

Ít thay đổi hơn nhưng thiếu ô tìm kiếm, biểu đồ vùng, xu hướng theo kỳ và cách bố trí bất đối xứng theo yêu cầu.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Một `main` và `h1`, tiêu đề cho từng khối, `aria-current` cho trang đang chọn. Ô tìm kiếm có nhãn, danh sách kết quả theo mẫu combobox và thông báo số kết quả. Dùng văn bản đọc được cho chiều thay đổi, phần trăm và điểm phần trăm. Biểu đồ có mô tả, bảng dữ liệu và không phụ thuộc vào hover.

### 3.2. Keyboard & Navigation

Dùng Tab, phím mũi tên, Enter, Escape trong tìm kiếm, trả focus về nút hoặc trường ban đầu. Hỗ trợ mở biểu đồ chi tiết bằng bàn phím, chạm và focus. Giữ liên kết bỏ qua sidebar, tới lịch và việc gấp. Thứ tự focus khớp thứ tự đọc ở từng kích thước.

### 3.3. Visual, Cognitive & Motor

Kiểm tra WCAG AA, tương phản chữ thường 4.5:1, chữ lớn và điều khiển 3:1. Mũi tên và nhãn đi cùng màu pastel. Vùng bấm ít nhất 44×44 px, ưu tiên 48×48 px khi chạm. Kiểm tra zoom 200% và `prefers-reduced-motion`. Tắt hiệu ứng vẽ đường, hiệu ứng chuyển động khi người dùng yêu cầu.

---

## 4. Verification Plan

- [ ] So sánh tám màn với PNG ở 1440 × 900, zoom 100%. Kiểm tra màu đầu cột, cỡ chữ, vùng chạm, nút chính duy nhất, trạng thái chọn và khoảng cách giữa thẻ.
- [ ] Kiểm tra type-check, lint, test, test:server và build của Panel. Xác minh khớp số liệu Reports, đổi kỳ, khách quay lại, kỳ trước bằng 0, thiếu dữ liệu và lỗi riêng từng khối.
- [ ] Kiểm tra quyền Owner, Manager, chuyển hồ sơ, lựa chọn từ tìm kiếm, phím tắt khi đang nhập, trạng thái rỗng và đăng xuất. Manager không phát sinh truy vấn báo cáo kể cả khi vừa chuyển từ Owner.
- [ ] Kiểm tra lịch, liên kết công việc, công nợ, tạo việc và các thẻ thanh toán hiện có. Kiểm tra bộ chọn kỳ không đổi ngày trong lịch. Dùng dữ liệu thử, không tạo giao dịch thật.
- [ ] Chụp giao diện thực ở 390 và 1440 px, kiểm tra thêm 320, 768 và 1024 px. Kiểm tra bàn phím, trình đọc màn hình, bảng thay thế, độ tương phản, giảm chuyển động và cây trợ năng khi có Playwright MCP.

---

## 5. Human Sign-off

- **Decision:** `REJECTED` (Superseded by [ADR-0182](../2027-01-01-business-panel-stitch-field-clarity.md))
- **Approver:** Chủ dự án (đã duyệt ADR-0182 ngày 2027-01-01).
- **Date approved:** 2027-01-01
- **Notes / Attached conditions:** Được thay thế hoàn toàn bởi hệ thiết kế Stitch `TradieKite Field-Clarity` trong ADR-0182 (khắc phục lỗi tương phản `#9CA3AF` và đồng bộ toàn bộ Business Panel).
