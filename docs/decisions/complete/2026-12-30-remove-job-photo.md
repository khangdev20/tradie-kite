# ADR-0151 · Gỡ từng ảnh khỏi công việc

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Trong **Job detail → Photos** trên iOS và Android, chạm ảnh để xem lớn, chọn **Remove from job** rồi xác nhận **Remove** hoặc **Cancel**. Chỉ gỡ ảnh đang xem.
- [x] Cho hủy ảnh còn chờ gửi ngay trên máy, kể cả khi ngoại tuyến. Với ảnh đã đồng bộ, yêu cầu kết nối và chỉ báo thành công khi Core xác nhận.
- [x] Bổ sung `DELETE /api/v1/jobs/{id}/photos/{name}` để gỡ liên kết. Giữ nguyên thư viện trên điện thoại, tệp gốc trong kho riêng và ảnh đã lưu làm bằng chứng hoàn tất.

## Serious impacts

- [x] Thợ có thể mất ảnh duy nhất chụp trong app. Hiển thị ảnh trước khi xác nhận và cảnh báo khi thao tác sẽ bỏ bản chờ gửi. Không hứa khôi phục ảnh. Hủy giữ nguyên dữ liệu.
- [x] Ảnh có thể được lưu làm bằng chứng cùng lúc người khác gỡ. Kiểm tra liên kết bằng chứng khi đang khóa bản ghi công việc. Từ chối gỡ và giải thích lý do nếu ảnh được bảo vệ.
- [x] Đổi tổ chức, đồng bộ hoặc tải lại có thể làm thay đổi thứ tự ảnh. Xác thực hồ sơ, tổ chức, việc và định danh ảnh trước khi thực hiện. Không dùng vị trí trong lưới làm định danh.

## Metadata

