# ADR-0169 · Bố cục và nội dung Business Panel cho vận hành hằng ngày

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Ưu tiên xử lý thông báo sai, đường dẫn sang dữ liệu mẫu và thao tác thử lại ở nhóm Website. Giữ nguyên các đường dẫn hiện có và luồng xác nhận trước khi xuất bản.
- [x] Thống nhất điều hướng, vị trí tài khoản và thứ bậc tiêu đề giữa các mục chính. Trên Overview, đưa lịch và việc cần xử lý lên trước các chỉ số. Giữ shadcn/ui, Inter và bảng màu hiện tại.
- [x] Áp dụng cùng nguyên tắc cho tám màn Work và Money. Viết lại nội dung tiếng Anh Úc cho từng trạng thái và kiểm tra đích đến của mỗi thao tác.

## Serious impacts

- [x] Chủ doanh nghiệp có thể hiểu nhầm tình trạng xuất bản hoặc gói đang trả tiền. Chỉ hiện kết luận khi có dữ liệu xác thực. Tách màn mẫu khỏi luồng thật và cho phép thử lại đúng yêu cầu đọc.
- [x] Thay đổi thứ tự có thể làm người dùng bỏ sót nợ quá hạn, gửi nhắc nhầm hoặc lộ số liệu cho quản lý. Giữ việc quá hạn trong nhóm cần xử lý, duy trì phân quyền từ máy chủ và bước xác nhận. Không tự gửi, tự xuất bản hay tự thử lại thao tác ghi.
- [x] Khi đổi màn hình, người dùng bàn phím có thể mất tiêu điểm hoặc nội dung đang nhập. Giữ cảnh báo bỏ nháp, điều hướng đúng hồ sơ và kiểm tra bàn phím ở mọi kích thước.

## Metadata

