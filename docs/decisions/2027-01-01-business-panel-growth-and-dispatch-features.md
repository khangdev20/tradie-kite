# ADR-0173 · Business Panel độc lập với Website Add-on, từ nhận yêu cầu đến điều phối và lợi nhuận

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Cho phép một tổ chức chưa từng có website dùng toàn bộ nghiệp vụ Panel theo vai trò và quyền sản phẩm. Tách quyền, điều hướng, dữ liệu, cấu hình triển khai và hàng đợi khỏi Website Add-on.
- [x] Đợt 1 mở Inbox theo tổ chức, nhận việc thủ công và qua liên kết TradieKite, kể cả ảnh và lời nhắn cuộc gọi nhỡ. Nối trả lời, đóng yêu cầu, báo giá, Price Book & Kits, tùy chọn nâng cấp, thu cọc và nhắc báo giá.
- [x] Đợt 2 mở hàng chờ xếp lịch, bảo vệ giờ hẹn khi giao việc, kiểm tra trùng lịch và thời gian đi lại, hỏi trước khi nhắn khách. Cho phép chia sẻ hồ sơ giấy phép có thời hạn.
- [x] Đợt 3 tách quyền xem và nhắc công nợ của Manager khỏi báo cáo Owner. Mở xin đánh giá, Repeat Work và nhập CSV có bước xem trước.
- [x] Đợt 4 mở Insights theo loại việc và suburb, cùng bản tin thứ Hai của Owner. Chỉ bật tự động hóa sau khi xác minh quyền, dữ liệu và worker vận hành độc lập.
- [x] Xử lý các lỗi Panel của [TRAD-214](../qa/2026-12-31-business-panel-utility/index.html) trước tính năng tương ứng. Xin ngoại lệ giới hạn B4, B5 và B8 của [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) cho bốn đợt, giữ P0 Free/Solo. Hoãn phần Website Add-on cho đến khi **cả Business Panel và ứng dụng di động hoàn thành**.

## Serious impacts

- [x] **Sai tổ chức hoặc mất lịch sử.** Nếu bỏ kiểm tra gói mà thiếu kiểm tra hồ sơ, người ngoài có thể xem yêu cầu, ảnh hoặc báo giá. Xác minh chủ thể trên máy chủ, giữ ràng buộc cùng tổ chức và loại bỏ xóa dây chuyền từ website. Khi khóa hoặc hủy website, giữ lịch sử nghiệp vụ theo chính sách lưu giữ dữ liệu.
- [x] **Nhận dữ liệu công khai.** Khách có thể gửi nhầm địa chỉ hoặc ảnh nhạy cảm. Chỉ cho gửi vào một tổ chức đã bật nhận tin, kiểm soát lạm dụng, thông báo trước thu thập, kiểm tra tệp và cấm đọc dữ liệu cũ qua liên kết gửi.
- [x] **Gửi SMS sai mục đích hoặc sai người.** Tắt tự động hóa mặc định, lưu bằng chứng đồng ý theo mục đích, kiểm tra lại quyền gửi, danh sách từ chối, giờ địa phương và tần suất ngay trước mỗi lần gửi. Thiếu bằng chứng hoặc không đọc được trạng thái thì dừng gửi.
- [x] **Mất việc hoặc nhắn trùng khi hàng đợi gặp sự cố.** Lưu ý định gửi bền vững, chống lặp và đối chiếu trước khi thử lại. Thiếu worker hoặc Redis bền vững thì khóa tác vụ tự động, vẫn dùng được nghiệp vụ đồng bộ. Không phụ thuộc worker dựng website.
- [x] **Thu tiền cọc (Deposit) khi duyệt báo giá có thể gây lệch sổ cái công nợ hoặc thu trùng khi khách tải lại trang / thanh toán phần còn lại.** Giảm thiểu: tính toán toàn bộ số tiền bằng số nguyên cent tại Core (`0 <= depositCents <= totalCents`); dùng Stripe Connect Direct Charge chuyển thẳng về tài khoản thợ (giữ đúng [ADR-0015 B7](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md)); chỉ ghi nhận cọc sau khi Core/webhook xác thực thanh toán và trừ trực tiếp vào `paidCents` của hóa đơn gắn với công việc đó để số còn nợ (`totalCents - paidCents`) nhất quán trên App, Panel và trang thanh toán khách ([ADR-0119](2026-12-28-invoice-correctness-and-customer-ledger.md), [ADR-0157](2026-12-30-mobile-invoice-balance-and-create-retries.md)).
- [x] **Mở quyền nhắc nợ cho `manager` hoặc chia sẻ link Hồ sơ giấy phép (Compliance Profile) có thể làm lộ dữ liệu tài chính nhạy cảm của chủ doanh nghiệp hoặc tài liệu gốc riêng tư.** Giảm thiểu: tách endpoint/projection riêng cho Accounts Receivable ở máy chủ (chỉ trả các hóa đơn chưa tất toán và `owedCents`, tuyệt đối không trả tổng doanh thu kỳ, biên lợi nhuận, BAS hay thông tin Payouts cho `manager`); link/PDF Compliance Profile dùng token băm SHA-256 có thời hạn và thu hồi được trong `customer_link_tokens` ([ADR-0096](2026-12-26-customer-link-purpose-and-expiry.md)), chỉ hiển thị siêu dữ liệu chứng chỉ đã xác minh và còn hạn (`status = 'VERIFIED' AND expiresAt > now()`), không bao giờ phơi bày URL tệp gốc trên R2 ([ADR-0054](2026-12-11-r2-private-media-and-short-lived-invoice-pdf.md)).
- [x] **Nhập CSV từ ServiceM8 / Tradify hoặc nhận Enquiry trùng số điện thoại có thể ghi đè nhầm khách hàng / tạo bản ghi rác hàng loạt.** Giảm thiểu: sửa `F01` bắt buộc chọn hồ sơ khách khi SĐT trùng nhưng khác tên; trình nhập CSV bắt buộc chạy bước *Dry-run Preview* (kiểm tra định dạng, chuẩn hóa SĐT Úc, liệt kê từng dòng trùng để người dùng chọn *Bỏ qua / Cập nhật / Tạo mới*), giới hạn tối đa 2.000 dòng mỗi lượt, chạy trong transaction theo `orgId` kèm `Idempotency-Key` và ghi nhật ký audit người thao tác.

## Metadata

