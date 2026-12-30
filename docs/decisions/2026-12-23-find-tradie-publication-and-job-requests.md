# ADR-0081 — Hoàn thiện Find a Tradie từ công khai hồ sơ đến phản hồi yêu cầu

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Khách tìm theo nghề và suburb trên web. Thợ dùng app React Native để quản lý hồ sơ miễn phí, xem trước, bật hoặc tắt công khai. Dùng API và điều kiện hiển thị chung với [ADR-0080](2026-12-23-find-tradie-api-wiring.md), hiện cũng đang chờ duyệt.
- [x] Phát hành danh bạ đọc trước. Chỉ bật hành động gửi yêu cầu trên hồ sơ thật khi luồng khách gửi → thợ nhận → chấp nhận hoặc từ chối đã chạy được. Yêu cầu gửi thành công ở trạng thái chờ phản hồi. Giờ khách chọn là giờ mong muốn.
- [x] Xin duyệt mở rộng ngoại lệ chỉ dành cho giao diện trong ADR-0076 sang việc công khai dữ liệu có sự đồng ý và tiếp nhận yêu cầu việc làm trong Core. Dùng nhóm route, job, thông báo và chuyển trạng thái hiện có. Thanh toán trực tiếp cho thợ theo ADR-0003. Smart Matching, lịch trống có thể giữ chỗ và marketplace escrow nằm ngoài phạm vi đề xuất này.

## Serious impacts

- [x] **Thợ mất quyền kiểm soát dữ liệu công khai.** Áp dụng cùng quy tắc cho danh sách, URL hồ sơ và lúc nhận yêu cầu. Loại giá riêng tư ngay tại API. Chỉ đặt ghim ở khu vực phục vụ đã được thợ đồng ý công khai. Tách biệt với địa chỉ cá nhân và vị trí xe khi đi làm.
- [x] **Khách gửi nhầm người hoặc tưởng đã có lịch.** Slug phải khớp hồ sơ còn nhận yêu cầu cả khi mở form lẫn khi gửi. Hiển thị tên thợ trước khi xác nhận, chỉ hiện biên nhận sau khi Core lưu thành công. Không chuyển khách từ hồ sơ thật sang booking demo.
- [x] **Thợ nhận yêu cầu rác, trùng hoặc thuộc tài khoản khác.** Hạn tần suất gửi, giới hạn dữ liệu đầu vào, phân giải người nhận ở server, chống trùng khi retry và kiểm tra chủ sở hữu khi phản hồi. Chỉ đưa thông tin liên hệ khách vào luồng riêng của thợ nhận việc.

## Metadata

