# ADR-0160 · Triển khai tạm Business Panel lên Google Cloud Run (dev)

**Status:** `STATUS: REJECTED` *(Superseded by [ADR-0177](2027-01-01-business-panel-cloud-run-and-web-sign-in.md))*

## Decisions for review

- [ ] Tạo dịch vụ Cloud Run `tm-business-temp` (vùng `australia-southeast1`, dự án `project-0054b952-b787-4bd8-bf5`, 0–1 instance) gồm container `panel` (Next.js + Fastify Business API trên một listener) và sidecar `redis:7-alpine` (`127.0.0.1:6379`), dùng Artifact Registry `tm-business-temp`, service account runtime riêng `tm-business-temp` và Secret Manager `tm-business-temp-env` (mount tại `/secrets/business/env.json`). Không triển khai `business-worker` riêng trong đợt dev này (khớp `tm-core-temp` và [ADR-0156](2026-12-30-business-panel-operations.md)).
- [ ] Gắn tên miền `https://dev-sites.tradiekite.com.au` qua Cloudflare Worker `tradiekite-dev-sites` trỏ tới `tm-business-temp` (khớp `BUSINESS_PANEL_URL` đang đặt sẵn trên `tm-web-temp`) và đặt `BUSINESS_TRUSTED_PROXIES=loopback,linklocal,uniquelocal` để `request-handler.ts` nhận `X-Forwarded-Host` từ lớp proxy Cloud Run.
- [ ] Cập nhật phiên bản mới cho secret `tm-core-temp-env` trên Core API (`tm-core-temp`): đổi `BUSINESS_PANEL_URL` sang `https://dev-sites.tradiekite.com.au`, đổi `BUSINESS_WEBHOOK_URL` sang `https://dev-sites.tradiekite.com.au/events/core`, và bật `AUTH_COOKIE_DOMAIN=tradiekite.com.au` để chia sẻ cookie đăng nhập HTTPS giữa `dev-api`, `dev` và `dev-sites` theo [ADR-0016](2026-11-30-auth-step-3-business-panel-sign-in.md).
- [ ] Cho phép cờ tùy chọn chỉ phía Node `BUSINESS_ALLOW_LOOPBACK_REDIS=1` trong `tradie-kite-business/panel/server/config/schema.ts` và `env.ts` để `panel` chạy đúng `NODE_ENV=production` với sidecar `redis://127.0.0.1:6379` trong cùng pod mà vẫn bắt buộc `https://` cho URL công khai và `rediss://` cho mọi Redis ngoài loopback.
- [ ] Bổ sung tài liệu vận hành `docs/deploy-business-gcp.md` theo đúng mẫu an toàn của [docs/deploy-api-gcp.md](../deploy-api-gcp.md) (build từ `git archive HEAD`, service account Cloud Build tạm, revision `--no-traffic --tag`, smoke test, chuyển traffic, rollback và dọn tài nguyên tạm).

## Serious impacts

