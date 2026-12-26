# ADR-0097 · Xác thực lại, đăng xuất mọi thiết bị và xoá tài khoản

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Bổ sung mục bảo mật trong Account trên app. Giữ nguyên đăng xuất thiết bị hiện tại. Thêm đăng xuất mọi thiết bị và xoá tài khoản bằng hai thao tác riêng.
- [x] Core kiểm tra lần xác thực thật trong 10 phút gần nhất trước cả hai thao tác. Khi hết hạn yêu cầu đăng nhập lại đúng tài khoản bằng phương thức đã xác minh.
- [x] Triển khai theo hai bước. Trước tiên kiểm tra thu hồi phiên, sau đó mới bật xoá tài khoản khi quy trình ẩn danh, xử lý tệp và khôi phục sau lỗi đã được kiểm chứng.

## Serious impacts
- [x] Xoá tài khoản có thể làm mất dữ liệu chưa đồng bộ. Hiển thị số thay đổi đang chờ, cho phép đồng bộ hoặc huỷ. Không tự xoá hàng đợi, không cho xếp lệnh xoá vào hàng đợi offline.
- [x] Không làm mất lịch sử của tổ chức khác. Chặn xoá khi chủ sở hữu còn thành viên khác, hướng dẫn chuyển quyền hoặc đóng tổ chức trước. Giữ chứng từ theo chính sách đã duyệt trong spec.
- [x] Chỉ kiểm thử bằng tài khoản dùng một lần. Duyệt ADR cho phép triển khai tính năng, không cho phép xoá tài khoản thật trong quá trình phát triển.

## Metadata
- **Date created:** 2026-12-26
- **Scope of impact:** App và API Core · TRAD-11. Không sửa Business.
- **Related spec:** [Auth](../specs/2026-11-30-auth-flow.md), [Database](../specs/2026-11-29-database-schema-review.md), [ADR-0013](2026-11-30-auth-step-2-session-profiles.md), [ADR-0087](2026-12-26-profile-identity-and-readiness.md), [Account](../design/Account.dc.html).

## 1. Context & Problem to Solve
AccountScreen hiện xử lý đăng xuất với hàng đợi offline. Core đã có logout phiên hiện tại. Người dùng cần thu hồi cả phiên ở máy thất lạc và chủ động đóng tài khoản từ app. Đổi thời điểm gia hạn phiên hoặc mở khoá sinh trắc học không chứng minh vừa đăng nhập lại.

## 2. Proposed Options & Trade-offs
**A · Đề xuất.** Giữ session và profile do Core quản lý. Dùng POST /auth/logout-all và DELETE /account theo spec. Trả 403 STEP_UP_REQUIRED khi cần xác minh. Sau xác minh, kiểm tra lại danh tính, quyền sở hữu, trạng thái tài khoản và các phiên trong Core. Thu hồi phiên, quyền nhận push và link cá nhân còn hiệu lực. Xoá cache, khoá cục bộ và dữ liệu phiên khỏi máy sau khi Core xác nhận. Đăng xuất từ xa không được âm thầm xoá việc offline.

Khi xoá, kết thúc profile và ngăn đăng nhập lại, ẩn danh thành “Former team member” trong hồ sơ công việc của tổ chức khác. Giữ jobs, invoices và ledger của họ. Xử lý tài liệu, lịch bận và dữ liệu đăng nhập theo thứ tự trong spec. Ẩn thông tin riêng trong org cá nhân, áp dụng mốc lưu hồ sơ tiền 7 năm theo spec. Ghi audit tối thiểu. Dùng cơ chế retry hiện có cho tác vụ ngoài DB, phân biệt đang xử lý và đã hoàn tất. Không tuyên bố xoá xong nếu còn tệp chưa xử lý. Nếu cần bảng, nhà cung cấp hoặc nhóm route mới ngoài phạm vi đã duyệt thì trình quyết định riêng.

**B · Chỉ xoá cục bộ hoặc xoá dây chuyền bằng khoá ngoại.** Ít công triển khai hơn nhưng có thể bỏ sót phiên từ xa hoặc xoá lịch sử của người khác.

## 3. Pre-Decision Human Accessibility & UX Audit
### 3.1. Semantics & Screen Reader
Nhãn riêng cho từng hành động, đọc rõ tài khoản bị ảnh hưởng, hệ quả, số thay đổi chưa đồng bộ và lỗi. Không đọc nội dung mã bí mật qua thông báo.
### 3.2. Keyboard & Navigation
Hộp thoại xác nhận đặt focus ở lựa chọn an toàn, hỗ trợ Back và Escape để huỷ, trả focus về nút gốc. Không tự thực thi xoá sau đăng nhập lại.
### 3.3. Visual, Cognitive & Motor
Vùng chạm 48×48, tương phản 4.5:1 cho chữ và 3:1 cho chữ lớn, điều khiển. Tách hành động phá huỷ khỏi đăng xuất thường. Kiểm tra chữ 200%, sáng, tối và giảm chuyển động.

## 4. Verification Plan
- [ ] Hai thiết bị, hai org, phiên vừa đủ và quá 10 phút, sai tài khoản, mất mạng và yêu cầu lặp.
- [x] Chặn chủ sở hữu còn thành viên. Kiểm tra dữ liệu org khác, audit, link đã cấp, push, phiên cũ và retry tệp.
- [ ] API type-check và test với DB tạm. App type-check, lint, Jest, VoiceOver, TalkBack và bàn phím.

### Kết quả kiểm tra local · TRAD-11

- Core kiểm tra session đã lưu, tài khoản đích, thời điểm tạo phiên và hạn phiên trong giao dịch. Đã thử hai phiên, hai tài khoản, 9 phút và hơn 10 phút, thiếu xác nhận, sai ID và dùng lại phiên cũ. Gia hạn phiên không đặt lại mốc.
- Với PostgreSQL 17 tạm, role runtime bị giới hạn, đã kiểm tra chặn chủ sở hữu, thu hồi push và link cá nhân, bảo toàn số và tổng hoá đơn, tên hiển thị ở org khác, audit, xoá thông tin xác thực và xử lý lỗi kho tệp giả lập. Role worker có quyền đọc và cập nhật mốc dọn tệp.
- Khi hết hạn, app dùng luồng đăng nhập hiện có. Người dùng phải quay lại Security và xác nhận lần nữa. App không tự động gửi lại yêu cầu. Test Jest kiểm tra đồng bộ, từ chối xoá khi còn dữ liệu offline và chỉ kết thúc phiên sau phản hồi thành công.
- Chưa xác minh thiết bị thật, VoiceOver, TalkBack, R2 thật và staging. Không chạy xoá tài khoản thật. Không tự huỷ đăng ký trả phí. Bản này giữ chứng từ, không triển khai tác vụ huỷ chứng từ sau 7 năm.

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Khang Vo (chat)
- **Date approved:** 2026-12-26
- **Notes / Attached conditions:** Duyệt triển khai qua chat, chỉ kiểm thử bằng tài khoản tạm.