- **Date created:** 2027-01-01
- **Cập nhật** 01/01/2027 · TRAD-225 · [Đối chiếu bốn trụ cột](../qa/2027-01-01-business-panel-four-pillars/index.html) · [Thứ tự thực hiện](../../AGENTS.md#business-panel-and-mobile-app-first).
- **Scope of impact** `tradie-kite-business/panel` (UI, máy chủ, cấu hình và biểu mẫu nhận việc), `tradie-kite-business/db`, `tradie-kite-business/worker` (chỉ nghiệp vụ), `tradie-kite-api`, `packages/contracts` và `tradie-kite-web` (trang giao dịch của khách). Không mở công việc Website Add-on hoặc thay đổi luồng hiện trường của app.
- **Related spec:** [Business Panel modules](../specs/2026-12-02-business-panel-modules.md), [Business Panel API](../specs/2026-12-02-business-panel-api.md), [Business website and panel](../specs/2026-11-28-business-website-and-panel.md), [Web Design System v2](../web_design_system_v2_spec.md), [Feature Guide & Product Specification](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md).
- **Related decisions:** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0017](2026-12-01-launch-delivery-sequence.md), [ADR-0042](2026-12-05-panel-api-gaps-v2.md), [ADR-0054](2026-12-11-r2-private-media-and-short-lived-invoice-pdf.md), [ADR-0096](2026-12-26-customer-link-purpose-and-expiry.md), [ADR-0120](2026-12-28-quotes-and-customer-decisions.md), [ADR-0122](2026-12-28-invoice-payment-links-and-receipts.md), [ADR-0124](2026-12-28-accepted-quote-to-payment.md), [ADR-0152](2026-12-30-openai-in-job-voice.md), [ADR-0156](2026-12-30-business-panel-operations.md), [ADR-0159](2026-12-30-job-reschedule-and-notes-conflicts.md), [ADR-0160](2026-12-30-deploy-business-panel-gcp.md), [ADR-0162](2026-12-30-cash-receipt-and-invoice-due-dates.md), [ADR-0168](2026-12-31-business-panel-shadcn-ui.md), [ADR-0169](2026-12-31-business-panel-production-ux.md), [ADR-0172](2027-01-01-web-legal-links-and-book-privacy-notice.md).

---

## 1. Context & Problem to Solve

Sau ba đợt triển khai của [ADR-0156](2026-12-30-business-panel-operations.md) cùng hai đợt nâng cấp giao diện [ADR-0168](2026-12-31-business-panel-shadcn-ui.md) và [ADR-0169](2026-12-31-business-panel-production-ux.md), Business Panel đã kết nối API thật cho 12/18 mục điều hướng ([báo cáo tiến độ TRAD-207](../qa/2026-12-31-business-panel-progress/index.html)), cho phép chủ doanh nghiệp xem tổng quan, quản lý khách, tạo việc, lập báo giá và phát hành hóa đơn trên trình duyệt.

Tuy nhiên, đối chiếu giữa [báo cáo độ hữu dụng TRAD-214](../qa/2026-12-31-business-panel-utility/index.html), [phân tích điều kiện dùng thử](../qa/2026-12-31-business-panel-utility-review/index.html) và nhu cầu thực tế của các đội thợ tại Úc (1–20 người chuyển từ ServiceM8, Tradify, Fergus hoặc Jobber sang) cho thấy hai khoảng trống lớn:

1. **Các điểm đứt gãy dữ liệu hiện hữu làm giảm độ tin cậy khi điều phối hằng ngày (`TRAD-214`):**
   - Nhận yêu cầu trùng số điện thoại có thể gắn nhầm hồ sơ khách khác tên (`F01`), hoặc đánh dấu `booked` ngay ở giờ bấm nút khi chưa chốt lịch với khách (`F05`); màn quản lý tên miền `/dashboard/domain` hiện vẫn hiển thị địa chỉ bản ghi `A` minh họa kèm nút sao chép trong khi lệnh kiểm tra luôn ghi `pending_dns` (`F02`), tạo rủi ro làm gián đoạn tên miền thật của doanh nghiệp.
   - Hộp thư `Enquiries` chưa lưu riêng `suburb`, chưa hiển thị trực tiếp ảnh hiện trường khách gửi và chưa nối sang bản nháp báo giá thật (`F04`), trong khi số yêu cầu mới trên `Overview` chưa tách khỏi sự kiện tracking (`F03`).
   - Việc sinh ra sau khi khách duyệt báo giá chưa có giờ hẹn nên bị ẩn khỏi `Schedule` (`F06`), đồng thời thao tác phân công hiện tại (`PUT /assignment`) có thể tự điền `09:00` cho việc chưa chốt giờ; phân công chưa kiểm tra chồng lấn khung giờ theo thời lượng (`F07`); trạng thái nợ quá hạn trên Panel tính theo timestamp thay vì ngày địa phương của doanh nghiệp (`F08`); tỷ lệ thắng và hộp thoại nhắc báo giá chưa phân biệt rõ từng bản (`F09`, `F10`); và 4 điểm lệch hợp đồng OpenAPI (`A01–A04`) có thể gây lỗi cho client tích hợp.

2. **Thiếu 3 đòn bẩy giá trị khiến chủ thợ sẵn sàng mở Panel mỗi sáng, chuyển từ đối thủ sang và trả phí duy trì:**
   - **Đòn bẩy 1 — Kéo thêm việc & chốt đơn nhanh:** Hiện `Quotes` chỉ có nút `Nudge` bấm tay theo lô tối đa 20 bản, chưa có bảng giá mẫu dùng chung (**Price Book**), chưa cho khách chọn gói/hạng mục nâng cấp hoặc đóng **tiền cọc (Deposit)** ngay lúc duyệt báo giá, chưa thống kê tốc độ phản hồi (*"Fast replies win"*), chưa đưa lời nhắn cuộc gọi nhỡ ([ADR-0152](2026-12-30-openai-in-job-voice.md)) / SMS missed-call lên hộp thư, chưa tự xin đánh giá Google sau khi thanh toán và chưa khai thác lại tập khách bảo trì định kỳ (**Repeat Work**).
   - **Đòn bẩy 2 — Điều phối mượt trong "ngày thứ Ba hỗn loạn" trên Desktop:** Điều phối viên vẫn phải tra giá ngoài file Excel khi soạn báo giá, không thấy ước lượng thời gian chạy xe (**Travel Time**) giữa các điểm dừng trên `Schedule`, không có bước hỏi nhanh gửi SMS báo khách khi kéo đổi giờ hẹn, và thợ phụ (subbie) chưa xuất được link/QR/PDF **Hồ sơ tuân thủ giấy phép (Compliance Profile)** để gửi nhanh cho nhà thầu chính (builder).
   - **Đòn bẩy 3 — Nhìn thấy lãi thật & hạ rào cản chuyển đổi:** Màn `Insights` và `Monday Digest` vẫn đang gắn nhãn `Sample data`; điều phối viên (`manager`) bị chặn hoàn toàn khỏi số dư nợ nên không thể phụ giúp chủ nhắc thu hồi công nợ; và chưa có công cụ nhập CSV danh bạ khách, bảng giá mẫu, công việc đang mở từ **ServiceM8 / Tradify**.

