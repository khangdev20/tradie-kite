# ADR-0155 · Đăng ký Solo qua Stripe · Hoãn IAP đến khi có tài khoản Apple Developer

**Status:** `STATUS: APPROVED`

## Decisions for review

**Chỉ đạo ngày 30/12/2026.** Tiếp tục dùng Stripe Checkout và Customer Portal hiện có trên bản app thử nội bộ. Hoãn IAP trên cả iOS và Android đến khi chủ dự án có tài khoản Apple Developer. Khi đó mới xem xét lại thiết kế IAP. Việc có tài khoản không tự phê duyệt triển khai.

**Phạm vi đã duyệt cho website**

- [x] Bổ sung Stripe Checkout và Customer Portal trên web với đường về HTTPS. Giữ đường về app hiện tại. Dùng chung khách hàng Stripe và quyền Solo tại Core để tránh đăng ký hai lần.
- [x] Giữ giá mục tiêu tại Úc là A$19/tháng cho người đăng ký sớm và A$29/tháng giá chuẩn. Giữ giá sáng lập khi thuê bao liên tục. Chốt khác biệt về dùng thử giữa ADR-0127 và điều khoản trước khi mở bán.

## Serious impacts

- [x] Một thợ có thể mở Checkout từ web và app cùng lúc. Kiểm tra quyền và phiên đang chờ trước khi tạo phiên mới. Giữ quyền theo kết quả Core xác minh kể cả khi người dùng đóng trình duyệt.
- [x] Đường về sai có thể khiến người dùng tưởng thanh toán thất bại và thử mua lại. Core chọn đường về theo kênh. Hiển thị trạng thái chờ và cho kiểm tra lại nếu webhook đến muộn.
- [x] Bản app thử nội bộ đang mở Stripe qua trình duyệt. Trước khi phân phối qua cửa hàng, rà soát quy định thanh toán của từng cửa hàng và cách người đã mua quản lý thuê bao.

## Metadata

- **Date created:** 2026-12-30
- **Scope of impact:** TRAD-176, TRAD-177 · Stripe Sandbox cho web và Core, giữ tương thích với bản app nội bộ. Chưa thay đổi điều khoản, bật Live hoặc phát hành lên cửa hàng.
- **Related spec:** [Quyền chủ tài khoản](../specs/2026-11-30-auth-flow.md), [mô hình dữ liệu](../specs/2026-11-29-database-schema-review.md), [màn BillingPlan](../specs/2026-12-25-mobile-construction-style.md), [đặc tả sản phẩm](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md).
- **Related decisions:** [ADR-0016](2026-11-30-auth-step-3-business-panel-sign-in.md), [ADR-0056](complete/2026-12-13-web-tradie-join-wiring.md), [ADR-0097](2026-12-26-account-controls-and-reauthentication.md), [ADR-0127](complete/2026-12-29-offline-subscription-and-review.md), [ADR-0145](2026-12-30-mobile-option-b-app-wide.md), [ADR-0154](complete/2026-12-30-stripe-sandbox-solo-plan-provisioning-script.md).

## 1. Context & Problem to Solve

[TRAD-175](../qa/2026-12-30-solo-checkout-sandbox.md) đã kiểm chứng chuyển Free → Solo → Free với Stripe Sandbox. Sau khi thanh toán thành công, Safari trên macOS không mở được `tradiemate://billing/success`. [Core](../../tradie-kite-api/src/routes/billing/index.ts) hiện chỉ chấp nhận đường về app. [Trang giá](../../tradie-kite-web/app/%28landing%29/Pricing.tsx) dẫn tới đăng ký tài khoản. [BillingPlan](../../tradie-kite-app/src/screens/profile/ProfileScreen.tsx) mở Stripe bằng trình duyệt ngoài.

Stripe vẫn là kênh đăng ký Solo duy nhất trong giai đoạn thử nội bộ theo ADR-0127 và ADR-0154. Chưa có luồng Checkout riêng trên website. Có thể xét phần web độc lập với IAP. Giữ nguyên Stripe Connect cho hóa đơn khách trả thợ và phạm vi website Business.

## 2. Proposed Options & Trade-offs

### Giai đoạn hiện tại · Stripe Sandbox

Bản app nội bộ tiếp tục mở Checkout và Customer Portal trong trình duyệt. Core nhận webhook và xác định quyền Free hoặc Solo. Giữ nguyên cách thu tiền hiện tại và chưa sửa nội dung dùng thử. Không thêm SDK, sản phẩm cửa hàng, webhook Apple/Google hoặc bảng dữ liệu IAP.