- [ ] **Đăng nhập trên môi trường dev bị đăng xuất một lần và không dùng chung cookie với `localhost`:** Khi bật `AUTH_COOKIE_DOMAIN=tradiekite.com.au` trên `tm-core-temp`, Better Auth chuyển sang `useSecureCookies: true` cho mọi subdomain của `tradiekite.com.au`. Phiên đang đăng nhập trên `dev.tradiekite.com.au` cần đăng nhập lại một lần; trình duyệt chạy `http://localhost:3001` sẽ không dùng chung cookie với `dev-api.tradiekite.com.au`. Giảm rủi ro: chỉ áp dụng sau khi xác nhận không có dịch vụ production nào đang dùng chung `tradiekite.com.au`, thử trên revision tag của `tm-core-temp` và giữ tên revision cũ để rollback ngay nếu lỗi.
- [ ] **URL `.run.app` công khai kết hợp `BUSINESS_TRUSTED_PROXIES`:** Vì Cloud Run `tm-business-temp` mở `ingress: all` cho môi trường dev, người gọi trực tiếp `*.run.app` có thể tự gửi header `X-Forwarded-Host`. Giảm rủi ro: mọi API ghi `/v1/*` vẫn yêu cầu phiên hợp lệ từ Core + kiểm tra `Origin === https://dev-sites.tradiekite.com.au` + `X-Expected-Profile-Id`; giới hạn đây là môi trường dev và bắt buộc khóa ingress hoặc xác thực hop Cloudflare → origin trước staging/production.
- [ ] **Redis sidecar không bền vững và chưa có `business-worker`:** Redis `127.0.0.1:6379` mất dữ liệu khi đổi instance; các job BullMQ (`apply-event`, `build-site`) được xếp hàng từ `/events/core` hoặc nút Publish sẽ không có consumer xử lý trong đợt dev này. Giảm rủi ro: phù hợp với [ADR-0156](2026-12-30-business-panel-operations.md) (hoãn phần website/worker, ưu tiên vận hành Panel gọi trực tiếp Core), không thêm nhà cung cấp Redis trả phí mới theo [ADR-0015 B2](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), và ghi rõ giới hạn này trong runbook dev.
- [ ] **Dùng chung DB Business Neon dev và R2 bucket dev:** Tránh chạy seed/test phá dữ liệu lên DB Neon dev; chỉ chạy container runtime bằng role hạn chế `tradiemate_business_api` (được kiểm tra bởi `assertBusinessRole('tm_business_runtime')`) và kiểm tra trạng thái migration `0000`–`0003` trước khi chuyển traffic.

> **Cập nhật 01/01/2027.** [ADR-0177](2027-01-01-business-panel-cloud-run-and-web-sign-in.md) đang chờ duyệt để thay thế kế hoạch này theo ADR-0173. Không triển khai hai phương án song song. Chỉ gắn domain qua Worker sau khi dịch vụ Panel vượt kiểm tra trên GCP.

## Metadata

- **Date created:** 2026-12-30
- **Scope of impact:** `tradie-kite-business/panel` (env schema), `docs/deploy-business-gcp.md`, hạ tầng dev trên GCP (`tm-business-temp`, `tm-core-temp-env`) và Cloudflare Worker (`tradiekite-dev-sites`)
- **Related spec:** [Business website and panel](../specs/2026-11-28-business-website-and-panel.md)
- **Related decisions:** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0016](2026-11-30-auth-step-3-business-panel-sign-in.md), [ADR-0052](2026-12-11-cloudflare-web-and-core-vps.md), [ADR-0156](2026-12-30-business-panel-operations.md)

---

## 1. Context & Problem to Solve

Hiện tại trên GCP dự án `project-0054b952-b787-4bd8-bf5` (vùng `australia-southeast1`) đã triển khai hai dịch vụ dev:

- `tm-core-temp` → `https://dev-api.tradiekite.com.au` (qua Cloudflare Worker `tradiekite-dev-api`, gồm container `api` + sidecar `redis:7-alpine`, quy trình tại [docs/deploy-api-gcp.md](../deploy-api-gcp.md)).
- `tm-web-temp` → `https://dev.tradiekite.com.au` (qua Cloudflare Worker `tradiekite-dev-web`, đã đặt sẵn `BUSINESS_PANEL_URL=https://dev-sites.tradiekite.com.au`).

Tuy nhiên `tradie-kite-business` chưa được triển khai lên GCP và tên miền `dev-sites.tradiekite.com.au` chưa phân giải DNS:

