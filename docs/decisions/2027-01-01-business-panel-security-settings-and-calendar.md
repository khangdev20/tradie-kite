# ADR-0176 · Xác thực hai yếu tố, nhật ký hoạt động, cài đặt và đồng bộ lịch cá nhân

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Bắt buộc xác thực hai yếu tố (2FA) cho Owner và Manager trước khi truy cập Panel. Dùng danh tính Core, có khôi phục, quản lý phiên và xác thực lại cho thao tác nhạy cảm.
- [x] Cho Owner xem Activity Log bất biến theo tổ chức trong 12 tháng. Cho phép đặt hạn thanh toán mặc định áp dụng cho hóa đơn phát hành mới.
- [x] Xin duyệt riêng tích hợp Google Calendar và Apple Calendar hai chiều theo từng hồ sơ. Chỉ đồng bộ khung giờ và suburb. Người dùng xác nhận trong TradieKite trước khi thay đổi lịch khách.
- [x] Tách chặng bảo mật và cài đặt khỏi chặng lịch. Xin ngoại lệ ADR-0015 cho B2, B3, B4, B5 và B8 theo giới hạn dưới đây. Không triển khai Website Add-on, không mở gói giá mới.

## Serious impacts

- [x] **Khóa nhầm chủ doanh nghiệp hoặc cho phép bỏ qua 2FA.** Kiểm tra tại máy chủ trên mọi đường vào dữ liệu Panel, cho đăng ký và thử khôi phục trước khi áp dụng. Không dùng hai mã cùng loại làm hai yếu tố.
- [x] **Lộ thông tin cá nhân qua nhật ký hoặc lịch ngoài.** Thu thập tối thiểu, giới hạn quyền và thời hạn, không ghi bí mật, thông tin khách hoặc nội dung lịch riêng. Cho ngắt kết nối, xử lý bản sao còn lại và báo trạng thái rõ.
- [x] **Thay đổi kỳ hạn làm nhắc sai khách.** Chụp kỳ hạn tại lần phát hành đầu, giữ nguyên hạn của hóa đơn đã phát hành. Dùng ngày địa phương nhất quán ở Core, app và Panel.
- [x] **Lịch đồng bộ vòng lặp, hủy nhầm ca hoặc trùng thợ.** Core giữ lịch công việc chính thức. So phiên bản, kiểm tra quyền và xung đột lại trước khi lưu. Không tự hủy việc hoặc tự nhắn khách từ sự kiện ngoài.

## Metadata

