# ADR-0162 · Ngày thu tiền mặt và hạn trả hóa đơn

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] **F06 · Thu tiền khi mất mạng.** Ghi nhận theo lúc thợ xác nhận đã nhận tiền. Giữ riêng giờ máy chủ ghi sổ. Chỉ yêu cầu kiểm tra lại nếu giờ sai, ở tương lai hoặc đã quá 30 ngày.
- [x] **F07 · Hạn trả.** Tính 7 ngày lịch từ lần phát hành đầu, kể cả nháp cũ. Hết ngày hạn theo múi giờ tổ chức, hóa đơn vẫn còn nợ mới chuyển sang nhóm quá hạn. Giữ hạn của hóa đơn đã phát hành.

## Serious impacts

- [x] **Lệch kỳ thu hoặc thu trùng.** Giữ tiền mặt chờ kiểm tra trên đúng hóa đơn, tiếp tục khóa thu và nhắc nợ. Gửi lại không thay ngày, số tiền hay số dòng thu đã ghi.
- [x] **Khách bị báo trễ sai ngày.** Áp dụng cùng ngày hạn cho thợ, khách và PDF. Không tự nhắc nợ, không sửa hồi tố chứng từ đã phát hành.

## Metadata

- **Ngày** · 30/12/2026 · TRAD-193 · [Audit F06 và F07](../qa/2026-12-30-provider-independent/README.md) · [Ca tái hiện](../qa/2026-12-30-provider-independent/checks.md)
- **Phạm vi** · Free/Solo, Core, hợp đồng API, app và phần ngày trên trang hóa đơn khách. Không mở rộng Business Panel hoặc tích hợp bên ngoài.
- **Đối chiếu** · [Phạm vi](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [sản phẩm](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [ngày theo tổ chức](../specs/2026-11-29-database-schema-review.md), [báo cáo](../specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md).

## 1. Context & Problem to Solve

Trong ca thử, thợ xác nhận A$110 lúc 23:59 ngày 30/06 tại Sydney. Hàng đợi gửi thời điểm đó nhưng Core ghi nhận lúc có mạng lại, 00:01 ngày 01/07. Báo cáo đưa tiền sang năm tài chính sau.

Nháp 10 ngày tuổi có thể đã hết hạn 3 ngày khi phát hành. Một hóa đơn khác trễ 13 ngày vẫn hiện Awaiting payment vì Core lọc theo trạng thái lưu. [ADR-0063](2026-12-21-invoice-and-customer-management-upgrade.md) đặt hạn mặc định 7 ngày khi phát hành. [ADR-0148](2026-12-30-mobile-compact-lists.md) yêu cầu app dùng trạng thái từ Core.

## 2. Proposed Options & Trade-offs

### A · Dùng dữ liệu hiện có, tính quá hạn khi đọc (đề xuất)

**F06.** Với `RECORD_CASH_PAYMENT` và `PAY_INVOICE` bằng tiền mặt qua `/sync`, dùng `payload.timestamp` đã có từ lần xác nhận đầu làm `paidAt`. Giữ giờ máy chủ trên bút toán và sự kiện. Kiểm tra giao dịch đã thành công trước khi kiểm tra lại ngày. Với máy cũ thiếu hẳn trường này, giữ giờ máy chủ như trước. Thu trực tuyến, chuyển khoản và thẻ giữ quy tắc hiện hành.

Nếu mốc gửi lên sai định dạng, ở tương lai hoặc cũ hơn 30 ngày, Core chỉ báo lỗi riêng cho khoản đó. App giữ nguyên mục trong hàng đợi và cho kiểm tra ngay trên hóa đơn qua Offline & sync. Dùng lại bộ chọn ngày giờ và xác nhận hiện có. Cho xác nhận lại ngày cũ hợp lệ, yêu cầu sửa giờ sai hoặc tương lai. Hủy vẫn giữ mục. Chỉ gửi lại sau khi kiểm tra đúng hồ sơ, hóa đơn và số tiền. Mốc 30 ngày là ngưỡng đề xuất để hỏi lại, không phải hạn xóa dữ liệu. Đồng hồ lệch trong khoảng hợp lệ vẫn có thể cho ngày sai.

Giữ cách chia kỳ của [báo cáo thuế theo tổ chức](2026-12-28-expense-tax-completion.md) và doanh thu theo Sydney. Giữ khóa chờ đồng bộ của [ADR-0149](2026-12-30-mobile-field-ux.md) và so khớp số dư của [ADR-0157](2026-12-30-mobile-invoice-balance-and-create-retries.md).

**F07.** Nháp mới chưa có hạn. App không hỗ trợ đặt hạn riêng, vì vậy coi hạn trên nháp cũ do hệ thống tự gán. Khi phát hành lần đầu, chốt ngày phát hành và hạn theo ngày địa phương của tổ chức, bỏ PDF nháp khỏi bộ nhớ đệm. Ví dụ phát hành 01/07, đến hết 08/07 vẫn đúng hạn, từ 09/07 mới quá hạn. Phát hành lại không gia hạn. Giữ chứng từ đã phát hành và luồng thu trực tiếp từ nháp.

Core tính trạng thái trước khi lọc, cộng số còn nợ và phân trang. Chỉ xét `SENT` hoặc `OVERDUE` còn dư nợ. Nếu thiếu hạn, giữ trạng thái hiện có. Loại nháp, đã trả và đã hủy. Dùng cùng kết quả ở danh sách, chi tiết, hồ sơ khách, job và liên kết công khai. App giữ kết quả đồng bộ gần nhất khi mất mạng. Ngày hiển thị, số ngày trễ, lọc ngày, trang khách và PDF tạo lại cần khớp múi giờ tổ chức. Giữ quy tắc số tiền và quyền ở [ADR-0119](2026-12-28-invoice-correctness-and-customer-ledger.md) và [ADR-0122](2026-12-28-invoice-payment-links-and-receipts.md).

Cập nhật Core trước app và trang khách. Bổ sung thông tin ngày và lỗi đồng bộ vào hợp đồng hiện có. App cũ có thể chỉ báo lỗi chung cho giờ cần kiểm tra. Không thêm bảng, tác vụ định kỳ, màn hình, thư viện hay dịch vụ.

### B · Dùng giờ đồng bộ và chạy tác vụ đổi trạng thái mỗi đêm

Cách này vẫn ghi sai kỳ nhận tiền và có thể bỏ sót hóa đơn nếu tác vụ chạy muộn. Dùng thời điểm xác nhận và tính theo ngày khi đọc tránh cả hai vấn đề.

## 3. Pre-Decision Human Accessibility & UX Audit

- **Ngữ nghĩa** · VoiceOver và TalkBack đọc được mã hóa đơn, số tiền, ngày và trạng thái chờ kiểm tra hoặc quá hạn. Dùng chữ cùng màu trạng thái, báo lỗi đúng mục, tránh đọc lặp.
- **Điều hướng** · Giữ thứ tự đọc, tiêu điểm rõ và thao tác bàn phím. Đóng bộ chọn bằng Hủy, Back hoặc Escape khi có, trả tiêu điểm về nơi mở. Hủy không ghi tiền.
- **Hiển thị** · Giữ token AA, tương phản 4,5:1 cho chữ thường và 3:1 cho chữ lớn, điều khiển. Vùng chạm tối thiểu 44 × 44, ưu tiên 48 × 48. Chữ 200% xuống dòng, tôn trọng giảm chuyển động.

## 4. Verification Plan

- [x] A$110 qua nửa đêm 30/06 và cuối quý. Đối chiếu báo cáo, giờ khóa sổ, gửi lại, giờ sai hoặc quá 30 ngày và ngày đổi giờ mùa hè. Kiểm tra tiền mặt chờ đồng bộ, đổi mã tạm, hủy và mất phản hồi.
- [x] Nháp cũ, phát hành lại, đúng ngày hạn và sau hạn ở các múi giờ khác nhau. So sánh danh sách, lọc trước phân trang, chi tiết, số dư, PDF và trang khách. Thử đã trả một phần, nháp, đã hủy và đã trả đủ.
- [x] TRAD-194 · [Kết quả kiểm thử và ảnh](../qa/2026-12-30-cash-and-invoice-dates/index.html). Type-check, 519 kiểm thử Core, 947 kiểm thử app, lint app và web, build web. Máy ảo iOS, chữ lớn, bàn phím và cây trợ năng của trang khách. Dữ liệu mô phỏng, không gửi tin hay thu tiền thật.
- [ ] Thử trên thiết bị thật, VoiceOver và TalkBack trước phát hành.

## 5. Human Sign-off

- **Decision** · `APPROVED`
- **Approver** · Chủ dự án
- **Date approved** · 30/12/2026
- **Phạm vi** · “Duyệt A, sửa cả F06 và F07” theo đề xuất tại `c552cd7`.