### Đề xuất tiếp theo · Stripe trên website

1. Nút Solo vào trang tài khoản `/billing`. Nếu chưa đăng nhập, giữ ý định mua Solo qua đăng nhập và `/join` bằng một giá trị cố định. Sau khi hoàn tất, quay lại trang xem giá, không tự thu tiền. Giữ nguyên [danh sách đường về Business Panel](../../tradie-kite-web/app/sign-in/config.ts).
2. Core xác nhận phiên Better Auth, chủ tài khoản, hồ sơ và điều kiện onboarding. Bổ sung đúng đường cần thiết vào [chính sách CORS](../../tradie-kite-api/src/utils/cors-policy.ts), kiểm tra nguồn và chống CSRF cho thao tác dùng cookie. Core chọn giá và tự tạo URL HTTPS trên tên miền cấu hình cho thành công, hủy và Portal. Không nhận URL đích tùy ý hoặc giá tiền từ trình duyệt.
3. Tái sử dụng Checkout đang mở cho cùng tài khoản và giá khi hợp lệ. Sau từ chối, cho tiếp tục đúng phiên còn hiệu lực kể cả khi Stripe đã tạo thuê bao `incomplete`. Nếu phiên hết hạn, đối soát trạng thái trước khi tạo phiên khác. Tách trạng thái đang chờ khỏi `canManageBilling`.
4. Trang trở về đọc lại quyền từ Core, báo đang xác nhận, cho kiểm tra lại và cho thoát an toàn. Không dùng kết quả trên URL để mở khóa. Giữ [webhook Stripe và xử lý lặp](../../tradie-kite-api/src/services/stripe-webhook.service.ts). Giữ đường về `tradiemate://billing/…` cho các phiên mở từ app nội bộ.

### Thiết kế IAP tạm hoãn · Chỉ xem xét khi có tài khoản Apple Developer

