# ADR-0175 · Quản lý đội thợ, lời mời và quyền truy cập theo tổ chức trên Business Panel

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Xin mở có giới hạn phần Team đang đóng băng theo ADR-0015. Dùng hồ sơ tổ chức của Core để quản lý đội ở `/dashboard/team`, độc lập Website Add-on. Không mở bán Team hoặc tính phí theo số ghế.
- [x] Cho Owner mời bằng SMS có liên kết dùng một lần trong 7 ngày hoặc tạo mã tham gia 6 ký tự trong 24 giờ. Người dùng mã chỉ được gửi yêu cầu chờ Owner duyệt.
- [x] Cho một tài khoản làm việc ở nhiều tổ chức. Phân quyền theo từng hồ sơ và kiểm tra giấy phép, bảo hiểm, lịch bận trước khi phân công.
- [x] Khi thành viên rời đội, thu hồi ngay quyền của hồ sơ đó và trả việc mở về Unassigned. Giữ lịch sử, tài khoản cá nhân và công việc tại tổ chức khác.
- [x] Yêu cầu xác thực tăng cường cho thao tác quản trị, nhật ký và cơ chế thu hồi quyền xuyên Core, Panel và app, phối hợp với ADR-0176.

## Serious impacts

- [x] **Lộ thông tin khi mời sai người.** Ràng buộc liên kết với liên hệ đã xác minh. Mã ngắn không cấp quyền trực tiếp. Giới hạn lượt thử, cho thu hồi và không ghi mã hoặc số điện thoại vào log.
- [x] **Lộ danh bạ, giấy phép hoặc việc của đội khác.** Cô lập dữ liệu theo hồ sơ, chỉ tổng hợp khoảng bận và trạng thái hợp lệ cần thiết. Kiểm tra quyền cả khi đọc trực tiếp theo ID.
- [x] **Người đã rời đội vẫn xem dữ liệu hoặc nhận việc.** Khóa thay đổi thành viên và phân công cùng giao dịch. Từ chối hồ sơ đã thu hồi kể cả phiên lưu đệm, lệnh ngoại tuyến hoặc tác vụ đang chờ.
- [x] **Bỏ ca tại công trình hoặc mất quyền quản trị.** Hiển thị công việc bị ảnh hưởng, chuyển việc đang làm sang danh sách cần bàn giao ngay, giữ giờ hẹn và ngăn xóa Owner cuối cùng.

## Metadata

