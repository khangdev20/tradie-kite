# ADR-0178 · Làm lại toàn bộ giao diện Business Panel theo mặc định shadcn/ui

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Dựng lại giao diện từ đầu bằng shadcn/ui **New York**, Radix, màu **Neutral** và biểu tượng Lucide. Bỏ bảng màu xanh riêng, khung OS, hai mức mật độ và các biến thể điều khiển riêng của Panel.
- [x] Làm lại khung điều hướng, tám màn nghiệp vụ, mười màn dữ liệu mẫu, biểu mẫu nhận yêu cầu và toàn bộ trạng thái tương tác. Giữ URL, dữ liệu, phân quyền, hành vi lưu và xác nhận hiện hành.
- [x] Thay các quy định hình thức xung đột của ADR-0168, ADR-0169 và các quyết định thiết kế cũ trong phạm vi Panel. Giữ tên, logo, favicon, nhận diện doanh nghiệp và các ngoại lệ cần thiết cho trợ năng.
- [x] Giữ đăng nhập trên Web theo ADR-0177. Không sửa Web, app di động, API, DB, hạ tầng hoặc phát triển Website Add-on. Chỉ chuyển sang giao diện mới khi đã kiểm tra đủ các luồng.

## Serious impacts

- [x] Người dùng có thể bỏ sót lịch hẹn hoặc công nợ khi bố cục thay đổi. Giữ thứ tự ưu tiên công việc, tên mục và điểm đến. Kiểm thử với Owner và Manager riêng.
- [x] Thay nút, biểu mẫu và hộp thoại có thể làm mất bản nháp, gửi tin hoặc thu tiền hai lần. Xác định loại nút tường minh, giữ cảnh báo thoát, khóa lúc gửi và kiểm tra số lần gọi API.
- [x] Giao diện trung tính và điều khiển nhỏ có thể làm trạng thái khó phân biệt hoặc khó chạm. Bổ sung nhãn chữ, focus rõ, vùng bấm đủ lớn và kiểm tra tương phản trước khi phát hành.
- [x] Thay CSS dùng chung có thể làm vỡ màn hình ngoài phạm vi. Cô lập giao diện mới trong Panel và kiểm tra hồi quy các điểm dùng chung. Giữ nguyên nguồn của `packages/ui`.

## Metadata

- **Date created:** 2027-01-01
- **Ticket:** TRAD-227
- **Scope of impact:** `tradie-kite-business/panel`, manifest của Panel và lockfile gốc nếu cần cho component. Mốc khảo sát `759454a`.
- **Related specs:** [Business Panel](../specs/2026-11-28-business-website-and-panel.md), [mô-đun](../specs/2026-12-02-business-panel-modules.md), [API](../specs/2026-12-02-business-panel-api.md), [component](../specs/2026-11-30-ui-component-system-greenfield.md), [Design System v2](../web_design_system_v2_spec.md), [đối chiếu thiết kế cũ](../design/panel-wired-vs-design-audit.md).
- **Related decisions:** [0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [0156](2026-12-30-business-panel-operations.md), [0173](2027-01-01-business-panel-growth-and-dispatch-features.md), [0174](2027-01-01-business-panel-money-and-accounting.md), [0175](2027-01-01-business-panel-team-and-membership.md), [0176](2027-01-01-business-panel-security-settings-and-calendar.md), [0177](2027-01-01-business-panel-cloud-run-and-web-sign-in.md).

---

## 1. Context & Problem to Solve

Panel đã có 19 tệp component UI ngoài kiểm thử. [Cấu hình](../../tradie-kite-business/panel/components.json) chọn `radix-nova` và `neutral`. Tuy nhiên [globals.css](../../tradie-kite-business/panel/app/globals.css) lấy màu từ bộ biến TradieKite, [DashboardShell](../../tradie-kite-business/panel/app/dashboard/DashboardShell.tsx) chọn mật độ theo URL và [Button](../../tradie-kite-business/panel/components/ui/button.tsx) vẫn có kiểu `panelSecondary`, `onForest` và `primary`. Trong 99 tệp TSX ngoài kiểm thử dưới `app/` và `components/`, 55 tệp tham chiếu `@tradiemate/ui`. Các số này bao gồm cả đường dẫn website đang hoãn.

Yêu cầu mới thay đổi cả bố cục lẫn hệ thống hiển thị. Khi mở từ Overview sang Quotes, mở hộp thoại rồi quay lại lịch, người dùng phải thấy cùng một kiểu chữ, nút, đường viền, khoảng cách và phản hồi ở mọi bước.

**Hiệu lực khi được duyệt.** [ADR-0168](2026-12-31-business-panel-shadcn-ui.md) vẫn là cơ sở cho component cục bộ và Radix. Bỏ điều kiện giữ giao diện cũ của ADR này và [ADR-0169](2026-12-31-business-panel-production-ux.md). Giữ thứ tự nghiệp vụ và nội dung tiếng Anh Úc. Trong Panel độc lập, thiết kế mới thay chỉ dẫn về [thanh đầu trang](2026-11-30-business-panel-shell-header-account.md), [phân cấp](2026-11-30-business-panel-visual-hierarchy.md), [mật độ OS](2026-12-02-panel-os-design-board-sync.md) và [khớp giao diện mẫu cũ](2026-12-05-panel-wired-screens-ui-sync.md). Xin ngoại lệ về màu giao diện của [ADR-0075](2026-12-21-tradiekite-brand-pack-01a.md). Giữ nguyên logo gốc và khả năng nhận diện bên phát hành chứng từ.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed) · Dựng lại giao diện từ component gốc

