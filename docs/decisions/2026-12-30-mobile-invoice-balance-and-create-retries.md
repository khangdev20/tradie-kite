# ADR-0157 · F04 Thu đúng số còn nợ và F05 thử lại một lần lưu

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] **F04** · Core trả số đã thu. App hiển thị và xác nhận đúng số còn nợ. Nếu số dư đã đổi, dừng trước khi ghi thu và yêu cầu xem lại.
- [x] **F05** · Dùng một khóa cho mỗi lần tạo job hoặc khách. Khi mất phản hồi, thử lại cùng thao tác chỉ tạo một bản ghi và tính hạn mức một lần.

## Serious impacts

- [x] Thợ có thể yêu cầu khách trả lại phần đã trả. Core đối chiếu ngay trong giao dịch, giữ khoản tiền mặt chờ đối soát khi có xung đột và bảo toàn tổng gốc, GST, biên nhận.
- [x] Thử lại có thể tạo trùng hoặc gộp nhầm hai việc thật. Tách khóa theo tổ chức, hồ sơ và loại thao tác. Lần tạo mới có chủ ý luôn có khóa mới.

## Metadata

- **Ngày** · 30/12/2026 · TRAD-180 · [Kết quả F04 và F05](../qa/2026-12-30-provider-independent/README.md) · [Ca tái hiện](../qa/2026-12-30-provider-independent/checks.md)
- **Phạm vi** · Core API, hợp đồng và app Free/Solo. Giữ [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) và [ADR-0149](2026-12-30-mobile-field-ux.md). [ADR-0156](2026-12-30-business-panel-operations.md) áp dụng riêng cho Panel.
- **Đối chiếu** · [Dữ liệu và khóa](../specs/2026-11-29-database-schema-review.md), [thao tác thu tiền](../specs/2026-12-25-mobile-construction-style.md), [công nợ](2026-12-28-invoice-correctness-and-customer-ledger.md), [đồng bộ](complete/2026-12-29-offline-subscription-and-review.md), [Tap to Pay](2026-12-29-tap-to-pay-recovery.md).

## 1. Context & Problem to Solve

Trong dữ liệu thử, hóa đơn A$110 đã nhận A$30 vẫn hiện A$110 ở bước xác nhận dù sổ chỉ ghi thêm A$80. Hai lần gửi cùng yêu cầu tạo trực tiếp trả hai ID. Đường đồng bộ job đã có cơ chế chống lặp.

## 2. Proposed Options & Trade-offs

### A · Dùng lại giao dịch và màn hình hiện có (đề xuất)

**F04** · Bổ sung `paidCents` khi đọc hóa đơn, kể cả từ job và khách. Tính số còn thu bằng cent, tối thiểu bằng 0. Today, Invoices, Earnings và Customers dùng cùng quy tắc cho công nợ. Tách số cần thu khỏi tổng chứng từ. Giữ điều kiện tính nợ hiện tại, loại hóa đơn đã trả hoặc đã hủy. Không thêm chức năng nhập khoản thu một phần.

App gửi `expectedAmountCents` khi ghi thu thủ công, đồng bộ tiền mặt và bắt đầu Tap to Pay. Core tự tính lại trong lúc khóa hóa đơn. Nếu lệch, trả 409 hoặc báo xung đột cho mục đồng bộ, giữ lại để kiểm tra. Không tự đổi số tiền rồi gửi lại. Giữ xử lý gửi lặp của giao dịch đã hoàn tất. Với bản cũ thiếu trường này, giữ cách xử lý cũ khi chưa thu gì và chặn ghi mới nếu đã thu một phần. Cập nhật Core trước app.

**F05** · Nhận `Idempotency-Key` tùy chọn (1–128 ký tự) trên `POST /jobs` và `POST /customers`. Khóa và dữ liệu chuẩn hóa giống nhau trả 201 với cùng ID. Cùng khóa khác nội dung trả 409. Dùng lại [giao dịch tạo job](../../tradie-kite-api/src/services/job.service.ts) của `CREATE_JOB`. Với khách, lưu khóa, dấu kiểm tra nội dung và ID trong cùng giao dịch bằng bảng `idempotency_keys`. Kiểm tra quyền khi đọc lại. Giữ tương thích cho bản cũ thiếu khóa, vốn chưa được bảo vệ khi thử lại.

