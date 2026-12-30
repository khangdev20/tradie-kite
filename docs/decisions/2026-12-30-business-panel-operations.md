# ADR-0156 · Hoàn thiện nghiệp vụ trên Business Panel trước phần website

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Ưu tiên Panel trong phạm vi Business. Đưa người dùng vào Tổng quan và cho phép làm việc khi chưa có website. Giữ các đường dẫn website hiện hành và hoãn phát triển website.
- [x] Duyệt ba đợt trong các màn hình hiện có. Bắt đầu với điều hướng, khách hàng và lịch. Tiếp theo là báo giá, sau đó là hóa đơn và đối chiếu công nợ. Kiểm tra từng đợt trước khi chuyển tiếp.
- [x] Mở rộng API nội bộ theo tổ chức để Panel dùng nghiệp vụ Core. Giữ quyền xem và xử lý tài chính theo vai trò. Đây là ngoại lệ có giới hạn cho thứ tự phát triển theo ADR-0015 §5 và ADR-0017. Lịch phát hành Free và Solo giữ nguyên.

## Serious impacts

- [x] Thợ có thể ghi nhầm khách hoặc tổ chức khi mở liên kết, đổi hồ sơ hay thử lại. Xác minh phiên và đối tượng tại máy chủ. Dừng thao tác khi không tìm thấy đúng khách.
- [x] Khách có thể nhận tin nhắc quá sớm hoặc hóa đơn sai. Người điều phối có thể tạo trùng việc khi mất kết nối. Yêu cầu xác nhận trước khi gửi, tính mốc nhắc từ lúc gửi báo giá, kiểm tra dữ liệu và chống ghi lặp ở Core.
- [x] Nhân viên có thể thấy công nợ hoặc liên kết riêng ngoài quyền. Lọc dữ liệu từ máy chủ, chặn đường dẫn theo vai trò và giữ liên kết riêng ngoài nhật ký, bộ nhớ bền vững và phản hồi lưu để phát lại.

## Metadata