Phần này lưu thiết kế dài hạn. Trước khi triển khai, cần duyệt riêng ngoại lệ [ADR-0015 B2/B3](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) cho hai tích hợp cửa hàng, thông báo máy chủ và một bảng giao dịch. Đối chiếu [Apple, mục 3.1.1 và 3.1.3(b)](https://developer.apple.com/app-store/review/guidelines/) và [chính sách thanh toán Google Play](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en) cho thị trường Úc. Xét rủi ro thu trùng, khôi phục sai tài khoản và mất cách quản lý thuê bao cũ trước khi thay nút Stripe trong app.

| Nơi bắt đầu | Khi đang Free | Khi đã có Solo |
| --- | --- | --- |
| Website | Đăng nhập hoặc hoàn tất đăng ký, xem giá, chủ động mở Stripe Checkout | Mua trên web thì mở Stripe Customer Portal. Mua qua cửa hàng thì hiển thị nơi quản lý tương ứng. |
| iOS | Mua thuê bao tự gia hạn bằng StoreKit 2 | Mua trên App Store thì quản lý bằng Apple. Có hành động khôi phục giao dịch. |
| Android | Mua bằng Google Play Billing | Mua trên Play thì mở quản lý thuê bao Play. Có hành động khôi phục giao dịch. |

Dùng được quyền đã mua trên nền tảng khác khi đăng nhập cùng tài khoản. Trong app, nếu đã mua ở nơi khác, chỉ hiển thị nguồn, trạng thái và thời hạn. Không chào mua qua Stripe, so sánh giá giữa các kênh hay chuyển khách sang trình duyệt để thanh toán. Đổi kênh khi quyền cũ đã hết và không còn giao dịch chờ xử lý. Không tự chuyển thuê bao hoặc hứa giữ giá khi đổi kênh.

#### Mua và khôi phục trong app

- **iOS.** Dùng một nhóm thuê bao Solo theo tháng, giá do App Store trả về. Gắn [appAccountToken](https://developer.apple.com/documentation/appstoreserverapi/appaccounttoken) do Core cấp. Theo dõi giao dịch kể cả sau khi mở lại app. Gửi giao dịch đã ký cho Core xác minh, chỉ hoàn tất sau khi ghi nhận bền vững. Nhận [App Store Server Notifications V2](https://developer.apple.com/documentation/appstoreservernotifications/receiving-app-store-server-notifications), kiểm tra chữ ký và đối soát [trạng thái thuê bao](https://developer.apple.com/documentation/appstoreserverapi/get-all-subscription-statuses). Dùng `originalTransactionId` để nhận diện chuỗi gia hạn. Khi khôi phục, đọc [quyền hiện tại](https://developer.apple.com/documentation/storekit/transaction/currententitlements), cho phép đồng bộ theo yêu cầu người dùng.
- **Android.** Dùng một thuê bao tháng trên Play. Truyền mã tài khoản ẩn danh bằng `setObfuscatedAccountId`. Core kiểm tra token với `purchases.subscriptionsv2.get`, gồm ứng dụng, sản phẩm, gói cơ sở, tài khoản và trạng thái. Xử lý token thay thế theo [hướng dẫn xác minh giao dịch](https://developer.android.com/google/play/billing/security). Khi đã cấp quyền bền vững, xác nhận giao dịch mới ngay trên máy chủ, thử lại nếu gián đoạn. Truy vấn lại giao dịch khi quay lại app và khi khôi phục. Xác thực thông báo RTDN qua Pub/Sub rồi [đọc trạng thái từ Play](https://developer.android.com/google/play/billing/lifecycle/subscriptions).
- Dùng lớp kết nối React Native mỏng với SDK chính thức. Không thêm nhà cung cấp trung gian. Hiển thị giá bản địa hóa từ cửa hàng, thời hạn, cách hủy, liên kết điều khoản và riêng tư. Không mở bán nếu sản phẩm chưa tải được hoặc sai môi trường. Nếu khôi phục không khớp tài khoản, hướng dẫn đăng nhập đúng tài khoản hoặc liên hệ hỗ trợ, không hiển thị danh tính của chủ khác.

#### Dữ liệu, quyền và chống mua trùng

- Giữ `tradie_subscriptions` cho Stripe. Thêm một bảng `store_subscriptions` cho Apple và Google, gắn với thợ, nguồn, môi trường, sản phẩm, mã giao dịch gốc hoặc giá trị băm của token, trạng thái, kỳ hạn, gia hạn và thời điểm xác minh. Khóa duy nhất theo nguồn, môi trường, định danh giao dịch. Bảo vệ token cần dùng để đối soát, không ghi token, URL Checkout hoặc nội dung giao dịch vào log hay analytics.
- Trước khi mở trang mua hoặc hộp thoại của cửa hàng, Core khóa tài khoản trong giao dịch ngắn, kiểm tra tất cả nguồn và ghi nhận ý định mua có thời hạn. Dùng cùng khóa khi xử lý kết quả. Không giữ khóa DB trong lúc chờ mạng. Khi hết thời gian chờ, kiểm tra lại nhà cung cấp. Nếu còn giao dịch chờ xác nhận, cho khôi phục hoặc kiểm tra lại, không mời mua lần hai.
- Tái dùng `raw_webhooks` với mã sự kiện phân biệt theo nguồn và môi trường, hàng đợi thử lại và `outbox`. Cập nhật [dịch vụ quyền](../../tradie-kite-api/src/services/entitlement.service.ts) để xét tất cả nguồn hợp lệ cho cùng thợ. Không lấy dòng cập nhật gần nhất làm quyết định duy nhất. Giữ hợp đồng hiện tại cho app cũ, bổ sung nguồn quản lý, tình trạng chờ và các hành động khả dụng trên từng nền tảng.
- Mua chờ duyệt, bị từ chối hoặc chưa xác minh không cấp quyền mới. Khi hủy gia hạn, người dùng vẫn giữ quyền đến hết kỳ. Tôn trọng trạng thái gia hạn, ân hạn, tạm giữ, hết hạn, hoàn tiền và thu hồi của từng nguồn. Không áp dụng máy móc thời hạn ân hạn Stripe cho cửa hàng. Hết quyền một nguồn không được xóa quyền còn hiệu lực từ nguồn khác.
- Giữ lịch sử và mã chống lặp tối thiểu theo chính sách dữ liệu. Khi xóa tài khoản theo ADR-0097, giải thích nơi hủy, ngăn webhook cũ khôi phục tài khoản hoặc tái gắn giao dịch theo email. Khi tắt triển khai, chỉ tắt mua mới theo từng kênh, giữ nhận sự kiện, khôi phục và quản lý thuê bao đã có.

### Giá và chi phí dự kiến · Stripe hiện tại và IAP sau này

[Trang giá](../../tradie-kite-web/app/%28landing%29/Pricing.tsx) dành giá sáng lập cho ba tháng đầu sau phát hành. Đặt mức giá theo từng cửa hàng, kiểm tra giá thực tế tại Úc và cách giữ giá cũ cho người còn thuê bao trước khi đổi giá cho người mua mới. Không dùng ưu đãi tự hết sau ba tháng cho lời hứa giữ giá khi còn đăng ký. Nếu cửa hàng không có đúng mức giá dự kiến, chờ duyệt mức thay thế trước khi mở bán.

[Điều khoản hiện tại](../legal/terms-and-conditions.md) và đặc tả còn ghi dùng thử 7 ngày không cần thẻ, trong khi ADR-0127 bỏ kỳ dùng thử và Stripe Sandbox thu tiền ngay khi đăng ký. Đề xuất không thêm kỳ dùng thử trong đợt này. Trước khi mở bán, thống nhất thông tin dùng thử, gia hạn, hủy, hoàn tiền và phiên bản đồng ý trên các kênh. Phối hợp với [ADR-0153](2026-12-30-retire-legacy-third-party-remnants.md) nếu cùng thay đổi phiên bản. Quyết định này không tự duyệt ADR-0153.

Ước tính minh họa trên giá niêm yết bằng AUD, làm tròn đến cent. Dùng để so sánh chi phí, chưa tính điều chỉnh thuế, ưu đãi, hoàn tiền, phí tài khoản nhà phát triển hoặc hợp đồng riêng.

| Kênh và giả định | Phí cho A$19 | Phí cho A$29 |
| --- | ---: | ---: |
| [Stripe AU](https://stripe.com/au/pricing) thẻ nội địa 1,65% + A$0,30 và [Billing](https://stripe.com/au/billing/pricing) 0,7% | A$0,75 | A$0,98 |
| [Apple](https://developer.apple.com/app-store/subscriptions/) trường hợp 30% năm đầu | A$5,70 | A$8,70 |
| Apple khi đủ điều kiện mức 15% hoặc [Google Play](https://support.google.com/googleplay/android-developer/answer/112622?hl=en) giả định tổng phí 15% | A$2,85 | A$4,35 |

Xác nhận mức áp dụng cho tài khoản và thị trường Úc trước phát hành. Quản lý trực tiếp ba nguồn thanh toán đòi hỏi đội phát triển duy trì hai SDK, xác minh máy chủ, cấu hình sản phẩm, luồng thông báo và kiểm thử trên thiết bị. Không thêm phí nền tảng cho khoản khách trả thợ.

### Phương án khác · Chỉ mở Stripe trên web

Bỏ nút Stripe ngay sẽ khiến bản app thử mất đường mua và quản lý khi trang web còn chưa sẵn sàng. Giữ luồng hiện có để tiếp tục kiểm thử. Khi xét lại IAP, có thể cân nhắc dịch vụ trung gian nếu lợi ích giảm công việc xác minh bù được chi phí và dữ liệu cần chia sẻ.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Theo [Design System v2](../web_design_system_v2_spec.md), [Join](../design/Join.dc.html) và BillingPlan trong ADR-0145. Web có `main`, một `h1`, tiêu đề con tuần tự, liên kết để điều hướng và nút cho từng thao tác. App dùng `accessibilityRole`, `accessibilityLabel` và `accessibilityState` cho trạng thái bận, khóa. Cho trình đọc màn hình biết tên gói, giá, chu kỳ và nơi quản lý trước khi mua. Dùng vùng thông báo lịch sự và VoiceOver/TalkBack để đọc thay đổi quyền một lần. Tránh thông báo lặp mỗi lần truy vấn lại.

### 3.2. Keyboard & Navigation

Tab theo thứ tự gói hiện tại, giá, mua hoặc quản lý, khôi phục, trợ giúp. Có `:focus-visible`, hỗ trợ bàn phím và Switch Control. Hộp thoại của sản phẩm giữ tiêu điểm khi mở, Escape hoặc Back đóng và trả tiêu điểm về nút gốc. Sau Checkout đưa tiêu điểm đến tiêu đề kết quả. Khi đóng giao diện hệ thống, trở về trạng thái vừa cập nhật mà không tự mở lại giao dịch. Không thêm phím tắt.

### 3.3. Visual, Cognitive & Motor

Đảm bảo tương phản WCAG AA 4,5:1 cho chữ thường và 3:1 cho chữ lớn, điều khiển. Vùng thao tác tối thiểu 44×44 px trên web, 44×44 pt trên iOS, 48×48 dp trên Android. Ưu tiên 48×48 khi dùng tại công trường. Hỗ trợ chữ 200%, sáng/tối, `prefers-reduced-motion` và Reduce Motion. Phân biệt bằng chữ giữa chờ xác nhận, từ chối, hủy gia hạn, hết quyền và mất mạng. Cho kiểm tra lại hoặc khôi phục, tránh gợi ý mua lại khi chưa rõ kết quả.

## 4. Verification Plan

### Stripe

[Biên bản TRAD-177](../qa/2026-12-30-solo-web-checkout.md) ghi nhận kiểm thử từ trang giá đến Checkout và Portal trên HTTPS cục bộ.

- [x] **Core cục bộ.** Kiểm tra kiểu, 473 ca tự động, đăng nhập chủ tài khoản, khóa phiên theo hồ sơ, chặn đường về tùy ý và tránh mở phiên trùng giữa app và web.
- [x] **Website.** Kiểm tra kiểu, lint và build. Kiểm thử giao diện trên Chromium và WebKit. Giao dịch Stripe Sandbox A$19 từ bảng giá qua đăng nhập, quay lại sau khi hủy, thẻ bị từ chối, thử lại cùng phiên, kích hoạt và Portal. Xác minh tiêu điểm, bàn phím và cây truy cập.
- [x] **Webhook.** Core xử lý 7 sự kiện Sandbox riêng biệt. Đã kiểm tra chuyển Free → Solo → Free. Dùng mô phỏng để kiểm tra mất mạng và đường về trước webhook.
- [ ] **App nội bộ.** Thử Checkout và Portal trên máy thật, kiểm tra khi hủy, quay về từ trình duyệt, mở lại app và đổi hồ sơ. Quyền phải do Core xác nhận.
- [ ] **Staging.** Kiểm tra endpoint webhook công khai, cookie trên tên miền triển khai, hai tài khoản, đổi hồ sơ, phiên đồng thời và đối soát khi thiếu sự kiện.
- [ ] **Khả năng truy cập.** Kiểm tra với trình đọc màn hình thật.

### IAP · Hoãn đến khi có tài khoản Apple Developer

- [ ] **Core.** Kiểm tra migration, quyền DB, khả năng đọc dữ liệu cũ và xác minh giao dịch từ từng cửa hàng.
- [ ] **App.** `npm run type-check`, `npm run lint` không lỗi, `npm test -- --runInBand`. Thử Apple Sandbox và Play license tester trên bản cài thử. Kiểm tra thanh toán chờ, gia hạn, từ chối, khôi phục trên máy khác, gỡ và cài lại, chuyển tài khoản, hủy cuối kỳ, hoàn tiền, thu hồi, mất mạng và gián đoạn xác nhận. Kiểm tra VoiceOver, TalkBack, chữ lớn và giảm chuyển động.
- [ ] **Liên nền tảng.** Mua ở mỗi kênh, kiểm tra quyền trên cả ba. Đăng nhập tài khoản khác không có quyền. Không mở luồng mua thứ hai cho cùng tài khoản. Kiểm tra người dùng Stripe cũ và trường hợp hai nguồn cùng hiệu lực. Xác nhận đường thu hóa đơn qua Stripe Connect và quyền Free vẫn giữ nguyên.
- [ ] Ghi bằng chứng đã che dữ liệu theo từng môi trường. Chỉ mở từng kênh khi thông tin giá, điều khoản, quản lý và khôi phục đã được xác minh. Giữ tắt kênh thiếu cấu hình hoặc bằng chứng thử nghiệm.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ dự án
- **Date approved:** 2026-12-30
- **Notes / Attached conditions:** “duyệt ADR-0155, triển khai Stripe Checkout trên website giúp tôi nhé”. Duyệt phần Stripe Sandbox trên website, gồm Checkout, Portal và đường về HTTPS. Giữ Stripe cho app nội bộ. Hoãn cả hai tích hợp IAP đến khi có tài khoản Apple Developer. Giữ cách thu hiện tại của ADR-0127. Cần chốt nội dung dùng thử trước khi mở bán. Chưa duyệt Live hoặc thay đổi điều khoản.
