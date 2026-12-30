# ADR-0096 · Tách quyền theo dõi và đánh giá của khách

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Duyệt một bảng Core `customer_link_tokens` theo ngoại lệ ADR-0015 §5. Chỉ lưu hash. Mỗi link gắn với một org, đối tượng, mục đích và thời hạn.
- [x] Triển khai trước cho tracking và review. Pay và quote dùng cùng quy tắc khi luồng thật được duyệt. Không mở checkout mẫu.
- [x] Thay việc đọc lại URL từ chi tiết job bằng thao tác tạo link mới khi chia sẻ lại. Giữ link cùng chuyến còn hạn để khách không mất quyền khi thợ gửi thêm lần nữa.

## Serious impacts
- [x] Khách có link cũ có thể mất quyền theo dõi. Chờ hết chuyến đang chạy, thông báo thay đổi, cho thợ cấp lại link và chỉ chuyển khi app tương thích đã sẵn sàng.
- [x] Vị trí thợ và quyền đánh giá phải tách biệt. Ngừng trả GPS khi kết thúc chuyến. Không ghi token vào log, analytics hay bộ nhớ bền vững của app.

## Metadata
- **Date created:** 2026-12-26
- **Scope of impact:** Core API, app và web · TRAD-9
- **Related spec:** [Auth §6](../specs/2026-11-30-auth-flow.md), [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0055](complete/2026-12-13-customer-live-tracking-completion.md)

## 1. Context & Problem to Solve
Core ghi UUID dạng rõ vào jobs.tracking_token khi bắt đầu chuyến. Public tracking và POST /reviews cùng đối chiếu giá trị này. JobService dựng lại URL sau khi mở lại app. Hàm lookup trong migration 0013 cũng đọc cột cũ. Chỉ sửa một handler sẽ làm các luồng này lệch nhau.

## 2. Proposed Options & Trade-offs
**A · Đề xuất.** Dùng token ngẫu nhiên 32 byte theo spec, chỉ trả trong lần phát hành và lưu SHA-256. Thêm migration mới, RLS theo org và lookup giới hạn theo hash, purpose, target, hạn và trạng thái thu hồi. Không sửa lịch sử migration. Tạo link tracking cùng giao dịch bắt đầu chuyến, giữ hạn bốn giờ hiện tại và không vượt quá 24 giờ sau khi job kết thúc. Thu hồi khi huỷ hoặc thay chuyến. Chỉ cấp link review riêng sau khi hoàn tất, hạn 14 ngày, dùng một lần trong giao dịch ghi review. Pay 30 ngày và quote đến valid_until chỉ là quy ước cho giai đoạn sau.

Chỉ thợ có quyền trên job đang di chuyển mới được cấp thêm link tracking. Giới hạn tần suất và không tự gửi SMS lần nữa. GET job không trả token. App giữ URL trong bộ nhớ phiên, khi cần thì yêu cầu cấp mới trước khi mở Share. Đổi client review cùng lúc với API. Đến lúc chuyển, vô hiệu hoá token rõ, xoá giá trị cũ và bỏ quyền lookup cũ. Nếu lỗi, tạm dừng phát hành link và sửa tiếp, không khôi phục token rõ.

**B · Chỉ đổi cột jobs sang hash.** Ít thay đổi schema hơn nhưng không quản lý được mục đích, thu hồi độc lập và nhiều link cùng chuyến. Không giải quyết việc đọc lại URL.

## 3. Pre-Decision Human Accessibility & UX Audit
### 3.1. Semantics & Screen Reader
Dùng nút có tên rõ cho tạo và chia sẻ link, thông báo đang tạo, lỗi hoặc hết hạn qua live region. Không đọc token. Web có main và h1, hướng dẫn liên hệ thợ khi link không dùng được.
### 3.2. Keyboard & Navigation
Thứ tự Tab theo nội dung, chỉ báo focus rõ, trả focus về nút gốc khi đóng Share. Không mở hộp thoại tự động khi tải trang.
### 3.3. Visual, Cognitive & Motor
WCAG AA 4.5:1 cho chữ, 3:1 cho chữ lớn và control. Vùng chạm web 44×44, app 48×48. Hỗ trợ chữ 200%, giảm chuyển động và thử lại bằng văn bản.

## 4. Verification Plan
- [x] Migration trên DB tạm, test quyền runtime, sai org, sai job, sai mục đích, hết hạn, thu hồi, link cũ, hai review đồng thời và không lộ URL trong log.
- [ ] Test app khởi động lại, mất mạng, gửi lại, kết thúc theo dõi và huỷ chuyến. Kiểm tra link thật trên staging, không dùng token demo.
- [ ] Chạy bộ kiểm tra cả ba workspace, kiểm tra bàn phím, VoiceOver, TalkBack và browser_snapshot nếu có Playwright MCP.

### Kiểm chứng local · TRAD-9
Migration 0018 qua trên PostgreSQL 17 tạm. 42 test DB Core qua khi chạy lại sau một lần outbox timeout. Test Jest kiểm tra tạo link sau khi mở lại màn hình và chặn chia sẻ offline. Chrome dùng bản build production nối qua proxy test đến Core local với role giới hạn. Review trả 201, gửi lại trả 401, tracking đã kết thúc trả 200 và không có vị trí. Kiểm tra cây accessibility, bàn phím, chữ 200% trên khung 320 px. Chưa kiểm tra thiết bị thật, SMS hoặc staging.

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Khang Vo (chat)
- **Date approved:** 2026-12-26
- **Notes / Attached conditions:** Duyệt qua chat. Chưa chuyển dữ liệu thật.