- **Date created** 2027-01-01 · TRAD-225 · [Bằng chứng hiện trạng](../qa/2027-01-01-business-panel-four-pillars/index.html#team)
- **Scope of impact** `tradie-kite-api`, worker Core, `packages/auth`, `packages/contracts`, `tradie-kite-business/panel`, `tradie-kite-web` cho đăng nhập, `tradie-kite-app` cho xác thực, kỳ hạn và lịch thiết bị. Không cần mua, dựng hoặc chạy website của thợ.
- **Related spec** [Auth](../specs/2026-11-30-auth-flow.md), [Business và quyền riêng tư](../specs/2026-11-28-business-website-and-panel.md), [Settings và Integrations](../specs/2026-12-02-business-panel-modules.md#8-module-6-and-7-team-and-account), [thiết kế Settings](../design/SiteSettings.dc.html), [Integrations](../design/SiteIntegrations.dc.html), [Design System v2](../web_design_system_v2_spec.md).
- **Related decisions** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [0016](2026-11-30-auth-step-3-business-panel-sign-in.md), [0037](2026-12-02-panel-facade-routes-in-scope.md), [0097](2026-12-26-account-controls-and-reauthentication.md), [0159](2026-12-30-job-reschedule-and-notes-conflicts.md), [0162](2026-12-30-cash-receipt-and-invoice-due-dates.md), [0173](2027-01-01-business-panel-growth-and-dispatch-features.md), [0174](2027-01-01-business-panel-money-and-accounting.md), [0175](2027-01-01-business-panel-team-and-membership.md).

---

## 1. Context & Problem to Solve

Các điều khiển trong [Settings](../../tradie-kite-business/panel/app/dashboard/settings/SettingsForms.tsx) lưu trạng thái cục bộ, [Integrations](../../tradie-kite-business/panel/app/dashboard/integrations/IntegrationsBoard.tsx) mô phỏng kết nối. [Core](../../tradie-kite-api/src/db/schema/audit.ts) có nhật ký và cơ chế quản lý phiên. Cần thực thi bảo mật trước khi bật quyền quản trị đội và các thao tác tài chính mới. Đồng bộ lịch hai chiều từng bị loại khỏi phương án chung của ADR-0173, nay được đưa ra xét riêng.

## 2. Proposed Options & Trade-offs

### Option A (Proposed) · Bảo mật trước, kết nối lịch theo lựa chọn từng người

**Chặng 1 · 2FA và phiên.** Xử lý trong hệ thống xác thực Core hiện hữu. Không tạo tài khoản hoặc cookie xác thực riêng cho Panel. Owner và Manager phải có bằng chứng hai yếu tố độc lập trong phiên mình dùng. Đề xuất mật khẩu và mã TOTP qua ứng dụng xác thực, dùng thư viện đã được thẩm định. Với OTP điện thoại hoặc đăng nhập xã hội chưa chứng minh đủ hai yếu tố, yêu cầu xác minh bổ sung độc lập, cho phép thiết lập mật khẩu có xác minh nếu cần. Không tự tính OTP điện thoại và TOTP là hai loại yếu tố khác nhau. Tài khoản Tradie vẫn chỉ dùng luồng được cấp quyền trên app.

- Triển khai đăng ký sau khi xác minh lại danh tính, xác nhận mã đầu tiên, cấp mã khôi phục một lần và cho kiểm tra trước khi bật. Bảo vệ bí mật bằng dịch vụ quản lý khóa hiện có, chỉ lưu bản băm mã khôi phục. Không ghi bí mật, mã, URI đăng ký hay hình QR vào log, ảnh QA hoặc phân tích. Tham chiếu [OWASP MFA](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet).
- Gắn mức xác minh và thời điểm vào phiên do Core quản lý. Khi chưa đạt, chỉ cho hoàn tất xác thực, khôi phục hoặc thoát. Chặn tại bộ xác minh Panel, API, chuyển hồ sơ và liên kết trực tiếp. Không dùng phiên app chưa đủ điều kiện để gọi chức năng quản trị. Giữ đăng nhập thông thường cho nghiệp vụ hiện trường Free/Solo. Đổi vai hoặc thu hồi thành viên buộc kiểm tra lại.
- Hạn chế thử sai và phát lại. Bắt xác thực lại gần thời điểm hoàn tiền, đổi vai, đổi yếu tố, xuất dữ liệu hoặc kết nối nhà cung cấp. Mất thiết bị dùng mã dự phòng một lần và xác minh lại. Nếu mất cả hai, dùng quy trình xác minh có kiểm soát và ghi nhật ký, không cho tự gỡ 2FA qua email. Thu hồi phiên cũ, thông báo cho chủ tài khoản và đăng ký lại. Không cho tắt yếu tố cuối cùng khi còn quyền bắt buộc.
- Liệt kê và thu hồi phiên của chính mình, kể cả đăng xuất mọi nơi theo ADR-0097. Không cấp cho Owner quyền duyệt toàn bộ phiên cá nhân của thành viên khác. Thu hồi quyền tổ chức theo ADR-0175 độc lập với khóa tài khoản.

**Chặng 2 · Nhật ký và kỳ hạn.** Các lệnh ghi kiểm tra Origin, hồ sơ dự kiến, quyền và phiên bản tại máy chủ. Lưu sự kiện có mã duy nhất cùng giao dịch. Với thao tác ở Business DB, ghi tại nguồn và chuyển bản tóm tắt qua cơ chế giao sự kiện có chống lặp. `GET /v1/settings/activity` chỉ cho Owner đọc theo tổ chức, phân trang theo thời gian và ID. Hiện người thực hiện, hành động, loại đối tượng, thời điểm, kết quả. Bao gồm mời và gỡ người, đổi quyền, 2FA, thay đổi kỳ hạn, hoàn tiền, xuất tệp, kết nối và ngắt lịch. Che dữ liệu nhạy cảm và không lộ hoạt động tổ chức khác.

Giữ lịch sử vận hành bất biến 12 tháng. Vai trò chạy ứng dụng không sửa hoặc xóa nhật ký, sửa sai bằng sự kiện bổ sung. Giới hạn tầm nhìn theo kỳ, dọn bằng quyền bảo trì riêng khi hết hạn lưu và được phép. Không xóa lịch sử tài chính hoặc hồ sơ có nghĩa vụ lưu riêng. Theo dõi lỗi chuyển sự kiện, không hiển thị nhật ký thiếu như đã đầy đủ.

Owner đặt 7, 14 hoặc 30 ngày qua `/v1/settings`. Mặc định 7 ngày theo ADR-0162. Lưu trên `organisations`, hiển thị ngày hạn dự kiến trên bản nháp. Nếu cài đặt thay đổi trước khi phát hành, yêu cầu xác nhận lại. Core chốt ngày trong múi giờ tổ chức tại lần phát hành đầu. Thử lại, đổi thiết bị hay đổi mặc định không được dời ngày cũ. Chỉ quá hạn khi đã qua ngày hạn. Dùng chung cách tính cho báo cáo, nhắc nợ, link khách và ứng dụng.

**Chặng 3 · Đồng bộ lịch cá nhân hai chiều.** Người dùng tự chọn lịch riêng do TradieKite tạo theo hồ sơ, mặc định tắt. Owner/Manager quản lý kết nối cá nhân từ `/dashboard/integrations`. Tradie quản lý lịch của mình trên app. Không đọc lịch của thợ thay họ. Không nhập sự kiện riêng của người dùng. Giao diện ghi rõ phạm vi và lần đồng bộ thành công.

| Kênh | Thiết kế và giới hạn |
| --- | --- |
| Google Calendar | Core dùng OAuth theo tài khoản, buộc khớp phiên và hồ sơ, giới hạn quyền [calendar.app.created](https://developers.google.com/workspace/calendar/api/auth). Dùng [đồng bộ thay đổi](https://developers.google.com/workspace/calendar/api/guides/sync) với con trỏ, làm mới có giới hạn khi con trỏ hết hiệu lực. |
| Apple Calendar | App iOS dùng [EventKit](https://developer.apple.com/documentation/EventKit/accessing-the-event-store) trên thiết bị. Giải thích và xin quyền đọc/ghi khi bật hai chiều, chỉ xử lý lịch riêng đã chọn. Không thu mật khẩu iCloud. Khi thiết bị ngoại tuyến hoặc thiếu quyền, báo chưa đồng bộ, không hứa cập nhật tức thì từ trình duyệt. |

1. **Core ra lịch.** Chỉ xuất việc có lịch đã chốt cho đúng người được giao, tiêu đề chung, giờ bắt đầu/kết thúc và suburb nếu có. Không xuất tên khách, số điện thoại, địa chỉ cụ thể, ghi chú, mã nội bộ, số tiền hoặc URL riêng tư. Ánh xạ ID sự kiện ở phía ứng dụng. Một hồ sơ và việc chỉ có một bản sao trong mỗi kết nối.
2. **Lịch về Core.** Thay đổi giờ trên sự kiện đã liên kết tạo yêu cầu dời lịch. Hiện so sánh với lịch hiện tại để Owner/Manager xác nhận hoặc từ chối. Kiểm tra phiên bản việc, múi giờ và DST, chồng ca, thời lượng, quyền và giấy phép trước khi ghi. Dùng cùng xử lý dời lịch với ADR-0173. Xóa sự kiện không hủy việc. Không tự nhận thay đổi tên, địa điểm hay người phụ trách.
3. **Lỗi và thu hồi.** Lưu phiên bản, nguồn thay đổi và mốc đồng bộ để tránh lặp. Khi xung đột giữ dữ liệu Core, cho so sánh và thử lại có kiểm soát. Đổi thợ, mất quyền, thu hồi OAuth hoặc ngắt kết nối dừng ghi ngay, vô hiệu tác vụ cũ, dọn bản sao do ứng dụng tạo nếu còn quyền và báo phần cần xóa thủ công. Không xóa sự kiện riêng.

**Ngoại lệ và chi phí.** Xin B4/B5/B8 cho các màn và cột trên, B3 cho tối đa ba bảng Core có phạm vi rõ ràng gồm đăng ký yếu tố xác thực theo tài khoản, kết nối lịch theo hồ sơ và ánh xạ sự kiện theo kết nối/việc. Dùng lại phiên, audit, nhóm tuyến auth, internal và integrations. Không tạo workspace hay nhóm tuyến Core mới. Xin B2 cho mục đích mới Google Calendar và Apple EventKit, tách khỏi Google/Apple Sign-In. Ước tính thử nghiệm trên hạ tầng sẵn có với ngân sách mua dịch vụ mới A$0/tháng, chưa gồm công phát triển, kiểm duyệt OAuth, vận hành và chi phí vượt hạn mức. Xác minh hạn mức và chi phí trước khi bật. Nếu cần chi thêm, giữ lịch tắt và trình duyệt dự toán riêng.

**Triển khai và lùi bản.** Xác minh đăng ký, khôi phục và quyền truy cập trước khi bắt buộc. Chỉ bật thao tác quản trị nhạy cảm khi bảo vệ máy chủ và audit sẵn sàng. Tách công tắc từng kênh lịch. Có thể ngừng đồng bộ và giữ lịch Core mà không bỏ yêu cầu 2FA. Nếu xác minh lỗi, khóa thao tác được bảo vệ, giữ lối khôi phục và không tự hạ cấp phiên.

### Option B (Alternative considered) · Chỉ cho thêm sự kiện vào lịch

Giảm quyền truy cập và công đồng bộ nhưng không đưa thay đổi giờ về đội. Nếu chưa duyệt B2/B3 cho lịch, chỉ triển khai các chặng bảo mật và cài đặt được duyệt. Không hiển thị trạng thái kết nối giả.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Mỗi màn có một `main`, `h1` và nhóm `h2`. Dùng nhãn rõ cho nhập mã, dán mã, khôi phục, công tắc và phiên. Có cách thiết lập bằng văn bản thay cho quét QR. Bảng nhật ký có tiêu đề cột. Thông báo kết quả qua `aria-live`, không tự đọc bí mật hoặc đếm ngược từng giây. Dùng nhãn và trạng thái tương ứng trên app.

### 3.2. Keyboard & Navigation

Cho phép trình quản lý mật khẩu, tự điền và dán mã. Tab theo thứ tự đọc, có `:focus-visible`. Giữ tiêu điểm trong hộp thoại, Escape hủy và trả tiêu điểm. Sau OAuth, đưa về kết nối vừa xử lý. Có thể chọn giờ bằng bàn phím thay cho kéo thả.

### 3.3. Visual, Cognitive & Motor

Theo WCAG AA, chữ thường 4.5:1, chữ lớn và điều khiển 3:1. Vùng chạm ít nhất 44×44 px, ưu tiên 48×48 px trên di động. Nêu bằng chữ thiết bị, múi giờ, hạn mã và hướng khôi phục. Không dựa riêng màu, hoạt ảnh hoặc trí nhớ. Hỗ trợ `prefers-reduced-motion` và Reduce Motion.

## 4. Verification Plan

- [ ] Thử các cách đăng nhập, phiên cũ, hạ và nâng quyền, đổi tổ chức, liên kết trực tiếp, khôi phục một lần, mất thiết bị và đăng xuất mọi nơi. Không hiển thị dữ liệu quản trị trước xác minh.
- [ ] Thử Owner/Manager/Tradie tại hai tổ chức. Xác minh nhật ký không cho sửa/xóa, phân trang, che dữ liệu, biên 12 tháng. Kiểm thử kỳ hạn 7/14/30 ngày qua DST, phát hành đồng thời và phát lại từ app.
- [ ] Dùng tài khoản thử, lịch tách biệt và dữ liệu giả. Kiểm tra nội dung sự kiện ra ngoài theo danh sách cho phép, đổi giờ cả hai chiều, sửa cùng lúc, xóa, đổi thợ, mất mạng, thu hồi quyền và ngắt đồng bộ trên iPhone thật. Không để sự kiện nhân đôi hay tin nhắn tự phát.
- [ ] Chạy `npm run type-check` và `npm test` cho Core, cùng `npm run ci:db-tests` trên PostgreSQL và Redis tạm. Đối chiếu hợp đồng Zod, OpenAPI và client. Thử migration trên dữ liệu giả lập, lặp sự kiện, tắt tính năng và khôi phục an toàn.
- [ ] Panel chạy `npm run type-check`, `npm run lint`, `npm test`, `npm run test:server` và `npm run build`. Kiểm tra toàn luồng với tổ chức không có site, mất quyền website và tổ chức khác, khi storefront và worker dựng site đều tắt.
- [ ] Kiểm tra 320/390/720/1440 px, zoom 200%, chỉ bàn phím, NVDA, VoiceOver, TalkBack khi có giao diện di động, giảm chuyển động và cây trợ năng. Lưu ảnh và kết quả từng đợt. Nếu sửa web chính, chạy type-check, lint, build và `browser_snapshot` khi có Playwright MCP.
- [ ] Web chạy `npm run type-check`, `npm run lint` và `npm run build`. App chạy `npm run type-check`, `npm run lint` và `npm test -- --runInBand`. Kiểm tra giao diện đăng nhập bằng Playwright MCP nếu có. Bằng chứng không chứa mã, token, QR hay lịch cá nhân.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ dự án (xác nhận trong cuộc trò chuyện: "ok duyệt cả 4 ADR nhé, bắt đầu triển khai ADR-0173 trước giúp tôi để Business Panel hoạt động độc lập hoàn toàn với Website Add-on")
- **Date approved:** `2027-01-01`
- **Notes / Attached conditions:** Duyệt Option A của ADR-0176 (gồm chặng bảo mật, cài đặt và đồng bộ lịch cá nhân theo phạm vi đã nêu). Triển khai sau phần nền tảng độc lập của ADR-0173.
