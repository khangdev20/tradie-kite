# ADR-0168 · Chuyển Business Panel sang shadcn/ui và giữ tông màu TradieKite

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Dùng các component shadcn/ui dựa trên Radix trong toàn bộ giao diện do Business Panel quản lý. Đặt mã trong Panel để web và ứng dụng di động giữ giao diện hiện tại.
- [x] Giữ màu, kiểu chữ, bố cục, hai mức mật độ và hành vi hiện hành. Với ba kiểu nhãn trạng thái ở Sites có chữ thiếu tương phản, dùng màu chữ cùng tông đậm hơn có sẵn, giữ nguyên nền.
- [x] Chuyển theo nhóm component, kiểm tra từng nhóm trên các màn hình đang sử dụng. Giữ nguyên chức năng chuyên biệt, quyền và dữ liệu mẫu.

## Serious impacts

- [x] Người dùng có thể mất nội dung, gửi nhắc hoặc phát hành hóa đơn hai lần nếu hộp thoại đóng sai lúc. Giữ cảnh báo bỏ thay đổi, khóa thao tác khi đang lưu và kiểm thử gửi lặp.
- [x] Người dùng bàn phím hoặc thị lực kém có thể mất dấu tiêu điểm hoặc đọc nhầm trạng thái khi menu nổi dùng màu mặc định. Kiểm tra màu thực tế, nhãn và đường đi của tiêu điểm trong cả hai kiểu giao diện.

## Metadata