- Ngày lập 2026-12-23. Phạm vi gồm Core API, web công khai và app di động của thợ.
- Căn cứ sản phẩm gồm [Feature Guide, nhóm A và E](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [phạm vi hồ sơ miễn phí và Business](../specs/2026-11-28-business-website-and-panel.md), [ADR-0003](2026-11-28-marketplace-escrow-vs-no-platform-cut.md) và [ADR-0015 §5](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md).
- Thiết kế tham chiếu gồm [ADR-0076](complete/2026-12-21-tradiekite-web-stitch-redesign.md), [ADR-0077](complete/2026-12-22-find-map-centric-overlay-refactor.md), [Find](../design/Find.dc.html) và [Web Design System v2](../web_design_system_v2_spec.md).

## 1. Hiện trạng và khoảng trống

Đối chiếu mã nguồn trong working tree ngày 23/12. Nhóm E yêu cầu khách tìm thợ đã bật hồ sơ theo nghề và suburb, sau đó gửi yêu cầu từ hồ sơ để thợ chấp nhận hoặc từ chối trong thông báo. Đã có giao diện ở hầu hết các bước, nhưng dữ liệu chưa đi xuyên suốt.

| Bước | Đã có | Còn thiếu để sử dụng thật |
| --- | --- | --- |
| Thợ chuẩn bị và công khai hồ sơ | Bảng tradies có slug duy nhất, mặc định tắt công khai, nghề, phí, vùng phục vụ và các cờ nhận việc. PATCH /tradies/profile/public nhận slug và enabled. PATCH /tradies/profile/storefront cập nhật thông tin organisation cho Business. [Schema](../../tradie-kite-api/src/db/schema/tradies.ts) · [Routes](../../tradie-kite-api/src/routes/tradies/index.ts) | App chưa có màn quản lý danh bạ gọi API này. Cần đọc lại trạng thái tài khoản, sửa nội dung được phép, kiểm tra slug rỗng/trùng, xem trước và gỡ hồ sơ. Website add-on là chức năng Business riêng. [Profile navigator](../../tradie-kite-app/src/screens/profile/ProfileNavigator.tsx) |
| Khách tìm và chọn thợ | /find lọc DEMO_TRADIES trong bộ nhớ. Mapbox vẽ danh sách sau lọc. [FindClient](../../tradie-kite-web/app/find/FindClient.tsx) | Thiếu truy vấn danh bạ công khai và dữ liệu thật cho bộ lọc, danh sách, ghim. ADR-0080 đã đề xuất hợp đồng tìm kiếm, phân trang và xử lý khi thiếu tọa độ. |
| Khách xem hồ sơ | GET /public/profiles/:slug đã đọc DB, trả review, kiểm tra enabled và active. Web có fallback cho slug demo. [API](../../tradie-kite-api/src/routes/public/index.ts) · [Web](../../tradie-kite-web/screens/PublicProfilePage.tsx) | API hiện trả cả giá khi hourlyRatePublic=false và chưa lọc deletedAt ở truy vấn hồ sơ. Cần thống nhất quy tắc công khai, phân biệt lỗi tải với 404, bỏ fallback demo khỏi hành trình thật. |
| Khách yêu cầu việc | /book có form và bước review. Slug lạ rơi về DEMO_TRADIES[0]. Xác nhận dùng state cục bộ và mã cố định #TK-4821. [BookScreen](../../tradie-kite-web/app/book/BookScreen.tsx) · [findDemoTradie](../../tradie-kite-web/lib/stitch-mock-data.ts) | Thiếu API tiếp nhận công khai, dữ liệu người nhận theo slug thật và biên nhận từ server. Route partner/leads có quyền leads:write, phục vụ tích hợp partner. Route marketplace cũ đã rút khỏi luồng live. [Partner routes](../../tradie-kite-api/src/routes/partner/index.ts) · [Core mounts](../../tradie-kite-api/src/app.ts) |
| Thợ nhận và phản hồi | App đã có inbox. Nút Accept hiện nhận loại CALL_JOB_CREATED và chuyển job sang UPCOMING. Core cho phép DRAFT → UPCOMING hoặc CANCELLED. [Inbox](../../tradie-kite-app/src/screens/notifications/NotificationsScreen.tsx) · [Job service](../../tradie-kite-api/src/services/job.service.ts) | Thiếu liên kết yêu cầu từ hồ sơ đến đúng job, loại thông báo và hai hành động của thợ. Khi mở lại app cần hiển thị quyết định đã lưu trong Core, kể cả khi push không đến. |

## 2. Phương án và đánh đổi

### Phương án đề xuất

**Đợt 1 — Từ app của thợ đến hồ sơ trên web.** Triển khai cùng hợp đồng đọc của ADR-0080 sau khi cả hai quyết định được duyệt.

1. Trong Profile của app, thêm mục “Hồ sơ công khai”. Mở mục này thì đọc cấu hình riêng của tài khoản đã đăng nhập, kể cả khi hồ sơ đang ẩn. Đề xuất GET cùng đường dẫn với PATCH /tradies/profile/public. PATCH chỉ cho phép sửa slug, tên hiển thị, mô tả, vùng phục vụ, giá và tùy chọn nhận việc thuộc sở hữu của thợ. Badge giấy phép, bảo hiểm và điểm review lấy từ hệ thống. Tách công tắc hiển thị giá khỏi công tắc công khai hồ sơ.
2. Cho thợ xem các trường khách sẽ thấy trước khi bật. Yêu cầu slug hợp lệ, nghề và ít nhất một suburb phục vụ để có thể tìm được. Slug trùng trả 409, dữ liệu thiếu trả lỗi theo trường. Lưu trường và bật công khai trong cùng thao tác nguyên tử. Chỉ báo thành công sau phản hồi server. Với dữ liệu cũ, các cờ availableNow và emergencyCallouts có mặc định true trong schema. Cần thợ rà soát trước khi quảng bá khả năng nhận việc. Luôn cho phép tắt công khai dù dữ liệu cũ thiếu trường.
3. Web dùng slug làm định danh chung cho thẻ, ghim và hồ sơ. Không có tọa độ thì vẫn tìm được theo suburb. Giá ẩn hoặc phí chưa nhập hiển thị “Liên hệ báo giá”. Chỉ phí bằng 0 mới hiển thị miễn phí. Chỉ hiện badge mà dữ liệu chứng minh được. Gỡ công khai phải có hiệu lực ở lần đọc tiếp theo, kể cả URL trực tiếp. Trong đợt này, CTA khả dụng cuối cùng trên danh bạ thật là xem hồ sơ. Điều kiện này điều chỉnh đề xuất đặt nút Book ngay trong ADR-0080.

**Đợt 2 — Từ hồ sơ thật đến quyết định của thợ.**

1. Đề xuất POST /public/profiles/:slug/requests trong nhóm public. Nhận tên, phương thức liên hệ, suburb, mô tả công việc, thời gian mong muốn tùy chọn và sự đồng ý chia sẻ với thợ đã chọn. Server tự phân giải danh tính thợ và tenant. Kiểm tra lại hồ sơ còn công khai, đang hoạt động và đủ điều kiện nhận việc theo quy tắc giấy tờ của nhóm A. Hồ sơ bị gỡ trả 404, hồ sơ còn hiển thị nhưng bị tạm dừng nhận việc trả lỗi nghiệp vụ. Web giữ nội dung khi lỗi tạm thời.
2. Lưu một job DRAFT và thông báo bền vững có jobId cho đúng người nhận. Dùng khóa idempotency cho mỗi lần gửi, đảm bảo retry cùng nội dung trả cùng biên nhận kể cả hai request đến đồng thời. Chỉ trả thành công sau khi dữ liệu đã commit. Push là kênh đánh thức app. Inbox phải đọc lại được từ DB khi push lỗi. Trước khi bật đợt 2, xác nhận cơ chế bền vững cho chống trùng và khôi phục thông báo. Nếu cần thêm bảng hoặc mở rộng ranh giới ADR-0015, trình duyệt phần đó trước triển khai.
3. App mở thông báo đúng job, có “Chấp nhận” và “Từ chối”. Core xác thực thợ, kiểm tra trạng thái DRAFT và ghi quyết định một lần. Hai thiết bị phản hồi trái nhau phải đọc lại kết quả đã chốt. Web hiện “Đã gửi yêu cầu” cùng mã tham chiếu thực. Chỉ cung cấp tracking khi vòng đời công việc thực sự cấp token hợp lệ.

**Đánh đổi.** Đợt 1 cung cấp tìm kiếm hữu ích sớm và cho phép kiểm tra quyền riêng tư với hồ sơ thật. Đợt 2 cần xử lý dữ liệu liên hệ khách, ghi đồng thời và vòng đời job. Phương án nhỏ nhất là dừng sau đợt 1, khi đó phần Book trong nhóm E vẫn chưa hoàn thành. Kích hoạt marketplace cũ sẽ đưa escrow trở lại phạm vi đã loại bỏ. Xây thêm màn tìm thợ cho khách trên React Native sẽ nhân đôi giao diện khách mà chưa giải quyết khâu cung cấp dữ liệu từ thợ.

## 3. Pre-Decision Human Accessibility & UX Audit

- **Ngữ nghĩa và trình đọc màn hình.** Web có một h1, nhãn tìm kiếm, danh sách kết quả bằng văn bản tương đương các ghim và vùng status đọc số kết quả, lỗi gửi hoặc biên nhận. App dùng switch có accessibilityRole, tên và trạng thái checked. Đọc tên thợ và giờ mong muốn ở bước review. Phân biệt bằng chữ các trạng thái đã gửi, chấp nhận và từ chối.
- **Bàn phím và điều hướng.** Có thể tìm → mở hồ sơ → gửi yêu cầu chỉ bằng bàn phím, không cần thao tác bản đồ. Focus nhìn thấy được, trở về nút mở sau khi đóng sheet/dialog. Dialog modal giữ focus và hỗ trợ Escape. Khi form lỗi, chuyển focus tới trường cần sửa và giữ nội dung đã nhập.
- **Thị giác và vận động.** Dùng token WCAG AA, tương phản chữ thường ≥ 4.5:1, thành phần tương tác ≥ 3:1. Vùng chạm ≥ 44×44, hành động chính trên app ≥ 48×48. Hỗ trợ chữ phóng to, VoiceOver/TalkBack, prefers-reduced-motion và Reduce Motion trên mobile cho camera, sheet và trạng thái tải.

## 4. Tiêu chí nghiệm thu sau phê duyệt

- [ ] Tạo hai tài khoản thợ khác nhau. A bật hồ sơ qua app, khởi động lại vẫn thấy đúng cấu hình. Tìm trên web theo nghề và suburb trả về A, mở đúng slug. B không thể chỉnh hồ sơ A. A tắt công khai thì cả tìm kiếm và URL cũ ngừng trả hồ sơ đó.
- [x] Chạy API bằng quyền DB runtime trên dữ liệu test gồm hồ sơ ẩn, bị xóa mềm, ngừng hoạt động, thiếu tọa độ và ẩn giá. Kiểm tra JSON danh sách lẫn chi tiết, thứ tự phân trang ổn định, và web phân biệt kết quả rỗng, API lỗi, chưa có vị trí. Không hiển thị “verified” cho toàn bộ danh sách.
- [x] Gửi từ hồ sơ A, xác nhận chỉ A thấy đúng một yêu cầu trong inbox. Retry sau mất mạng hoặc bấm gửi hai lần vẫn cùng mã. Gỡ hồ sơ hoặc hết điều kiện trước lúc bấm gửi phải chặn ghi job. Thử slug lạ và xác nhận không thể đặt nhầm thợ demo.
- [ ] Tắt push, mở lại app, thử chấp nhận và từ chối trên hai yêu cầu riêng. Xác nhận trạng thái job phía Core, khả năng xử lý khi hai thiết bị thao tác đồng thời và quyền truy cập giữa hai thợ.
- [ ] API chạy npm run type-check và npm test. Web chạy npm run type-check, npm run lint và npm run build. App chạy npm run type-check, npm run lint và npm test -- --runInBand. Kiểm tra bàn phím, VoiceOver/TalkBack, tăng cỡ chữ và reduced motion. Chụp accessibility tree bằng Playwright MCP browser_snapshot khi có công cụ.

### Kết quả kiểm tra đợt 1 · 2026-12-23

- Kiểm thử hai tài khoản trên PostgreSQL local bằng role Core runtime đã xác nhận quyền sở hữu, xung đột slug, ẩn giá, lọc theo bán kính và gỡ công khai ở cả danh sách lẫn URL trực tiếp. Đã kiểm tra hai trang kết quả và thứ tự khi truy vấn lại.
- Chrome ở kích thước desktop và mobile đã đi từ bộ lọc đến hồ sơ bằng bàn phím, qua trạng thái rỗng, lỗi mạng và thử lại. Đã lưu accessibility tree trong ticket TRAD-25. Bài kiểm tra dùng bản đồ ở chế độ thiếu token.
- App đã qua kiểm thử component cho tải cấu hình, công khai và gỡ hồ sơ. Chưa kiểm tra trực tiếp bằng VoiceOver/TalkBack trên thiết bị. Các tiêu chí liên quan đến gửi yêu cầu thuộc đợt 2.

### Kết quả kiểm tra đợt 2 · 2026-12-23

- Web mở form từ hồ sơ thật, đối chiếu slug và ID thợ. Khách nhập số di động Úc và có thể ghi thời gian mong muốn. Thợ và khách thống nhất giờ, địa chỉ cụ thể và thanh toán trực tiếp. Core lưu yêu cầu vào workspace cá nhân, dùng bảng idempotency_keys hiện có với thời hạn bảy ngày. Thông báo trong DB và job DRAFT được ghi cùng giao dịch trước khi đẩy FCM.
- API nhận quyết định qua PATCH /jobs/:id/request-decision. Core khóa dòng job, kiểm tra chủ sở hữu và ghi quyết định cùng trạng thái job. Khi hai thiết bị phản hồi trái nhau, một yêu cầu thành công và yêu cầu còn lại nhận 409 để đọc lại trạng thái.
- Kiểm thử Chrome ở 1440px và 390px với PostgreSQL local đã ngắt phản hồi đầu tiên sau khi Core lưu, gửi lại và đối chiếu mã biên nhận với đúng bản ghi trong inbox đã đăng nhập. Kiểm tra cả hai kết quả ACCEPTED → UPCOMING và DECLINED → CANCELLED. Bằng chứng trong TRAD-26.
- Kiểm thử tích hợp bằng role runtime đã kiểm tra gửi trùng đồng thời, thiếu đồng ý, tài khoản khác, hồ sơ vừa gỡ, giấy tờ hết hạn và cấp lại, inbox khi push không đến. Jest kiểm tra hành động trên app và xử lý sự kiện push giả lập. Chưa xác minh FCM trên thiết bị thật hoặc VoiceOver/TalkBack.

## 5. Human Sign-off

- Decision: APPROVED on 2026-12-23 by the project owner in this conversation.
- Both phases approved. Implement phase 1 first. Live directory and profile actions end at profile viewing until phase 2 ships.