**Lợi thế kiến trúc hiện có trong kho mã:** Kiểm tra schema cho thấy Core và Business DB **đã tạo sẵn** hầu hết các bảng nền tảng cần thiết: `parts_library_items` ([parts.ts](../../tradie-kite-api/src/db/schema/parts.ts)), `job_types` với cột `repeat_every_days` ([job-types.ts](../../tradie-kite-api/src/db/schema/job-types.ts)), `trade_documents` với mốc hết hạn & xác minh ([documents.ts](../../tradie-kite-api/src/db/schema/documents.ts)), `customer_link_tokens` ([customer-links.ts](../../tradie-kite-api/src/db/schema/customer-links.ts)), `call_logs` ([calls.ts](../../tradie-kite-api/src/db/schema/calls.ts)) và `org_daily_facts` ([insights.ts](../../tradie-kite-business/db/src/schema/insights.ts)). Nhờ vậy, toàn bộ đề xuất có thể triển khai mà **không cần tạo thêm bất kỳ bảng DB logic mới hay tích hợp nhà cung cấp bên thứ ba mới nào**.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed) · Inbox riêng cho từng tổ chức và bốn đợt triển khai

#### Điều kiện chung ngay từ đợt 1

[ADR-0156](2026-12-30-business-panel-operations.md) đã cho vào Dashboard khi chưa có website. Tuy nhiên, [sáu tuyến Enquiries](../../tradie-kite-business/panel/server/routes/enquiries.ts) còn kiểm tra `requirePlan(..., 'website')`, [biểu mẫu cũ](../../tradie-kite-business/panel/server/routes/public.ts) tra tổ chức theo tên miền, [bảng enquiries](../../tradie-kite-business/db/src/schema/enquiries.ts) bắt buộc `site_id` và xóa theo website. [Overview](../../tradie-kite-business/panel/server/routes/facade.ts) còn đọc chung số liệu công việc, website và lượt truy cập. Chỉ ẩn menu sẽ để nguyên các phụ thuộc này.

| Ranh giới | Quyết định đề xuất |
| --- | --- |
| Đăng nhập, quyền và điều hướng | Vào `/dashboard`, giữ đích hợp lệ theo hồ sơ. Dùng phiên Core, tổ chức đang hoạt động, vai trò và quyền nghiệp vụ hiện có. Bỏ điều kiện `website` trên cả sáu tuyến Inbox, kiểm tra Owner/Manager ở từng lệnh. Tradie không được vào quản trị. Không cấp thêm quyền từ việc mua website. Không thay giá hoặc hạn mức Free/Solo. |
| Giao diện và API | Bỏ nhóm Website, thẻ thống kê site, yêu cầu xuất bản và nút mua add-on khỏi luồng Panel độc lập. Không gọi Sites, Templates, Editor, Domain, Traffic để nhập, tìm hay xử lý việc. Tách dữ liệu website khỏi truy vấn bắt buộc của `/v1/me` và `/v1/overview`. Với client cũ giữ kiểu trả về tương thích, phân biệt phần bị tắt với con số thực. Đường dẫn cũ kiểm tra quyền riêng, luôn có lối về Dashboard. |
| Tiếp nhận | Owner/Manager tạo yêu cầu bằng `POST /v1/enquiries` từ cuộc gọi hoặc tại quầy. Owner bật, xoay hoặc thu hồi liên kết `/request/{key}` của TradieKite. Khách gửi qua `POST /public/panel/enquiries/{key}` trên host nền tảng. Đây là biểu mẫu nghiệp vụ có thể chia sẻ, không cần website, tên miền riêng hay tài khoản khách. |
| An toàn | Core lưu mã công khai ngẫu nhiên và phiên bản biểu mẫu trong `organisations`. Khi nhận yêu cầu, xác minh chữ ký và phiên bản liên kết, ánh xạ mã về đúng tổ chức đang hoạt động. Xoay mã hoặc thu hồi sẽ vô hiệu hóa mọi liên kết cũ. Không tin `orgId`, `siteId`, vai trò hoặc Host do khách cung cấp. Tuyến công khai chỉ tạo mới, không dùng phiên quản trị, không trả ID hồ sơ, không cho liệt kê. Giới hạn tốc độ theo khóa và nguồn, chống gửi lặp, không ghi khóa hay nội dung riêng vào log. Khóa hết hiệu lực trả phản hồi chung. |
| Dữ liệu | Giữ `org_id` bắt buộc, kiểm soát truy cập từng hàng và khóa ghép trên từng quan hệ. Cho `site_id` nhận NULL, khi xóa site chỉ đặt `site_id` về NULL, giữ nguyên `org_id`, yêu cầu và ảnh. Giữ nguồn lịch sử trong `intake_channel` riêng với phân loại marketing. Không tạo site giả. Core phân biệt nguồn Panel với `WEBSITE`, giữ khóa duy nhất `(org_id, enquiry_id)` và đối soát sau lỗi giữa hai DB. |
| Vận hành | Dùng chung Core, Business DB, hợp đồng và tiến trình hiện có. Tách đăng ký tuyến Panel và cấu hình nghiệp vụ khỏi [cấu hình storefront](../../tradie-kite-business/panel/server/config/schema.ts). Bản chạy độc lập không cần hậu tố tên miền, bí mật storefront, kho xuất bản, Astro, Puck, DNS hay hàng đợi `build-site`. Cho phép chạy riêng nhóm xử lý nghiệp vụ trong worker hiện có. Ảnh dùng kho riêng tư với quyền tách biệt. Thiếu kho ảnh thì cho gửi văn bản và thông báo rõ. |
| Tương thích | Giữ dữ liệu và hợp đồng website cũ cho hệ thống đang dùng, kiểm tra quyền website ở đúng ranh giới cũ. Không mở rộng `/public/enquiries` của storefront. Không sửa mẫu, xuất bản, tên miền hay dựng trang. Không cần chạy dịch vụ Website Add-on để build, thử hoặc phát hành Panel. Các trang khách nhận báo giá, thanh toán, theo dõi và tài liệu của nền tảng vẫn hoạt động. |

**Trình tự chuyển đổi.** Mở rộng schema và hợp đồng đọc trước, gán nguồn cho bản ghi lịch sử, so sánh số lượng và tham chiếu theo từng tổ chức. Cập nhật client để chấp nhận `siteId: null` rồi mới bật ghi theo tổ chức. Cô lập các phụ thuộc biên dịch qua điểm vào của Panel. Khi phát hiện sai lệch, tắt nhận mới, giữ bản đọc tương thích, đối chiếu các bản ghi dở dang. Không khôi phục `NOT NULL` khi còn yêu cầu độc lập và không xóa dữ liệu mới để lùi bản.

**Phạm vi TRAD-214.** Đợt 1 xử lý F01, F03, F04, F09, F10 và phần tiếp nhận F05. Đợt 2 xử lý F05–F07. Đợt 3 xử lý F08. Sửa A01 cho thao tác Panel, A02 cho lịch, A04 cho dữ liệu đi vào Core từ Panel. F02 về DNS, A03 về Sites cùng phần A01/A04 chỉ thuộc website được ghi nhận riêng, chưa khắc phục. Không hiển thị đường dẫn hay hướng dẫn DNS mẫu trong Panel độc lập. Chỉ quay lại nhóm website sau khi cả hai sản phẩm hoàn thành.

