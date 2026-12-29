# ADR-0124 · Từ báo giá đã duyệt đến thu tiền tại công trường

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Đợt 6 dùng các dòng báo giá đã duyệt khi lập hóa đơn từ công việc. Cho thêm phát sinh và nhập số lượng lẻ. Giữ nhất quán tổng tiền qua ký, thu và đồng bộ.
- [x] Đợt 7 dành cho cấu hình iOS, push, liên kết khách, worker và Xero. Đợt 8 dành cho kiểm thử offline, thuê bao, duyệt hồ sơ, kiểm thử đầu cuối và TestFlight. Hai đợt này thực hiện sau.

## Serious impacts

- [x] Sao chép sai báo giá làm khách bị thu nhầm. Giới hạn theo quyền, tổ chức, việc, khách và trạng thái đã duyệt. Nếu có nhiều báo giá thì thợ chọn một bản. Không tự cộng gộp.
- [x] Sai số khi ngoại tuyến có thể làm lệch tiền đã ký. Làm tròn từng dòng sang cent trước khi tính GST. Core kiểm tra lại dữ liệu, giữ khóa chống lặp và giới hạn một hóa đơn có hiệu lực cho mỗi việc.

## Metadata

- **Date created** 2026-12-28
- **Scope of impact** Đợt 6 · Free và Solo · app, Core và hợp đồng dùng chung · TRAD-93
- **Related spec** [Nhóm C và D](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [giao diện mobile](../specs/2026-12-25-mobile-construction-style.md), [phạm vi](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [hóa đơn](2026-12-28-invoice-correctness-and-customer-ledger.md), [báo giá](2026-12-28-quotes-and-customer-decisions.md), [thu tiền](2026-12-28-invoice-payment-links-and-receipts.md), [đồng bộ](2026-12-28-calendar-offline-xero-and-release.md).

## 1. Context & Problem to Solve

Ca tích hợp Core đã gửi trực tiếp các dòng được duyệt vào yêu cầu tạo hóa đơn. Trên điện thoại, biểu mẫu vẫn trống. Người thợ chỉ thay đổi được số nguyên, trong khi báo giá cho phép 1,5 giờ công. Hàng đợi trên điện thoại cũng yêu cầu số nguyên.

## 2. Proposed Options & Trade-offs

### Option A · Nạp báo giá theo việc ở bước lập hóa đơn

Tận dụng lần đọc cài đặt hóa đơn và liên kết có sẵn giữa báo giá, việc và hóa đơn. Hiện riêng phần đã duyệt và phần phát sinh. Với việc không có báo giá, giữ biểu mẫu nhập tay. Cho nhập tối đa ba chữ số thập phân theo độ chính xác của bảng dữ liệu. Dùng cài đặt GST lúc phát hành theo ADR-0119 và cho thấy chênh lệch với báo giá. Giữ việc ký và thu dựa trên số tiền của hóa đơn. Khi mất mạng dùng bản lưu đúng hồ sơ và việc, giữ số lượng trong hàng đợi và kiểm tra lại khi gửi. Không thay đổi kết nối nhà cung cấp hoặc phát hành lên thiết bị ở bước này.

### Option B · Chuyển các dòng từ màn báo giá qua tham số điều hướng

Ít truy vấn hơn nhưng bỏ sót đường vào từ Jobs và có nguy cơ dùng dữ liệu cũ khi đổi doanh nghiệp.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Đặt tiêu đề cho nhóm đã duyệt và phát sinh. Đọc rõ mô tả, số lượng, đơn giá, thành tiền, lựa chọn và lỗi bằng VoiceOver và TalkBack. Phân biệt bằng chữ ngoài màu sắc.

### 3.2. Keyboard & Navigation

Giữ thứ tự đọc từ báo giá đến dòng phát sinh rồi hành động tạo. Cho phép nhập dấu chấm hoặc phẩy qua bàn phím số, đóng bàn phím và quay lại. Không ghi đè dòng đang nhập khi kết nối thay đổi.

### 3.3. Visual, Cognitive & Motor

Dùng token hiện có, tương phản AA 4,5:1 cho chữ thường và 3:1 cho điều khiển. Vùng chạm tối thiểu 44 × 44, ưu tiên 48 × 48. Cho phép xuống dòng khi tăng cỡ chữ. Không thêm chuyển động.

## 4. Verification Plan

- [x] Kiểm tra quyền, trạng thái, số lượng lẻ, phát sinh, GST, gửi lặp và liên kết với hóa đơn ở Core.
- [x] Kiểm tra app khi có và không có báo giá, ngoại tuyến, ký và chuyển sang thu tiền. Chạy kiểm tra kiểu, lint và test của workspace bị ảnh hưởng.
- [x] [Đối chiếu ảnh và kết quả kiểm thử](../qa/2026-12-29-quote-invoice/README.md) trên iPhone 14 Plus và Pixel 9 giả lập, bao gồm chữ lớn trên iOS.
- [ ] Xác minh trên thiết bị thật với VoiceOver và TalkBack.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Khang Vo
- **Date approved** 2026-12-28
- **Notes** Duyệt phạm vi cả ba đợt trong hội thoại, triển khai đợt 6 trước. Các chi tiết kỹ thuật là lựa chọn triển khai trong phạm vi đã duyệt.