1. Trên `tm-core-temp-env`, `BUSINESS_PANEL_URL` và `BUSINESS_WEBHOOK_URL` vẫn đang trỏ về `http://localhost:4200`, còn `AUTH_COOKIE_DOMAIN` chưa được đặt.
2. `tradie-kite-business/panel/server/request-handler.ts` chỉ tin `X-Forwarded-Host` khi IP nguồn thuộc `BUSINESS_TRUSTED_PROXIES`. Nếu không đặt biến này sau Cloud Run GFE + Cloudflare Worker, `Host` sẽ là `*.run.app !== dev-sites.tradiekite.com.au` và toàn bộ yêu cầu tới Panel sẽ bị định tuyến nhầm sang `storefront`.
3. `tradie-kite-business/panel/server/config/schema.ts` bắt buộc `BUSINESS_REDIS_URL` phải là `rediss://` khi `NODE_ENV=production`. Nếu dùng sidecar `redis:7-alpine` tại `127.0.0.1:6379` (không thêm nhà cung cấp Redis mới theo ADR-0015 B2) mà chạy `NODE_ENV=development` thì Next.js 16 production build và Fastify error handler sẽ sai chế độ môi trường.
4. `tradie-kite-business/panel` đã có sẵn DB Neon dev (`tradie-mate-business-site`) với role hạn chế `tradiemate_business_api`, và hai bí mật chia sẻ (`INTERNAL_SERVICE_TOKEN`, `OUTBOX_WEBHOOK_SECRET`) trong 1Password đã khớp với `tm-core-temp-env`.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Cloud Run `tm-business-temp` (Panel + Redis sidecar) + Cloudflare Worker `dev-sites.tradiekite.com.au`

- **Technical description:**
  1. **Mã nguồn nhỏ gọn cho sidecar loopback Redis:** Cập nhật `businessEnvSchema(local, options?)` trong `tradie-kite-business/panel/server/config/schema.ts` và `tradie-kite-business/panel/server/config/env.ts` để chấp nhận `redis://127.0.0.1`, `redis://localhost` hoặc `redis://[::1]` khi `BUSINESS_ALLOW_LOOPBACK_REDIS=1` được bật tường minh ở runtime Node. Giữ nguyên `httpUrl` bắt buộc `https://` khi `NODE_ENV=production`, giữ nguyên cấm `redis://` tới host ngoài loopback, và không mở cờ này trong `worker-runtime.ts`. Bổ sung unit test trong `tradie-kite-business/panel/server/test/env-guard.test.ts`.
  2. **Đóng gói và build an toàn trên Cloud Build:** Dùng `git archive HEAD` ra thư mục tạm, build các workspace cần thiết (`@tradiemate/domain`, `@tradiemate/contracts`, `@tradiemate/site-schema`, `@tradiemate/site-sections`, `@tradiemate/ui`, `@tradiemate/auth`, `@tradiemate/business-db`, `@tradiemate/business-panel`) với biến public `CORE_AUTH_URL=https://dev-api.tradiekite.com.au/api/auth`, `NEXT_PUBLIC_WEB_URL=https://dev.tradiekite.com.au`, `PANEL_URL=https://dev-sites.tradiekite.com.au`. Đóng gói image `node:24-bookworm-slim` kèm `bootstrap.cjs` đọc `/secrets/business/env.json`, chạy `tsx server.ts` trên cổng `$PORT` (`8080`) với user `node`. Build qua Cloud Build dùng service account tạm có điều kiện IAM theo prefix bucket giống `docs/deploy-api-gcp.md`.
  3. **Hạ tầng GCP `tm-business-temp` (`australia-southeast1`):**
     - Artifact Registry `tm-business-temp`, runtime SA `tm-business-temp@project-0054b952-b787-4bd8-bf5.iam.gserviceaccount.com` (chỉ có quyền `secretAccessor` trên `tm-business-temp-env`).
     - Secret Manager `tm-business-temp-env` (vùng `australia-southeast1`, mount `/secrets/business/env.json`) nạp qua `op run` từ vault dev (thay các URL localhost sang HTTPS dev: `CORE_API_URL=https://dev-api.tradiekite.com.au`, `CORE_AUTH_URL=https://dev-api.tradiekite.com.au/api/auth`, `NEXT_PUBLIC_WEB_URL=https://dev.tradiekite.com.au`, `PANEL_URL=https://dev-sites.tradiekite.com.au`, `BUSINESS_REDIS_URL=redis://127.0.0.1:6379`).
     - Cloud Run service `tm-business-temp`: `minScale=0`, `maxScale=1`, container `panel` (port `8080`, `1 CPU`, `1Gi` RAM, `NODE_ENV=production`, `BUSINESS_ALLOW_LOOPBACK_REDIS=1`, `BUSINESS_TRUSTED_PROXIES=loopback,linklocal,uniquelocal`) + sidecar `redis` (`redis:7-alpine`, `1 CPU`, `256Mi`, `--maxmemory 128mb --maxmemory-policy noeviction --appendonly no`).
  4. **Định tuyến Cloudflare Worker `tradiekite-dev-sites`:** Triển khai Worker proxy `https://dev-sites.tradiekite.com.au/*` → `https://tm-business-temp-461926091537.australia-southeast1.run.app`, chuyển tiếp `X-Forwarded-Host: dev-sites.tradiekite.com.au`, `X-Forwarded-Proto: https`, cookie và header xác thực.
  5. **Đồng bộ Core API (`tm-core-temp`):** Thêm phiên bản mới cho `tm-core-temp-env` đặt `BUSINESS_PANEL_URL=https://dev-sites.tradiekite.com.au`, `BUSINESS_WEBHOOK_URL=https://dev-sites.tradiekite.com.au/events/core`, `AUTH_COOKIE_DOMAIN=tradiekite.com.au`; deploy revision `--no-traffic --tag`, smoke test rồi chuyển 100% traffic.
  6. **Tài liệu:** Viết `docs/deploy-business-gcp.md` theo cấu trúc chuẩn của `docs/deploy-api-gcp.md`.