- **Date created** 2027-01-01 · TRAD-225 · [Bằng chứng hiện trạng](../qa/2027-01-01-business-panel-four-pillars/index.html#team)
- **Scope of impact** `tradie-kite-business/panel`, `tradie-kite-api`, `packages/contracts`, `packages/auth`, `tradie-kite-app` và điểm nhận lời mời trên `tradie-kite-web`. Không cần site, DNS, entitlement hoặc gói website.
- **Related spec** [Đội thợ](../specs/2026-11-28-business-website-and-panel.md), [Team và Account](../specs/2026-12-02-business-panel-modules.md#8-module-6-and-7-team-and-account), [xác thực](../specs/2026-11-30-auth-flow.md), [mô hình dữ liệu](../specs/2026-11-29-database-schema-review.md), [thiết kế Team](../design/SiteTeam.dc.html), [Design System v2](../web_design_system_v2_spec.md).
- **Related decisions** [ADR-0013](2026-11-30-auth-step-2-session-profiles.md), [0014](complete/2026-11-30-c1-identity-backfill-personal-orgs-profiles.md), [0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [0016](2026-11-30-auth-step-3-business-panel-sign-in.md), [0037](2026-12-02-panel-facade-routes-in-scope.md), [0041](2026-12-04-phase-2-organisation-tenancy-and-storefront-sync.md), [0097](2026-12-26-account-controls-and-reauthentication.md), [0156](2026-12-30-business-panel-operations.md), [0173](2027-01-01-business-panel-growth-and-dispatch-features.md), [0174](2027-01-01-business-panel-money-and-accounting.md), [0176](2027-01-01-business-panel-security-settings-and-calendar.md).

---

## 1. Context & Problem to Solve

[TeamDirectory](../../tradie-kite-business/panel/app/dashboard/team/TeamDirectory.tsx) đang dùng dữ liệu mẫu. Core đã có [lời mời nhóm cũ](../../tradie-kite-api/src/routes/admin/index.ts), [hồ sơ, chia sẻ giấy tờ và lịch bận](../../tradie-kite-api/src/db/schema/profiles.ts). Panel đã cho [đổi hồ sơ](../../tradie-kite-business/panel/server/routes/me.ts). Thiếu luồng thống nhất từ mời, duyệt, phân công đến rời đội. Lời mời thành viên khác với mời khách hàng qua SMS.

## 2. Proposed Options & Trade-offs

### Option A (Proposed) · Core quản lý thành viên, Panel điều hành đội

Xin ngoại lệ B4, B5 và B8 cho nghiệp vụ Team và các cột cần thiết, giữ B6 về giá và các ưu tiên Free/Solo. Dùng `organisations`, `profiles`, `group_invitations` và các nhóm tuyến Core hiện có. Thử có kiểm soát trên tổ chức business được cấp quyền riêng. Không tự chuyển tổ chức personal thành business, không cấp quyền từ gói website. Kiểm tra hạn mức đội ở máy chủ tại thời điểm nhận hoặc duyệt.

| Vai trò trong hồ sơ hiện tại | Quyền |
| --- | --- |
| Owner | Mời, duyệt, thu hồi, phân vai, chuyển quyền sở hữu và gỡ người. Xác thực lại và ghi audit cho thay đổi quyền. |
| Manager | Xem danh sách cần cho điều phối, trạng thái giấy tờ và phân công. Không mời, đổi vai, mở hồ sơ tài chính hay xem tệp cá nhân. Quyền công nợ giới hạn tách riêng ở ADR-0173. |
| Tradie | Nhận lời mời, chọn hồ sơ, chia sẻ giấy tờ của mình và xem việc được giao trên app. Không cấp quyền vào màn quản trị Panel. |

**Đợt 1 · Danh bạ và gia nhập.** Nạp `GET /v1/team` theo hồ sơ qua `/internal/orgs/:orgId`. Đối chiếu nhóm cũ với hồ sơ trước khi mở. Dùng một dịch vụ Core cho cả hai đường vào để tránh đường cũ vượt kiểm tra. Cập nhật bản ghi tương thích cùng giao dịch theo ADR-0014. Vai trò cũ không tự nâng thành Owner. Nếu không ánh xạ chắc chắn, dừng và báo để xử lý.

1. Owner chọn Manager hoặc Tradie, kiểm tra tổ chức và liên hệ đích rồi xác nhận `POST /v1/team/invites`. Lưu bản băm token mời một lần, vai trò, người mời, hết hạn, lần thu hồi và trạng thái gửi trên [bảng lời mời](../../tradie-kite-api/src/db/schema/teams.ts). Chỉ gửi sau khi đã ghi nhận ý định. Áp dụng giới hạn gửi và từ chối nhận tin theo mục đích của ADR-0173. Không kèm dữ liệu khách hàng. Gửi lại tạo liên kết mới và vô hiệu hóa liên kết cũ.
2. Người nhận đăng nhập trên app hoặc đường dẫn chính thức của TradieKite, chứng minh số điện thoại khớp, xem tên tổ chức và vai trò rồi xác nhận. Lệnh mở liên kết không tự thêm người. Một giao dịch khóa lời mời, kiểm tra hạn, trạng thái, ghế và quyền người mời, rồi kích hoạt đúng một hồ sơ. Lời mời không hợp lệ không tiết lộ thành viên.
3. Phương án tại chỗ dùng mã 6 ký tự ngẫu nhiên, hết hạn sau 24 giờ, Owner có thể đổi hoặc tắt ngay. Lưu mã dạng kiểm chứng phía máy chủ gắn với tổ chức, kèm phiên bản và hạn. Kiểm soát va chạm giữa các mã còn hiệu lực, giới hạn thử theo tài khoản và nguồn. Tài khoản đã xác minh gửi yêu cầu. Ghi người yêu cầu và phiên bản mã trên lời mời chờ. Owner phải duyệt và chọn vai trò trước khi có quyền. Mã thu hồi vô hiệu yêu cầu chưa duyệt. Không bao giờ dùng mã làm yếu tố đăng nhập.
4. Duyệt đồng thời qua nhiều đường chỉ tạo một quan hệ `(org_id, account_id)`. Không phục hồi quyền, phiên hoặc tệp chia sẻ cũ khi mời lại người đã rời đội.

**Đợt 2 · Giấy tờ và lịch.** Danh sách nêu tên, vai trò, nghề, tình trạng và hạn giấy phép theo loại việc. Dùng `profile_document_shares` để xác định phạm vi chia sẻ. Chỉ hiển thị thông tin cần thiết, không cho tải bản gốc. Theo dõi đang chờ, hợp lệ, sắp hết trong 60 ngày và hết hạn. Thiếu giấy tờ bắt buộc, chưa xác minh, đã thu hồi hoặc hết hạn tại ngày làm việc thì từ chối giao mới. Nếu hết hạn giữa tuần, đánh dấu việc đã giao để điều phối xử lý. Không sửa hoặc xóa lịch sử.

Đổi tổ chức phải xóa dữ liệu hiển thị và truy vấn lưu đệm của hồ sơ trước. Core kiểm tra chồng lấn theo thời lượng của ADR-0173 và khoảng bận của cùng tài khoản ở tổ chức khác qua `account_busy_times`. Chỉ trả trạng thái bận cho bên thứ hai. Không trả địa chỉ, tên tổ chức, khách, tiêu đề hoặc doanh thu của nguồn. Giao dịch cập nhật lịch bận cùng phân công để hai đội không đồng thời đặt cùng khung giờ.

**Đợt 3 · Rời đội và thu hồi.** Owner xem số việc mở, việc đang thực hiện, người cần thông báo và xác nhận lại. Chuyển quyền chủ sở hữu đòi hỏi người nhận chấp thuận, đã xác minh và đủ điều kiện bảo mật. Không cho tự hạ quyền hoặc rời đội khi là Owner cuối cùng.

- Core kiểm tra lại quyền, khóa hồ sơ và các việc mở, đổi hồ sơ thành `removed`, tăng phiên bản quyền, xóa quyền nhóm cũ tương ứng, thu hồi phiên và liên kết gắn với hồ sơ. Không xóa tài khoản hay phiên thuộc tổ chức khác. Đồng bộ với chính sách xác thực của ADR-0176.
- Cùng giao dịch, bỏ người nhận việc chưa hoàn tất, giữ ID và giờ đã chốt, tăng phiên bản và giải phóng thời gian bận. Việc đã hẹn vào Unassigned, việc chưa hẹn vào Waiting to schedule, việc đang làm có cảnh báo bàn giao khẩn. Không tự nhắn khách, hủy hóa đơn, sửa trạng thái hoàn tất hoặc xóa lịch sử thợ đã làm.
- Đối chiếu quyền mới tại Core cho yêu cầu tiếp theo kể cả đọc, ghi, tải tệp và worker. Không dựa vào TTL lưu phiên. Chặn khi không xác minh được. Phát sự kiện vô hiệu bộ nhớ đệm, đồng bộ lịch và dọn dữ liệu cục bộ khi app kết nối lại. Thiết bị ngoại tuyến có thể còn bản sao đã tải, không thể hứa xóa tức thì. Chặn phát lại thao tác hết quyền và không chuyển chúng sang hồ sơ khác.

**Đánh đổi và lùi bản.** Mọi lệnh quản trị xác minh Origin, `X-Expected-Profile-Id`, phiên bản, khóa chống ghi lặp và tổ chức đích. Tăng chi phí kiểm tra quyền và đồng bộ luồng cũ. Phát hành đọc trước, ghi sau khi có xác thực tăng cường và kiểm tra thu hồi. Khi lùi, dừng lời mời, duyệt và thay đổi mới, giữ các phiên bị thu hồi, trạng thái thành viên và lịch sử. Không khôi phục quyền qua bản tương thích cũ.

### Option B (Alternative considered) · Chỉ dùng danh sách nhóm cũ

Ít thay đổi nhưng không mô tả đủ hồ sơ đa tổ chức, kiểm tra giấy tờ và thu hồi tại các điểm đọc. Giữ Team đóng băng nếu ngoại lệ không được duyệt.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Dùng `main`, tiêu đề `h1` và `h2` tuần tự, bảng có tiêu đề cột và tên nút kèm thành viên. Mã tham gia dùng một ô có nhãn, cho dán và đọc từng ký tự theo yêu cầu. `aria-live="polite"` báo kết quả mời, `role="alert"` báo hết hạn, xung đột và lỗi chặn. Trên app khai báo vai trò, nhãn và trạng thái tương ứng.

### 3.2. Keyboard & Navigation

Tab theo thứ tự tìm, chọn, xem quyền, xác nhận. Có `:focus-visible`, Escape và trả tiêu điểm khi đóng hộp thoại. Sau khi gỡ người, đưa tiêu điểm về dòng kế hoặc tiêu đề danh sách. Có nút thay cho kéo thả. Không đòi nhập lại mã nếu chỉ sửa trường khác.

### 3.3. Visual, Cognitive & Motor

Chữ thường đạt 4.5:1, chữ lớn và điều khiển 3:1 theo WCAG AA. Vùng bấm 44×44 px trở lên, ngoài hiện trường 48×48 px. Ghi hạn tuyệt đối và trạng thái bằng chữ. Thông báo rõ tổ chức, quyền và hậu quả trước khi gỡ. Tôn trọng `prefers-reduced-motion` và Reduce Motion trên app.

## 4. Verification Plan

- [ ] Thử mời đúng và sai số, hết hạn 7 ngày, mã 24 giờ, mã đổi giữa lúc duyệt, gửi lại, thu hồi, duyệt hai lần, hết ghế và hai yêu cầu tranh ghế cuối. Dùng SMS giả lập.
- [ ] Thử cùng người thuộc hai tổ chức và một hồ sơ cá nhân. Chặn xem chéo, chồng lịch, tài liệu hết hạn, không chia sẻ, bị thu hồi. Thử đồng thời phân công và gỡ thành viên.
- [ ] Kiểm tra hai phiên, cache cũ, URL trực tiếp, tác vụ nền và thiết bị mất mạng. Sau giao dịch không thể truy cập tổ chức cũ. Kiểm đếm việc được trả, việc đã xong, hóa đơn giữ nguyên, chuyển Owner thất bại và ngăn xóa Owner cuối.
- [ ] Chạy `npm run type-check` và `npm test` cho Core, cùng `npm run ci:db-tests` trên PostgreSQL và Redis tạm. Đối chiếu hợp đồng Zod, OpenAPI và client. Thử migration trên dữ liệu giả lập, lặp sự kiện, tắt tính năng và khôi phục an toàn.
- [ ] Panel chạy `npm run type-check`, `npm run lint`, `npm test`, `npm run test:server` và `npm run build`. Kiểm tra toàn luồng với tổ chức không có site, mất quyền website và tổ chức khác, khi storefront và worker dựng site đều tắt.
- [ ] Kiểm tra 320/390/720/1440 px, zoom 200%, chỉ bàn phím, NVDA, VoiceOver, TalkBack khi có giao diện di động, giảm chuyển động và cây trợ năng. Lưu ảnh và kết quả từng đợt. Nếu sửa web chính, chạy type-check, lint, build và `browser_snapshot` khi có Playwright MCP.
- [ ] Web chạy `npm run type-check`, `npm run lint`, `npm run build`. App chạy `npm run type-check`, `npm run lint` và `npm test -- --runInBand`, thử mở link và đổi hồ sơ trên iOS và Android.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ dự án (xác nhận trong cuộc trò chuyện: "ok duyệt cả 4 ADR nhé, bắt đầu triển khai ADR-0173 trước giúp tôi để Business Panel hoạt động độc lập hoàn toàn với Website Add-on")
- **Date approved:** `2027-01-01`
- **Notes / Attached conditions:** Duyệt Option A của ADR-0175. Triển khai sau khi hoàn tất phần nền tảng độc lập của ADR-0173 và phối hợp cơ chế xác thực tăng cường với ADR-0176.
