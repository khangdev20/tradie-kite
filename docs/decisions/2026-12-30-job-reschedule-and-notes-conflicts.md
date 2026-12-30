# ADR-0159 · F09 và F10 khi hai máy cùng sửa một công việc

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] **F09** · Chỉ dời ca đã có lịch, còn `UPCOMING` và đúng phiên bản vừa xem. Nếu người khác đã dời, hiển thị lịch mới và giữ giờ đang chọn để thợ quyết định lại.
- [x] **F10** · Lưu ghi chú khi bản gốc còn khớp. Nếu hai bản khác nhau, giữ cả hai và cho thợ chọn ngay trong **Job Detail**. Nội dung giống nhau được tính là đã lưu.

## Serious impacts

- [x] Thợ có thể đi nhầm giờ hoặc dời một ca đã bắt đầu. Core kiểm tra trạng thái và phiên bản ngay trong lệnh ghi. App chỉ báo thành công sau khi xác minh, không tự gửi lại giờ mới.
- [x] Ghi chú tại công trình có thể bị mất hoặc lộ sang hồ sơ khác. Giữ bản trên máy theo hồ sơ, ẩn nội dung trong danh sách đồng bộ và xác nhận trước khi bỏ hoặc thay thế một bản.
- [x] App cũ thiếu điều kiện ghi sẽ phải cập nhật để dời lịch hoặc giải quyết ghi chú khác nhau. Triển khai Core trước, giữ lại các mục chưa xử lý.

## Metadata

- **Ngày** · 30/12/2026 · TRAD-184 · [Ca F09 và F10](../qa/2026-12-30-provider-independent/checks.md) · [Thứ tự ưu tiên](PRIORITIES.md)
- **Phạm vi** · Core API, hợp đồng và app Free/Solo. Dùng lại [ADR-0123](2026-12-28-calendar-offline-xero-and-release.md), [ADR-0149](2026-12-30-mobile-field-ux.md) và [ADR-0127](complete/2026-12-29-offline-subscription-and-review.md) trong giới hạn [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md).
- **Đối chiếu** · [Job Detail](../specs/2026-12-25-mobile-construction-style.md), [đồng bộ](../specs/2026-11-29-database-schema-review.md), [đặc tả sản phẩm, nhóm G](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md).

## 1. Context & Problem to Solve

Hai lần dời cùng ca đều trả 200. Một lệnh cũ còn dời được ca đang làm. Với ghi chú, đặc tả hiện cho phép lần ghi đến sau cùng thắng. Khi máy A có mạng lại, bản cũ từ A có thể xóa mất ghi chú trên máy B. F10 cần thay quy tắc này cho ghi chú công việc.

## 2. Proposed Options & Trade-offs

### A · Kiểm tra đúng dữ liệu vừa xem (đề xuất)

**Lịch.** App gửi `expectedVersion` của ca đang sửa qua `PATCH /jobs/:id/reschedule`. Core kiểm tra tổ chức, ca đã hẹn, trạng thái và phiên bản khi cập nhật, tăng `jobs.version` một lần. Thiếu phiên bản thì từ chối ghi. Nếu nhận 409, đọc lại công việc, giữ giờ đã chọn khi ca còn dời được và yêu cầu xác nhận lại. Nếu mất phản hồi, đọc lại trước khi kết luận. Giữ ngày trên thiết bị, thời lượng và quy tắc không tự báo cho khách.

**Ghi chú.** Cả `PATCH /jobs/:id`, `PATCH /jobs/:id/notes` và `UPDATE_NOTES` dùng chung một kiểm tra trong Core. Gửi `baseNotes` là nội dung gốc cùng `notes` là bản sửa. Nếu đích đã giống bản trên Core, trả thành công. Nếu bản gốc khác hoặc không biết bản gốc, giữ nguyên Core và báo `NOTES_CONFLICT` (409 hoặc lỗi riêng của mục đồng bộ). Phân biệt ghi chú trống với trường bị thiếu. Không tăng phiên bản dùng cho chuyển trạng thái, không dựa vào đồng hồ thiết bị.