- **Advantages:**
  - Nhất quán hoàn toàn với `tm-core-temp` và `tm-web-temp` (cùng dự án GCP, vùng Sydney, scale về 0 khi không dùng, không phát sinh thêm nhà cung cấp mới theo ADR-0015 B2).
  - Toàn bộ luồng vận hành Business Panel theo ADR-0156 (đăng nhập từ `dev.tradiekite.com.au` → `dev-sites.tradiekite.com.au`, Overview, Enquiries, Customers, Schedule, Quotes, Invoices, Payments, Reports, Reviews) hoạt động end-to-end với Core dev.
  - Giữ `NODE_ENV=production` đúng chuẩn cho Next.js 16 và ẩn chi tiết lỗi 500 trên Fastify.

- **Disadvantages / Trade-offs:**
  - Redis sidecar mất dữ liệu khi đổi instance và chưa có `business-worker` xử lý hàng đợi build site Astro (`build-site`) hoặc đồng bộ `apply-event` nền.
  - Yêu cầu thêm một cờ env rất nhỏ (`BUSINESS_ALLOW_LOOPBACK_REDIS=1`) ở `panel/server/config/`.

- **Risks & mitigations:**
  - **Rủi ro thiếu migration hoặc sai role DB Neon dev:** Kiểm tra schema/migration của DB Business dev trước khi chuyển traffic; `assertBusinessRole('tm_business_runtime')` tự chặn khởi động nếu cấu hình nhầm role owner/worker.
  - **Rủi ro sai cấu hình cookie giữa 3 subdomain:** Kiểm tra đăng nhập end-to-end từ `dev.tradiekite.com.au` sang `dev-sites.tradiekite.com.au`, kiểm tra `/v1/me` trả 401 khi chưa đăng nhập và 200 khi có cookie phiên, sẵn sàng rollback revision cũ của `tm-core-temp`.

### Option B (Alternative considered): Triển khai cả `business-panel` và `business-worker` với Redis TLS quản lý ngoài (Upstash / Memorystore)

- **Reason for not choosing it:** Đưa thêm nhà cung cấp ngoài hoặc dịch vụ có chi phí cố định (vi phạm hoặc cần phê duyệt ngoại lệ [ADR-0015 B2](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) kèm dự toán chi phí), trong khi phần website công khai và worker dựng trang đang được hoãn theo [ADR-0156](2026-12-30-business-panel-operations.md) và ngay cả `tm-core-temp` hiện cũng chưa chạy worker riêng trên dev. Có thể nâng cấp sang Redis TLS + `business-worker` khi mở giai đoạn website/staging mà không phải thiết kế lại `tm-business-temp`.