**Ranh giới với ba đề xuất khác.** [ADR-0174](2027-01-01-business-panel-money-and-accounting.md) quản lý sổ sách và xuất dữ liệu. [ADR-0175](2027-01-01-business-panel-team-and-membership.md) quản lý thành viên. [ADR-0176](2027-01-01-business-panel-security-settings-and-calendar.md) quản lý xác thực, cài đặt và đồng bộ lịch. Mỗi ADR chờ duyệt riêng. Các quyền tài chính hiện hành giữ nguyên cho tới khi duyệt và bật thay đổi tương ứng.

#### Nguyên tắc kiến trúc & Ranh giới `ADR-0015`

- **Tuân thủ trần kỹ thuật [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md):**
  - `B1` & `B2`: Giữ nguyên các workspace, package và danh mục nhà cung cấp đã duyệt (Stripe Connect, Twilio, Cloudflare R2, Mapbox/Google Maps, OpenAI/Telnyx trong phạm vi thí điểm đã duyệt). **Không** tích hợp OAuth Google Business Profile API ở giai đoạn này.
  - `B3`: **Không tạo bảng DB logic mới** ở cả Core DB lẫn Business DB; dùng nhóm tuyến Core sẵn có, mở rộng cột tương thích ngược và thay ràng buộc site như đã nêu. Bổ sung giá trị nguồn cho yêu cầu và việc từ Panel, không sửa migration đã chạy.
  - `B7`: Mọi khoản thu tiền cọc (Deposit) đều đi trực tiếp qua Stripe Connect của thợ với **0% phí nền tảng**, TradieKite không giữ hộ tiền khách.
  - **Ngoại lệ phạm vi xin duyệt theo `ADR-0015 §5` (`B4`, `B5`, `B8`):** Cho phép mở rộng các cột schema nêu dưới đây và kích hoạt dữ liệu thật cho `Price Book`, `Repeat Work / Insights` (2 góc nhìn lợi nhuận thực dụng), `Monday Digest` và trình nhập CSV trên Business Panel song song nhưng độc lập với đường găng phát hành P0 của ứng dụng di động Free/Solo.
- **Bảo mật & Toàn vẹn giao dịch:** Mọi thao tác ghi qua `/v1/*` tiếp tục xác minh phiên cookie, kiểm tra nguồn, bắt buộc `X-Expected-Profile-Id` và `Idempotency-Key` (hoặc `If-Match` cho cập nhật có phiên bản), ủy quyền theo vai trò tại Core (`/internal/orgs/:orgId/*`) và đồng bộ đầy đủ vào [panel-api.ts](../../packages/contracts/src/panel-api.ts), [panel-openapi.ts](../../packages/contracts/src/panel-openapi.ts) và [core-internal.ts](../../packages/contracts/src/core-internal.ts) (A01, A02, A04 thuộc phạm vi Panel).

---

#### Chi tiết kỹ thuật theo 4 đợt triển khai

##### Đợt 1 · Inbox, Quotes, Price Book và Deposit