**Khi có xung đột.** Giữ bản máy trong hàng đợi hiện có theo hồ sơ, ngừng tự thử mục này. Các mục khác vẫn chạy. **Offline & sync** dẫn về **Job Detail**. Tại **Notes**, so sánh bản máy với bản mới đọc từ Core. Thợ chọn dùng bản trên Core hoặc lưu bản máy sau khi xác nhận. Nếu Core đổi lần nữa thì kiểm tra lại. Khi sửa nhiều lần, giữ bản gốc đầu tiên và chỉ bỏ đúng lần lưu đã xác nhận. Giữ cơ chế nháp hiện tại cho lỗi mạng và quyền.

Đổi lại, một lần lưu có thể gửi thêm tối đa một bản ghi chú gốc. Không thêm bảng, bộ đếm phiên bản, lịch sử, màn hình, thư viện hay nhà cung cấp.

### B · Đọc lại trước khi lưu hoặc dùng phiên bản chung

Đọc lại vẫn để hở khoảng thời gian giữa đọc và ghi. Dùng chung phiên bản cho cả ghi chú và trạng thái có thể chặn lệnh bắt đầu hoặc hoàn tất đang chờ dù hai người sửa hai trường khác nhau.

## 3. Pre-Decision Human Accessibility & UX Audit

- **Ngữ nghĩa** · Thông báo bằng chữ khi lịch hoặc ghi chú thay đổi. VoiceOver và TalkBack đọc được giờ hiện tại, giờ đã chọn, tên từng bản và tác dụng của mỗi nút, kể cả khi một bản trống.
- **Điều hướng** · Theo thứ tự đọc, giữ tiêu điểm trong xác nhận, hỗ trợ hủy bằng Back hoặc Escape khi có và trả tiêu điểm về thao tác mở. Hủy không làm mất bản nào.
- **Hiển thị và thao tác** · Chữ 200% xuống dòng, nội dung dài cuộn được. Giữ tương phản AA 4,5:1 cho chữ thường, 3:1 cho chữ lớn và điều khiển. Vùng chạm tối thiểu 44 × 44, ưu tiên 48 × 48. Giữ giảm chuyển động.

## 4. Verification Plan

- [x] Hai yêu cầu cùng phiên bản chỉ thành công một lần. Thử ca đang làm, hủy, hoàn tất, mất phản hồi và lịch vừa đổi.
- [x] Thử hai bản khác nhau, trùng nội dung, xóa trắng, dữ liệu cũ, sửa trong lúc gửi, đổi ID tạm, mở lại, đổi hồ sơ và chuỗi đổi trạng thái.
- [x] TRAD-185 · [Báo cáo và ảnh kiểm thử](../qa/2026-12-30-job-edit-conflicts/index.html). Trên dữ liệu tách biệt, Core đạt 512/512, app 935/935. Type-check, build Core và tạo lại OpenAPI đạt. Lint app có 11 cảnh báo cũ, 0 lỗi.
- [x] Trên máy ảo iPhone 13 Pro Max với API mô phỏng, lịch hiện tại đổi sang 11 giờ, lựa chọn 8 giờ vẫn còn. Hủy xác nhận giữ cả hai ghi chú. Thử chọn từng bản và đổi cỡ chữ khi màn hình đang mở.
- [ ] Thử hai máy thật, bàn phím ngoài, VoiceOver và TalkBack. Chưa triển khai lên môi trường phục vụ.

**Phạm vi đã kiểm tra** · Core phải lên trước app. Phiên bản dùng chung cho lịch và trạng thái của job. Ghi chú so sánh riêng với nội dung ban đầu. Thao tác phân công thợ qua Business Panel vẫn có thể đổi ngày mà không tăng phiên bản, nằm ngoài phạm vi Free/Solo của quyết định này.

## 5. Human Sign-off

- **Decision** · `APPROVED`
- **Approver** · Chủ dự án
- **Date approved** · 30/12/2026
- **Phạm vi** · “Duyệt A, sửa cả F09 và F10” sau khi xem đề xuất tại `89e34f9`. Triển khai tại TRAD-185.