**Chuẩn đối chiếu.** [Cấu hình shadcn/ui](https://ui.shadcn.com/docs/components-json) đã ngừng khuyến nghị giá trị `style: default` và hướng tới `new-york`. Đề xuất dùng **New York + Radix** với [theme Neutral mặc định](https://ui.shadcn.com/docs/theming), CSS variables, Tailwind và Lucide. Dùng [Dashboard 01](https://ui.shadcn.com/blocks/dashboard) để đối chiếu cách sắp xếp [Sidebar](https://ui.shadcn.com/docs/components/radix/sidebar), thanh tiêu đề, chỉ số và bảng. Dùng nội dung và tác vụ của TradieKite. Không đưa dữ liệu minh họa của block vào màn thật.

| Thành phần | Giao diện đề xuất |
| --- | --- |
| Nền và chữ | Nền sáng mặc định, chữ tối, viền mảnh, nền phụ trung tính và nút chính đen theo token gốc. Dùng thang chữ và khoảng cách mặc định, giữ Inter đã có. Không thêm gradient, bóng trang trí, banner hoặc màu thương hiệu vào điều khiển. |
| Khung trang | Sidebar trái theo nhóm Work và Money, trạng thái đang chọn rõ. Menu tài khoản ở chân sidebar. Header gồm nút mở/thu điều hướng, Separator và Breadcrumb khi cần. Một tiêu đề trang, hành động chính đặt cạnh tiêu đề. |
| Màn hẹp | Sidebar chuyển thành Sheet. Thu nhóm thao tác phụ vào Dropdown Menu. Bộ lọc xuống dòng, chi tiết mở toàn chiều rộng khi cần. Giữ nội dung chính đọc được ở 320 px. |
| Danh sách | Thanh tìm kiếm và bộ lọc phía trên Table, Badge có chữ, thao tác hàng có nhãn. Không lồng nhiều lớp Card. Dùng danh sách gọn trên điện thoại hoặc cuộn cục bộ nếu cần so sánh nhiều cột. |
| Nhập và xác nhận | Field, Label, Input, Textarea, Select, Checkbox, Switch, Radio Group. Dùng Dialog cho biểu mẫu, Sheet cho chi tiết cần đối chiếu và Alert Dialog cho bước xác nhận quan trọng. |
| Phản hồi | Skeleton trong lúc tải, Empty với hành động phù hợp, Alert cho lỗi có thể xử lý. Dùng trạng thái chữ cho đang gửi, thành công, hết phiên và thiếu quyền. Không hiển thị số 0 thay cho dữ liệu chưa tải được. |

**Phạm vi 33 tệp `page.tsx` tại mốc khảo sát.** Các mục ngắn trong bảng nằm dưới `/dashboard` trừ khi ghi đường dẫn đầy đủ.

| Nhóm | Số | Yêu cầu khi chuyển |
| --- | ---: | --- |
| Overview | 1 | Mở đầu bằng lịch hôm nay và việc cần xử lý, sau đó mới tới chỉ số. Giữ tạo việc, nợ trễ hạn và đích của từng hành động. Không thêm biểu đồ giả. |
| Enquiries, Customers, Reviews | 3 | Làm lại danh sách, tìm kiếm, bộ lọc, chi tiết, soạn phản hồi và lịch sử. Giữ lựa chọn theo URL, tải thêm, bản nháp và trạng thái gửi. |
| Schedule | 1 | Dựng lại thanh ngày, điều phối viên, khối lịch và chi tiết bằng token mới. Giữ [lịch nghiệp vụ](2026-11-30-business-panel-first-party-schedule-calendar.md), thời gian địa phương, việc chưa có giờ và thao tác phân công bằng bàn phím. Chỉ dùng Calendar để chọn ngày. |
| Quotes, Payments, Reports | 3 | Thống nhất bảng, chi tiết, dòng tiền, bộ chọn khách, nhập dòng giá và xác nhận. Giữ hiển thị AUD, thuế, kỳ báo cáo, cảnh báo nợ, quyền xem và giới hạn thao tác ghi. |
| Màn dữ liệu mẫu | 10 | `digest`, `insights`, `insights/crew`, `insights/leads`, `insights/repeat`, `integrations`, `plan`, `settings`, `sms`, `team`. Cùng UI mới, giữ nhãn mẫu, tách khỏi điều hướng vận hành và không bật lệnh ghi mới. |
| Biểu mẫu do Panel phục vụ | 1 | [`/request/[key]`](../../tradie-kite-business/panel/app/request/%5Bkey%5D/RequestForm.tsx) dùng form shadcn độc lập, không hiện sidebar quản trị. Giữ trường nhập, đồng ý riêng tư, bản nháp, lỗi, gửi một lần và xác nhận đã nhận. |
| Chuyển hướng và 404 | 3 | Giữ `/`, `/sign-in` và `/dashboard/track` theo hành vi hiện có. Kiểm tra các trạng thái của [phiên](../../tradie-kite-business/panel/app/panel-session.tsx), không dựng màn đăng nhập mới. |
| Website Add-on hoãn | 11 | `/sites`, `/edit-site`, `/site-preview`, `domain`, `intro`, `published`, `traffic`, `templates`, `templates/buy`, `templates/preview`, `templates/store`. Giữ cách ly theo [AGENTS.md](../../AGENTS.md#business-panel-and-mobile-app-first). Không phát triển lại các màn này hoặc đưa chúng vào menu. |

**Cách chuyển.**

1. Ghi lại ảnh, trạng thái, tên thao tác, điều kiện hiển thị, hợp đồng URL và kiểm thử hành vi trước khi thay đổi. Dùng [CLI shadcn](https://ui.shadcn.com/docs/cli) với phiên bản được ghi lại để tạo bản chuẩn ở thư mục tạm. Đối chiếu preset, token và mã component trước khi nhập. Không ghi đè hàng loạt các tệp đang chứa logic.
2. Tạo lại bộ thành phần cơ sở theo registry. Giữ license, alias, RSC, TypeScript và `cn()`. Đưa logic riêng như nút đang gửi, đường dẫn Next.js, thông báo mẫu, xác nhận rời trang và định dạng giá sang component nghiệp vụ. Chuyển các lớp `tm-*`, `--tm-*`, `panel-btn`, biến thể màu riêng và `DashLayout` khỏi cây UI mới. Tách tài nguyên cũ mà phần hoãn còn cần. Không sửa bộ token dùng chung của Web và app.
3. Dựng lại khung, phiên và Overview, sau đó chuyển toàn bộ Work, Money, màn mẫu và biểu mẫu công khai. Kiểm tra cả phần tử được render qua portal. Duy trì cùng query key, URL, hồ sơ đang chọn và quyền ở máy chủ. Không đổi nghiệp vụ theo các ADR-0173–0176 trong lần thay giao diện này.
4. Đối chiếu từng màn với component chuẩn, xóa đường dẫn tương thích tạm và CSS thừa trong phạm vi mới. Giao diện phụ thuộc kích thước lịch, dữ liệu, khả năng tiếp cận hoặc bố cục được phép có CSS riêng. Mỗi ngoại lệ cần có lý do. Phát hành đồng bộ sau kiểm tra để tránh trộn hai giao diện. Nếu hồi quy, quay lại bản Panel trước đó, giữ nguyên dữ liệu và cấu hình đăng nhập.

**Đánh đổi.** Công chuyển lớn nhất nằm ở bảng, biểu mẫu và lịch. Người dùng cần làm quen vị trí menu mới. Bù lại, đội ngũ có thể so trực tiếp với registry khi cập nhật component. Giữ theme sáng làm mặc định và bộ token tối gốc, chưa bổ sung công tắc đổi theme. Không thêm nhà cung cấp, module sản phẩm, gói giá hoặc bảng dữ liệu theo ADR-0015.

### Option B (Alternative considered) · Chỉ thay bảng màu

Cách này ít chạm vào biểu mẫu nhưng giữ hai mật độ, biến thể nút riêng và bố cục OS. Các hộp thoại, bảng và menu vẫn lệch với giao diện mặc định mà chủ dự án yêu cầu.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Một `main` và `h1` cho mỗi trang. Đặt tên điều hướng, `aria-current` cho mục chọn, tên đầy đủ cho nút chỉ có icon, nhãn và lỗi liên kết tới trường. Dùng tiêu đề cột đúng ngữ nghĩa. Đọc thay đổi qua `role="status"` hoặc `role="alert"`. Mỗi hộp thoại có tên và mô tả. Không dùng màu làm tín hiệu duy nhất.

### 3.2. Keyboard & Navigation

Có liên kết bỏ qua điều hướng. Kiểm tra Tab, Shift+Tab, Enter, Space, phím mũi tên và Escape. Khi đóng Sheet hoặc Dialog, trả focus về nút mở hoặc điểm đến hợp lý. Không cho phím tắt sidebar cản nhập liệu. Giữ xác nhận bỏ bản nháp khi đóng bằng Escape, bấm ra ngoài hoặc đổi trang. Mọi thao tác lịch có phương án không cần kéo thả.

### 3.3. Visual, Cognitive & Motor

Kiểm tra WCAG AA với chữ thường 4.5:1, chữ lớn và thành phần tương tác 3:1. Giữ focus rõ. Vùng thao tác tối thiểu 44×44 px, ưu tiên 48×48 px khi chạm. Có thể mở rộng vùng bấm không chồng nhau hoặc tăng kích thước điều khiển nếu cần. Kiểm tra zoom 200%, giảm chuyển động qua `prefers-reduced-motion` và độ tương phản của trạng thái vô hiệu, lỗi và đang chọn.

---

## 4. Verification Plan

- [ ] Chạy `type-check`, `lint`, `test`, `test:server` và `build` của `@tradiemate/business-panel`. Chạy kiểm tra tương ứng nếu workspace khác bị tác động. So sánh registry và rà phần còn phụ thuộc CSS cũ, gồm nút, menu và portal.
- [ ] Lập bảng kết quả cho đủ 33 route. Chụp trước và sau các màn thuộc phạm vi ở 390 và 1440 px, kiểm tra thêm 320, 768 và 1024 px. Thử trạng thái tải, trống, lỗi, có dữ liệu, chưa lưu, chỉ đọc và thiếu quyền. Ghi rõ dữ liệu mô phỏng.
- [ ] Xác minh với Owner, Manager và tài khoản bị từ chối. Thử đi thẳng vào URL, trở lại sau đăng nhập, đổi hồ sơ, hết phiên và đăng xuất. Không thêm quyền cho màn mẫu hoặc Website Add-on.
- [ ] Với dữ liệu thử, kiểm tra tạo việc, giao việc, soạn báo giá, thanh toán, nhắc nợ, hủy và thử lại. Xác minh số request ghi, giữ bản nháp và khóa chống lặp. Không gửi SMS, email hoặc thu tiền thật.
- [ ] Kiểm tra bàn phím, VoiceOver hoặc NVDA, cây trợ năng, tương phản, vùng chạm, zoom và giảm chuyển động. Chụp `browser_snapshot` khi có Playwright MCP. Kiểm tra bản build không thay đổi Web, app, callback, Worker hoặc giao diện website đã hoãn.

---

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ dự án (đã xác nhận triển khai trực tiếp trong phiên làm việc ngày 2027-01-01).
- **Date approved:** 2027-01-01
- **Notes / Attached conditions:** Triển khai toàn bộ giao diện Business Panel theo shadcn/ui New York + Radix + Neutral + Lucide; giữ nguyên nghiệp vụ, phân quyền, Web sign-in (ADR-0177), `packages/ui` và tiếp tục cách ly Website Add-on.
