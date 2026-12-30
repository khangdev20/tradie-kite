# ADR-0147 · Core API lưu bằng chứng hoàn tất công việc

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Duyệt ngoại lệ B3 của [ADR-0015](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md#5-when-scope-approval-is-required) cho đúng một bảng Core `job_completion_proofs`. Dùng lại `job_media` để phân loại ảnh trước và sau. Không nhân bản tệp.
- [x] Cho phép thợ Free và Solo lưu một bản ghi riêng theo việc đã hoàn tất. Nội dung gồm mô tả, ảnh hoặc cả hai. Thợ có thể bỏ qua và lập hóa đơn bình thường.
- [x] Thêm `PUT` và `GET /api/v1/jobs/{id}/completion-proof`. Tách ghi bằng chứng khỏi đổi trạng thái để hỗ trợ ảnh đồng bộ muộn. Gửi lại cùng nội dung cho cùng kết quả. Chặn ghi đè.
- [x] Đợt này chỉ làm Core API, cơ sở dữ liệu, hợp đồng và kiểm thử. Chưa tích hợp mobile, lấy chữ ký nghiệm thu, tạo PDF, chia sẻ cho khách hoặc xuất bản ảnh.

## Serious impacts

- [x] Ảnh nhà riêng và mô tả công việc có thể tới nhầm khách hoặc đối tác. Chỉ cho đọc qua phiên đúng hồ sơ và tổ chức. Không đưa dữ liệu mới vào đối tượng job dùng chung, đường dẫn khách, sự kiện, AI, log hay trang công khai.
- [x] Khi sóng yếu, thợ có thể tưởng ảnh đã lưu vì việc đã hoàn tất. Chỉ xác nhận bản ghi khi toàn bộ ảnh đã chọn được Core ghi nhận. Giữ riêng kết quả hoàn tất, tải ảnh và lưu bằng chứng.
- [x] Hai thiết bị có thể ghi khác nhau hoặc gắn ảnh sai công trình. Kiểm tra chính xác tổ chức, việc và khóa ảnh trong cùng giao dịch. Trả xung đột để đọc lại khi nội dung khác nhau.
- [x] Khách có thể bị coi là đã nghiệm thu dù chưa ký. Bản ghi chỉ cho biết thợ đã báo cáo nội dung gì và khi nào. Không phát hành hóa đơn, ghi tiền hoặc suy ra khách đã xác nhận.

## Metadata

- **Date created** 2026-12-30
- **Tracking** TRAD-137 · Triển khai TRAD-151
- **Scope of impact** `tradie-kite-api`, Drizzle và `packages/contracts`. Nhóm route `jobs` hiện có, Free và Solo. Giữ nguyên gói, nhà cung cấp lưu trữ và hạn mức.
- **Related spec** [Nhóm B và C của đặc tả sản phẩm](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md#group-b-jobs-and-scheduling), [dữ liệu theo tổ chức](../../specs/2026-11-29-database-schema-review.md), [phiên và hồ sơ](../../specs/2026-11-30-auth-flow.md).
- **Related decisions** [ADR-0010 · Lược đồ](../2026-11-29-schema-alignment-both-databases.md), [0015 · Phạm vi](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [0041 · Cách ly tổ chức](../2026-12-04-phase-2-organisation-tenancy-and-storefront-sync.md), [0044 · Trạng thái và hợp đồng](2026-12-05-phase-3-pricing-contracts-partner-foundation.md), [0046 · Migration](../2026-12-05-ci-database-safety-guards.md), [0054 · Ảnh riêng tư](../2026-12-11-r2-private-media-and-short-lived-invoice-pdf.md), [0097 · Xóa tài khoản](../2026-12-26-account-controls-and-reauthentication.md), [0124 · Báo giá đến thu tiền](../2026-12-28-accepted-quote-to-payment.md), [0127 · Ngoại tuyến](2026-12-29-offline-subscription-and-review.md).

## 1. Context & Problem to Solve

Thợ sửa xong một vòi nước, chụp ảnh kết quả rồi rời công trình khi mạng yếu. Khi mở lại việc, họ cần tìm đúng ảnh trước và sau, phần việc đã làm, hồ sơ đã ghi và thời điểm Core nhận bằng chứng. Trạng thái hoàn tất, hóa đơn và việc khách chấp nhận kết quả là ba sự kiện riêng.

- [JobService](../../../tradie-kite-api/src/services/job.service.ts#L298) kiểm tra phiên bản, ghi `completedAt` và phát `job.completed`. [Đồng bộ](../../../tradie-kite-api/src/routes/sync/index.ts#L96) dùng cùng logic. [Lập hoặc hủy hóa đơn](../../../tradie-kite-api/src/services/invoice-lifecycle.service.ts#L25) có thể chuyển việc giữa `COMPLETED` và `INVOICED`.
- [App gửi trạng thái trước, ảnh sau](../../../tradie-kite-app/src/hooks/useOfflineQueue.ts#L179). [API ảnh](../../../tradie-kite-api/src/routes/jobs/photos.ts#L27) nhận tối đa 12 ảnh JPEG/PNG mỗi việc, 3 MiB mỗi ảnh. Ảnh thuộc `jobs.photos`. [Bảng job_media](../../../tradie-kite-api/src/db/schema/job-operations.ts#L53) đã có nhãn `before`, `after`, `receipt` và cờ `showOnSite`.
- [approve-completion](../../../tradie-kite-api/src/routes/jobs/index.ts#L405) chỉ kiểm tra trạng thái và trả thông báo. [Chữ ký hóa đơn](../../../tradie-kite-app/src/screens/invoices/SignatureScreen.tsx#L140) gắn với đồng ý thanh toán. Cả hai đều không cung cấp bằng chứng khách đã nghiệm thu. Giữ tương thích và không dùng hai đường này để tạo bằng chứng.

## 2. Proposed Options & Trade-offs

### Option A · Một bản ghi riêng, có thể gửi sau khi lập hóa đơn (đã duyệt)

#### Hợp đồng đọc và ghi

Đăng ký trong [jobRoutes](../../../tradie-kite-api/src/routes/jobs/index.ts#L28) dưới cả hai [tiền tố hiện có](../../../tradie-kite-api/src/app.ts#L175) `/api/v1/jobs` và `/jobs`. Khai báo Zod cùng [hợp đồng Core](../../../packages/contracts/src/core-api.ts#L133), xuất ví dụ, mã lỗi và xác thực qua [OpenAPI](../../../packages/contracts/src/core-openapi.ts#L267).

| Yêu cầu | Kết quả |
| --- | --- |
| `GET /api/v1/jobs/{id}/completion-proof` | Trả 200 với `data.jobId`, `data.completedAt` và `data.proof`. Khi chưa ghi, `proof` là `null`. Không tạo dữ liệu từ ghi chú, chữ ký hoặc ảnh cũ. |
| `PUT /api/v1/jobs/{id}/completion-proof` | Lần đầu trả 201. Gửi lại đúng bản đã lưu trả 200, giữ nguyên người ghi, thời gian và ID. Cả hai trả cùng cấu trúc với GET. |
| `PUT /api/v1/jobs/{id}/photos` và `GET /api/v1/jobs/{id}/photos/{name}` | Dùng nguyên hợp đồng tải và xem ảnh có xác thực. Chỉ gửi tên tệp lấy từ phần cuối của `data.key` khi lập bằng chứng. |

Ví dụ yêu cầu PUT sau khi tải ảnh. Tên tệp minh họa phải được thay bằng tên đã lưu của chính việc đó.

```json
{
  "summary": "Replaced the kitchen tap cartridge and tested for leaks.",
  "photos": [
    { "name": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg", "kind": "before" },
    { "name": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.png", "kind": "after" }
  ]
}
```

- `id` là UUID máy chủ. `summary` là văn bản thuần, bỏ khoảng trắng hai đầu, tối đa 2.000 ký tự. `photos` mặc định rỗng. Cần ít nhất một ảnh hoặc mô tả có nội dung. Cho phép chỉ có ảnh sau. Bỏ qua cả bước bằng cách không gửi PUT.
- Nhận tối đa 12 tên khác nhau, mỗi tên gồm 64 ký tự thập lục phân thường và đuôi `.jpg` hoặc `.png`. Mỗi tên có đúng một nhãn `before` hoặc `after`. Từ chối trường thừa, đường dẫn, URL, dữ liệu tệp, ảnh trùng, `receipt`, cờ chia sẻ, định danh người ghi và thời gian do bên gọi tự gán.
- Phản hồi theo dạng `{ success: true, data }` của app. Khi có bản ghi, `proof` chứa `id`, `summary` (chuỗi hoặc `null`), `photos` theo cấu trúc trên, `recordedByProfileId` và `recordedAt`. Trả ảnh theo nhóm trước rồi sau, cùng nhóm sắp theo tên. Không trả khóa R2 đầy đủ hay địa chỉ tải công khai.
- `completedAt` lấy từ việc, có thể là `null` trước khi hoàn tất. `recordedAt` do Core đặt khi lưu bằng chứng. Cả hai theo ISO 8601 UTC. Khi ngoại tuyến, thời gian Core ghi nhận có thể muộn hơn thực tế. Không suy diễn giờ chụp ảnh hoặc giờ khách ký.

#### Quyền, trạng thái và xử lý khi gửi lại

1. Yêu cầu [phiên đã đăng nhập, đã hoàn tất onboarding](../../../tradie-kite-api/src/middleware/auth.middleware.ts#L94) và `requireTenant`. Với hai thao tác mới, yêu cầu `X-Expected-Profile-Id` khớp hồ sơ hiện hành, kể cả GET. Lấy tổ chức và người ghi từ phiên. Giới hạn theo tổ chức và việc của tài khoản thợ trong Free/Solo (`jobs.tradieId = accountId`). Không cấp quyền mới cho Team, partner hoặc liên kết khách. Trả `Cache-Control: private, no-store`.
2. Trong giao dịch có ngữ cảnh tổ chức, khóa hàng việc, kiểm tra quyền rồi tra bằng chứng hiện có. Nếu cùng người ghi và cùng mô tả, tập cặp tên ảnh và nhãn sau chuẩn hóa, trả lại bản cũ. Nếu khác, trả 409. Không ghi lại thời gian. So sánh này vẫn đúng sau khi hóa đơn thay đổi hoặc sau khi hết hạn khóa chống lặp của `/sync`.
3. Chỉ tạo mới khi việc là `COMPLETED` hoặc `INVOICED` và có `completedAt`. Việc bị hủy không nhận bản mới. Giữ quyền xem bản đã ghi nếu việc bị hủy sau đó. Không sửa trạng thái, `jobs.version`, ghi chú, hóa đơn hay phát lại `job.completed`.
4. Dựng khóa ảnh từ tổ chức và ID việc trên máy chủ. Kiểm tra từng khóa có trong `jobs.photos` của hàng vừa khóa. Không chấp nhận ảnh chỉ vì đúng định dạng hoặc tồn tại trong R2. Nếu thiếu một ảnh, không lưu phần còn lại. Ghi bản chính và toàn bộ nhãn cùng giao dịch. Không gọi R2 trong giao dịch.
5. Không thêm lệnh `/sync` và không nhét nội dung mới vào `UPDATE_STATUS`. Khi nối mobile, giữ nội dung theo tài khoản, hồ sơ và ID việc, chờ ánh xạ ID cục bộ, xác nhận trạng thái và tải xong ảnh đã chọn rồi mới PUT. Khi mất phản hồi, GET hoặc gửi lại cùng nội dung. Nếu tải ảnh lỗi, giữ bản chờ thay vì tự bỏ ảnh. Việc lập hóa đơn vẫn dùng điều kiện hiện có.

| HTTP | Mã hoặc tình huống | Cách xử lý |
| --- | --- | --- |
| 401 / 403 | Phiên hoặc quyền không hợp lệ | Dừng, dùng lại cơ chế xác thực hiện tại. |
| 404 | `JOB_NOT_FOUND` | Dùng cùng phản hồi khi sai tổ chức, sai chủ việc hoặc không tồn tại. |
| 409 | `PROFILE_ENDED` | Hồ sơ thay đổi. Dừng gửi tới khi trở về đúng hồ sơ. |
| 409 | `JOB_NOT_COMPLETED` | Đọc lại trạng thái, kiểm tra đồng bộ hoặc việc đã bị hủy. |
| 409 | `JOB_PHOTO_NOT_ATTACHED` | Kiểm tra ảnh đã tải lên đúng việc. Không tiết lộ ảnh thuộc việc nào khác. |
| 409 | `COMPLETION_PROOF_CONFLICT` | Đọc lại bản đã lưu, không ghi đè hay tự thử lại nội dung khác. |
| 422 | `VALIDATION_ERROR` | Thiếu header, UUID hoặc nội dung không hợp lệ. Chỉ rõ trường cần sửa, không phản chiếu dữ liệu riêng. |

#### Lưu trữ, quyền riêng tư và triển khai

- **Ngoại lệ B3** — Thêm một bảng `job_completion_proofs` có `id`, `org_id`, `job_id`, `recorded_by_profile_id`, `summary` và `recorded_at`. Duy nhất theo `(org_id, job_id)`. Khóa ngoại ghép cùng tổ chức tới việc và hồ sơ. Một bản có thể chỉ gồm văn bản. Không tạo hàng giả trong bảng ảnh.
- **Giới hạn riêng tư** — Bản mô tả và việc chọn ảnh nào làm bằng chứng chỉ xuất hiện trong API mới. Bản thân ảnh vẫn là ảnh của việc, theo quyền đọc ảnh hiện tại của tổ chức. Một số phản hồi job cũ có thể chứa danh sách khóa tệp. Việc chọn ảnh không cấp thêm quyền tải ảnh và không thu hồi quyền đã có.
- Thêm liên kết nullable từ `job_media` tới bản ghi, ràng buộc đúng cả tổ chức và việc. Dòng gắn bằng chứng chỉ được dùng `before` hoặc `after`, buộc `show_on_site = false`, duy nhất mỗi khóa tệp trong một bản. Không gán nhãn lại ảnh cũ, không tự đưa mọi ảnh của việc vào bản ghi. Xóa liên kết bằng chứng theo bản chính, giữ độc lập các mục media khác.
- Bật và bắt buộc RLS theo [mẫu của Core](../../../tradie-kite-api/drizzle/0013_phase_2_org_tenancy.sql#L136). Cấp tối thiểu quyền đọc, tạo và dọn dữ liệu cần thiết cho runtime. Không mở quyền cho worker mới. Không thêm trường vào truy vấn trả toàn bộ job. Không ghi nội dung, khóa ảnh hoặc dữ liệu thô vào thông báo lỗi, log, sự kiện hay webhook.
- Khi [đóng tài khoản](../../../tradie-kite-api/src/services/account-deletion.service.ts#L43), xóa bằng chứng và hàng ảnh liên kết của tổ chức cá nhân cùng giao dịch ẩn danh việc. Giữ lịch sử tổ chức khác và chứng từ tài chính. Dùng lại vòng đời tệp ảnh hiện tại. Không tạo bản sao R2 và không coi việc xóa liên kết là xác nhận đã xóa tệp vật lý.
- Migration mới theo hướng bổ sung, cập nhật journal và metadata theo quy ước kho. Không sửa migration cũ hoặc tự suy ra bằng chứng lịch sử. Áp dụng lược đồ trước API. Nếu cần lùi, tắt hai thao tác mới, giữ dữ liệu và quy trình xóa tài khoản tương thích. Không xóa bảng để hoàn tác.

**Đánh đổi** — Bằng chứng có thể đến sau hóa đơn và cần thêm một lần gửi. Bản đã lưu không chỉnh sửa trong đợt này. Đổi lại, client cũ tiếp tục hoàn tất việc như trước, trường hợp mất mạng có thể phục hồi và việc gửi lại không làm thay đổi chứng từ.

### Option B · Giữ số bảng hiện tại, thêm dữ liệu trực tiếp vào jobs

Có thể lưu mô tả và người ghi trên `jobs`, gắn nhãn trong `job_media`. Phải thay đồng loạt các truy vấn trả toàn hàng, gồm [phản hồi job](../../../tradie-kite-api/src/services/job.service.ts#L61), [lịch sử khách hàng](../../../tradie-kite-api/src/routes/customers/index.ts#L109) và [API đối tác](../../../tradie-kite-api/src/routes/partner/index.ts#L85). Một truy vấn mới có thể vô tình trả trường riêng. Chỉ dùng `job_media` cũng không biểu diễn được báo cáo chỉ có văn bản. Vì vậy đề xuất ngoại lệ một bảng ở A.

### Option C · Gộp vào lệnh hoàn tất

Ghi trạng thái và bằng chứng cùng lúc giúp tránh khoảng chờ khi có mạng. Khi ảnh đến sau lệnh trạng thái, cách này đòi hỏi thay thứ tự hàng đợi mobile và thay cả hai đường ghi trạng thái. Việc tải ảnh lỗi có thể giữ lại bước lập hóa đơn. Không chọn cho đợt API trước.

## 3. Pre-Decision Human Accessibility & UX Audit

**N/A — Backend/Infra only.** Đợt này không đổi màn hình, cử chỉ, bàn phím, vùng chạm hay chuyển động. API trả nhãn ảnh, văn bản, thời gian, trạng thái thiếu dữ liệu và mã lỗi có thể dịch. Khi đề xuất giao diện mobile sẽ kiểm tra riêng trình đọc màn hình, tiêu điểm, tương phản, vùng chạm và giảm chuyển động. Không yêu cầu chụp ảnh hay ký để hoàn tất việc.

## 4. Verification Plan

- [x] Kiểm tra migration mới với PostgreSQL cục bộ và quyền runtime bị giới hạn. Thử sai tổ chức, sai hồ sơ, hai việc cùng tổ chức, hai tổ chức cùng tài khoản, RLS thiếu ngữ cảnh và xóa tài khoản cá nhân.
- [x] Kiểm thử cả hai tiền tố. GET trước khi có bản ghi. PUT chỉ văn bản, chỉ ảnh sau, cả hai nhóm, 12 ảnh. Từ chối ảnh thứ 13, trùng tên, sai nhãn, sai khóa, URL, trường lạ, ảnh chưa tải và nội dung trống. Lỗi giữa chừng không để lại bản ghi một phần.
- [x] Mô phỏng `/sync` hoàn tất trước ảnh, phát hành hóa đơn trước PUT, mất phản hồi, gửi lại sau khi mở lại app, đảo thứ tự ảnh, hai thiết bị ghi đồng thời và hủy hóa đơn. Kiểm tra đúng một bản, không thay đổi thời gian, trạng thái, phiên bản việc, tiền hoặc số webhook.
- [x] Kiểm tra app cũ hoàn tất việc và lập hóa đơn khi không có bằng chứng. Đảm bảo danh sách, chi tiết khách, partner, liên kết theo dõi, hóa đơn công khai, AI, sự kiện và log không chứa nội dung bằng chứng. Không suy diễn chữ ký nghiệm thu.
- [x] Tại `packages/contracts` chạy `npm run type-check` và `npm run openapi:core`. Kiểm tra bản OpenAPI được xuất. Tại `tradie-kite-api` chạy `npm run type-check` và `npm test`. Tại gốc chạy `npm run check:migrations` và `npm run check:migration-immutability`. Ghi rõ bộ tích hợp thực chạy, không tính là đạt nếu bị bỏ qua.

### Kết quả triển khai API · TRAD-151

- Core đạt 417/417 kiểm thử trong 77 tệp, gồm 12 kiểm thử tích hợp và 4 kiểm thử hợp đồng mới. Không có kiểm thử bị bỏ qua. Type-check, xuất OpenAPI, kiểm tra an toàn migration và tính bất biến của migration cũ đều đạt. Chạy lại migration không tạo thêm bản ghi trong lịch sử migration.
- [Route đọc và ghi](../../../tradie-kite-api/src/routes/jobs/completion-proof.ts) gọi [dịch vụ lưu bằng chứng](../../../tradie-kite-api/src/services/job-completion-proof.service.ts). [Migration 0024](../../../tradie-kite-api/drizzle/0024_job_completion_proofs.sql) cần chạy trước khi triển khai API. [OpenAPI](../../../packages/contracts/openapi/core.openapi.json) chứa ví dụ yêu cầu và phản hồi.
- [Kiểm thử tích hợp](../../../tradie-kite-api/tests/integration/job-completion-proof.test.ts) dùng PostgreSQL 17.11, Redis 8.8 và tài khoản runtime giới hạn quyền trên máy cục bộ. R2 được mô phỏng. Đã thử trường hợp gửi muộn sau khi phát hành hóa đơn, gửi lặp, xung đột, lỗi giữa giao dịch, đổi hồ sơ và xóa tài khoản.
- [Kiểm thử hợp đồng](../../../tradie-kite-api/tests/unit/job-completion-proof.test.ts) đối chiếu dữ liệu mẫu OpenAPI với Zod. [Xử lý khóa ảnh](../../../tradie-kite-api/src/utils/job-photo-key.ts) giữ nguyên đường dẫn tệp cũ khi UUID việc dùng chữ hoa, đồng thời kiểm tra đúng tổ chức và việc. Ảnh mới dùng UUID viết thường.
- Chưa chạy trên môi trường dùng chung hoặc R2 thật. Chưa thay đổi app, đường ký nghiệm thu hoặc thanh toán.

## 5. Human Sign-off

- **Decision** `APPROVED` · Phương án A, bao gồm ngoại lệ B3 cho một bảng Core
- **Approver** Chủ dự án, xác nhận trực tiếp trong cuộc trò chuyện
- **Date approved** 2026-12-30
- **Notes / Attached conditions** “duyệt phương án A, triển khai API trước giúp tôi nhé” · Thay đổi mobile và tính năng khách hàng nằm ngoài lần duyệt này.