- **Ngày đề xuất** 31/12/2026 · Brisbane · TRAD-211.
- **Phạm vi** Giao diện và kiểm thử trong `tradie-kite-business/panel`. Không đổi API, mô hình dữ liệu, thuật toán tài chính, gói trả phí, web chính, ứng dụng di động, website công khai hoặc thư viện chung. Không triển khai dịch vụ.
- **Tài liệu** [Mô-đun Panel](../specs/2026-12-02-business-panel-modules.md), [giao diện và dữ liệu](../specs/2026-12-04-panel-api-wiring.md), [quyền và nguồn dữ liệu](../specs/2026-12-05-panel-api-gaps-v2.md), [editor](../specs/2026-12-05-panel-editor-wiring.md), [bảng thiết kế](../design/SiteDashboard.dc.html), [đối chiếu thiết kế](../design/panel-wired-vs-design-audit.md), [Design System v2](../web_design_system_v2_spec.md).
- **Quyết định liên quan** [Giới hạn phạm vi](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [thứ bậc thị giác](2026-11-30-business-panel-visual-hierarchy.md), [hai mật độ](2026-12-02-panel-os-design-board-sync.md), [quyền và số liệu](2026-12-05-panel-api-gaps-v2.md), [editor](2026-12-05-panel-editor-wiring.md), [Domain](2026-12-09-panel-domain-os-shell.md), [nghiệp vụ](2026-12-30-business-panel-operations.md), [shadcn/ui](2026-12-31-business-panel-shadcn-ui.md).

## 1. Context & Problem to Solve

ADR-0168 giữ bố cục khi chuyển component. Tại `845154f`, thử bằng Chrome với dữ liệu giả lập cho thấy chủ doanh nghiệp khó thấy việc cần xử lý và có thể nhận thông tin sai. Đây là đề xuất thay đổi bố cục vượt phạm vi ADR-0168.

- [Overview](../../tradie-kite-business/panel/app/dashboard/page.tsx) đặt bốn chỉ số tiền trước lịch. Với sáu việc và một website, ở 390 × 800 px, mục “Needs you” bắt đầu tại y = 1005 px sau thống kê website. Dòng việc ẩn người phụ trách và không dẫn tới lịch. [Bộ chuyển dữ liệu](../../tradie-kite-business/panel/lib/adapters/wave23.ts) hiện cảnh báo khi số quá hạn bằng 0 và dùng “Reply”, “Nudge” cho liên kết mở cả danh sách.
- Khi danh bạ trống và chưa tìm kiếm, [Customers](../../tradie-kite-business/panel/app/dashboard/customers/CustomerDirectory.tsx) đề nghị xóa bộ lọc. Khi lịch trống, [Schedule](../../tradie-kite-business/panel/app/dashboard/schedule/ScheduleBoard.tsx) báo mọi việc đã có người nhận.
- [Sites](../../tradie-kite-business/panel/app/sites/page.tsx) mất thanh điều hướng và hiện “Not published” khi lịch sử phiên bản trả lỗi 503. [Editor](../../tradie-kite-business/panel/app/edit-site/Editor.tsx) tải lại danh sách website khi yêu cầu thông tin gói lỗi. “View plans” dẫn tới [gói mẫu](../../tradie-kite-business/panel/app/dashboard/plan/PlanBoard.tsx) có trạng thái trái ngược. [Templates](../../tradie-kite-business/panel/app/dashboard/templates/store/page.tsx) hứa cho thử nội dung cá nhân nhưng các thẻ chỉ có thông tin.

## 2. Proposed Options & Trade-offs

### Phương án A · Sửa theo rủi ro và công việc của người dùng

**Đợt 1 · Thông tin đáng tin và đường quay lại.** Tách trạng thái website đang hoạt động khỏi trạng thái lần dựng gần nhất. Chỉ hiện chưa từng xuất bản khi có bằng chứng. Nếu không đọc được lịch sử, hiện “Couldn’t load publication history” và “Try again”. Thử lại đúng truy vấn lỗi ở editor, giữ nháp. Bỏ đường dẫn từ màn thiếu gói sang gói mẫu. Giải thích giới hạn theo vai trò và cho quay về Overview. Không thêm thanh toán hoặc sửa gói. Giữ các trang mẫu hiện có tách khỏi luồng sử dụng thật.

Đưa Sites và Edit site vào cùng khung điều hướng với Dashboard, giữ URL và một vùng main. Trang quản lý website hiển thị địa chỉ, trạng thái, thao tác sửa và xuất bản ngay trên điện thoại. Khi chưa có website, đưa “Create site” tới biểu mẫu chọn địa chỉ và mẫu hiện có trong editor, tránh tạo ngay địa chỉ tự sinh. Trên Templates, chỉ mô tả chức năng xem danh mục và chọn mẫu trong editor. Không tự chọn mẫu trả phí, không tạo nút xem thử giả.

**Đợt 2 · Khung điều hướng và Overview.** Dùng thanh bên 224 px trên màn rộng, cùng vị trí tài khoản, tiêu đề trang và thao tác chính trên các mục quản trị. Dùng Sheet trên màn hẹp. Giữ diện tích làm việc rộng hơn cho nội dung editor. Bản xem trước website giữ phong cách của doanh nghiệp. Dùng Inter 400/500/600, tiêu đề trang 20–24 px, tên việc 14–16 px, thông tin phụ 13–14 px. Giữ màu nút #104B38, nền gọn #F6F5F2, thanh bên #EFEEE9, thẻ #FFFFFF và chữ #142D24 từ token hiện có. Giữ nền kem #FFFDF2 ở vùng soạn thảo.

Sơ đồ đọc đề xuất cho chủ doanh nghiệp trên máy tính

```text
Điều hướng   Overview         Thứ, ngày theo doanh nghiệp       New job
             Lịch hôm nay                         Việc cần xử lý
             Giờ · Việc và khu vực · Người · Trạng thái
             Tổng hợp tiền                        Thanh toán gần đây
             Thống kê website nếu có
```

Trên điện thoại, đặt lối tới việc cần xử lý ngay cạnh ngày khi có việc chờ, tiếp đến là lịch, danh sách cần xử lý, tiền theo quyền, website. Dòng lịch cho tên việc đủ chiều rộng, hiện giờ, khu vực, người nhận hoặc “Unassigned” và trạng thái. Dùng liên kết ngày và mã việc của [Schedule](../../tradie-kite-business/panel/app/dashboard/schedule/ScheduleBoard.tsx) khi đích có thể mở. Trên màn rộng, ưu tiên dòng lịch và cột cần xử lý, giảm khung trống khi ít dữ liệu. Không thêm số minh họa.

**Đợt 3 · Nội dung Work và Money.** Dùng một thao tác chính rõ ràng khi màn có thao tác tạo. Nhóm bộ lọc cùng danh sách, tránh tiêu đề cột rỗng, thông báo trùng và nút lọt ngoài màn hình. Giữ bảng có tiêu đề trên desktop, dùng dòng tóm tắt và mở chi tiết trên màn hẹp. Giữ điều hướng lịch bằng bàn phím.

| Vị trí | Cách diễn đạt và điều kiện |
| --- | --- |
| Overview | Dùng “Needs attention”. Mở danh sách thì ghi “View reviews” hoặc “View quotes”. Mở hóa đơn thì ghi “View invoice”. Không coi danh sách rút gọn của Core là tổng số việc. |
| Customers, Enquiries, Reviews | Tách chưa có dữ liệu, không khớp bộ lọc và lỗi. Danh bạ trống dùng “No customers yet” với “Add customer”. Chỉ đề nghị bỏ lọc nếu đang lọc. |
| Schedule, Quotes | Dùng “No jobs scheduled this week” khi lịch tuần trống. Giữ riêng việc chưa phân công. Phân biệt báo giá nháp, chờ trả lời và đã quyết định. |
| Payments, Reports, Overview | Ghi rõ kỳ, AUD, GST và ý nghĩa số liệu theo hợp đồng hiện hành. Không dùng màu cảnh báo khi quá hạn bằng 0. Nêu rõ số dự kiến 30 ngày có gồm nợ quá hạn. Đánh dấu BAS ước tính theo đúng kỳ. Không tự tính lại. |

Mỗi đợt có thể kiểm tra và hoàn tác ở Panel. Vị trí quen thuộc thay đổi và một số màn thêm một bước để điền thông tin trước khi tạo. Đổi lại, người dùng biết hành động tiếp theo, ít gặp thông báo sai và tránh tạo website ngẫu nhiên. Giữ Team, Insights, Plan và các khu vực mẫu ngoài phạm vi kết nối nghiệp vụ.

### Phương án B · Chỉ đổi cỡ chữ, khoảng cách và câu chữ

Ít thay đổi cho người dùng cũ. Vẫn giữ việc cần xử lý ở cuối trang, hai cách tạo website và lỗi khi đọc dữ liệu. Phương án này chỉ phù hợp nếu giới hạn công việc ở chỉnh hình thức.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Mỗi trang có một main và h1, tiêu đề h2 theo nhóm, nav có tên và mục hiện hành. Giữ bảng có tiêu đề cột, nhãn trường, tên liên kết phân biệt từng việc và thông báo lỗi tại chỗ. Dùng trạng thái đọc nhẹ cho kết quả tải. Không đọc lại toàn bộ danh sách khi cập nhật.

### 3.2. Keyboard & Navigation

Giữ thứ tự DOM khớp thứ tự đọc, liên kết bỏ qua điều hướng và tiêu điểm dễ thấy, không bị thanh cố định che. Giữ Tab, Shift+Tab, Enter, Space, phím mũi tên, Escape và trả tiêu điểm khi đóng. Không cướp tiêu điểm lúc nhập hoặc tải lại. Không thêm phím tắt. Không buộc kéo thả để phân công.

### 3.3. Visual, Cognitive & Motor

Tương phản chữ thường từ 4,5:1, chữ lớn và chỉ báo từ 3:1. Vùng bấm từ 44 × 44 px, thao tác chính 48 px. Dùng chữ cho trạng thái, phân biệt đang tải, trống, lỗi, dữ liệu cũ và thiếu quyền. Hỗ trợ thu phóng 200%, giảm chuyển động và tên việc dài.

## 4. Verification Plan

- [x] Chạy type-check, lint, build, test UI và test HTTP Panel với PostgreSQL và Redis tạm. Thêm ca kiểm thử cho từng lỗi tái hiện và thao tác thử lại.
- [x] So ảnh 320, 390, 768 và 1440 px cho chủ và quản lý, ngày trống, sáu việc, chữ dài, không có gói, bản dựng lỗi và đổi hồ sơ. Kiểm tra tám màn nghiệp vụ và các điểm vào Website.
- [x] Thử bàn phím, cây truy cập, trình đọc màn hình mô phỏng, vùng bấm, tương phản, dàn trang tương đương zoom 200% và giảm chuyển động. Kiểm tra không mất nháp, không gửi lặp, không lộ tiền cho quản lý, không viết dữ liệu khi chỉ điều hướng.

### Kết quả ngày 31/12/2026

- Website `b0a1501`, Overview `ffbdd12`, Work và Money `d9bc8df`. Bộ kiểm thử UI lần lượt đạt 196, 199 và 212 ca. Kiểm thử HTTP đạt 102/102. Type-check và build đạt. Lint còn một cảnh báo cũ trong `server/routes/sites.ts`.
- [Báo cáo TRAD-211 và 48 ảnh trước, sau](../qa/2026-12-31-business-panel-production-ux/index.html) ghi lại phạm vi 144 lượt kiểm tra Chrome. Đã dùng phiên và API giả lập, cây truy cập Chrome và Guidepup Virtual Screen Reader.
- Chưa thử với VoiceOver hoặc NVDA thật, phím zoom trên trình duyệt, thiết bị vật lý hay dịch vụ production. Kết quả cục bộ không phải chứng nhận WCAG.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án xác nhận trong cuộc trò chuyện.
- **Date approved** 2026-12-31.
- **Notes** “Duyệt ADR-0169, làm cả ba đợt”. Giữ shadcn/ui và bảng màu hiện tại.
