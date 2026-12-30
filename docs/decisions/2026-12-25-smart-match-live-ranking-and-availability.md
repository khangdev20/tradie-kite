# ADR-0082 — Smart Match theo nghề, khu vực, chuyên môn và lịch làm việc

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Mở rộng ngoại lệ của ADR-0015 §5 và ADR-0076 cho `/match`. Khách chọn **một thợ** và gửi yêu cầu qua luồng của ADR-0081. Không phát việc hàng loạt, giữ chỗ hay thu phí môi giới.
- [x] **Đợt 1** cho phép Core lọc và xếp hạng hồ sơ thật theo quy tắc công khai. Web hiển thị lý do, cho so sánh tối đa ba thợ và chuyển nội dung sang form gửi yêu cầu.
- [x] **Đợt 2** cho phép web gợi ý chuyên môn từ mô tả để khách xác nhận và tính khoảng cách khi khách tự chọn chia sẻ vị trí công việc.
- [x] **Đợt 2** cho phép thợ bật riêng tính năng đối chiếu lịch cá nhân trong app. Core chỉ trả tín hiệu tổng hợp cho khoảng thời gian khách chọn. Thêm một cột cấu hình tùy chọn trên `tradies`.

## Serious impacts

- [x] Khách có thể trì hoãn tìm người khác vì tin rằng thợ sẽ đến ngay. Bỏ giờ đến, phần trăm khớp và lời hứa giữ chỗ. Biên nhận ghi rõ đang chờ thợ phản hồi, kể cả với việc khẩn.
- [x] Người khác có thể suy ra lịch của thợ hoặc vị trí khách. Mặc định tắt đối chiếu lịch, giới hạn lựa chọn thời gian, không trả chi tiết việc bận, không ghi tọa độ hay mô tả vào URL, log hoặc phân tích hành vi.
- [x] Khách có thể gửi thông tin liên hệ nhầm người nếu hồ sơ đổi chủ hoặc slug được dùng lại. Kiểm tra cặp ID và slug từ kết quả đến khi gửi, yêu cầu xác nhận lại khi thay đổi và giữ cơ chế chống gửi trùng.
- [x] Thợ có thể bị xếp sai hoặc bị lộ giá ẩn. Chỉ xếp theo dữ liệu công khai và tín hiệu đã đồng ý chia sẻ. Không dùng giá ẩn, gói trả phí hoặc dữ liệu của tổ chức khác.

## Metadata