New Job, Quick Job và biểu mẫu tạo khách giữ khóa cùng lần lưu chưa rõ kết quả theo hồ sơ trên máy. Thử lại sau khi mở app hoặc chuyển job sang hàng đợi dùng lại đúng khóa và dữ liệu ban đầu, kể cả giờ hẹn. Xóa trạng thái chờ khi thành công. Không tự gộp theo tên, số điện thoại hay nội dung giống nhau. Giữ nguyên sửa khách và các tích hợp ngoài. Không thêm bảng, dịch vụ hoặc hàng đợi mới.

### B · Chỉ sửa app

Ít thay đổi hơn nhưng app thiếu số đã thu và không thể biết Core đã lưu thành công khi mất phản hồi. Khóa nút chỉ ngăn bấm lặp trong cùng màn hình.

## 3. Pre-Decision Human Accessibility & UX Audit

- **Ngữ nghĩa** · Nêu rõ tổng, số còn thu bằng AUD, trạng thái đang lưu và lỗi bằng chữ trong hộp thoại hiện có. VoiceOver và TalkBack đọc đúng số vừa xác nhận và lý do cần xem lại.
- **Điều hướng** · Giữ thứ tự bàn phím và tiêu điểm trong hộp thoại, hỗ trợ Back hoặc Escape khi có, trả tiêu điểm về nút mở khi đóng.
- **Hiển thị và thao tác** · Thử chữ 200%, tương phản AA 4,5:1 cho chữ thường và 3:1 cho chữ lớn hoặc điều khiển. Vùng chạm tối thiểu 44 × 44, ưu tiên 48 × 48. Giữ giảm chuyển động và không dựa riêng vào màu.

## 4. Verification Plan

- [x] F04 · Dữ liệu thử cho hóa đơn A$110 đã nhận A$30 còn A$80 trên các màn công nợ và xác nhận. Đã thử thay đổi số dư, hóa đơn đã trả hoặc hủy, yêu cầu từ bản cũ, chữ ký chờ và gửi lại. Sổ ghi thêm đúng một khoản A$80.
- [x] F05 · Đã thử hai yêu cầu đồng thời, mất phản hồi ở job thứ 30 của Free, mở lại, hết phiên, chuyển sang hàng đợi, trùng khóa khác nội dung, đổi hồ sơ và tạo mới có chủ ý.
- [x] TRAD-181 · Trên PostgreSQL và Redis tách biệt, Core đạt 500/500 kiểm thử, app đạt 908/908. Type-check hợp đồng, Core và app, build Core và tạo lại OpenAPI đều đạt. Lint app còn 11 cảnh báo cũ, 0 lỗi. Đã kiểm tra nhãn số dư và chữ lớn bằng kiểm thử tự động.
- [ ] Trên thiết bị thật, thử VoiceOver và TalkBack, chữ 200%, tiêu điểm sau khi đóng hộp thoại và khôi phục lần lưu khi mở lại app. Tap to Pay mới thử với dịch vụ mô phỏng.

**Khi triển khai** · Cập nhật Core trước app. App cũ thiếu khóa tạo vẫn có thể lưu trùng khi gửi lại. Với hóa đơn đã thu một phần, Core từ chối ghi thu mới nếu thiếu số tiền đã xác nhận. Khi phiên tự hết hạn, lần lưu chưa rõ kết quả vẫn dành cho đúng hồ sơ. Đăng xuất chủ động sẽ xóa lần lưu đó.

## 5. Human Sign-off

- **Decision** · `APPROVED`
- **Approver** · Chủ dự án
- **Date approved** · 30/12/2026
- **Phạm vi** · “Duyệt A, sửa cả F04 và F05” trong cuộc trò chuyện sau khi xem phương án tại `c616115`. Theo dõi triển khai tại TRAD-181.
