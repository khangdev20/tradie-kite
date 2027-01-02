# ADR-0187 · P0 đợt A · Giữ đúng phiên bản, hồ sơ và kết quả khi đồng bộ job

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Buộc Core kiểm tra đúng hồ sơ, quyền và phiên bản thợ đã xem khi đổi trạng thái, kể cả lệnh chờ đồng bộ. Dừng ghi nếu thiếu căn cứ. App cũ có thể phải cập nhật để tiếp tục.
- [x] Một thao tác có một khóa xuyên suốt. Nếu mất phản hồi, tra kết quả gốc trước. Giữ nháp và chỉ chặn bước phụ thuộc khi cần đối chiếu.
- [x] Cho phép thợ xem thay đổi ngay trong Job và quay lại từ Offline & sync. Không tự áp dụng lệnh cũ lên dữ liệu mới.
- [x] Thay quy ước ngày theo điện thoại ở mục 11 của ADR-0149 cho lịch có múi giờ nơi hẹn đã xác nhận. Cho phép thêm một cột tùy chọn vào `jobs`. Giữ quy tắc tiền hiện hành.

## Serious impacts

- [x] Thợ có thể bị chặn lúc đang làm, đặc biệt trên máy cũ. Nâng cấp theo từng bước, giữ lệnh chưa xác nhận và cho làm việc độc lập. Không âm thầm bỏ lệnh.
- [x] Đổi hồ sơ hoặc thử lại có thể lộ dữ liệu, gửi SMS hoặc ghi thu hai lần. Kiểm quyền trước cả khi trả kết quả cũ. Tách kết quả ghi trên Core khỏi kết quả gửi hoặc thu.
- [x] Chọn sai múi giờ có thể làm thợ lỡ hẹn. Hiện giờ, ngày và vùng khi xác nhận. Không suy đoán địa điểm từ GPS, tự sửa lịch cũ hay đổi hạn trả.

## Metadata

