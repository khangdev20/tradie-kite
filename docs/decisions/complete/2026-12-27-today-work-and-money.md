# ADR-0099 — Tiến độ công việc và tiền cần thu trên Today

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Hiển thị Jobs today, Outstanding và Collected today. Outstanding chỉ cộng hóa đơn SENT và OVERDUE của doanh nghiệp hiện hành, không giới hạn ngày. Collected today là tiền đã thanh toán trong ngày.
- [x] Tách số việc khỏi hai khoản tiền. Đặt Outstanding và Collected today cạnh nhau trên nền màn hình, sau đó là hàng Jobs today gắn với tiến độ. Bỏ khung bo, vạch dọc và ba chevron. Giữ cả ba lối tắt.

## Serious impacts

- [x] Thợ có thể hiểu khoản chưa thu chỉ thuộc hôm nay. Chỉ gắn today với số việc và số tiền đã thu. Tách nhãn khỏi tiêu đề lịch. Đối chiếu với To collect của Invoices.
- [x] App mới gặp API cũ có thể báo sai số tiền. Nếu thiếu số liệu, hiển thị dấu gạch và đọc “Unavailable”, vẫn cho mở Invoices. Không chuyển số hóa đơn thành tiền hoặc tự điền 0.

## Metadata

- **Date created** 2026-12-27
- **Scope** DashboardScreen và GET /tradies/dashboard. Không đổi schema DB, PDF, web hay StatStrip dùng ở nơi khác.
- **Related** [ADR-0015](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0067](2026-12-21-today-dashboard-comprehensive-upgrade.md), [ADR-0091](../2026-12-26-activity-lists.md), [Today](../../specs/2026-12-25-mobile-construction-style.md).

## 1. Context & Problem to Solve

To invoice đang đếm cả bản nháp. Expected đang hiển thị tiền đã thu. Ba ô ngang nhau khiến số việc lặp với tiến độ và số tiền dài thiếu chỗ. Người dùng đã duyệt ba chỉ số và muốn thiết kế giản dị hơn.

## 2. Proposed Options & Trade-offs

Đề xuất dùng cùng cách trình bày hai cột tiền như Invoices. Số tiền căn trái dưới nhãn, Outstanding đậm hơn, không dùng màu báo quá hạn cho toàn bộ công nợ. Dùng một đường mảnh ngăn với Jobs today. Khi có lịch, hiển thị số việc hoàn thành trên tổng số, kèm thanh tiến độ sẵn có. Khi trống chỉ hiện 0. Tự xếp dọc khi số tiền dài hoặc chữ lớn. Giữ thẻ việc đang làm nổi bật nhất. Giữ ba cột sẽ tiết kiệm chiều cao lúc không có việc nhưng khó đọc với số tiền dài.

Thêm outstanding_cents vào truy vấn tổng hợp hiện có với cùng điều kiện orgId và trạng thái như Invoice List. Giữ pending_invoices cho Review invoices và các client cũ. Dùng estimated_revenue_today_cents cho Collected today vì trường này đã cộng hóa đơn PAID theo paid_at trong ngày Australia/Sydney. Không tải thêm danh sách hoặc cộng trên một trang dữ liệu.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Ba nút đọc nhãn, giá trị, đơn vị AUD và đích điều hướng. Gộp tiến độ với Jobs today, tránh đọc lặp. Phân biệt giá trị thiếu và 0.

### 3.2. Keyboard & Navigation

Giữ thao tác mở Invoices, Earnings và Jobs. Focus theo thứ tự hiển thị, có phản hồi khi nhấn và focus rõ. Không thêm sheet.

### 3.3. Visual, Cognitive & Motor

Đảm bảo tương phản chữ thường 4,5:1, chữ lớn và thành phần đồ họa 3:1. Vùng nhấn tối thiểu 48 × 48. Hỗ trợ chữ lớn, giữ đủ chữ số và phần lẻ. Không thêm chuyển động. Tôn trọng Reduce Motion.

## 4. Verification Plan

Kiểm tra cách ly doanh nghiệp, các trạng thái hóa đơn, ngày thanh toán, hóa đơn không có hạn, giá trị 0 và API cũ. Thử ba nút, tiến độ, lỗi từng nguồn, chữ lớn và hai chế độ màu. Chạy type-check và test API, type-check, lint và Jest --runInBand trên mobile.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Người dùng — “duyệt nhé, triển khai giúp tôi nhé”
- **Date approved** 2026-12-27

## 6. Kết quả kiểm tra

- [Có việc](../../design/assets/adr-0099/active.png), [không có việc](../../design/assets/adr-0099/empty.png), [số tiền dài](../../design/assets/adr-0099/wide.png) và [chữ lớn](../../design/assets/adr-0099/large.png) trên iOS Simulator với dữ liệu mẫu.
- Đối chiếu công thức Outstanding và To collect trên bộ dữ liệu cục bộ có đủ năm trạng thái, hóa đơn không có hạn và ba doanh nghiệp. Tổng tương ứng là $535.98, $150 và $0.
- API đạt type-check và 275 bài kiểm thử, 69 bài bỏ qua. Mobile đạt type-check, 507 bài kiểm thử, lint 0 lỗi và 18 cảnh báo. Chưa kiểm tra trên thiết bị thật, Android hoặc với trình đọc màn hình.