---

## 3. Pre-Decision Human Accessibility & UX Audit

`N/A — Backend/Infra only` cho thành phần giao diện: đợt này không sửa đổi component UI, bảng màu, kích thước chữ, bố cục hay tương tác trong `tradie-kite-business/panel/app/` và `components/`.

Tuy nhiên vì triển khai mở truy cập trình duyệt thực tế cho `https://dev-sites.tradiekite.com.au` (có chuyển hướng đăng nhập qua `https://dev.tradiekite.com.au`), phần kiểm thử sau triển khai vẫn bắt buộc xác nhận không suy giảm A11y hiện có:

### 3.1. Semantics & Screen Reader
- Xác nhận trang `/sign-in`, `/dashboard` và các route Panel tải đúng HTML semantic (`<main>`, `<h1>`, landmark điều hướng) từ Cloud Run qua Cloudflare Worker, không bị định tuyến nhầm sang trang `storefront` unavailable.

### 3.2. Keyboard & Navigation
- Xác nhận luồng chuyển hướng `dev-sites.tradiekite.com.au` → `dev.tradiekite.com.au/sign-in?return_to=...` → quay lại `/dashboard` giữ đúng đích, không kẹt vòng lặp redirect và giữ được đường dẫn điều hướng bàn phím.

### 3.3. Visual, Cognitive & Motor
- Xác nhận tải đủ CSS, font và asset tĩnh `/_next/static/*` qua Cloudflare Worker `tradiekite-dev-sites` (không lỗi 404/CORS làm vỡ tương phản WCAG AA, kích thước vùng bấm 44×44 px hoặc trạng thái lỗi/thử lại).

---

## 4. Verification Plan

- [ ] `npm run type-check -w @tradiemate/business-panel`, `npm run lint -w @tradiemate/business-panel`, `npm run test -w @tradiemate/business-panel` và `npm run test:server -w @tradiemate/business-panel` (kèm test mới cho `BUSINESS_ALLOW_LOOPBACK_REDIS=1` và từ chối `redis://` ngoài loopback dưới `NODE_ENV=production`).
- [ ] Kiểm tra danh sách tệp upload trước Cloud Build (`gcloud meta list-files-for-upload`) đảm bảo không lọt `.env`, khóa riêng hay mã nguồn app/web.
- [ ] Smoke test trên URL revision tag của `tm-business-temp` và trên `https://dev-sites.tradiekite.com.au`:
  - `GET /health` trả `200` với `{"status":"ok","checks":{"postgres":"ok","redis":"ok"}}`.
  - `GET /v1/me` không cookie trả `401`.
  - `GET /` / `/sign-in` trả HTML Panel (không trả storefront 404) và tải được asset `/_next/static/*`.
- [ ] Kiểm tra `tm-core-temp` sau cập nhật `tm-core-temp-env`: `GET /health` trả `200`, `dev.tradiekite.com.au` vẫn tải `200`, và luồng đăng nhập giữ cookie chia sẻ sang `dev-sites.tradiekite.com.au`.
- [ ] Nếu có Playwright / trình duyệt tự động: mở `https://dev-sites.tradiekite.com.au`, kiểm tra không có lỗi console/asset vỡ, chụp ảnh màn hình thực tế đưa vào báo cáo HTML `docs/qa/2026-12-30-deploy-business-panel-gcp/index.html`.
- [ ] Dọn sạch service account Cloud Build tạm, IAM binding tạm, file `.tgz` tạm và tag revision thử sau khi hoàn tất.

---

## 5. Human Sign-off

- **Decision:** `REJECTED` (Superseded by [ADR-0177](2027-01-01-business-panel-cloud-run-and-web-sign-in.md))
- **Approver:** Chủ dự án
- **Date approved:** `2027-01-01`
- **Notes / Attached conditions:** Đã được thay thế bởi ADR-0177 (triển khai Business Panel độc lập không dùng Redis sidecar, bảo vệ `PANEL_ORIGIN_SECRET` và kiểm tra GCP xong trước khi map Cloudflare Worker).