- Ngày lập 2026-12-25. Phạm vi gồm `tradie-mate-web`, `tradie-mate-api` và `tradie-mate-app`.
- Căn cứ sản phẩm gồm [Feature Guide, nhóm A và E](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [hồ sơ miễn phí và Business](../specs/2026-11-28-business-website-and-panel.md) và [mô hình hồ sơ theo tổ chức](../specs/2026-11-29-database-schema-review.md).
- Giới hạn theo [ADR-0003](2026-11-28-marketplace-escrow-vs-no-platform-cut.md), [ADR-0015 §5](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) và [ADR-0041](2026-12-04-phase-2-organisation-tenancy-and-storefront-sync.md).
- Thiết kế theo [ADR-0076](complete/2026-12-21-tradiekite-web-stitch-redesign.md), [Find](../design/Find.dc.html), [Book](../design/Book.dc.html) và [Web Design System v2](../web_design_system_v2_spec.md).

## 1. Hiện trạng và vấn đề cần giải quyết

[ADR-0080](2026-12-23-find-tradie-api-wiring.md) và [ADR-0081](2026-12-23-find-tradie-publication-and-job-requests.md) đã đưa danh bạ, hồ sơ và yêu cầu việc làm vào Core. Cả hai để Smart Match ngoài phạm vi. Hiện khách có thể đi từ danh bạ thật sang kết quả mẫu mà không nhận ra sự thay đổi.

| Thành phần | Đã có | Khoảng trống |
| --- | --- | --- |
| [Smart Match](../../tradie-kite-web/app/match/MatchClient.tsx) | Bốn bước, kết quả, so sánh | Chấm điểm `DEMO_TRADIES`, cộng điểm khi đúng nghề nên vẫn có thể trả sai nghề. Suburb và mô tả không ảnh hưởng thứ hạng. Các liên kết dùng `preview=sample`. |
| [Danh bạ Core](../../tradie-kite-api/src/routes/public/directory.ts) | Nghề, vùng, đánh giá, phí, vị trí công khai, khoảng cách khi có tọa độ | `suburb` còn tìm theo tên người và doanh nghiệp. `availableToday` đọc `availableNow`. Danh sách chưa lọc theo `acceptsRequests`. Xếp lại trang đầu trên web có thể bỏ sót người phù hợp hơn. |
| [Form](../../tradie-kite-web/app/book/JobRequest.tsx) và [dịch vụ nhận việc](../../tradie-kite-api/src/services/public-request.service.ts) | Kiểm tra người nhận, đồng ý chia sẻ, chống trùng, job nháp, thông báo | Cần chuyển đúng người và dữ liệu khách đã nhập từ Smart Match. Không cần thêm API gửi việc. |
| [App](../../tradie-kite-app/src/screens/profile/PublicProfileScreen.tsx) và [API sửa hồ sơ](../../tradie-kite-api/src/routes/tradies/public-profile.ts) | Thợ khai vùng, phí, trạng thái hiện tại và nhận việc khẩn. [App đã có nhận/từ chối](../../tradie-kite-app/src/components/jobs/RequestActions.tsx). | Chưa sửa được chuyên môn ở màn này. Chưa có giờ làm riêng cho Smart Match hoặc quyền dùng lịch. |
| [Thợ](../../tradie-kite-api/src/db/schema/tradies.ts) và [công việc](../../tradie-kite-api/src/db/schema/jobs.ts) | Có `tradeSpecialties`, `busyUntil`, `scheduledAt`, `estimatedDurationMin` | Việc có thể thiếu giờ hoặc thời lượng. Lịch cá nhân không bao quát lịch Business, việc ngoài app và thời gian di chuyển. |

## 2. Phương án và đánh đổi

### A. Đề xuất triển khai lần lượt hai đợt

Giữ cách khách nhập nhu cầu và tự chọn thợ. Core quyết định hồ sơ hợp lệ và thứ tự. Web giải thích bằng dữ kiện, chẳng hạn “Phục vụ Bardon” và “Phí đến tận nơi $0”. Giữ thanh toán trực tiếp cho thợ, nền tảng hưởng 0%. Không mở lại marketplace, escrow, bảng ghép việc hay dịch vụ bên ngoài.

### Đợt 1 — Từ nhu cầu đến yêu cầu thật

**Web.** Bỏ nội dung điền sẵn và hồ sơ mẫu trong hành trình thật. Bốn bước gồm công việc, suburb, thời gian mong muốn và ưu tiên. Nghề dùng [enum Core](../../tradie-kite-api/src/db/schema/enums.ts), ví dụ Air conditioning ứng với `HVAC`. Không tự gán Landscaping sang `OTHER`. Tách yêu cầu khẩn khỏi lựa chọn hôm nay. Mô tả và vật tư có sẵn dùng để điền form. Chỉ hỏi tên và điện thoại khi gửi yêu cầu.

**Core.** Đề xuất thêm `POST /public/tradies/match` chỉ đọc trong nhóm public hiện có, dùng chung điều kiện và các trường công khai với danh bạ. Dùng body để tránh đưa tọa độ đợt 2 vào URL. Giữ nguyên ngữ nghĩa `GET /public/tradies` cho khách duyệt bản đồ.

| Hợp đồng đề xuất | Quy tắc |
| --- | --- |
| Đầu vào đợt 1 | `trade`, `suburb` 1–80 ký tự, `urgency` thuộc `today / tomorrow / week / flexible`, `emergency` boolean, `priority` thuộc `availability / rating / callout`. Từ chối trường lạ. Không nhận mô tả, tên, số điện thoại hoặc ID tổ chức. |
| Đầu ra | `data.items` gồm tối đa 4 hồ sơ, mỗi hồ sơ có `id` công khai như trang chi tiết, `slug`, các trường hiển thị được phép và `reasonCodes` theo danh sách cố định. Mảng rỗng là kết quả hợp lệ. Không trả điểm nội bộ hay tỷ lệ thành công. |
| Giới hạn | Tối đa 4 KiB, 60 lần/phút/IP như danh bạ, `Cache-Control: no-store`. Dữ liệu sai trả 422, quá hạn mức trả 429. Không lưu bản tìm kiếm. Khi tải lỗi cho thử lại, giữ câu trả lời và bỏ qua phản hồi cũ. |

**Lọc trước khi xếp hạng.** Áp dụng đồng thời `publicProfile` và `acceptsRequests` của ADR-0081, đúng nghề và đúng một mục `serviceSuburbs`. Chuẩn hóa chữ hoa thường, khoảng trắng và tách hậu tố bang/postcode của Úc ở cả hai phía. Loại nếu hai bên có bang hoặc postcode mâu thuẫn. Khi hồ sơ chỉ có tên suburb, ghi rõ chỉ khớp tên và cần xác nhận khu vực. Không khớp chuỗi con hoặc tên doanh nghiệp. Việc khẩn bắt buộc `emergencyCallouts=true`. Không suy ra giấy phép từ nghề.

**Thứ tự xác định được.** Xếp trên toàn bộ hồ sơ qua bộ lọc trong SQL trước khi lấy 4 kết quả. So lần lượt các tiêu chí dưới đây, chuyển sang tiêu chí sau khi bằng nhau.

1. Với việc khẩn hoặc hôm nay, ưu tiên thợ bật `availableNow`. Chỉ mô tả là trạng thái do thợ khai báo.
2. Theo ưu tiên của khách, xếp trạng thái đang sẵn sàng trước, đánh giá giảm dần rồi số lượt giảm dần, hoặc phí đến tận nơi tăng dần. Phí chưa khai đứng sau phí đã biết, phân biệt rõ với $0. Đánh giá chưa có lượt đứng sau đánh giá có lượt. Chỉ cho chọn `availability` khi cần hôm nay hoặc việc khẩn. Với ngày khác, giờ mong muốn chỉ được chuyển sang form ở đợt 1.
3. Nếu vẫn bằng nhau, ưu tiên `licenceVerified`, điểm đánh giá có lượt, số lượt rồi `slug` tăng dần. Không dùng đơn giá theo giờ để suy ra tổng chi phí.

Ví dụ, khách chọn sửa ống nước khẩn tại Bardon và ưu tiên phí thấp. Thợ điện ở Bardon và thợ nước chỉ phục vụ Paddington đều bị loại. Trong nhóm nhận việc khẩn đang sẵn sàng, phí $0 đứng trước $65 rồi mới đến phí chưa công khai.

**Chuyển sang nhận việc.**

1. Khi không có kết quả, cho sửa tiêu chí hoặc mở `/find`. Không âm thầm nới vùng hay bỏ điều kiện khẩn. Với một kết quả cho xem hồ sơ ngay. Chỉ so sánh 2–3 hồ sơ khách chọn, báo giới hạn khi chọn người thứ tư. Xóa lựa chọn cũ khi tìm lại.
2. Mở `/p/[slug]` hoặc `/book?tradie=…&profile=…` với đúng người. Giữ nháp trong bộ nhớ web giữa các trang cùng phiên điều hướng, gắn với ID và slug khi chọn. Đối chiếu lại với `GET /public/profiles/:slug`. Khi mất nháp do tải lại, cho nhập lại. Không lưu vào URL hoặc bộ nhớ lâu dài. Xóa khi hủy, đổi người nhận hoặc gửi thành công.
3. Điền `suburb`, `description` (gồm thông tin vật tư và mức khẩn, tối đa 1.500 ký tự sau khi ghép) và `preferredTime` (tối đa 100 ký tự). Cho sửa trước khi gửi, báo nếu vượt giới hạn. Hiện tên thợ và yêu cầu khách chủ động đồng ý. Không tự gửi khi khách xem hay so sánh.
4. Dùng `POST /public/profiles/:slug/requests` hiện có. Giữ cùng `Idempotency-Key` khi thử lại cùng nội dung, tạo khóa mới khi đổi nội dung hoặc người nhận. Nếu hồ sơ bị ẩn, đổi ID hoặc tạm dừng, dừng gửi và cho chọn lại. Chỉ hiện mã biên nhận sau khi Core lưu thành công.
5. App giữ nguyên luồng `PUBLIC_REQUEST` → `DRAFT` → thợ nhận hoặc từ chối qua `PATCH /jobs/:id/request-decision`. Đợt 1 không cần bản app mới, migration hay quyền đọc lịch.

### Đợt 2 — Chuyên môn, khoảng cách và thời gian

Giữ hợp đồng đợt 1 cho client cũ. Thêm `specialty` tùy chọn, `origin` tùy chọn gồm cặp lat/lng trong giới hạn của danh bạ, ưu tiên `closest` khi có vị trí và `window` thuộc `morning / afternoon / any` cho hôm nay hoặc ngày mai. Chỉ đối chiếu lịch khi web gửi `window`. Trả thêm `distanceKm` có thể null và `timeFit` thuộc `possible / unknown`.

**Chuyên môn.** Web phân tích mô tả cục bộ bằng từ khóa theo nghề, ví dụ “blocked drain” gợi ý thông tắc cho `PLUMBER`. Khách được sửa, bỏ qua hoặc xác nhận một gợi ý. Với mô tả mơ hồ, giữ nghề khách chọn và không tự thêm tiêu chí. Chỉ gửi mã đã xác nhận đến API tìm kiếm. Dùng danh sách mã hợp lệ theo nghề cho cả khách và thợ, kiểm thử tính tương thích giữa các client và Core. Không gửi mô tả cho dịch vụ AI.

**Vị trí.** Khách có thể chọn dùng vị trí hiện tại nếu đang ở nơi cần sửa. Làm tròn đến 3 chữ số thập phân trước khi gửi. Dùng khoảng cách đường chim bay đến điểm vùng phục vụ công khai theo công thức hiện có, hiển thị km xấp xỉ. Không dùng vị trí xe, địa chỉ nhà hoặc suy ra ETA. Thiếu điểm của thợ thì giữ hồ sơ đúng vùng, ghi chưa rõ khoảng cách và xếp sau điểm đã biết khi chọn gần nhất. Nếu khách từ chối chia sẻ, cho chọn ưu tiên khác và tiếp tục bằng suburb.

**App và cấu hình Core.** Mở rộng `GET/PATCH /tradies/profile/public` chỉ cho chủ hồ sơ. Cho thợ chọn chuyên môn qua `tradeSpecialties`, giữ giá trị cũ nếu chưa chỉnh. Thêm cột JSONB nullable `match_hours` trên `tradies` qua migration tương thích ngược. Null nghĩa là tắt, kể cả với hồ sơ đang công khai. Khi bật, thợ xác nhận múi giờ IANA của tổ chức cá nhân và khai tối đa một khoảng giờ mỗi ngày trong tuần. Kiểm tra giờ bắt đầu trước giờ kết thúc trong cùng ngày. Tắt sẽ xóa cấu hình. Không trả cấu hình riêng này qua danh bạ hay hồ sơ khách xem. App cũ PATCH thiếu trường mới phải giữ nguyên cấu hình.

**Đối chiếu lịch có giới hạn.**

1. Xếp theo nghề, vùng và điều kiện khẩn như đợt 1. Bổ sung ưu tiên khớp chuyên môn đã xác nhận trước tiêu chí khách chọn. Với `closest`, dùng khoảng cách tăng dần ở bước ưu tiên. Lấy tối đa 8 ứng viên theo thứ tự này để kiểm tra lịch. Nêu rõ đối chiếu lịch trên nhóm đề xuất, không tuyên bố đã quét lịch tất cả thợ.
2. Chỉ xét hôm nay hoặc ngày mai theo múi giờ thợ xác nhận. Buổi sáng tính trước 12 giờ và buổi chiều từ 12 giờ, giao với giờ làm đã khai, bỏ thời gian đã qua. Tuần này hoặc linh hoạt giữ dạng mong muốn và không truy vấn lịch. Không cho khách dò từng phút hoặc chọn một ID thợ để truy vấn lịch.
3. Với mỗi người đã bật, Core tự xác định tổ chức cá nhân đang hoạt động của thợ, chạy truy vấn trong `withTenant` riêng theo ADR-0041, giới hạn đồng thời và thời gian chờ. Không bỏ RLS, không đọc lịch Business. Chỉ lấy thời gian cần thiết của việc thuộc đúng thợ. Trừ khoảng đến `busyUntil` và các khoảng `[scheduledAt, scheduledAt + estimatedDurationMin)` giao với cửa sổ, kể cả việc bắt đầu từ ngày trước. Xét `UPCOMING`, `COMMUTING`, `ARRIVED`, `IN_PROGRESS`. Bỏ qua việc nháp, đã hủy hoặc đã kết thúc.
4. Trả `possible` khi có ít nhất 60 phút liên tục còn trống theo lịch cá nhân. Đây là ngưỡng đề xuất để sàng lọc, không dự đoán thời lượng việc của khách. Nếu thiếu giờ làm, múi giờ chưa xác nhận, việc đang diễn ra quá giờ, thiếu thời lượng có thể ảnh hưởng, lịch không đủ chỗ hoặc đọc lịch thất bại, trả `unknown` và hiển thị “Cần xác nhận với thợ”. Không trả lý do bận, giờ trống cụ thể, ID việc hay dữ liệu khách khác.
5. Với việc khẩn, giữ nhóm đang sẵn sàng trước. Trong từng nhóm khẩn hoặc toàn bộ danh sách với việc thường, đưa `possible` lên trước rồi giữ thứ tự ban đầu khi cùng tín hiệu. Lấy tối đa 4. Khi mọi tín hiệu mới đều thiếu, giữ thứ tự đợt 1. Kiểm tra lại quyền công khai và đồng ý dùng lịch trước khi trả kết quả. Lúc gửi vẫn dùng `preferredTime` và cơ chế nhận việc cũ. Thợ xác nhận thời gian trực tiếp với khách.

### Các lựa chọn khác và đánh đổi

| Lựa chọn | Lợi ích | Giới hạn dẫn đến quyết định |
| --- | --- | --- |
| Giữ nguyên phạm vi được duyệt, dẫn khách sang `/find` | Ít thay đổi nhất, có thể dùng khi cần tắt Smart Match | Khách phải tự so sánh và nhập lại công việc. |
| Xếp hạng trên web từ một trang danh bạ | Tận dụng nguyên API đọc | Dễ bỏ sót ứng viên, sai vùng và chưa loại được hồ sơ tạm dừng. Tải từng hồ sơ gây nhiều truy vấn. |
| Phương án A | Kết quả có lý do kiểm chứng được, dùng lại luồng chống trùng và thông báo | Cần duy trì quy tắc xếp hạng. Từ khóa có thể bỏ sót từ đồng nghĩa. Giới hạn 8 ứng viên giảm chi phí đọc lịch nhưng có thể bỏ sót người rảnh ở hạng sau. |
| Mô hình AI bên ngoài hoặc đặt lịch tức thời | Có thể hiểu thêm mô tả tự do hoặc xác nhận khung giờ ngay | Cần thêm xử lý dữ liệu cá nhân, chi phí, xác định thời lượng, giữ chỗ và xử lý tranh chấp lịch. Nằm ngoài đề xuất. |

### Phát hành và khôi phục

Triển khai Core trước web từng đợt. Kiểm thử đợt 1 từ web đến app trên dữ liệu cô lập trước khi mở đợt 2. Đợt 2 áp dụng migration trước Core, sau đó mở cấu hình app, cuối cùng bật web. Theo dõi tổng số tìm kiếm, tỷ lệ rỗng, lỗi, thời gian phản hồi p95 và số lần lịch không xác định ở dạng tổng hợp, không kèm nội dung khách hay định danh thợ.

Nếu đợt 2 có vấn đề, tắt tính năng nâng cao ở Core và web, ngừng đọc lịch và giữ luồng đợt 1. Giữ cột nullable để tránh mất cấu hình. Nếu đợt 1 có vấn đề, tắt truy vấn Smart Match và dẫn khách sang `/find`. Giữ nguyên yêu cầu đã lưu và quyền phản hồi trong app. Không đưa dữ liệu mẫu trở lại luồng thật.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Ngữ nghĩa và trình đọc màn hình

- Web dùng `main`, một `h1` cho bước hiện tại, `h2` cho kết quả và `h3` cho tên thợ. Dùng `fieldset`, `legend`, radio gốc, label cố định. Đọc “Bước 2 trên 4”, số kết quả và số người đang so sánh qua `role=status`. Gắn lỗi với trường bằng `aria-describedby` và `aria-invalid`.
- Bảng so sánh có caption, tiêu đề hàng và cột. Trên màn hình hẹp, nhóm mỗi giá trị với tên thợ và tên tiêu chí. Đọc rõ “chưa cung cấp phí” và “cần xác nhận” thay cho dấu gạch. Nút có tên thợ cụ thể.
- App dùng `accessibilityRole`, `accessibilityLabel`, `accessibilityState` và gợi ý về dữ liệu lịch được dùng. VoiceOver và TalkBack đọc trạng thái bật/tắt, giờ làm theo ngày, lỗi và kết quả lưu.

### 3.2. Bàn phím và điều hướng

- Tab theo thứ tự đọc, phím mũi tên cho radio, Space chọn, Enter tiếp tục. Hiện `:focus-visible`, chuyển focus đến tiêu đề bước mới hoặc trường sai đầu tiên. Quay lại giữ câu trả lời. Không thêm phím tắt.
- Ưu tiên so sánh trong trang. Nếu mở hộp thoại, giữ focus bên trong, Escape đóng và trả focus về nút mở. Cho nhập suburb khi không dùng định vị. Không tự chuyển bước khi chọn chuyên môn.

### 3.3. Thị giác, nhận thức và vận động

- Theo Design System v2 và bảng màu ADR-0076. WCAG AA tối thiểu 4,5:1 cho chữ thường, 3:1 cho chữ lớn, viền tương tác và focus. Vùng chạm tối thiểu 44×44 px, ưu tiên 48×48 cho hành động chính và trên app.
- Dùng chữ kèm biểu tượng cho trạng thái, lý do xếp hạng và lỗi. Cho phép phóng to 200%, tên dài xuống dòng, không yêu cầu kéo thả. Tôn trọng `prefers-reduced-motion` và Reduce Motion của hệ điều hành. Không dùng hiệu ứng giả đang phân tích hoặc đếm ngược tạo áp lực.

## 4. Verification Plan

### Nghiệm thu đợt 1

- [ ] Kiểm thử với trên 50 hồ sơ, có người tốt nhất ngoài trang đầu. Kiểm tra sai nghề, tên doanh nghiệp trùng suburb, bang khác, thợ ẩn, bị xóa, dừng nhận, giấy tờ hết hạn và đã gia hạn. Thay đổi giá ẩn không làm thay đổi thứ tự hoặc dữ liệu trả về.
- [ ] Kiểm tra trạng thái khẩn, phí null và $0, không có đánh giá, đồng hạng, 0/1/2/3/4 kết quả, giới hạn so sánh và tìm lại. Kiểm tra 422, 429, lỗi mạng, phản hồi về trễ, không còn link mẫu hay thông báo giữ chỗ.
- [ ] Thử từ `/match` qua hồ sơ và đường gửi trực tiếp. Đổi slug hoặc ẩn hồ sơ giữa chừng phải chặn gửi. Thử lại cùng khóa tạo đúng một job và một thông báo. Đúng thợ có thể nhận hoặc từ chối khi push không đến. Người khác không thể quyết định.

### Nghiệm thu đợt 2

- [x] Kiểm tra mô tả rõ, mơ hồ, khách sửa hoặc bỏ gợi ý. Kiểm tra tọa độ thiếu, ngoài giới hạn, từ chối định vị và thợ thiếu ghim. Soát request, URL, log và analytics để phát hiện rò rỉ dữ liệu.
- [x] Kiểm thử migration, app cũ, bật/tắt và sửa cấu hình trái quyền. Với role runtime chịu RLS, xác minh không đọc lịch khi chưa bật, không lẫn tổ chức, không trả chi tiết lịch. Kiểm tra giới hạn 8 người và đo p95 dưới tải trước khi mở tính năng.
- [x] Cố định đồng hồ để thử qua nửa đêm, múi giờ có DST, việc chồng lấn, việc vừa kết thúc, thiếu thời lượng, lịch đổi sau tìm kiếm, lỗi đọc lịch và ngưỡng 59/60 phút. Khi tắt đợt 2, so kết quả với đợt 1 trên cùng dữ liệu.

### Kiểm tra chung khi triển khai

- [x] Core chạy `npm run type-check`, `npm test` và bộ integration trên DB cô lập. Web chạy `npm run type-check`, `npm run lint`, `npm run build`. Khi thay đổi app chạy `npm run type-check`, `npm run lint`, `npm test -- --runInBand`.
- [ ] Kiểm tra desktop và mobile bằng bàn phím, trình đọc màn hình, zoom và giảm chuyển động. Nếu có Playwright MCP, chụp Accessibility Tree bằng `browser_snapshot` ở từng bước, trạng thái lỗi, so sánh và biên nhận. Thử VoiceOver và TalkBack trên màn cấu hình app.

### Ghi nhận triển khai và kiểm thử ngày 25/12/2026

- Đã kiểm thử [migration 0017](../../tradie-kite-api/drizzle/0017_smart_match_hours.sql) trên PostgreSQL cô lập và áp dụng vào database Core từ xa ngày 25/12/2026. Đã xác minh lịch sử Drizzle, quyền đọc và cập nhật của Core, cùng giá trị `NULL` trên toàn bộ hồ sơ ngay sau migration. Thợ tự bật chia sẻ lịch trong app. Khi chưa bật, API trả `timeFit=unknown`.
- [Danh mục chuyên môn](../../packages/domain/trade-specialties.json) dùng cùng giá trị cho web và Core. App nhận các tùy chọn theo nghề từ API chủ hồ sơ. Để tắt phần nâng cao, đặt `SMART_MATCH_ADVANCED_ENABLED=false` trên Core và build lại web với `NEXT_PUBLIC_SMART_MATCH_ADVANCED_ENABLED=false`. Giữ cột dữ liệu và quyền tắt chia sẻ của thợ.
- Kiểm thử Chrome 1440 và 390 px với dữ liệu cô lập, bao gồm từ chối định vị, gợi ý cần xác nhận, bảng so sánh, giờ mong muốn, thử gửi lại và phản hồi từ tài khoản thợ. Đã xem cây accessibility. Chưa thử VoiceOver/TalkBack trên thiết bị.
- Đo local với 8 thợ đã bật lịch, 40 lượt tìm, tối đa 4 lượt đồng thời. p95 là 58 ms. Khi khóa bảng jobs trong DB thử nghiệm, API trả HTTP 200 với tín hiệu chưa xác định sau khoảng 1,3 giây. Các số liệu này chỉ mô tả fixture local.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án, xác nhận trong cuộc trò chuyện này.
- **Date approved** 2026-12-25.
- **Đợt 1** Đã duyệt tìm kiếm thật, xếp hạng và gửi yêu cầu.
- **Đợt 2** Đã duyệt gợi ý chuyên môn, vị trí tự chọn, cấu hình app và đối chiếu lịch cá nhân.
- **Điều kiện kèm theo** Duyệt cả hai đợt. Triển khai đợt 1 trước theo yêu cầu của chủ dự án.
