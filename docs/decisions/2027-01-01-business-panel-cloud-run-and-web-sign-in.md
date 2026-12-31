# ADR-0177 · Đưa Business Panel lên GCP Dev trước khi gắn domain qua Cloudflare Worker

**Status:** `STATUS: PENDING_HUMAN_APPROVAL`

## Decisions for review

- [ ] Triển khai Panel độc lập lên Cloud Run tại Sydney. Chỉ sau khi revision và URL dịch vụ vượt kiểm tra mới gắn `dev-sites.tradiekite.com.au` vào Cloudflare Worker `tradiekite-dev-sites`. Worker chuyển tiếp tới URL GCP của dịch vụ.
- [ ] Giữ màn hình đăng nhập trên `dev.tradiekite.com.au` và tài khoản Core. Trả người dùng về đúng trang Panel, mặc định là `https://dev-sites.tradiekite.com.au/dashboard`. Hoãn màn hình đăng nhập riêng.
- [ ] Bắt buộc kiểm tra URL ở bước build, khởi động và trên trình duyệt. Dừng phát hành nếu còn địa chỉ cục bộ, sai môi trường hoặc cấu hình cookie không an toàn.
- [ ] Thay kế hoạch Dev trong [ADR-0160](2026-12-30-deploy-business-panel-gcp.md) khi ADR này được duyệt. Không kích hoạt Website Add-on, storefront hay hàng đợi xuất bản. Không thay đổi production.

## Serious impacts

- [ ] **Mất quyền truy cập sau đăng nhập.** DNS chưa sẵn sàng, cookie sai miền hoặc URL cũ trong bản build khiến người dùng mắc kẹt. Giữ quyền truy cập giới hạn đến khi kiểm tra đủ vòng đăng nhập, tải lại và đăng xuất qua domain thật.
- [ ] **Lộ phiên giữa các subdomain.** Cookie miền cha đi tới mọi subdomain phù hợp. Chặn mở truy cập nếu có tenant, dịch vụ ngoài kiểm soát hoặc production dùng chung miền mà chưa tách được phiên. Có thể cần đăng nhập lại một lần.
- [ ] **Truy cập thẳng vào origin.** Chỉ tin tên miền chuyển tiếp sau khi xác thực Worker tại đầu vào Cloud Run. Từ chối yêu cầu trực tiếp không có bằng chứng hợp lệ, kể cả khi có header giả tên miền.
- [ ] **Ảnh hưởng Web và Core đang chạy.** Ghi lại revision, cấu hình, phiên bản secret và tuyến cũ trước khi đổi. Giới hạn chi phí Dev và quyền truy cập DB. Không thay dịch vụ khác trong dự án chung.

## Metadata

