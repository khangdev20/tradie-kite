# ADR-0126 · Đợt 7 · Ký iOS, thông báo, liên kết khách và đồng bộ Xero

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Thực hiện đợt 7 của ADR-0124 trên nền tảng hiện có. Nạp Firebase theo cấu hình riêng của ứng dụng, kiểm tra quyền trên bản đã ký và quản lý token theo phiên đăng nhập.
- [x] Tách trang khách trên web khỏi liên kết mở app, xác thực địa chỉ khi phát hành link. Dùng kết nối riêng của worker, kiểm tra lịch BullMQ và cấu hình OAuth, tài khoản Xero.

## Serious impacts

- [x] Gửi nhầm thông báo hoặc liên kết sang tài khoản, máy chủ khác có thể lộ thông tin. Thu hồi token cũ, giữ mã mở trang trong fragment, không mặc định sang tên miền cũ hoặc ghi mã vào báo cáo.
- [x] Chạy worker trên dữ liệu thật có thể gửi thông báo và ghi sổ. Kiểm tra bằng PostgreSQL và Redis tách biệt, dữ liệu mẫu và phản hồi nhà cung cấp mô phỏng. Chưa phát hành hay thay đổi tài khoản dịch vụ.

## Metadata

- **Date created** 2026-12-29
- **Scope of impact** Free và Solo · mobile, Core, worker · TRAD-96
- **Related spec** [Phạm vi](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [xác thực](../specs/2026-11-30-auth-flow.md), [liên kết app](2026-12-01-mobile-sign-in-flow-completion.md), [liên kết khách](2026-12-26-customer-link-purpose-and-expiry.md), [Xero](2026-12-28-calendar-offline-xero-and-release.md), [ba đợt đã duyệt](2026-12-28-accepted-quote-to-payment.md), [phát hành](../first-launch.md).

## 1. Context & Problem to Solve

Profile trên bản iOS hiện có thiếu quyền push, Apple Sign In và Associated Domains. Hai nền tảng thiếu cấu hình Firebase ứng dụng. Core từng dùng tên miền dự phòng cho tracking và Xero. Lệnh chạy worker chưa chọn tệp cấu hình worker, còn kiểm thử gọi trực tiếp hàm đồng bộ.

## 2. Proposed Options & Trade-offs

### Option A · Kiểm tra từng thành phần ngay tại chỗ sử dụng

Giữ bản phát triển chạy được khi chưa có Firebase. Xác minh riêng quyền được Apple cấp và cấu hình khi đánh giá bản phát hành. Nếu thiếu cấu hình của một tích hợp, dừng đúng thao tác đó. Dùng lại OAuth, lịch và cơ chế thử lại hiện có. Tách kết quả kiểm thử local khỏi xác nhận dịch vụ thật.

### Option B · Bắt buộc đủ tài khoản dịch vụ để khởi động app và Core

Ảnh hưởng cả thợ chưa kết nối Xero và bản phát triển ngoại tuyến, trong khi vẫn chưa chứng minh được bản đã ký có quyền thực tế.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ thông báo có tiêu đề và nội dung, đường vào hộp thư nếu người dùng không cấp quyền. Không hiển thị mã kỹ thuật hoặc thông tin xác thực khi có lỗi.

### 3.2. Keyboard & Navigation

Không thêm bước hay thay thứ tự focus. Link báo giá, hóa đơn, theo dõi và đánh giá vẫn mở web. Giữ đường quay lại ứng dụng và kiểm tra quyền trước khi mở yêu cầu.

### 3.3. Visual, Cognitive & Motor

Không đổi thành phần hiển thị, kích thước vùng chạm 44–48, tương phản AA hay chuyển động. Không hỏi lại quyền mỗi lần ứng dụng nhận focus.

## 4. Verification Plan

- [x] Kiểm thử token, chuyển tài khoản, link, OAuth và giao việc Xero qua Redis với tài khoản worker.
- [x] Kiểm tra kiểu dữ liệu, lint, test và bản dựng mobile. [Đối chiếu quyền trên bản đã ký](../qa/2026-12-29-delivery.md) và ghi nhận các quyền còn thiếu.
- [ ] Kiểm tra đầu cuối với cấu hình phát hành, thiết bị có đủ quyền và tổ chức Xero thử riêng.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Khang Vo
- **Date approved** 2026-12-29
- **Notes** Phạm vi đã được duyệt cùng đợt 6 và 8, người dùng yêu cầu tiến hành riêng đợt 7.