- **Date created** 2026-12-30
- **Tracking** TRAD-164
- **Scope of impact** `tradie-kite-app`, `tradie-kite-api`, `packages/contracts`. Dùng nhóm route và bảng hiện có. Không thêm dịch vụ, quyền truy cập thư viện, bảng dữ liệu hoặc thay đổi web.
- **Related spec** [Ảnh công việc và chế độ ngoại tuyến](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md#group-b-jobs-and-scheduling), [bố cục mobile](../../specs/2026-12-25-mobile-construction-style.md), [giao diện native](../../specs/2026-12-02-ui-native-package.md), [Job detail](../../design/JobDetail.dc.html).
- **Related decisions** [0015 · Phạm vi](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [0054 · Kho riêng](../2026-12-11-r2-private-media-and-short-lived-invoice-pdf.md), [0127 · Ngoại tuyến](2026-12-29-offline-subscription-and-review.md), [0147 · Bằng chứng hoàn tất](2026-12-30-job-completion-proof-api.md), [0150 · Chọn và chụp ảnh](2026-12-30-job-photo-camera-and-library.md).

## 1. Context & Problem to Solve

Người dùng đã thêm được ảnh trên iPhone nhưng không thể sửa khi chọn nhầm. [JobPhotos](../../../tradie-kite-app/src/screens/jobs/JobPhotos.tsx) chỉ lưu URI để xem và đóng ảnh. [Hàng đợi](../../../tradie-kite-app/src/hooks/useOfflineQueue.ts) có thể bỏ một mục cục bộ. [Core](../../../tradie-kite-api/src/routes/jobs/photos.ts) chỉ có PUT và GET cho ảnh công việc. Nếu chỉ ẩn ảnh trên máy, ảnh có thể hiện lại ngay khi tải việc từ máy chủ và vẫn chiếm một trong 12 chỗ.

## 2. Proposed Options & Trade-offs

### Option A · Gỡ từng ảnh sau khi xác nhận (đã duyệt)

1. Giữ luồng chạm ảnh hiện có. Thêm nút **Remove from job** dễ thấy trong màn xem, tách khỏi nút đóng. Xác nhận nêu rõ ảnh sẽ được gỡ khỏi việc và ảnh gốc trong Photos vẫn còn nếu có. Cho thử tải lại và gỡ đúng ảnh ngay cả khi bản xem trước không tải được. Dịch theo en-AU và zh-Hans.
2. Với ảnh còn chờ, đối chiếu mã mục và chủ sở hữu rồi bỏ đúng mục cùng bản ảnh cục bộ. Nếu đang gửi, chặn thao tác trùng, chờ kết quả rồi làm mới. Khi mất phản hồi, đối chiếu lại với Core trước khi khẳng định đã gỡ ảnh trên máy chủ. Nếu trạng thái đã thay đổi, yêu cầu chọn lại đúng ảnh. Không gửi lệnh gỡ ảnh khác thay thế.
3. Với ảnh đã tải, gửi DELETE qua phiên đang hoạt động. Trong giao dịch, xác nhận quyền trên việc, khóa hàng `jobs` cùng thứ tự với [quy trình ghi bằng chứng](../../../tradie-kite-api/src/services/job-completion-proof.service.ts), tìm khóa đã lưu bằng [quy tắc tên ảnh](../../../tradie-kite-api/src/utils/job-photo-key.ts) và kiểm tra `job_media`. Trả xung đột nếu ảnh thuộc bằng chứng đã ghi. Gỡ đúng phần tử trong `jobs.photos`, giữ thứ tự các ảnh còn lại. Gửi lại yêu cầu sau khi đã gỡ phải an toàn. Không nhận URL, đường dẫn kho hoặc mã tổ chức do client tự chọn để xóa tệp.
4. Khi thành công, loại ảnh khỏi lưới, bản lưu công việc và bộ nhớ đệm của đúng hồ sơ. Giải phóng chỗ trong giới hạn 12 ảnh. Không cho phản hồi cũ ghi lại ảnh vừa gỡ. Mất mạng hoặc lỗi máy chủ thì giữ trạng thái có thể thử lại và giải thích bằng chữ. Không tự xếp hàng lệnh xóa có thể chạy muộn sau khi người dùng thêm lại ảnh.
5. Cập nhật mô tả hợp đồng và kiểm thử. Triển khai API trước app. Giữ khả năng đọc của client cũ. Không sửa hóa đơn, chữ ký, bản ghi nghiệm thu, ảnh tài liệu hoặc tệp của ứng dụng Photos.

**Đánh đổi** Thêm một lần xác nhận để tránh gỡ nhầm. Ảnh đã đồng bộ cần mạng để kiểm tra bằng chứng hiện tại. Tệp riêng trên R2 vẫn theo vòng đời lưu trữ hiện có. Sau khi gỡ, route đọc ảnh của việc không còn trả ảnh đó. Tính năng này không cam kết xóa vĩnh viễn mọi bản sao.

### Option B · Chỉ bỏ ảnh chờ gửi trên máy

Ít thay đổi hơn nhưng ảnh thường đã đồng bộ khi người dùng mở lại màn xem. Phương án này không giải quyết được trường hợp chọn nhầm khi đang có mạng.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Nút có nhãn rõ, đọc số thứ tự ảnh và trạng thái chờ, đang xử lý hoặc bị khóa. VoiceOver và TalkBack đọc tiêu đề xác nhận, hệ quả, hai lựa chọn và thông báo lỗi hoặc thành công. Không dựa riêng vào màu đỏ hoặc biểu tượng.

### 3.2. Keyboard & Navigation

- Giữ tiêu điểm trong hộp xác nhận. Ưu tiên hủy khi mở. Hỗ trợ Tab, Enter/Space, Escape, Back và cử chỉ thoát. Đóng hộp không tự xác nhận. Khi hủy, trả tiêu điểm về nút gỡ. Khi thành công, về ảnh kế bên hoặc tiêu đề Photos nếu đã hết ảnh.

### 3.3. Visual, Cognitive & Motor

- Dùng token sáng và tối, tương phản WCAG AA tối thiểu 4,5:1 cho chữ thường và 3:1 cho chữ lớn cùng thành phần giao diện. Vùng chạm mới tối thiểu 48 × 48 pt/dp, thành phần dùng chung tối thiểu 44 × 44. Chừa vùng an toàn, cho phép tăng cỡ chữ và cuộn. Tôn trọng Reduce Motion. Không bắt buộc vuốt hoặc nhấn giữ.

## 4. Verification Plan

- [x] Kiểm tra chọn đúng ảnh giữa nhiều ảnh, hủy, bấm lặp, ảnh lỗi, ảnh cuối, thêm lại sau mốc 12, đổi việc hoặc hồ sơ và mở lại app sau khi hủy ảnh chờ ngoại tuyến.
- [x] Thử hủy mục chờ trước khi kết nối lại, đang tải, lỗi mạng, mất phản hồi, tải lại đồng thời và dữ liệu cũ trong bộ nhớ đệm. Chỉ dùng ảnh thử nghiệm.
- [x] Kiểm thử API với hai tổ chức và hai việc, quyền truy cập, tên tệp sai, gửi lặp, GET sau khi gỡ, bảo toàn ảnh khác, trường hợp ghi bằng chứng đồng thời và xung đột với ảnh được bảo vệ.
- [x] Chạy type-check và xuất OpenAPI ở contracts, type-check và test ở API, type-check, lint và Jest tuần tự ở app. Kiểm tra chữ lớn, nhãn trợ năng, bàn phím, vùng chạm và giảm chuyển động trên máy giả lập.

### Kết quả ngày 30/12/2026

- Contracts xuất OpenAPI thành công. API qua 440/440 bài kiểm thử trên PostgreSQL riêng với quyền hạn chế. App qua 873/873 bài kiểm thử, lint có 0 lỗi và 11 cảnh báo ở các tệp ngoài phạm vi thay đổi. Cả ba gói qua type-check.
- iOS Simulator và Android Emulator dùng màn Job detail thật với API cục bộ, dữ liệu mẫu và kho tệp mô phỏng. Đã thử chọn từ thư viện iOS, chụp bằng camera giả lập Android, xác nhận, hủy, chặn ảnh bằng chứng, hủy ngoại tuyến và mở lại app. Đã kiểm tra tiêu điểm TalkBack khi hủy và sau khi gỡ, Back, Escape, Tab và Enter trên Android. Nút gỡ cao tối thiểu 52 pt/dp. iOS đã kiểm tra nhãn qua Maestro và bật giảm chuyển động. Chưa kiểm tra giọng đọc VoiceOver trên máy thật.
- Đã build Debug cho hai nền tảng, cài cập nhật và mở app trên iPhone 13 Pro Max. Chỉ kiểm tra thông tin tệp để xác nhận dữ liệu ứng dụng còn trên máy. Không thao tác với ảnh cá nhân. Ảnh kiểm thử và báo cáo lưu ở TRAD-164. Chưa phát hành lên production.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Người dùng trong phiên làm việc này
- **Date approved** 2026-12-30
- **Notes / Attached conditions** Người dùng xác nhận “Duyệt A, triển khai trên iOS, Android và API”.