- **Date created** 2026-12-31 · TRAD-208
- **Scope of impact** `tradie-kite-business/panel` và `package-lock.json` ở gốc. Giữ giao diện dùng chung của `@tradiemate/ui` cho các ứng dụng khác.
- **Related spec** [Hệ thống component §2, §8](../specs/2026-11-30-ui-component-system-greenfield.md), [mô-đun Panel](../specs/2026-12-02-business-panel-modules.md), [Design System v2](../web_design_system_v2_spec.md), [đối chiếu thiết kế](../design/panel-wired-vs-design-audit.md).
- **Related decisions** [Phạm vi](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [thư viện dùng chung](2026-11-29-move-dashboard-to-business-panel.md), [mật độ](2026-12-02-panel-os-design-board-sync.md), [Domain](2026-12-09-panel-domain-os-shell.md), [thương hiệu](2026-12-21-tradiekite-brand-pack-01a.md), [nghiệp vụ](2026-12-30-business-panel-operations.md).

## 1. Context & Problem to Solve

Chủ dự án muốn chuyển các component của Business Panel sang shadcn/ui, giữ tông màu đang thấy. Tại `5fb6e68`, 53 tệp ngoài kiểm thử của Panel nhập thành phần từ `@tradiemate/ui`. Một số màn hình còn dùng trực tiếp nút, trường nhập, bảng và hộp thoại HTML. Trang web chính cũng dùng thư viện chung.

[DashboardShell](../../tradie-kite-business/panel/app/dashboard/DashboardShell.tsx) chọn mật độ [theo đường dẫn](../../packages/ui/src/dash/nav.ts). [CSS của Panel](../../tradie-kite-business/panel/app/globals.css) bổ sung vùng bấm và chỉ báo tiêu điểm trên các màn nghiệp vụ. Dùng [bảng màu đang chạy](../../packages/ui/src/styles/tokens.css) theo ADR-0075 làm chuẩn khi các bản thiết kế cũ ghi giá trị khác.

## 2. Proposed Options & Trade-offs

### Option A · Dùng mã nguồn shadcn/ui riêng trong Panel

Theo [hướng dẫn cài đặt](https://ui.shadcn.com/docs/installation/manual) và [cách cấu hình màu](https://ui.shadcn.com/docs/theming), đặt `components.json`, các thành phần dùng thực tế trong `components/ui/` và hàm gộp lớp CSS tại Panel. Giữ các đường dẫn TypeScript kế thừa. Chỉ thêm thư viện cần thiết cho các thành phần đã chọn. Cách này giới hạn thay đổi đối với quy ước đặt component dùng chung và tránh nhập trọn bộ giao diện theo §8 của đặc tả.

| Thành phần | Cách chuyển và điều kiện giữ nguyên |
| --- | --- |
| Nút, liên kết, biểu mẫu | Dùng Button, Field, Input, Textarea, Native Select, Checkbox, Switch và Radio Group theo ngữ nghĩa. Giữ biểu tượng, tên trường, giá trị biểu mẫu, liên kết Next.js, loại nút và cách chọn bằng phím mũi tên. |
| Thẻ, bảng và phản hồi | Dùng Card, Table, Badge, Alert, Skeleton và Separator. Giữ tiêu đề cột, nhãn trạng thái, tiền tệ, tải thêm, lỗi và thử lại. |
| Điều hướng và hộp thoại | Dùng Sidebar, Sheet, Dropdown Menu và Dialog ở các vị trí tương ứng. Giữ bố cục, liên kết theo vai trò và điểm đăng xuất. Dùng hộp thoại có trạng thái do Panel điều khiển cho [nhập liệu](../../tradie-kite-business/panel/components/form-dialog.tsx) và [xác nhận](../../tradie-kite-business/panel/components/confirm.tsx). |

Chuyển cả nơi dùng component chung và điều khiển HTML trực tiếp. Rà từ tám màn nghiệp vụ qua đăng nhập, phiên, Sites, quản trị website, phần điều khiển của editor và các trang mẫu. Giữ lịch phân công riêng, biểu đồ, Puck, nội dung xem trước và thương hiệu của từng doanh nghiệp. Thay các điều khiển phổ thông bên trong khi phù hợp. Không đổi API, xác thực, quy tắc nghiệp vụ, dữ liệu, website xuất bản hay triển khai dịch vụ.

**Giữ bảng màu.** Cho biến màu shadcn/ui tham chiếu đến biến hiện có. Các giá trị sau dùng để so sánh, không tạo bản sao bảng màu.

| Vùng | Biến gốc và màu cần giữ |
| --- | --- |
| Nút chính, rê chuột, chữ trên nút | `--tm-cta` #104B38 · `--tm-cta-hover` #082E23 · `--tm-surface` #FFFFFF |
| Dashboard, Domain và thanh bên dạng gọn | `--tm-os-canvas` #F6F5F2 · `--tm-os-sidebar` #EFEEE9 · mục đang chọn `--tm-os-nav-on` #DDDCD5 |
| Nền ngoài giao diện gọn, thẻ và chữ chính | `--tm-canvas` #FFFDF2 · `--tm-surface` #FFFFFF · `--tm-ink` #142D24 |

Giữ Inter, đường viền, bán kính, kích thước và các trạng thái rê chuột, chọn, lỗi, vô hiệu hóa, tiêu điểm theo từng vùng. Menu và hộp thoại hiển thị ngoài cây cha phải nhận đúng màu và mật độ. Tránh ghi đè toàn cục `--border`, `--radius-md` hay biến của nội dung xem trước. Kiểm tra các lớp `.tm-btn`, `.tm-input`, `.tm-os` và `.panel-work` trước khi bỏ quy tắc cũ.

**Đánh đổi.** Panel cần bảo trì mã shadcn/ui và các lớp tương thích trong thời gian chuyển đổi. Đổi lại, từng nhóm có thể kiểm tra và hoàn tác độc lập. Loại bỏ phần dư khi không còn nơi dùng trong Panel.

### Option B · Thay trực tiếp thư viện dùng chung

Giảm mã trùng nhưng buộc các trang web ngoài Panel nhận thay đổi về lớp CSS, hành vi và phụ thuộc. Phạm vi rộng hơn yêu cầu hiện tại.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ một vùng chính, một h1 và thứ bậc tiêu đề liên tục. Phân biệt nút với liên kết, tránh lồng điều khiển. Giữ nhãn cho trường và nút biểu tượng, liên kết lỗi với trường, tên hộp thoại và thông báo trạng thái. Đọc rõ trạng thái bằng chữ, tránh đọc tự động liên kết riêng.

### 3.2. Keyboard & Navigation

Giữ thứ tự Tab, Shift+Tab, Enter, Space và phím mũi tên. Chỉ giữ tiêu điểm bên trong hộp thoại mở, đưa tới lỗi đầu tiên và trả về nút mở khi đóng. Escape tuân thủ cảnh báo bỏ bản nháp và khóa khi đang lưu. Nhấn ra ngoài không tự xác nhận hoặc bỏ dữ liệu. Giữ cách phân công không cần kéo thả. Không thêm phím tắt toàn cục.

### 3.3. Visual, Cognitive & Motor

Đảm bảo WCAG AA, tối thiểu 4,5:1 với chữ thường và 3:1 với chữ lớn, chỉ báo và thành phần tương tác. Giữ vùng bấm tối thiểu 44 × 44 px, thao tác chính ngoài hiện trường 48 × 48 px. Kiểm tra thu phóng 200%, trạng thái dễ hiểu khi thiếu màu, tiêu điểm rõ và `prefers-reduced-motion`.

Tính từ biến CSS của [nhãn Sites](../../tradie-kite-business/panel/app/sites/page.tsx), ba kiểu chữ Live, Queued và Failed đạt khoảng 3,44:1, 3,71:1 và 3,81:1. Xác minh lại trong trình duyệt. Khi thiếu tương phản, giữ nền và dùng lần lượt `--tm-forest`, `--tm-workspace`, `--tm-danger-text` cho phần chữ. Các màu còn lại giữ theo chuẩn trước chuyển đổi.

## 4. Verification Plan

- [x] Trước và sau từng nhóm, đối chiếu danh sách component và chụp cùng dữ liệu thử ở 320, 390, 768 và 1440 px. So sánh ảnh và màu tính toán trên nút, thanh bên, thẻ, bảng, trường, nhãn, menu và hộp thoại. Ghi rõ mọi ngoại lệ.
- [x] Chạy type-check, lint, build, kiểm thử giao diện và máy chủ Panel trên dữ liệu tạm. So với [mốc TRAD-207](../qa/2026-12-31-business-panel-progress/index.html). Kiểm tra thư viện chung và đăng nhập web không bị ảnh hưởng.
- [x] Thử quyền chủ và quản lý, đổi hồ sơ, nhập liên tục, lỗi, mất kết nối, hủy nháp, chặn gửi lặp, phê duyệt hóa đơn và xác nhận xuất bản với dịch vụ giả lập. Giữ nhãn mẫu và khả năng xem trước.
- [ ] Kiểm tra bàn phím, cây truy cập, trình đọc màn hình, kích thước vùng bấm, tương phản, giảm chuyển động và zoom. Lưu bằng chứng cùng giới hạn thực tế trước khi bàn giao.

[Kết quả và ảnh kiểm tra TRAD-208](../qa/2026-12-31-business-panel-shadcn-ui/index.html) ghi lại bản triển khai `845154f`. Đã thử bàn phím, cây truy cập, tương phản, kích thước vùng bấm, giảm chuyển động và bố cục mô phỏng mức phóng to 200%. Chưa kiểm tra bằng trình đọc màn hình và chức năng thu phóng gốc của trình duyệt.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án, xác nhận trong cuộc trò chuyện
- **Date approved** 2026-12-31
- **Notes** Chủ dự án duyệt ADR-0168 và cho phép chỉnh tương phản ba kiểu nhãn ở Sites theo kết quả đo.