- **Date created:** 2027-01-01
- **Ticket:** TRAD-226
- **Scope of impact:** GCP Dev, Cloudflare Worker, `tradie-kite-business/panel`, `tradie-kite-web`, `tradie-kite-api`. Chỉ đề xuất triển khai và các kiểm tra cần thiết cho đăng nhập.
- **Related specs:** [Danh tính và phiên](../specs/2026-11-30-auth-flow.md), [Business Panel](../specs/2026-11-28-business-website-and-panel.md), [API](../specs/2026-12-02-business-panel-api.md), [Thiết kế web](../web_design_system_v2_spec.md).
- **Related decisions:** [0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [0016](2026-11-30-auth-step-3-business-panel-sign-in.md), [0052](2026-12-11-cloudflare-web-and-core-vps.md), [0156](2026-12-30-business-panel-operations.md), [0173](2027-01-01-business-panel-growth-and-dispatch-features.md), [0176](2027-01-01-business-panel-security-settings-and-calendar.md).

---

## 1. Context & Problem to Solve

Kiểm tra chỉ đọc ngày 01/01/2027 tại `australia-southeast1` trong dự án Dev của [Core](../deploy-api-gcp.md). Mã tham chiếu `363ecc4`. Kết quả này cần đo lại khi triển khai.

| Nơi kiểm tra | Kết quả quan sát |
| --- | --- |
| Cloud Run | `tm-web-temp` và `tm-core-temp` đang phục vụ. Chưa thấy `tm-business-temp`. Web đặt đúng bốn URL ở bảng dưới. Core chạy `NODE_ENV=development`, `AUTH_DEV_MOCK=0`, có `BETTER_AUTH_URL` đúng. Chưa đọc nội dung secret Core. |
| Web Dev | GET `/sign-in/complete` không có `return_to` trả HTTP 307 tới `https://dev-sites.tradiekite.com.au/dashboard`. Đây là phép thử chuyển hướng, chưa chứng minh đăng nhập thành công. DNS đích trả `NXDOMAIN` cho A, AAAA và CNAME. |
| HTML trang đăng nhập | `og:image` và `twitter:image` còn dùng `http://localhost:8080/og-image.png`. [Layout](../../tradie-kite-web/app/layout.tsx) dùng đường dẫn ảnh tương đối. [API client](../../tradie-kite-web/lib/api.ts) còn mặc định về loopback nếu thiếu URL khi build. |
| Panel | [Layout](../../tradie-kite-business/panel/app/layout.tsx) và [điểm vào đăng nhập](../../tradie-kite-business/panel/app/(auth)/sign-in/page.tsx) có thể dùng `localhost:4200`. [Cấu hình web](../../tradie-kite-business/panel/config/web-url.ts) có thể dùng tên miền cũ. [Bộ định tuyến](../../tradie-kite-business/panel/server/request-handler.ts) có thể đưa host lạ sang storefront. |

ADR-0160 còn chờ duyệt, gắn Redis sidecar và webhook vào đợt đầu. [Quy tắc ưu tiên](../../AGENTS.md#business-panel-and-mobile-app-first) và ADR-0173 yêu cầu Panel chạy độc lập. Phạm vi đợt này là Dashboard, API Panel và đăng nhập Dev. Giữ các điều kiện quyền và 2FA của ADR-0176. Không dùng thay đổi chưa commit hoặc giảm kiểm tra quyền để vượt bước nghiệm thu.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed) · Cloud Run trước, gắn domain sau

Đường đi của yêu cầu sau khi mở truy cập là **trình duyệt → `dev-sites.tradiekite.com.au` → Worker `tradiekite-dev-sites` → URL dịch vụ `tm-business-temp` → Next.js và Fastify**. URL dịch vụ lấy từ `status.url` của Cloud Run sau deploy. Chỉ Worker và công cụ kiểm tra hạ tầng được dùng URL này.

#### Cấu hình bắt buộc

| Dịch vụ | Biến | Giá trị Dev | Thời điểm kiểm tra |
| --- | --- | --- | --- |
| Web và Core | `WEB_APP_URL` | `https://dev.tradiekite.com.au` | Khi chạy, khi build Web nếu tạo metadata tĩnh |
| Web và Core | `BUSINESS_PANEL_URL` | `https://dev-sites.tradiekite.com.au` | Khi chạy và khi build Web |
| Web và Panel | `CORE_AUTH_URL` | `https://dev-api.tradiekite.com.au/api/auth` | Build và khi chạy |
| Web | `NEXT_PUBLIC_API_URL` | `https://dev-api.tradiekite.com.au` | Build và khi chạy |
| Panel | `PANEL_URL` | `https://dev-sites.tradiekite.com.au` | Build và khi chạy |
| Panel | `NEXT_PUBLIC_WEB_URL` | `https://dev.tradiekite.com.au` | Build và khi chạy |
| Panel | `CORE_API_URL` | `https://dev-api.tradiekite.com.au` | Khi chạy, không thêm `/api/auth` |
| Core | `BETTER_AUTH_URL` | `https://dev-api.tradiekite.com.au` | Khi chạy |
| Core | `AUTH_COOKIE_DOMAIN` | `tradiekite.com.au` | Chỉ bật sau kiểm tra miền cha bên dưới |
| Core | `AUTH_DEV_MOCK` | `0` | Khi chạy, kể cả Dev |
| Web và Panel | `NODE_ENV` | `production` | Build và khi chạy |
| Worker | `PANEL_ORIGIN_URL` (mới) | HTTPS `status.url` của dịch vụ đã kiểm tra, cố định theo môi trường | Sau khi dịch vụ GCP đạt kiểm tra |
| Worker và Panel | `PANEL_ORIGIN_SECRET` (mới) | Cùng giá trị bí mật riêng cho kết nối Worker tới Panel | Khi chạy, không dùng lại token Core |

- So khớp URL đã phân tích với danh sách trên theo đúng dịch vụ. Cấm thiếu biến, sai host, HTTP, userinfo, port khác, query, fragment hay path dư. Chặn `localhost`, IP loopback IPv4/IPv6, IP nội bộ, miền cũ và `*.run.app` ở mọi URL trình duyệt, API ứng dụng, callback và metadata. Không suy ra domain từ request. Áp dụng tại GCP kể cả khi Core đang chạy chế độ development. Bảo toàn cấu hình cho kiểm thử cục bộ theo ADR-0042.
- [Next.js đóng gói các biến công khai khi build](https://nextjs.org/docs/app/guides/environment-variables). Build đúng môi trường, đối chiếu lại trước khi khởi động và kiểm tra HTML/JS thực tế. Đặt `metadataBase` theo `WEB_APP_URL` và dùng URL đúng cho ảnh chia sẻ. Khi sai giá trị đã đóng gói, build lại image. Không đưa secret vào `NEXT_PUBLIC_*`, build args, layer, log hay báo cáo.
- Đọc cấu hình hiệu lực sau khi ghép secret với biến Cloud Run. Dừng khi hai nguồn mâu thuẫn. Chỉ báo tên biến lỗi. Dùng [Secret Manager](https://docs.cloud.google.com/run/docs/configuring/services/secrets) ghim phiên bản số, tài khoản runtime riêng, quyền đọc đúng secret. Worker lưu khóa trong [Cloudflare Secrets](https://developers.cloudflare.com/workers/configuration/secrets/). Giữ nguyên các biến Core không thuộc đợt này.

#### Cấu hình riêng và giới hạn

- **Panel.** Đặt `ENABLE_WEBSITE_ADDON=false`, `BUSINESS_DATABASE_URL` tới PostgreSQL Dev qua TLS bằng role được [runtime](../../tradie-kite-business/panel/server/runtime.ts) kiểm tra theo `tm_business_runtime`, `INTERNAL_SERVICE_TOKEN` trùng khóa Core chấp nhận. Xác minh đường đi server tới `/internal/sessions/resolve` và `INTERNAL_IP_ALLOWLIST` nếu có. Không nới quyền mạng để xử lý lỗi phiên. Kiểm tra migration đúng với commit chuẩn bị phát hành, không seed hay di chuyển dữ liệu tự động.
- **Điều kiện từ ADR-0173.** Chỉ đóng gói khi [schema](../../tradie-kite-business/panel/server/config/schema.ts) và runtime trong commit được chọn chạy được với cờ trên, không cần `STOREFRONT_RATE_SECRET`, `BUSINESS_PLATFORM_SUFFIX`, `R2_*`, `BUSINESS_REDIS_URL` hay `OUTBOX_WEBHOOK_SECRET`. Tại `363ecc4` điều kiện này chưa đạt. Không chạy Redis sidecar hoặc worker website. Chưa mở nhận yêu cầu công khai khi chưa có giới hạn tốc độ với `PANEL_INTAKE_RATE_SECRET` riêng. Không dùng khóa Core thay thế.
- **Core.** Kiểm tra `BUSINESS_WEBHOOK_URL` trong secret hiệu lực. Nếu còn là URL cục bộ dành cho đồng bộ chưa kích hoạt, bỏ biến đó và xác minh [outbox](../../tradie-kite-api/src/services/outbox.service.ts) giữ bản ghi chờ. Không trỏ vào `/events/core` khi chưa có consumer. Nếu phát hiện đích thật đang hoạt động, giữ nguyên và dừng để đánh giá tác động. Không đổi Redis đang dùng cho Core. Cấm loopback ở domain ứng dụng kể cả trên Dev.
- **Phiên.** Theo [cấu hình Better Auth](../../tradie-kite-api/src/config/auth.ts), kiểm tra danh sách subdomain, DNS ủy quyền, dịch vụ đang nhận cookie và xung đột tên cookie trước khi đặt miền cha. [Cookie có Domain bao gồm các subdomain](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie). Nếu chưa bảo đảm cách ly, giữ Panel ở chế độ thử giới hạn, dừng mở đăng nhập và trình phương án tách miền. Kiểm tra `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, hạn dùng, xóa cookie cũ và đăng xuất. Giữ danh sách origin web tin cậy đúng ba origin đã khai báo, giữ scheme app đã duyệt và [CORS theo tuyến](../../tradie-kite-api/src/utils/cors-policy.ts). Không cho origin tùy ý nhận credentials.

#### Trình tự phát hành và điểm dừng

1. **Chốt đầu vào.** Ghi lại commit, digest, revision đang nhận traffic, phiên bản secret, DNS và Worker hiện có. Đối chiếu dự án và vùng với runbook Core. Dùng bản trích từ Git, lockfile gốc, các workspace phụ thuộc và tài khoản build riêng. Kiểm tra tệp gửi lên Cloud Build. Không gửi `.env`, khóa, dữ liệu người dùng. Đóng gói Next.js đã build và [server.ts](../../tradie-kite-business/panel/server.ts) với trình chạy TypeScript phù hợp. Nạp secret trước khi import cấu hình. Lắng nghe `0.0.0.0:$PORT` theo [hợp đồng Cloud Run](https://docs.cloud.google.com/run/docs/container-contract). Địa chỉ lắng nghe chỉ dùng nội bộ container.
2. **Triển khai GCP trước.** Tạo hoặc cập nhật `tm-business-temp` trong `australia-southeast1`, min 0, max 1 instance, 1 vCPU, 1 GiB. Với dịch vụ đã có, dùng [revision gắn tag chưa nhận traffic](https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration). Với lần tạo đầu, khóa origin ngay từ lúc khởi động. Chưa tạo bản ghi DNS hay gắn Custom Domain. Dùng TCP startup probe. Kiểm tra revision Ready và truy cập bằng công cụ triển khai có secret, mô phỏng đúng header do Worker đặt.
3. **Xác nhận GCP deploy thành công.** Qua revision đã chọn, kiểm tra `/health` trả 200 và PostgreSQL ok, `/v1/me` không phiên trả 401, `/dashboard` và asset tải đúng, `/sign-in` chuyển về Web Dev. Không có secret thì truy cập origin trực tiếp phải bị từ chối. Chuyển traffic dịch vụ sang revision này, đọc lại `status.url` và kiểm tra lại trên URL ổn định. Chỉ đạt khi đúng revision nhận 100% và toàn bộ phép thử trên đều qua. Lỗi bất kỳ thì dừng tại GCP, giữ nguyên Cloudflare.
4. **Sau đó mới gắn domain qua Worker.** Đặt `PANEL_ORIGIN_URL` bằng URL dịch vụ ổn định vừa xác minh. Triển khai Worker ở chế độ giới hạn nhóm thử, tắt URL phụ và preview công khai. Kiểm tra xung đột DNS, chỉ gắn [Workers Custom Domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) đúng `dev-sites.tradiekite.com.au` vào `tradiekite-dev-sites`. Để Cloudflare cấp DNS và TLS. Không tạo CNAME trực tiếp tới Cloud Run, wildcard, route cho miền khách hoặc chuyển trình duyệt sang GCP. Đợi DNS và chứng chỉ hợp lệ.
5. **Kiểm tra qua domain thật.** Đưa các thay đổi cấu hình Core và Web đã thử lên Dev nếu cần, giữ nguyên các dịch vụ khác. Kiểm tra chuỗi đăng nhập dưới đây bằng tài khoản thử qua hostname thật với giới hạn truy cập Dev. Chỉ mở cho nhóm Dev dự kiến khi tất cả kiểm tra đạt. Ghi kết quả, phiên bản, cách quay lui vào runbook, dọn tag, tệp tạm và IAM build tạm.

**Ranh giới Worker.** Chấp nhận đúng host và HTTPS, dựng URL mới từ origin cố định, gán path và query riêng. Không ghép chuỗi do khách cung cấp làm hostname. Loại bỏ header chứng thực origin và forwarded do khách gửi. Đặt lại `X-Forwarded-Host` bằng tên Panel và `X-Forwarded-Proto=https`, chèn khóa riêng qua header nội bộ. Bảo toàn phương thức, body, Origin, cookie, từng `Set-Cookie` và trạng thái HTTP. Không tự theo redirect. Chỉ trả `Location` tương đối an toàn hoặc URL thuộc đích được duyệt của tuyến. Dừng khi thấy hostname hạ tầng. Bỏ qua cache cho HTML xác thực, API, chuyển hướng và phản hồi có cookie. Không ghi cookie, header bí mật hoặc query nhạy cảm.

**Ranh giới Cloud Run.** Đề xuất kiểm tra `PANEL_ORIGIN_SECRET` trước mọi tuyến, gồm health, UI, API và tài nguyên tĩnh. Từ chối nếu thiếu/sai và không chuyển khóa xuống ứng dụng. Giới hạn `BUSINESS_TRUSTED_PROXIES` theo hop Cloud Run đã xác minh thay vì tin mọi IP. Kiểm tra host chuyển tiếp duy nhất khớp `PANEL_URL` sau xác thực. Host lạ bị từ chối, không chuyển sang storefront. Xác thực Worker không thay cho kiểm tra phiên, vai trò, tổ chức, Origin hay hồ sơ khi ghi.

#### Đường đi đăng nhập

1. Người dùng mở thẳng Web `/sign-in` hoặc Panel. Panel `/` dẫn tới `/dashboard`. Nếu [phiên Panel](../../tradie-kite-business/panel/app/panel-session.tsx) hết hạn, chuyển sang `https://dev.tradiekite.com.au/sign-in` với một `return_to` mã hóa đúng một lần, tạo từ `PANEL_URL` và đường dẫn đã lọc.
2. [Web](../../tradie-kite-web/app/sign-in/page.tsx) xác minh đích bằng [panelDestination](../../tradie-kite-web/app/sign-in/config.ts) trước đăng nhập. Dùng Core trên `dev-api`. Đối với OAuth, đối chiếu callback của nhà cung cấp trên Core rồi trở về Web `/sign-in/complete`. [Trang hoàn tất](../../tradie-kite-web/app/sign-in/complete/page.tsx) xác minh lại trước khi chuyển sang Panel. Giữ `intent=solo` về `/billing` và luồng lỗi nhà cung cấp trên Web.
3. Chỉ nhận đúng origin Panel, đường dẫn Dashboard được hỗ trợ và tham số nghiệp vụ an toàn. Giữ đích hợp lệ như `/dashboard/schedule`. Loại bỏ thông tin xác thực, fragment và tham số chuyển hướng lồng nhau. Khi tắt add-on, không trả về `/sites`, `/edit-site` hay `/site-preview`. Khi đích thiếu, lặp, sai hoặc thuộc host khác, dùng `https://dev-sites.tradiekite.com.au/dashboard`. Khi cấu hình hệ thống sai, dừng và báo lỗi có thể thử lại.
4. Xác nhận Core `/api/auth/get-session` và Panel `/v1/me` nhận đúng phiên, tổ chức và quyền. Nếu phiên không qua được sau callback, dừng vòng lặp và hiện cách đăng nhập lại. Lỗi kết nối Core hoặc lỗi dịch vụ không được giả thành hết phiên. Không đưa cookie hay token vào URL.

**Đánh đổi và chi phí.** Dùng lại GCP và Cloudflare hiện có theo ADR-0015. Không thêm nhà cung cấp, gói giá hay bảng dữ liệu. Có thêm một lượt proxy, khóa cần xoay và thời gian khởi động nguội. Cloud Build, lưu image, truy cập secret, Worker và lưu lượng có thể phát sinh phí. Ước tính theo tải thử và hạn mức tài khoản trước khi tạo tài nguyên. Không bật số instance tối thiểu trả phí liên tục.

**Quay lui.** Nếu GCP lỗi trước khi map, giữ nguyên DNS. Nếu kiểm tra sau map thất bại, khóa truy cập ở Worker, khôi phục đồng bộ revision, phiên bản secret và cấu hình Web/Core/Panel đã ghi nhận. Khôi phục phiên bản Worker cũ nếu có. Lần đầu chưa có đích tốt thì trả trang bảo trì 503 có hướng dẫn thử lại trên domain thật hoặc tháo riêng mapping vừa thêm khi cần. Không chuyển về localhost hoặc origin thô. Nếu cookie thay đổi, xử lý cả cookie cũ và yêu cầu đăng nhập lại. Đo lại Web, Core và đường dẫn mặc định. Giữ nguyên DB.

### Option B (Alternative considered) · Đưa trình duyệt trực tiếp tới URL Cloud Run

Giảm một bước proxy nhưng phá vỡ hợp đồng domain và cookie với Web. Gắn domain trước khi dịch vụ sẵn sàng cũng đưa người dùng vào đích lỗi. Cả hai đều không đáp ứng thứ tự triển khai đã yêu cầu.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ `main`, `h1`, nhãn trường và nút đăng nhập của Web. Trình đọc màn hình phải nhận được trạng thái đang xác minh qua `role="status"`, lỗi có cách khắc phục qua `role="alert"`. Không đọc mã hay dữ liệu phiên. Trang bảo trì cũng cần tiêu đề và hành động thử lại rõ ràng.

### 3.2. Keyboard & Navigation

Kiểm tra bằng Tab, Shift+Tab và Enter từ Web đến Panel. Giữ focus dễ thấy, hỗ trợ dán OTP và trình quản lý mật khẩu. Trở về tiêu đề trang đích, đưa focus tới lỗi khi thất bại. Nút Back, tải lại và hết phiên không được tạo vòng lặp hay gửi lại biểu mẫu.

### 3.3. Visual, Cognitive & Motor

Xác minh CSS, font và biểu tượng đi qua Worker. Giữ WCAG AA, tương phản chữ thường 4.5:1, chữ lớn và điều khiển 3:1, vùng chạm ít nhất 44×44 px và ưu tiên 48×48 px trên thiết bị cảm ứng. Có mô tả bằng chữ, hỗ trợ zoom 200% và `prefers-reduced-motion`.

---

## 4. Verification Plan

- [ ] **Trước build.** Đối chiếu toàn bộ biến trên ở Web, Core, Panel và Worker. Thử thiếu hoặc sai từng origin, URL local cả HTTP lẫn HTTPS, sai callback, domain cũ, build/runtime lệch nhau. Xác minh từ chối phát hành và log không lộ giá trị nhạy cảm.
- [ ] **Trong CI.** Chạy type-check, lint, test, test:server và build của `@tradiemate/business-panel`. Chạy type-check, lint, build và kiểm thử sign-in của Web, type-check và test Core nếu bị tác động. Kiểm tra gói build không chứa tệp bí mật. Chạy test với DB cục bộ, tách khỏi cấu hình GCP.
- [ ] **Trước mapping.** Lưu bằng chứng Ready, traffic, kết quả health, API, Dashboard, redirect, asset qua URL GCP và từ chối truy cập trực tiếp. Mô phỏng bước deploy thất bại, xác nhận không có thao tác ghi Cloudflare. Xác minh Panel chạy khi không có website.
- [ ] **Sau mapping.** Kiểm tra DNS, chứng chỉ, host, chuyển tiếp cookie và không cache phản hồi xác thực. Kiểm tra Web → Core → Web → Panel trên trình duyệt mới, phiên hiện hữu, phiên hết hạn, đăng xuất và đăng nhập lại. Thử email, OTP, Google và Apple theo cấu hình Dev, ghi rõ phương thức nào chưa thử được. Xác minh Owner, Manager, Tradie và kiểm tra 2FA theo phạm vi đã triển khai.
- [ ] **Đích đến.** Thử đăng nhập từ Web không đích, vào lịch từ Panel, đích sai host, nhiều `return_to`, URL mã hóa lồng, đường dẫn website đã hoãn và ngoại lệ Solo. Kiểm tra từng `Location`, URL cuối, yêu cầu mạng, link, metadata và dữ liệu cấu hình trong HTML. Không có domain local, origin GCP hay token trên trình duyệt.
- [ ] **Trải nghiệm và hồi phục.** Kiểm tra 390/1440 px, bàn phím, trình đọc màn hình và cây trợ năng qua `browser_snapshot` khi có Playwright MCP. Diễn tập mất cookie, lỗi Core, lỗi proxy và quay lui. Lưu báo cáo HTML, ảnh đã loại bỏ dữ liệu riêng và kết quả từng bước. Không đánh dấu đăng nhập thành công chỉ dựa trên HTTP 307.

---

## 5. Human Sign-off

- **Decision:** `PENDING_HUMAN_APPROVAL`
- **Approver:** Chưa có.
- **Date approved:** Chưa có.
- **Notes / Attached conditions:** Chờ chủ dự án phê duyệt trước khi sửa ứng dụng, tạo tài nguyên, đổi secret, triển khai hoặc map domain. Khi duyệt, cập nhật ADR-0160 thành hồ sơ đã được thay thế. Thứ tự GCP thành công trước, map domain qua Worker sau là điều kiện bắt buộc.