- **Date created** 2026-12-30
- **Scope of impact** TRAD-178 · `tradie-kite-business/panel`, `tradie-kite-api`, `packages/contracts`, cấu hình điều hướng dùng chung trong `packages/ui` nếu cần. `tradie-kite-web` chỉ đổi đích đăng nhập mặc định vào Panel và kiểm thử tương ứng.
- **Related spec** [Các mô-đun Panel](../specs/2026-12-02-business-panel-modules.md), [API nội bộ](../specs/2026-12-02-panel-api-completion-and-core-wiring.md), [kết nối giao diện](../specs/2026-12-04-panel-api-wiring.md), [bổ sung dữ liệu](../specs/2026-12-05-panel-api-gaps-v2.md), [sản phẩm, nhóm B, C và G](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md).
- **Related decisions** [Phạm vi](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [thứ tự](2026-12-01-launch-delivery-sequence.md), [phiên](2026-11-30-auth-step-3-business-panel-sign-in.md), [Core](2026-12-02-internal-api-v2.md), [Panel](2026-12-02-panel-facade-routes-in-scope.md), [phân quyền](2026-12-05-panel-api-gaps-v2.md).

## 1. Context & Problem to Solve

Tại `2137898`, [Panel](../../tradie-kite-business/panel/app/page.tsx) và [trang đăng nhập](../../tradie-kite-web/app/sign-in/config.ts) mặc định mở `/sites`. Thợ muốn xếp lịch phải rời trang quản lý website. [Danh sách khách](../../tradie-kite-business/panel/app/dashboard/customers/CustomerDirectory.tsx) có thể chọn dòng đầu khi khách trong liên kết chưa được tải. Nút tạo việc từ hồ sơ chỉ mở lịch. [Lịch](../../tradie-kite-business/panel/app/dashboard/schedule/ScheduleBoard.tsx) chưa chuyển tuần.

[API Panel](../../tradie-kite-business/panel/server/routes/facade.ts) đã đọc dữ liệu Core và hỗ trợ ghi chú, phân công, nhắc và trả lời đánh giá. Các nút tạo khách, việc, báo giá và hóa đơn còn ở dạng mẫu. Các thao tác mới vượt phạm vi ghi được duyệt trong ADR-0037 và phạm vi giao diện của [ADR-0039](2026-12-04-panel-ui-api-wiring.md).

## 2. Proposed Options & Trade-offs

### Option A · Hoàn thiện từng luồng trên Panel hiện có

**Đợt 1 · Vào Panel, chọn đúng khách và xếp lịch**

- Mặc định mở `/dashboard` từ gốc Panel và đăng nhập. Giữ đích hợp lệ được yêu cầu rõ ràng, kể cả `/sites`. Giữ kiểm tra nguồn và đường dẫn cho phép. `intent=solo` vẫn về `/billing` theo [ADR-0155](2026-12-30-solo-web-stripe-and-native-iap.md).
- Ưu tiên Tổng quan, Yêu cầu, Khách hàng, Lịch, Báo giá, Đánh giá và các mục tài chính đúng quyền. Tách nhóm website khỏi thao tác hằng ngày. Giữ quyền truy cập hiện hành qua liên kết phụ. Ẩn các lối vào bản mẫu và thao tác chưa hoạt động trên các màn nghiệp vụ, gồm tìm kiếm chỉ đọc, xuất tệp, bảng chi trả mẫu và đường dẫn bảng giá sang editor. Giữ các thao tác tài khoản hiện có. Không yêu cầu cờ `website` cho nghiệp vụ Core.
- Tìm khách theo tên, điện thoại hoặc khu vực trên toàn bộ dữ liệu được phép, có phân trang. Tải khách trong liên kết theo ID, kể cả ngoài trang đầu. Nếu thiếu hoặc mất quyền, báo rõ và khóa thao tác với khách đó. Chủ và quản lý có thể thêm khách, lưu ghi chú và mở lại đúng hồ sơ. Chọn khách đã có hoặc tạo khách ngay khi lập việc, tránh tự gộp chỉ dựa vào tên.
- Chủ và quản lý dùng chung biểu mẫu tạo việc từ Tổng quan, Khách hàng và Lịch. Giữ khách đã chọn, xác nhận tiêu đề, địa chỉ, ngày giờ theo múi giờ tổ chức. Core kiểm tra hồ sơ, hạn mức và liên kết với khách. Hiện việc mới đúng ngày, đúng lịch sử khách. Phân công là thao tác riêng để việc vẫn tìm được nếu phân công thất bại.
- Cho chuyển ngày, tuần và về hôm nay. Cho phân công và đổi người cả khi không kéo thả, giữ kiểm tra giấy phép và xung đột hiện có. Kiểm tra nhận yêu cầu sẵn có vào đúng việc và trả lời đánh giá sau khi xem lại. Giữ nguyên đầu nhận yêu cầu công khai.

**Đợt 2 · Báo giá**

- Chủ và quản lý chọn khách, tùy chọn việc phù hợp, nhập các dòng giá, lưu và mở lại nháp. Thêm bộ lọc nháp riêng vì danh sách hiện loại nháp. Tránh ghi đè khi hai người sửa cùng lúc. Dùng [nghiệp vụ báo giá của Core](../../tradie-kite-api/src/services/quote.service.ts) và [ADR-0120](2026-12-28-quotes-and-customer-decisions.md).
- Tách lưu nháp khỏi xác nhận tạo liên kết chia sẻ. Cho sao chép liên kết đã cấp, không báo khách đã nhận tin. Giữ hạn ban đầu khi chia sẻ lại. Hiển thị quyết định và việc đã liên kết từ Core. Khi thiếu bằng chứng mở, dùng trạng thái chờ phản hồi.
- Tính danh sách và số lượng nhắc theo cùng điều kiện. Chỉ nhắc báo giá còn hiệu lực đã gửi hơn ba ngày, chưa được quyết định, chưa nhắc trong ba ngày qua, tối đa 20. Thiếu mốc gửi thì bỏ qua. Kiểm tra lại trước khi gửi và yêu cầu xác nhận lại nếu nhóm khách thay đổi.

**Đợt 3 · Hóa đơn và công nợ**

- Chỉ chủ doanh nghiệp được mở Payments, Reports và tạo hóa đơn. Chọn một việc hợp lệ, kiểm tra khách, ABN và GST. Nếu có nhiều báo giá đã duyệt, cho chủ doanh nghiệp chọn một bản. Giữ các dòng đã duyệt, tách phát sinh. Core tính tổng bằng cent. Xác nhận trước khi cấp số nháp, mở lại hóa đơn có sẵn để tránh trùng.
- Tách lập nháp, phát hành, sao chép liên kết thanh toán và nhắc thanh toán. Dùng quy tắc Core hiện hành theo [ADR-0119](2026-12-28-invoice-correctness-and-customer-ledger.md), [ADR-0124](2026-12-28-accepted-quote-to-payment.md) và [ADR-0122](2026-12-28-invoice-payment-links-and-receipts.md). Đối chiếu số còn nợ sau thanh toán một phần trên Tổng quan, Khách hàng, Payments và nội dung nhắc. Kiểm tra báo cáo đúng kỳ. Giữ nguyên cách thu tiền, ký và xử lý trên thiết bị.

**Ranh giới kỹ thuật**

Dùng các biểu mẫu trong màn hiện có. Trình duyệt gọi `/v1` cùng nguồn. Bổ sung `POST /v1/customers`, `/v1/jobs`, `/v1/quotes` và `/v1/payments/invoices`, cùng các thao tác đọc, sửa nháp báo giá, phát hành và cấp liên kết cần cho các đợt trên. Đi qua `CoreApiClient` đến nhóm `/internal/orgs/:orgId`, dùng hợp đồng Zod trong `packages/contracts`. Core giữ dữ liệu nghiệp vụ và dùng lại các dịch vụ hiện có. Không sao chép bảng Core sang Business.

Xác minh lại phiên khi ghi, kiểm tra nguồn cookie và `X-Expected-Profile-Id`. Lấy tổ chức và người thao tác từ phiên. Core xác minh quyền và quan hệ giữa các bản ghi. Khi đổi hồ sơ, không chuyển dữ liệu nhập hoặc kết quả truy vấn sang hồ sơ mới. Làm mới dữ liệu liên quan theo đúng tổ chức và hồ sơ sau khi lưu.

Mỗi ý định ghi có một `Idempotency-Key`. Với lệnh tạo, ghi khóa, dấu nhận diện nội dung, bản ghi và kết quả an toàn cùng giao dịch tại Core. Cùng khóa và dữ liệu trả về cùng ID, đổi dữ liệu trả 409. Ghi nhật ký người thao tác. Không tự gửi lại thao tác ghi. Tách cấp liên kết riêng khỏi phần lưu phản hồi theo [ADR-0096](2026-12-26-customer-link-purpose-and-expiry.md). Khi mất phản hồi, đọc lại trạng thái trước khi người dùng quyết định thử lại.

**Đánh đổi và giới hạn.** Phương án này cần kiểm thử đồng bộ Panel và Core. Đổi lại người dùng có thể hoàn thành công việc từ một nơi. Không thêm trang Panel, bảng, nhóm route Core, nhà cung cấp hoặc gói giá. Hoãn Team, Insights, Digest, SMS mẫu, Settings, Integrations, Plan, xuất CSV và các chức năng mới ngoài ba đợt. Giữ nguyên site builder, template, domain, traffic, xuất bản, website công khai, worker dựng trang và ứng dụng di động. Việc duyệt ADR không cho phép triển khai production.

### Option B · Chỉ chỉnh điều hướng và ẩn nút mẫu

Đây là lựa chọn nhỏ nhất, ít tác động tới Core. Người dùng vẫn phải chuyển sang app để tạo khách, đặt lịch và lập chứng từ nên chưa đạt mục tiêu vận hành trên Panel.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Mỗi màn có một `main`, một `h1` và các tiêu đề phụ tuần tự. Dùng nhãn trường, nút, tiêu đề cột và liên kết thật. Đọc rõ khách, ngày giờ, người nhận việc, số tiền và đơn vị. Gắn lỗi vào trường nhập, đưa tiêu điểm tới lỗi đầu tiên. Thông báo kết quả và thay đổi lịch qua vùng trạng thái, không tự đọc liên kết riêng.

### 3.2. Keyboard & Navigation

Giữ thứ tự Tab theo màn hình, chỉ báo focus rõ ràng và không giật focus khi gõ ghi chú hoặc trả lời đánh giá. Hộp thoại có tên, giữ focus, hỗ trợ Escape và trả focus về nút mở. Cảnh báo trước khi bỏ dữ liệu chưa lưu. Cho dùng bàn phím để chọn khách, đổi tuần, phân công và sửa dòng giá. Không thêm phím tắt toàn cục.

### 3.3. Visual, Cognitive & Motor

Theo [Design System v2](../web_design_system_v2_spec.md) và [bố cục Panel](../design/panel-wired-vs-design-audit.md). Dùng các biến thiết kế hiện có, tương phản chữ 4.5:1, chữ lớn và thành phần giao diện 3:1. Vùng bấm tối thiểu 44×44 px, thao tác chính ngoài hiện trường 48×48 px. Hỗ trợ phóng to 200% và `prefers-reduced-motion`. Diễn đạt trạng thái bằng chữ. Khi mất mạng, giữ nội dung đang nhập trong phiên hiện tại, giải thích cách thử lại và chỉ báo thành công sau xác nhận của máy chủ.

## 4. Verification Plan

[Kết quả kiểm tra cục bộ từng đợt và các giới hạn](../qa/2026-12-30-business-panel-operations.md) · TRAD-179. Còn bước kiểm tra thủ công bằng trình đọc màn hình và zoom thực 200%. Chưa triển khai lên môi trường phục vụ người dùng.

- [x] Đợt 1. Đăng nhập không có website, liên kết trực tiếp, đích không hợp lệ và Solo. Thử chủ, quản lý và thợ trên hai tổ chức, mở khách trang hai và khách không tồn tại, đổi hồ sơ giữa lúc lưu. Tạo việc từ cả ba điểm vào, đổi tuần qua ngày đổi giờ, phân lại việc không kéo thả. Kiểm tra từ chối khi hết hạn mức hoặc thiếu giấy phép.
- [x] Đợt 2. Lưu và mở lại nháp, xung đột hai tab, tạo liên kết, quyết định khách bằng dữ liệu thử. Nháp cũ vừa gửi không bị nhắc. Kiểm tra giới hạn ba ngày, nhóm nhận thay đổi và gửi lặp với SMS giả lập.
- [x] Đợt 3. Từ chối tài khoản quản lý mở trực tiếp các trang và API tài chính. Thử GST bật và tắt, số lượng lẻ, báo giá đã duyệt, việc đã có hóa đơn, thanh toán một phần và chứng từ đã hủy. Đối chiếu Panel với Core sau tải lại. Không gửi tin hoặc thu tiền thật.
- [x] Mỗi đợt kiểm tra gửi đồng thời, mất phản hồi, thử lại và đổi nội dung cùng khóa trên PostgreSQL và Redis tạm. Kiểm tra hợp đồng, type-check, lint, build, test giao diện và server Panel, kiểm thử Worker HTTP cục bộ. Core chạy `npm run type-check`, `npm test` cùng kiểm thử tích hợp. Web chạy type-check, lint, build và hồi quy đăng nhập khi thay đổi.
- [ ] Kiểm tra màn hình hẹp và rộng, bàn phím, đọc màn hình, gõ liên tục, zoom, tương phản, giảm chuyển động và trạng thái tải, trống, lỗi. Chụp cây truy cập bằng `browser_snapshot` khi có Playwright MCP. Xác minh các URL website hiện có vẫn dùng được.
- [ ] Triển khai thay đổi tương thích ở Core trước giao diện từng đợt. Nếu cần lùi, rút thao tác tương ứng khỏi Panel và giữ nguyên dữ liệu Core đã tạo. Ghi bằng chứng từng đợt trước khi đóng phạm vi.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án, xác nhận trong cuộc trò chuyện
- **Date approved** 2026-12-30
- **Notes** Duyệt cả ba đợt theo thứ tự trên. Hoãn phần website. Theo dõi triển khai trong TRAD-179.