- **Date created** · 02/01/2027 · TRAD-257 · [Đợt A của TRAD-256](../design/2027-01-02-job-lifecycle-audit/index.html#pA)
- **Scope of impact** · Free và Solo · `tradie-kite-app` iOS/Android, `tradie-kite-api`, `packages/contracts` và OpenAPI Core.
- **Related spec** · [Phiên và hồ sơ](../specs/2026-11-30-auth-flow.md) · [Dữ liệu](../specs/2026-11-29-database-schema-review.md) · [UI native](../specs/2026-12-02-ui-native-package.md) · [Bố cục mobile](../specs/2026-12-25-mobile-construction-style.md)
- **Giới hạn** · [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) và [ADR-0017](2026-12-01-launch-delivery-sequence.md). P0 ở đây là thứ tự của vòng đời job. Giữ các điều kiện [phát hành Free/Solo](../first-launch.md), kể cả TRAD-13.

## 1. Context & Problem to Solve

Theo [kế hoạch P0](../design/2027-01-02-job-lifecycle-audit/index.html#plan), đợt A bảo vệ việc ghi nhận trước khi mở thêm cách xử lý chuyến, tiền và giá. Bốn bước A1–A4 dưới đây cùng giải quyết sáu ca. Chỉ A4 cần thay quy ước ngày.

**Máy A dời ca từ 09:00 sang 13:00. Máy B vẫn mở lịch 09:00 và bấm Start work now.** Thợ cần thấy giờ mới trước khi quyết định. Nếu A đã làm xong, B phải thấy kết quả đó và vẫn tìm được ghi chú đang viết.

Tại `cee34a6`, mã sản phẩm không đổi so với `7293773` của [thử nghiệm V10](../design/2027-01-02-job-lifecycle-audit/index.html#V10). Cùng một lịch đã dời, lệnh có phiên bản cũ nhận 409, bỏ phiên bản nhận 200. Đây là thử nghiệm API cục bộ.

| Điểm ghi hoặc đọc | Hiện trạng đã đối chiếu |
| --- | --- |
| [Job Detail](../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L358) và [Notifications](../../tradie-kite-app/src/screens/notifications/NotificationsScreen.tsx#L428) | Khi online cả hai gửi mỗi trạng thái. Khi offline màn Job có gửi phiên bản nếu biết. [Hợp đồng](../../packages/contracts/src/core-api.ts#L129) cho phép thiếu phiên bản. [Core](../../tradie-kite-api/src/services/job.service.ts#L326) khi đó dùng bản vừa đọc lúc xử lý. |
| [Khởi hành](../../tradie-kite-api/src/routes/jobs/index.ts#L250) | Đã khóa giao dịch, nhưng đường ghi trực tiếp có thể thay phiên chia sẻ, đặt COMMUTING mà không tăng phiên bản job. |
| [Đồng bộ](../../tradie-kite-api/src/routes/sync/index.ts#L79) và [hàng đợi](../../tradie-kite-app/src/hooks/useOfflineQueue.ts#L245) | Core có so hồ sơ, giữ thứ tự một số bước và dùng Redis cho lệnh trạng thái. Khi thiếu phiên bản còn nhánh so giờ máy. App xử lý riêng lỗi ghi chú, còn [trạng thái chờ](../../tradie-kite-app/src/offline/jobs.ts#L17) có thể che bản vừa tải. |
| [Ngày làm việc](../../tradie-kite-app/src/hooks/useWorkDay.ts#L8) | App lấy ngày máy. [Job](../../tradie-kite-api/src/db/schema/jobs.ts#L26) có thời điểm hẹn, chưa có vùng IANA riêng. [Hạn hóa đơn](../../tradie-kite-api/src/services/invoice-dates.ts#L6) dùng vùng tổ chức. |

## 2. Proposed Options & Trade-offs

### A · Phương án đề xuất

**Hard rule** chặn ghi hoặc bước phụ thuộc khi chưa đủ điều kiện. **Soft rule** hướng dẫn thợ xử lý, cho phép rời màn hình và quy định lúc dừng nhắc. Mỗi dòng liên kết về đúng ca gốc.

| Ca | Hard rule | Soft rule và lúc dừng |
| --- | --- | --- |
| [10.08 · Máy khác đã xong](../design/2027-01-02-job-lifecycle-audit/index.html#c10.08) | H10.08 · Bảo toàn kết quả mới. Tách trạng thái Core khỏi lệnh chờ. Không tạo lại giờ hoàn thành hay mở luồng lập hóa đơn lần hai. | S10.08 · Cho xem ghi chú khi offline đúng hồ sơ. Tải lại khi có mạng. Gỡ nhắc khi đã thống nhất và hết lệnh liên quan. Chỉ hỏi nếu còn khác biệt. |
| [13.02 · Cùng sửa](../design/2027-01-02-job-lifecycle-audit/index.html#c13.02) | H13.02 · Từ chối phiên bản cũ. Chỉ cho áp dụng thao tác còn hợp lệ sau khi xem bản mới. Giữ kiểm tra nội dung gốc riêng của Notes. | S13.02 · Giữ nháp. Cho xem lại ở đúng hồ sơ hoặc để sau. Ngừng nhắc khi lệnh đã xác nhận hoặc thợ đã xử lý bản cũ. |
| [13.03 · Mất phản hồi](../design/2027-01-02-job-lifecycle-audit/index.html#c13.03) | H13.03 · Không tạo lần hai job, chuyến, SMS hay khoản thu. Chưa rõ kết quả thì khóa riêng thao tác có thể gây trùng. | S13.03 · Được rời màn hình. Kiểm tra khi có mạng, trở lại app hoặc bấm kiểm tra. Dừng khi có kết quả gốc hoặc chắc chắn lần trước chưa thực hiện. |
| [13.04 · Đổi hồ sơ](../design/2027-01-02-job-lifecycle-audit/index.html#c13.04) | H13.04 · Không đọc, hiển thị, gửi hoặc chuyển lệnh chéo tài khoản, tổ chức hay hồ sơ. Kiểm lại quyền lúc ghi. | S13.04 · Cho làm việc khác. Chỉ hiện lại nháp sau khi xác minh đúng quyền. Dừng khi đã xử lý trong hồ sơ gốc. Thu hồi vĩnh viễn thì ẩn và dừng thử. |
| [13.05 · Bằng chứng chưa lên](../design/2027-01-02-job-lifecycle-audit/index.html#c13.05) | H13.05 · Bản lưu trên máy chưa đủ để xác nhận đã lưu trên Core. Chặn đúng bước đòi bằng chứng đó. | S13.05 · Nêu mục chờ và cách thử lại, cho tiếp tục phần khác. Dừng khi Core xác nhận đúng đích hoặc người có quyền giải quyết lỗi. |
| [13.06 · Lệch ngày](../design/2027-01-02-job-lifecycle-audit/index.html#c13.06) | H13.06 · Đổi vùng điện thoại không làm đổi thời điểm, ngày hẹn đã chốt, hạn tiền hay trạng thái. | S13.06 · Hiện vùng cạnh giờ nếu khác. Đầu ngày địa phương chỉ tính mỗi sự kiện một lần. Không nhắc lại khi đổi giờ hoặc mở lại app. |

#### A1 · Kiểm quyền và phiên bản trước khi ghi

1. Khi mở việc, giữ tài khoản, tổ chức, hồ sơ, ID job và phiên bản của dữ liệu đang hiển thị. Gửi `X-Expected-Profile-Id` khi ghi trực tiếp. Với `/sync`, so `orgId` và `profileId` của lô với phiên và kiểm từng đối tượng. Core lấy danh tính và quyền từ phiên, không tin vai trò do máy gửi. Xác minh lại quyền trên dữ liệu khi ghi và trước khi trả kết quả đã lưu.
2. Giới hạn ở chủ hồ sơ cá nhân Free/Solo với job thuộc đúng tổ chức và tài khoản theo [ADR-0013](2026-11-30-auth-step-2-session-profiles.md). Chủ được đổi trạng thái và lịch theo điều kiện của từng bước. Quyền sửa job không tự cấp quyền phát hành, hủy hóa đơn hoặc ghi thu. Bảo toàn quyền hiện hành của các đường dùng chung, bao gồm điều kiện phân công, duyệt yêu cầu, gói tracking, chứng từ và thu tiền. Không cấp thêm quyền cho Team. Sai tổ chức trả 404, thiếu quyền trả 403, thay hồ sơ trả 409 `PROFILE_ENDED` theo [middleware](../../tradie-kite-api/src/middleware/auth.middleware.ts#L98). Khi đổi phiên, bỏ phản hồi muộn kể cả GET, hủy hiển thị dữ liệu cũ và dừng gửi. Chưa xác minh lại thì không tự gửi ở hồ sơ thay thế.
3. `PATCH /jobs/:id/status`, `POST /jobs/:id/start-commute` và `UPDATE_STATUS` dùng `expectedVersion` nguyên dương cho job đã có trên Core. Thực hiện kiểm tra và ghi theo [ADR-0044](complete/2026-12-05-phase-3-pricing-contracts-partner-foundation.md) trong một giao dịch. Không cho dùng lệnh trạng thái thường hay đồng bộ để vượt quyền gói hoặc kích hoạt chia sẻ vị trí. So tổ chức, quyền, ID, phiên bản và trạng thái hiện thời. Mỗi thay đổi tăng phiên bản đúng một lần. Cùng kết quả không tăng lại. Thiếu hoặc sai kiểu trả 422. Bản cũ trả 409 `JOB_VERSION_CONFLICT` trước khi xét chuyển trạng thái, bản đúng nhưng chuyển sai trả 400 `INVALID_JOB_TRANSITION`. Đồng bộ trả lỗi theo từng mục, không báo đã lưu. Không dùng nhánh so giờ máy thay cho phiên bản khi đã bật bắt buộc.
4. Rà cả lối nhận job từ cuộc gọi trong Notifications. Nếu không có phiên bản đã xem, mở chi tiết để thợ xác nhận. Không tự lấy phiên bản mới gắn vào ý định cũ. Giữ luồng quyết định riêng của yêu cầu khách, `/schedule` và `/reschedule`. Ghi chú vẫn dùng `baseNotes` theo [ADR-0159](2026-12-30-job-reschedule-and-notes-conflicts.md), không tăng phiên bản trạng thái.

#### A2 · Một kết quả cho mỗi thao tác

- Tạo và lưu khóa trước lần gửi đầu, dùng lại `Idempotency-Key` khi online và `idempotencyKey` trong hàng đợi cho cùng thao tác. Sau kiểm quyền, Core tra khóa theo tổ chức, tài khoản, hồ sơ và loại lệnh trước khi xét lại phiên bản. So cả ID, đích, phiên bản gốc và nội dung. Cùng khóa khác nội dung trả 409. Xác nhận mới sau đối chiếu dùng khóa mới.
- Với lệnh trạng thái và khởi hành, ghi kết quả tối thiểu cùng giao dịch trong [idempotency_keys](../../tradie-kite-api/src/db/schema/audit.ts#L30), giữ 30 ngày theo tiền lệ [tạo job](../../tradie-kite-api/src/services/job.service.ts#L136). Trả lại ID và phiên bản đã ghi cho lần lặp chính xác, đọc trạng thái mới trước khi hiển thị. Không trả link, token hoặc nội dung nhạy cảm từ bản lưu. Redis chỉ hỗ trợ tra nhanh. Không có kết quả chắc chắn hoặc khóa quá hạn thì đối chiếu thủ công, không tạo khóa mới tự động.
- Với trạng thái, thử lại đúng khóa trong hạn và đúng điều kiện ban đầu. Với chuyến, trả kết quả lần đầu gồm phiên bản job, tình trạng phiên và trạng thái SMS nếu biết. App nhận phiên bản mới trước lệnh kế tiếp. Với tác vụ ngoài Core, chỉ đối chiếu kết quả hiện có khi chưa rõ. Chặn lặp khởi hành trước khi thay phiên, cấp link hay gửi SMS. Xác nhận chuyến không chứng minh SMS đã tới. Không xếp hàng chia sẻ vị trí lúc offline. Giữ khả năng dừng gửi GPS trên máy ngay cả khi đổi trạng thái bị từ chối. Giữ chạm xác nhận theo [ADR-0186](2027-01-02-mobile-trip-tap-confirmation.md).
- Giữ cơ chế tạo job, hóa đơn, ghi thu và đối soát hiện có theo [ADR-0040](2026-12-04-phase-1-payment-integrity-and-tenant-isolation.md) và [ADR-0157](2026-12-30-mobile-invoice-balance-and-create-retries.md). Chỉ mở bước phụ thuộc khi kết quả trước đã rõ. A không thay sổ tiền, cơ chế chuyển tiền hoặc chính sách gửi SMS. Không cam kết giao dịch nguyên tử giữa Core và nhà cung cấp.

#### A3 · Khi mở lại app hoặc nối mạng

- Lưu tách bản Core và thay đổi trên máy theo [ADR-0123](2026-12-28-calendar-offline-xero-and-release.md). Chỉ xếp các thao tác vốn hỗ trợ offline. Với job tạo trên máy, chờ ID thật và phiên bản xác nhận từ chính lần tạo đó. Lệnh nối tiếp chỉ dùng kết quả của đúng lệnh trước trong chuỗi, dừng khi có thay đổi xen giữa. Không lấy giờ máy phân xử xung đột.
- Khi bị từ chối, dừng tự thử mục đó và các mục phụ thuộc, kể cả ở lô sau hay khi mở lại. Tải bản mới cho Job, Today, Jobs và lịch. Nếu đích đã đạt, đồng bộ phần trạng thái mà không phát lại tác dụng phụ. Kết quả chưa rõ của SMS, chữ ký hoặc thu tiền vẫn phải đối chiếu riêng. Không coi mọi `SKIPPED` là thành công.
- Trên Job, hiển thị điều đã đổi, kết quả Core và thao tác còn chờ. Cho xem lại, xác nhận lại nếu vẫn hợp lệ, hoặc để sau. Bỏ thay đổi cần xác nhận rõ những gì sẽ mất. Không xóa tệp, ghi chú hay khoản thu chưa giải quyết cùng lệnh cũ. Offline & sync dẫn về đúng việc, ẩn nội dung nhạy cảm.
- Ví dụ, hoàn tất còn chờ giữ lại yêu cầu lập hóa đơn đi sau nó. Chữ ký đang lưu giữ lại bước thu có phụ thuộc. Ảnh tùy chọn lỗi chỉ hiện mục thử lại. Giữ [bằng chứng hoàn tất tự nguyện theo ADR-0147](complete/2026-12-30-job-completion-proof-api.md). Không bắt mọi job phải có ảnh hay chữ ký. Mất quyền thì giữ cách cô lập và xóa dữ liệu khi đăng xuất theo chính sách hiện hành, không tự chuyển nháp cho người khác.

#### A4 · Ngày của lịch hẹn

Thay riêng quy ước vùng của [ADR-0149 mục 11](2026-12-30-mobile-field-ux.md) và phần ngày khi dời lịch của ADR-0159. Lưu `scheduledAt` là thời điểm tuyệt đối, thêm `jobs.appointment_timezone` nullable và `appointmentTimeZone` dạng IANA trên hợp đồng. Một migration bổ sung theo B5 của ADR-0015. Không thêm bảng, nhóm route, thư viện hay dịch vụ định vị.

- Khi tạo, chốt hoặc dời lịch trên app, hiện múi giờ gợi ý từ máy cạnh ngày giờ, cho đổi theo nơi hẹn rồi lưu cùng xác nhận. Dời lịch ưu tiên vùng đã chốt. Kiểm trên Core, từ chối vùng sai, giờ không tồn tại và yêu cầu phân biệt hai giờ trùng khi đổi giờ mùa hè.
- Việc cũ hoặc nguồn chưa có vùng vẫn giữ thời điểm gốc. Ghi rõ đang xem theo giờ máy và chưa xác nhận vùng. Chỉ lưu vùng khi người dùng chốt lịch, không tự điền hàng loạt. Chưa rõ ngày thực thì không tự nhắc quá hạn hay đổi trạng thái.
- Với từng job đã có vùng, Today, Jobs, Schedule, điểm dừng và số đếm dùng cùng ngày lịch tại nơi hẹn, từ đầu ngày đến trước đầu ngày sau. So ngày của thời điểm hẹn với ngày hiện tại trong cùng vùng. Khi tổng hợp nhiều vùng, chỉ tính một lần theo ID thật đã ghép với ID tạm. Giữ thứ tự theo thời điểm tuyệt đối. Chống nhắc lặp theo hồ sơ, job, loại sự kiện và mốc hẹn. Việc đổi múi giờ điện thoại không tạo mốc mới.
- Hạn hóa đơn theo tổ chức, giờ nhận tiền tách giờ ghi sổ theo [ADR-0162](2026-12-30-cash-receipt-and-invoice-due-dates.md). Giữ báo cáo Sydney hiện có. Không thay hồi tố chứng từ.

### B · Các phương án đã cân nhắc

Chỉ tải lại trước khi bấm vẫn cho phép máy khác ghi xen giữa đọc và ghi. Khóa cả job đến khi đồng bộ xong dễ làm nhưng một ảnh lỗi sẽ cản phần việc độc lập. Giữ hoàn toàn ngày thiết bị tránh migration nhưng không giải quyết được 13.06. Phương án A cần lưu kết quả lệnh, quản lý bản nháp và thêm lựa chọn múi giờ khi đặt lịch.

### Ranh giới và thứ tự phát hành

Triển khai A1 → A2 → A3 → A4 sau duyệt, kiểm riêng từng bước. Chuẩn bị Core và hợp đồng tương thích trước, sau đó app và nâng cấp hàng đợi, cuối cùng bắt buộc phiên bản, hồ sơ và khóa khi ứng dụng hỗ trợ. Chế độ chuyển tiếp chưa đủ điều kiện nghiệm thu. Khi bật kiểm tra bắt buộc, máy cũ còn đọc được theo quyền. Lệnh thiếu điều kiện bị từ chối rõ, giữ nháp để cập nhật và xem lại. Không tự gắn phiên bản hiện tại cho hàng đợi cũ. Lệnh cũ có đủ hồ sơ, khóa và phiên bản giữ nguyên các giá trị đó. Với lệnh không rõ đã được xử lý chưa, đối chiếu trước cả khi có khóa. Thử nâng cấp từ bản đang dùng trước khi bật.

Nếu ghi lặp, mất nháp, lộ chéo hồ sơ hoặc sai ngày, dừng phát hành và tạm dừng đường ghi ảnh hưởng. Giữ kiểm tra phía Core, dữ liệu và khóa đã ghi. Chỉ quay về bản tương thích, không hạ kiểm tra hoặc xóa cột đã có dữ liệu.

Đợt A chưa duyệt B về quyền chia sẻ và kết thúc phiên, C về chứng từ, D về thỏa thuận giá hoặc E về nhắc việc tồn. Không thêm trạng thái job, tự gửi nhắc, chặn bắt đầu vì GPS, đổi theme hay mở Panel, Team, Website Add-on.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Trên Job và Offline & sync, đọc theo thứ tự tiêu đề, thay đổi trên Core, dữ liệu còn chờ, lý do và hành động. React Native dùng `accessibilityRole`, `accessibilityLabel`, `accessibilityHint` và `accessibilityState` cho nút bận, bị chặn hoặc được chọn. Đọc đầy đủ cả hai ngày, giờ và tên vùng khi so lịch.
- VoiceOver và TalkBack thông báo một lần khi kết quả thay đổi, không đọc lặp mỗi lần thử. Không đọc nội dung riêng của hồ sơ trước. Có giải thích cạnh nút bị chặn, không phụ thuộc vào thông báo thoáng qua.

### 3.2. Keyboard & Navigation

- Tab và Shift+Tab theo thứ tự đọc, chỉ báo focus rõ. Enter, Space, chạm và kích hoạt trợ năng đi cùng đường kiểm tra. Không thêm phím tắt, không yêu cầu kéo hay vuốt để xử lý xung đột.
- Hộp xác nhận giữ focus bên trong, mở ở tiêu đề, không chọn sẵn thao tác bỏ dữ liệu. Back, Escape hoặc cử chỉ thoát đóng an toàn, giữ nháp và trả focus về điểm mở hoặc tiêu đề đúng hồ sơ.

### 3.3. Visual, Cognitive & Motor

- Giữ theme và [token hiện có](../web_design_system_v2_spec.md). WCAG AA tối thiểu 4,5:1 cho chữ thường, 3:1 cho chữ lớn và điều khiển. Có chữ và biểu tượng cho “chờ đồng bộ”, “cần xem lại” và “đã xác nhận”.
- Vùng bấm tối thiểu 44 × 44 pt trên iOS và 48 × 48 dp trên Android. Ưu tiên 48 ở công trường. Xếp dọc khi hẹp hoặc chữ 200%, hỗ trợ `en-AU` và `zh-Hans`. Tôn trọng Reduce Motion, không dùng đếm ngược ép quyết định.

## 4. Verification Plan

Đây là tiêu chí sau khi duyệt. [Kiểm tra nền](../qa/2027-01-02-job-lifecycle-p0-a-adr/index.html) chỉ ghi nhận hành vi hiện tại.

- [ ] **A1 · 10.08, 13.02.** Dựng lại V10. Hai máy mở v7, A dời 09:00 → 13:00 thành v8. B bắt đầu với v7 nhận 409 online hoặc lỗi đúng mục sync, giờ và trạng thái giữ nguyên. Thiếu phiên bản nhận 422 khi đã bật bắt buộc. B đọc v8 và chủ động xác nhận thì chỉ một lệnh thắng, kết quả v9. Thử tương tự với Notifications, khởi hành, máy A đã hoàn tất và ghi chú chưa gửi.
- [ ] **A1 · 13.04.** Đổi hồ sơ trong lúc mở hộp thoại, giữa đọc và ghi, lúc đang tải ảnh và trước khi phản hồi về. Thử mất quyền, hết phiên và quay lại. Không hiện dữ liệu cũ, không ghi ở hồ sơ mới, không phát lại khi thiếu quyền.
- [ ] **A2 · 13.03.** Bấm đôi, mất phản hồi sau commit, tắt mở app, xóa cache Redis trên máy thử, đổi kênh online sang sync, cùng khóa khác nội dung và khóa hết hạn. Một thay đổi, một lần tăng phiên bản. Kiểm riêng số phiên, lần gọi SMS, lần tạo và bút toán bằng dịch vụ mô phỏng. Không gửi hay thu lại khi chưa rõ.
- [ ] **A3 · 10.08, 13.02, 13.05.** Tạo job offline rồi bắt đầu, hoàn tất, tạo nháp và lưu chữ ký qua nhiều lô. Ngắt giữa chừng, thử lại và nâng cấp từ bản cũ. Giữ đúng ID và nháp, cách ly lỗi ghi chú, ảnh tùy chọn không cản ca khác, bước cần chữ ký phải chờ. Khi đối chiếu xong, cả hai máy hết nhắc sai.
- [ ] **A4 · 13.06.** Việc 23:30 ngày 30/12/2026 ở Brisbane vẫn thuộc 30/12 sau khi máy đổi sang Sydney, nơi đang là 00:30 ngày 31/12. So Today, Jobs, Schedule và số đếm. Thử ngày 23/25 giờ, vùng chưa biết, mở lại app, hóa đơn qua nửa đêm. Không dịch hạn, đếm hay nhắc hai lần.
- [ ] **Hợp đồng và hồi quy.** Kiểm Zod, xuất và so OpenAPI, thử cả client cũ và mới trên cùng Core. Chạy `npm run type-check` tại contracts, API và app. Chạy `npm test` tại API, `npm run lint` và `npm test -- --runInBand` tại app. Dùng PostgreSQL và Redis tạm cho kiểm thử tích hợp. Ghi riêng mọi lỗi nền.
- [ ] **Trước phát hành.** Hai máy iOS/Android, staging, mạng chập chờn, nâng cấp và quay lui, bàn phím, VoiceOver, TalkBack, chữ lớn và giảm chuyển động. Ghi SHA và môi trường. Đối chiếu lệnh trùng, nháp còn chờ và lỗi sai hồ sơ bằng số liệu không chứa nội dung khách.

### Kết quả cục bộ · TRAD-258 · 02/01/2027

[Ảnh Android, kết quả và các bước còn chờ](../qa/2027-01-02-job-lifecycle-p0-a/index.html) · `c4ebddd` → `68de5f9` → `83475ae` → `0a982a9` → `5953dfc`.

- **A1 và A2** · Core kiểm tra phiên bản trực tiếp và theo từng mục đồng bộ. V10 cũ trả 409, thiếu phiên bản trả 422, xác nhận lại từ v8 ghi v9. Đã thử phát lại qua hai kênh, thay nội dung, khóa hết hạn và tra kết quả chuyến đi. Một lần gọi SMS mô phỏng.
- **A3** · Đã thử giữ ghi chú, bảo vệ bản mới, chặn chuỗi bị từ chối, tách chữ ký và thu tiền qua nhiều lô và khôi phục hàng đợi. Máy ảo Android kiểm tra riêng thành phần đối chiếu và hộp xác nhận với dữ liệu mẫu ở chữ thường và 200%.
- **A4** · PostgreSQL 15.17 tạm áp dụng migration 0038. Kiểm ngày tại Brisbane và Sydney, ngày 23/25 giờ, giờ trùng, giờ không tồn tại và số thứ tự điểm dừng. Trên máy ảo đã chọn một trong hai giờ tại Sydney.
- **Hồi quy** · API 839/839, app 976/976, UI Native 464/464. Type-check đạt tại bốn workspace. Lint app có 11 cảnh báo và 0 lỗi. OpenAPI Core xuất lại khớp.
- **Chưa nghiệm thu phát hành** · Các mục trên còn phần thử xuyên suốt trên hai máy thật, nâng cấp và quay lui, staging, gián đoạn mạng, đổi quyền khi tải ảnh, bàn phím, trình đọc màn hình và giảm chuyển động. Phát hành Core tương thích trước khi bắt buộc điều kiện mới. Đặt `JOB_COMMAND_MODE=compat` rõ ràng nếu còn máy cũ trong giai đoạn chuyển tiếp, vì giá trị mặc định là `strict`.

### Kết quả Core Dev · TRAD-263 · 02/01/2027

- [Bằng chứng sau deploy](../qa/2027-01-02-core-dev-0038-a1-a4/index.html) · `1745035`, Cloud Run `tm-core-temp-00050-des` nhận 100% traffic sau khi thử tương thích riêng. Migration `0038` đã được ghi đúng một lần, 39/39 mục khớp. Chưa điền vùng cho job cũ.
- Trên tên miền Dev, hai phiên đăng nhập thử đã xác nhận chặn xung đột, phát lại đúng một lần, giữ bước phụ thuộc và đếm theo ngày hẹn. Đã kiểm tra từ chối chéo tổ chức. Ở chế độ `strict`, máy cũ đọc được job theo quyền nhưng lệnh đổi trạng thái thiếu phiên bản, hồ sơ hoặc khóa bị từ chối.
- Đã thử khôi phục hàng đợi bằng Jest. Biên nhận chuyến trên Dev dùng dữ liệu mẫu. SMS được mô phỏng cục bộ. Chưa thay thế các bước nghiệm thu trên hai máy thật và staging nêu trên.

## 5. Human Sign-off

- **Decision** · `APPROVED`
- **Approver** · Chủ sản phẩm trong cuộc trò chuyện
- **Date approved** · 02/01/2027
- **Notes / Attached conditions** · “Duyệt ADR-0187, triển khai toàn bộ A1–A4 theo thứ tự nhé”. Bao gồm thay quy ước ngày của lịch đã xác nhận. TRAD-258.