1. **Hộp thư và tiếp nhận độc lập**
   - Bổ sung `suburb`, `address` và `quote_id` tùy chọn trên `enquiries`. Tận dụng [enquiry_photos](../../tradie-kite-business/db/src/schema/site-records.ts) theo `(org_id, enquiry_id)`. Không dùng tài sản của site hoặc lưu thêm mảng ID song song. Tối đa 4 ảnh JPEG/PNG/WebP, mỗi ảnh tối đa 5 MB. Kiểm tra định dạng, kích thước và quyền ở máy chủ, dọn tệp tạm, URL xem riêng tư ngắn hạn. Hiện ảnh trong chi tiết. Dùng hợp đồng Panel không trả khóa R2 thô.
   - Trước khi khách nhập hoặc tải tệp, hiển thị thông báo thu thập APP 5, mục đích sử dụng, bên nhận và liên kết `/legal/privacy`, `/legal/terms` theo [ADR-0172](2027-01-01-web-legal-links-and-book-privacy-notice.md) và [hướng dẫn OAIC](https://www.oaic.gov.au/privacy/australian-privacy-principles/australian-privacy-principles-guidelines/chapter-5-app-5-notification-of-the-collection-of-personal-information). Mở liên kết không mất bản nhập. Chuẩn hóa số điện thoại, dùng giới hạn 20 ký tự nhất quán từ biểu mẫu đến Core.
   - **Khóa lỗi `F01`, `F03`, `F04`:**
     - Khi nhận yêu cầu hoặc tạo báo giá từ `Enquiries`, Core đối chiếu SĐT trong `org_id`: nếu trùng SĐT với hồ sơ có tên khác, trả danh sách ứng viên để người điều phối chọn rõ `customerId` hoặc xác nhận tạo khách mới trước khi lưu (`F01`).
     - `GET /v1/overview` hiển thị trực tiếp số yêu cầu đang ở trạng thái `new` và đếm tổng yêu cầu nhận trong tháng từ bảng `enquiries` theo múi giờ doanh nghiệp thay vì phụ thuộc sự kiện tracking `quote_request` (`F03`).
     - Nối sẵn hai thao tác đã có API (`POST /v1/enquiries/{id}/reply`, `POST /v1/enquiries/{id}/close`) lên giao diện hộp thư; nâng cấp thao tác tạo báo giá từ hộp thư để tạo/mở nháp `quotes` thật tại Core và lưu `quote_id` hai chiều (`F04`).
   - **Hứng cuộc gọi nhỡ lên Inbox Panel:**
     - Mở route đọc nội bộ `/internal/orgs/:orgId/missed-calls` và `/v1/inbox/calls` để hiển thị các lời nhắn cuộc gọi nhỡ đã xác minh từ luồng [ADR-0152](2026-12-30-openai-in-job-voice.md) ngay trong Inbox của Panel (kèm nút tạo báo giá hoặc tạo việc chờ hẹn).
     - Bổ sung tùy chọn **Missed-call SMS text-back** (mặc định tắt): khi cuộc gọi nhỡ trên đường dây đã cấu hình không kết nối thoại AI hoặc khách gác máy sớm, gửi tối đa 1 SMS/24h/số gọi kèm liên kết biểu mẫu gửi nhanh mô tả + ảnh sự cố vào `Enquiries` của đúng doanh nghiệp.
     - Liên kết trả lời trỏ tới biểu mẫu TradieKite của tổ chức. Không gửi khi liên kết đã bị thu hồi.

   - **Quy tắc chung cho SMS.** Đề xuất thu hẹp cửa sổ gửi tự động của [ADR-0036](2026-12-02-internal-api-v2.md) còn từ 08:00 đến trước 19:00 giờ tổ chức. Phân biệt phản hồi giao dịch với tiếp thị, không coi một cuộc gọi nhỡ là đồng ý tiếp thị. Lưu nguồn, mục đích, thời điểm và phiên bản nội dung đồng ý trong Core, tách khỏi log vận hành. Kiểm tra lại lúc gửi và khóa theo tổ chức, số chuẩn hóa và mục đích. Tối đa 1 tin trả lời cuộc gọi nhỡ trong 24 giờ mỗi số, 2 lần nhắc mỗi báo giá và 1 lời mời đánh giá mỗi khách trong 90 ngày. Trước thao tác gửi hàng loạt, hiển thị nội dung, số đoạn, người nhận, cho phép bỏ chọn và xác nhận.

   - Nhận STOP hoặc yêu cầu hủy qua liên kết miễn phí, ghi bền vững và loại ngay cả tin đang chờ. Với đầu gửi chữ một chiều (Alphanumeric Sender ID) luôn kèm liên kết hủy một chạm, không yêu cầu đăng nhập. Đối chiếu [hướng dẫn ACMA](https://www.acma.gov.au/avoid-sending-spam) về nhận diện người gửi, xử lý trong 5 ngày làm việc và duy trì cơ chế hủy ít nhất 30 ngày sau mỗi tin. Thử cả mất Redis, thu hồi đồng ý và trùng webhook. Dùng cột có mục đích trên bản ghi nguồn, lịch sử kiểm toán và outbox hiện có. Nếu chưa bảo đảm chặn theo số qua nhiều hồ sơ, giữ tắt tự động hóa và xin duyệt riêng trước khi bổ sung bảng.

2. **Bảng giá mẫu dùng chung (Price Book / Kits):**
   - **Schema (`tradie-kite-api`):** Mở rộng bảng [parts.ts](../../tradie-kite-api/src/db/schema/parts.ts) (`parts_library_items`) thêm cột `item_kind` (`'LABOUR' | 'MATERIAL' | 'KIT'`, mặc định `'MATERIAL'`), `gst_included` (`boolean`, mặc định `true`) và `kit_lines` (`jsonb`, tùy chọn cho bộ hạng mục gộp nhiều dòng nhân công + vật tư).
   - **API & UI:** Thêm nhóm route `/v1/price-book` (`GET`, `POST`, `PUT /:id`, `DELETE /:id` — làm mềm qua `isActive = false`) cho `owner` và `manager`. Trong trình soạn `Quotes` và `Invoices` trên Panel, bổ sung ô tìm kiếm & chèn 1 chạm từ Price Book (vẫn cho sửa đơn giá/số lượng riêng trên từng chứng từ).

3. **Theo đuổi Báo giá, Gói tùy chọn, Thu cọc (Deposit) & Thẻ `"Fast replies win"`:**
   - **Schema (`tradie-kite-api`):** Mở rộng [quotes.ts](../../tradie-kite-api/src/db/schema/quotes.ts):
     - Trên `quotes`: thêm `enquiry_id` (`uuid`, nullable), `sent_at` (`timestamptz`, ghi mốc chia sẻ thực tế lần đầu), `deposit_cents` (`integer`, mặc định `0`, `check (deposit_cents between 0 and total_cents)`), `deposit_percent_bps` (`integer`, nullable), `auto_nudge_enabled` (`boolean`, mặc định `false`), `nudge_count` (`integer`, mặc định `0`), `last_nudged_at` (`timestamptz`, nullable).
     - Trên `quote_items`: thêm `is_optional` (`boolean`, mặc định `false`), `is_selected` (`boolean`, mặc định `true`) và `option_group` (`text`, nullable — hỗ trợ nhóm lựa chọn *Good / Better / Best* hoặc *Add-on*).
   - **Luồng khách chọn gói & đóng tiền cọc khi duyệt (`Accept Quote`):**
     - Trên trang báo giá khách hàng, nếu báo giá có dòng `is_optional` hoặc `option_group`, khách chọn phương án trước khi bấm xác nhận; Core tính lại `totalCents`, `gstCents` và `depositCents` bằng số nguyên cent rồi khóa nội dung được duyệt.
     - Nếu `depositCents > 0` và thợ đã kết nối Stripe Connect, bước *Accept Quote* khởi tạo phiên thanh toán cọc trực tiếp (Direct Charge, 0% phí nền tảng) gắn với hóa đơn của công việc đó; khi thanh toán thành công, Core ghi nhận bút toán vào `paidCents` của hóa đơn để phần còn nợ tự động giảm tương ứng. Nếu thợ chưa bật thu thẻ trực tuyến, chỉ cho lập báo giá không yêu cầu thu cọc online.
   - **Khóa lỗi `F09`, `F10` & Nhắc tự động + `"Fast replies win"`:**
     - Thống nhất quy tắc báo giá hết hạn theo ngày địa phương tại múi giờ tổ chức cho cả danh sách và `GET /v1/quotes/summary` (`F09`).
     - Nâng cấp `POST /v1/quotes/nudge` nhận danh sách `quoteIds[]` được người dùng tích chọn (thay vì gửi mù cả lô), hiển thị mã báo giá + tiêu đề công việc + số tiền trên từng dòng xác nhận và trong nội dung SMS (`F10`). Hỗ trợ công tắc tự động nhắc tối đa 2 lần (ví dụ sau 3 ngày và 7 ngày im lặng trong giờ hành chính địa phương).
     - Tính chỉ số **"Fast replies win"** trên `GET /v1/quotes/summary` (tỷ lệ thắng theo 3 nhóm tốc độ phản hồi đầu tiên: `< 1 giờ`, `trong ngày`, `qua ngày hôm sau`) khi tổ chức có đủ mẫu dữ liệu thật (ẩn/ghi rõ chưa đủ mẫu khi `< 5` báo giá từ yêu cầu để không hiển thị con số gây hiểu lầm).

---

##### Đợt 2 · Điều phối mượt trên Desktop & Hồ sơ giấy phép đi nhận thầu (`Schedule` & `Compliance`)

1. **Ngăn `Waiting to schedule` & Kiểm tra xung đột khung giờ (`F05`, `F06`, `F07`):**
   - Nhận việc từ `Enquiries` khi chưa có giờ chốt với khách hoặc việc tự sinh khi khách duyệt báo giá sẽ giữ `scheduled_at = NULL` (trạng thái chờ xếp lịch), tuyệt đối không tự gán giờ bấm nút hay mặc định `09:00`.
   - `GET /v1/schedule` (bắt buộc `from` và `to` trong OpenAPI theo `A02`) trả thêm mảng `unscheduledJobs` độc lập với tuần đang xem. Trên `ScheduleBoard`, mở ngăn **Waiting to schedule** cho phép kéo vào làn nhân sự hoặc mở biểu mẫu đặt hẹn trực tiếp trên đúng `jobId` gốc (`PATCH /v1/jobs/{id}/schedule` cho `owner` và `manager`, kiểm tra `version` chống ghi đè đồng thời theo [ADR-0159](2026-12-30-job-reschedule-and-notes-conflicts.md)). Đồng thời chặn hành vi cũ của `PUT /v1/jobs/{id}/assignment` tự điền mặc định `09:00` khi `scheduled_at IS NULL` — mọi việc chưa có giờ bắt buộc xác nhận ngày giờ rõ ràng qua biểu mẫu đặt hẹn trước khi lên lịch cố định.
   - Khi gán người hoặc đổi giờ, Core kiểm tra chồng lấn `[scheduledAt, scheduledAt + estimatedDurationMin)` với các việc đã hẹn khác của cùng `assignedProfileId` (`F07`) bên cạnh kiểm tra giấy phép hết hạn sẵn có; trả mã cảnh báo xung đột rõ ràng để người điều phối đổi giờ hoặc xác nhận ghi đè có chủ đích.

2. **Ước lượng thời gian di chuyển (Travel Time) & Hỏi gửi SMS khi dời lịch:**
   - Giữa hai công việc liên tiếp trong ngày của cùng một thợ có đủ địa chỉ/tọa độ (`lat`/`lng` hoặc `suburb`/`postcode` trên [jobs.ts](../../tradie-kite-api/src/db/schema/jobs.ts)), hiển thị chip thời gian chạy xe ước lượng (ví dụ `~22 min drive`) và cảnh báo nếu khoảng trống giữa hai ca nhỏ hơn thời gian di chuyển ước tính (dùng dịch vụ bản đồ đã duyệt có cache theo cặp tọa độ làm tròn, fallback khoảng cách địa lý để không làm chậm tải lịch).
   - Khi dời lịch hoặc đổi thợ trên công việc đã có lịch hẹn trước đó, giao diện bật hộp thoại xác nhận: lưu thay đổi lịch riêng, hoặc **lưu kèm gửi SMS báo giờ hẹn mới cho khách** (`notifyCustomer: boolean`, hiển thị bản xem trước SMS trước khi gửi).

3. **Shareable Compliance Profile (Link / QR / PDF đi nhận thầu):**
   - **Schema (`tradie-kite-api`):** Mở rộng [customer-links.ts](../../tradie-kite-api/src/db/schema/customer-links.ts) (`customer_link_tokens`) thêm cột tùy chọn `profile_id` (`uuid`, FK tới `(org_id, id)` của `profiles`), bổ sung giá trị `'compliance'` vào kiểm tra `purpose` và cập nhật ràng buộc `num_nonnulls(target_id, quote_id, invoice_id, profile_id) = 1`.
   - **API & UI:** Chủ doanh nghiệp hoặc thành viên được cấp quyền có thể tạo liên kết chia sẻ Hồ sơ tuân thủ có thời hạn (mặc định 30 ngày, có nút **Revoke link** tức thì), tải mã QR hoặc xuất bản PDF gọn 1 trang A4. Trang công khai chỉ đọc tên doanh nghiệp, ABN, người giữ chứng chỉ, loại giấy phép/bảo hiểm (`trade_documents`), cơ quan cấp, mã số (che bớt nếu là giấy tờ cá nhân nhạy cảm), ngày hết hạn và dấu `"Verified & unexpired"` — tự động ẩn mọi giấy tờ đã hết hạn tại thời điểm truy cập.

---

##### Đợt 3 · Phân quyền Nhắc nợ cho Manager, Chăm sóc khách cũ & Nhập CSV chuyển nhà

1. **Tách quyền xem & nhắc công nợ (Accounts Receivable) cho `manager` + Khóa lỗi `F08`:**
   - Đồng bộ toàn bộ phép tính hóa đơn quá hạn ở Core (`GET /v1/overview`, `/v1/customers`, `/v1/payments/summary`, `/v1/payments/invoices`) sang so sánh theo **ngày địa phương tại múi giờ tổ chức** giống ứng dụng di động ([ADR-0162](2026-12-30-cash-receipt-and-invoice-due-dates.md)), chấm dứt tình trạng báo quá hạn sớm trước cuối ngày đến hạn (`F08`).
   - Thay vì chặn toàn bộ màn `Payments` với `manager` như [ADR-0042](2026-12-05-panel-api-gaps-v2.md) / [ADR-0156](2026-12-30-business-panel-operations.md), bổ sung chế độ **Receivables view** được kiểm soát từ máy chủ: `manager` chỉ nhận danh sách hóa đơn đang còn số dư cần thu (`owedCents > 0`), ngày đến hạn, lịch sử lần nhắc gần nhất và quyền gọi `POST /v1/payments/invoices/{id}/remind` hoặc sao chép link thanh toán. Các trường tổng doanh thu đã thu, Payouts, báo cáo thuế/BAS và biên lợi nhuận vẫn trả `403` / `null` đối với `manager`.

2. **Tự động xin Google Review (bản tinh gọn) & Khai thác lại Khách cũ (`Repeat Work`):**
   - Mở cấu hình tổ chức cho phép chủ doanh nghiệp lưu `googleReviewUrl` (chỉ chấp nhận URL HTTPS hợp lệ thuộc tên miền Google review/maps) và công tắc **Auto-ask for review** (gửi SMS 48 giờ sau khi hóa đơn chuyển sang `PAID`, kèm liên kết đánh giá nội bộ hoặc chuyển tiếp rõ ràng tới Google Review của doanh nghiệp).
   - Kích hoạt dữ liệu thật cho tab **Repeat Work** bằng cách kết hợp `job_types.repeat_every_days` ([job-types.ts](../../tradie-kite-api/src/db/schema/job-types.ts) — cho phép chủ/quản lý gắn chu kỳ bảo trì như *Backflow 365 ngày*, *Gas safety 365 ngày*, *Grease trap 42 ngày* cho công việc hoàn thành) và truy vấn khách có tổng chi tiêu cao nhưng `last_job_at <= now() - interval '12 months'` trên [customers.ts](../../tradie-kite-api/src/db/schema/customers.ts). Cung cấp thao tác tạo nháp việc/nhắc bảo trì theo lô có bước xem trước và loại trừ khách đã hủy nhận tin.

3. **Trình nhập CSV "Chuyển nhà không đau" từ ServiceM8 / Tradify:**
   - Thêm luồng `POST /v1/imports/preview` (chỉ đọc, phân tích cột CSV với bộ nhận diện tiêu đề mẫu của **ServiceM8**, **Tradify** và mẫu chuẩn TradieKite, kiểm tra lỗi từng dòng) và `POST /v1/imports/commit` (yêu cầu `Idempotency-Key`, ghi theo transaction vào `customers`, `parts_library_items` hoặc `jobs` đang mở). Không lưu tệp CSV lâu dài sau khi hoàn tất phiên nhập.

---

##### Đợt 4 · Nhìn thấy lãi thật & Bản tin sáng Thứ Hai (`Insights` & `Monday Digest`)

1. **Hai góc nhìn lợi nhuận thực dụng trên `Insights`:**
   - Hoàn thiện worker cập nhật bảng `org_daily_facts` ([insights.ts](../../tradie-kite-business/db/src/schema/insights.ts)) từ sự kiện hóa đơn, chi phí vật tư và thời lượng công việc thực tế (`jobs.quoted_minutes`, `started_at`, `completed_at`, `suburb`).
   - Mở `GET /v1/insights/profitability` và `GET /v1/insights/suburbs` (chỉ dành cho `owner`): hiển thị **Biên lợi nhuận theo loại việc** và **Doanh thu & thời gian di chuyển trung bình theo Suburb**. Mọi công việc chưa ghi nhận chi phí vật tư hoặc chưa bấm giờ thực tế trên app đều được tách riêng / gắn nhãn `"Incomplete cost/time data"` để chủ doanh nghiệp không ra quyết định sai trên con số thiếu.

2. **Monday Morning Digest (`GET /v1/digest/latest` + Worker gửi sáng Thứ Hai):**
   - Mỗi sáng Thứ Hai (`07:00` theo múi giờ tổ chức, chỉ gửi cho `owner` có bật nhận bản tin và có liên kết hủy đăng ký 1 chạm), tổng hợp: tiền thực thu tuần trước, ước tính khoản giữ lại cho BAS (*"Guide only, not tax advice"*), tổng nợ quá hạn và tối đa **3 hành động ưu tiên cao nhất** kèm deep-link nhảy thẳng vào màn hình xử lý tương ứng trên Panel.

---

Không suy ra suburb từ `org_daily_facts` vốn nhóm theo ngày và loại việc. Truy vấn tổng hợp theo suburb tại Core qua API nội bộ theo tổ chức. Hiển thị tối đa 3 hành động có thật, không thêm việc giả khi thiếu. Chống gửi trùng theo tổ chức, người nhận và tuần địa phương.

#### Đánh giá ưu / nhược điểm của Option A

- **Advantages:**
  - Biến Business Panel từ công cụ nhập liệu phụ thành trung tâm kiếm đơn, điều phối nhanh và kiểm soát dòng tiền/lãi thực cho đội thợ Úc.
  - Xử lý chín phát hiện nghiệp vụ thuộc Panel. Giữ các phát hiện website trong danh sách hoãn riêng.
  - **Không phình to kiến trúc:** 0 bảng DB logic mới, 0 nhà cung cấp bên thứ ba mới, tận dụng tối đa các bảng `parts_library_items`, `job_types`, `trade_documents`, `customer_link_tokens` và `org_daily_facts` đã dựng sẵn nhưng chưa khai thác.
  - Có thể nghiệm thu hoặc tạm dừng sau từng đợt. Chỉ bật tiếp nhận việc khi dữ liệu chờ hẹn có thể tra cứu. Đưa danh sách chờ tối thiểu của đợt 2 lên cùng đợt 1 nếu cần để tránh làm mất dấu việc mới.
- **Disadvantages / Trade-offs:**
  - Chưa đồng bộ ngược danh sách đánh giá từ Google Business Profile về Panel (do giữ trần tích hợp ngoài `ADR-0015 B2`); Panel chỉ điều hướng khách sang để lại Google Review sau thanh toán và hiển thị đánh giá thu qua TradieKite.
  - Độ chính xác của *Biên lợi nhuận theo loại việc* ở Đợt 4 phụ thuộc vào mức độ đầy đủ khi thợ ghi chi phí (`expenses`/`parts`) và bấm giờ làm thực tế trên ứng dụng di động.
  - Các tác vụ chạy nền (tự nhắc báo giá Đợt 1, tự xin Google Review sau 48h Đợt 3, tổng hợp `org_daily_facts` và gửi `Monday Digest` Đợt 4) đòi hỏi tiến trình `tradie-kite-business/worker` chạy cùng Redis bền vững; cấu hình Cloud Run dev tạm không có worker của [ADR-0160](2026-12-30-deploy-business-panel-gcp.md) chỉ chạy được các luồng đồng bộ HTTP trực tiếp và cần bật worker riêng ở staging/production.

### Phương án tách bằng một site ẩn

Tạo một site mặc định tiết kiệm công chuyển dữ liệu nhưng vẫn cần quyền website, vòng đời site và phụ thuộc xóa dây chuyền. Chọn tách từ nguồn tiếp nhận dù phải triển khai hợp đồng đọc tương thích và kiểm tra migration.

### Option B (Alternative considered) · Chỉ vá các lỗi Panel `TRAD-214`, giữ nguyên phạm vi tính năng của `ADR-0156`

- **Reason for not choosing it:** Cần thiết cho độ ổn định cơ bản nhưng chưa tạo ra lý do đủ mạnh để chủ thợ Úc mở Panel mỗi sáng hoặc chuyển từ ServiceM8 / Tradify sang (vẫn thiếu Price Book, thu cọc báo giá, xử lý hàng chờ lịch/thời gian di chuyển, nhắc nợ bởi điều phối viên và công cụ nhập CSV). Trong Option A, toàn bộ các bản vá `TRAD-214` vẫn được giữ làm điều kiện tiên quyết ở đầu mỗi đợt.

### Option C (Alternative considered) · Mở toàn bộ 18 module cùng lúc kèm OAuth Google Business Profile, đồng bộ lịch ngoài hai chiều và cổng thanh toán mới

- **Reason for not choosing it:** Phá vỡ trần nhà cung cấp `B2` và trần bảng dữ liệu `B3` của [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), kéo dài thời gian thẩm định bảo mật/OAuth của Google và làm phân tán nguồn lực khỏi các luồng mang lại doanh thu trực tiếp với chi phí kỹ thuật thấp hơn rất nhiều ở Option A.

---

## 3. Pre-Decision Human Accessibility & UX Audit

Đề xuất mở rộng trực tiếp giao diện và luồng tương tác trên `tradie-kite-business/panel` (sử dụng nền tảng `shadcn/ui` Radix + token TradieKite đã duyệt tại [ADR-0168](2026-12-31-business-panel-shadcn-ui.md) và bố cục [ADR-0169](2026-12-31-business-panel-production-ux.md)) cùng trang khách xem báo giá / hồ sơ tuân thủ.

### 3.1. Semantics & Screen Reader

- **Cấu trúc ngữ nghĩa:** Mỗi trang giữ duy nhất một `<main>` và một `<h1>`, các khu vực con như ngăn *Waiting to schedule*, thẻ *Fast replies win*, bảng *Price Book* và bảng xem trước *CSV Import* dùng `<section>` kèm `aria-labelledby` tới `<h2>`/`<h3>` tuần tự, không bỏ cấp.
- **Tương tác không phụ thuộc chuột:** Mọi thao tác kéo thả trên `ScheduleBoard` (đưa việc từ *Waiting to schedule* vào làn thợ hoặc dời ca) **bắt buộc** có nút/biểu mẫu thao tác tương đương bằng `<button>` và hộp thoại chọn thợ + ngày + giờ có nhãn `<label>` rõ ràng cho người dùng trình đọc màn hình.
- **Thông báo trạng thái động:** Kết quả kiểm tra trùng lịch, ước lượng thời gian lái xe, tính lại tổng tiền/tiền cọc khi khách tích chọn gói nâng cấp trên báo giá, và kết quả phân tích *Dry-run CSV* được thông báo qua vùng `aria-live="polite"`; các lỗi chặn lưu (trùng khách khác tên `F01`, hết hạn giấy phép, xung đột phiên bản `409`) dùng `role="alert"` và gắn `aria-describedby` trực tiếp vào trường cần xử lý. Ảnh hiện trường trong `Enquiries` có nút mở xem lớn bằng `<button>` kèm nhãn mô tả thứ tự ảnh và tên khách.

- **Biểu mẫu công khai.** Mỗi trường và nút xóa ảnh có nhãn riêng. Đọc số ảnh, tiến độ tải và lỗi theo tệp. Cho gửi bằng chữ khi không đính kèm ảnh. Đặt tiêu điểm tại lỗi đầu tiên, giữ nội dung khi thử lại và thông báo thành công mà không tiết lộ dữ liệu riêng.

### 3.2. Keyboard & Navigation

- **Thứ tự tiêu điểm (`Tab` / `Shift+Tab`):** Đi tuần tự qua bộ lọc → danh sách/bảng → ngăn chi tiết hoặc ngăn *Waiting to schedule* → các nút hành động chính; luôn hiển thị vòng tiêu điểm `:focus-visible` rõ nét (`--color-ring: var(--tm-cta)`).
- **Hộp thoại & Ngăn chọn nhanh (`shadcn/ui` Dialog / Popover / Command):** Các hộp thoại *Chọn khách khi trùng SĐT*, *Chèn từ Price Book*, *Hỏi gửi SMS khi dời lịch*, *Xác nhận danh sách nhắc báo giá / Repeat Work* và *Chia sẻ Compliance Profile* phải giữ focus bên trong khi mở (focus trap), đóng an toàn bằng phím `Escape` (cảnh báo nếu có dữ liệu đang nhập dở) và trả tiêu điểm về đúng nút đã kích hoạt.
- **Không dùng phím tắt đơn ký tự toàn cục** tránh xung đột với NVDA, VoiceOver và thao tác gõ tìm kiếm nhanh trong bảng giá / danh bạ.

### 3.3. Visual, Cognitive & Motor

- **Độ tương phản (WCAG AA):** Mọi văn bản, nhãn trạng thái (*Waiting to schedule*, *Deposit required*, *Travel time warning*, *Verified & unexpired*, *Cost data incomplete*) tuân thủ tương phản tối thiểu `4.5:1` cho chữ thường và `3:1` cho chữ lớn và thành phần giao diện trên cả mật độ chuẩn và mật độ gọn (`.tm-os`).
- **Kích thước vùng chạm / bấm:** Mọi nút hành động, ô tích chọn dòng báo giá/CSV, công tắc bật tự động nhắc và liên kết trên trang công khai (duyệt báo giá đóng cọc, xem/tải PDF Compliance Profile trên điện thoại ngoài công trình) đạt tối thiểu `44×44 px` (`48×48 px` cho nút hành động chính trên màn hình di động của khách hàng / builder theo [Web Design System v2](../web_design_system_v2_spec.md)).
- **Không chỉ dùng màu sắc & Ngôn ngữ rõ ràng (en-AU):** Cảnh báo trùng giờ, giấy phép hết hạn, hóa đơn quá hạn hay dòng CSV lỗi luôn kết hợp biểu tượng + nhãn chữ tiếng Anh Úc trực diện; số tiền luôn ghi rõ đơn vị AUD và trạng thái GST (`GST included` / `ex GST`).
- **Giảm chuyển động & Responsive:** Tôn trọng `@media (prefers-reduced-motion: reduce)` cho mọi hiệu ứng mở ngăn, chuyển tuần và tải skeleton; không tràn ngang trang ở viewport `320 px` / `390 px` và mức phóng chữ `200%` (các bảng rộng dùng vùng cuộn ngang có nhãn truy cập riêng).

---

## 4. Verification Plan

- [ ] **Độc lập từ đầu đến cuối.** Thử tổ chức chưa từng mua add-on, không có bản ghi site, gói hết hạn, bị hủy giữa phiên và trường hợp website cũ đang hoạt động. Chạy bản Panel không có cấu hình, build, worker, kho hay DNS website. Chặn truy vấn Sites/Traffic và cuộc gọi storefront. Xác nhận đăng nhập, đổi hồ sơ, Overview, nhận yêu cầu, tạo báo giá, lịch, hóa đơn, công nợ, báo cáo theo quyền và các liên kết khách đều hoạt động. Hủy add-on không xóa lịch sử, thu hồi quyền Panel phải chặn truy cập.
- [ ] **Inbox và migration.** Thử tạo tay, gửi liên kết mới, thay khóa, vô hiệu hóa, thử chéo tổ chức, gửi lặp, số 20/21/40 ký tự, 0/4/5 ảnh và tệp sai loại. Thử xóa site trên DB dùng một lần, đối chiếu yêu cầu cũ, ảnh và liên kết tới Core trước/sau migration và khi lùi phiên bản.
- [ ] **Hợp đồng và nghiệp vụ.** Đối chiếu OpenAPI, Zod và hành vi HTTP theo tập tuyến bật cho Panel. Kiểm tra A01, A02, A04 trong phạm vi trên, gồm `X-Expected-Profile-Id`, `Idempotency-Key`, `If-Match` và ngày lịch bắt buộc. Chạy lại F01, F03–F10, gồm việc NULL không tự thành 09:00, ghi cạnh tranh, lịch trùng, ngày quá hạn địa phương, quyền Manager, chọn từng báo giá, cọc và webhook lặp, thu hồi hồ sơ và lùi giao dịch CSV lỗi. Ghi riêng F02, A03 và phần hợp đồng website còn hoãn.
- [ ] **Tự động hóa.** Kiểm tra ngưỡng 24 giờ, 2 lần và 90 ngày, mốc sau 48 giờ, gửi 07:00 thứ Hai, đổi giờ mùa hè, tin hủy, liên kết một chiều, thiếu worker và phát lại. Dùng dịch vụ giả lập, không gửi ra ngoài. So khớp số liệu Insights với Core và kiểm tra dữ liệu chi phí thiếu.
- [ ] **Kiểm tra kỹ thuật từng đợt.** Core chạy `npm run type-check`, `npm test`, `npm run ci:db-tests` trên DB/Redis tạm. Panel chạy `npm run type-check`, `npm run lint`, `npm test`, `npm run test:server`, `npm run build` và kiểm thử bản Worker HTTP. Kiểm tra kiểu, migration và test worker nghiệp vụ, DB và contracts có thay đổi. Web chạy `npm run type-check`, `npm run lint` và `npm run build`. Lưu bằng chứng luồng độc lập, không yêu cầu dựng website.
- [ ] **Trợ năng.** Kiểm tra ở 320, 390, 720 và 1440 px, zoom 200%, bàn phím, NVDA, VoiceOver, vùng chạm và giảm chuyển động. Dùng axe và cây trợ năng, gọi `browser_snapshot` khi có Playwright MCP. Xác minh khách gửi biểu mẫu, mở liên kết pháp lý và sửa lỗi mà không mất nội dung.

---

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ dự án (xác nhận trong cuộc trò chuyện: "ok duyệt cả 4 ADR nhé, bắt đầu triển khai ADR-0173 trước giúp tôi để Business Panel hoạt động độc lập hoàn toàn với Website Add-on")
- **Date approved:** `2027-01-01`
- **Notes / Attached conditions:** Duyệt toàn bộ Option A của ADR-0173 và ưu tiên triển khai trước phần tách độc lập hoàn toàn Business Panel khỏi Website Add-on cùng các đợt tiếp theo. Giữ nguyên lệnh hoãn Website Add-on tới khi cả Business Panel và ứng dụng di động hoàn thành.
