# ADR-0154 · Script khởi tạo gói thuê bao Solo trên Stripe Sandbox và đồng bộ danh mục DB

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Thêm script CLI `tradie-kite-api/scripts/setup-stripe-solo.ts` và script npm `stripe:setup-solo` trong `tradie-kite-api/package.json` (chạy qua `node ../scripts/with-1password.mjs` để giải tham chiếu `op://` của `STRIPE_SECRET_KEY` trong bộ nhớ) nhằm khởi tạo idempotent Product **TradieKite Solo** cùng hai mức giá thuê bao tháng bằng AUD (`A$19.00` founding = `1900` cents và `A$29.00` standard = `2900` cents) trên **Stripe Sandbox**, khớp toàn bộ kiểm tra `matchesSoloPrice()` và `configuredSolo()` của Core API.
- [x] Mặc định chạy ở chế độ `--dry-run` (chỉ đọc và kiểm tra, không tạo đối tượng mới và không ghi DB); chỉ thực thi ghi khi có cờ `--apply`, đồng thời từ chối cứng mọi khoá không bắt đầu bằng `sk_test_` hoặc phản hồi Stripe có `livemode: true`.
- [x] Khi chạy `--apply` (trừ khi truyền `--stripe-only`), kết nối qua `DIRECT_DATABASE_URL` (role owner có quyền ghi, do `tm_core_runtime` chỉ có quyền `SELECT` trên `subscription_plans` và `plan_entitlements` theo migration `0013`) để kích hoạt dòng `SOLO` (`is_public = true`, `stripe_price_id` theo `--tier=founding` mặc định A$19 hoặc `--tier=standard` A$29) và đảm bảo `plan_entitlements` khớp `SOLO_ENTITLEMENTS`.

## Serious impacts
- [x] **Rủi ro ghi nhầm lên Stripe Live hoặc cơ sở dữ liệu từ xa ngoài ý muốn:** Chặn cứng nếu `STRIPE_SECRET_KEY` không bắt đầu bằng `sk_test_` hoặc chưa được giải từ `op://`; xác minh `livemode === false` trên đối tượng Stripe; mặc định `--dry-run`; và yêu cầu thêm cờ tường minh `--allow-remote-db` nếu host của `DIRECT_DATABASE_URL` không phải loopback (`localhost` / `127.0.0.1` / `::1`).
- [x] **Rủi ro lộ khoá bí mật từ 1Password hoặc URL DB trong log terminal:** Nạp biến môi trường trên RAM qua `scripts/with-1password.mjs`, tuyệt đối không log giá trị `STRIPE_SECRET_KEY` hay mật khẩu DB (chỉ in `product.id`, `price.id`, `unit_amount`, `currency`, `livemode` và kết quả kiểm tra `configuredSolo`).
- [x] **Rủi ro sinh trùng nhiều Product/Price trên Stripe Sandbox khi chạy lặp:** Tra cứu lại theo `lookup_keys` cố định (`tradiekite_solo_founding_monthly_aud`, `tradiekite_solo_standard_monthly_aud`) và `metadata` (`app = 'tradiekite'`, `plan_code = 'SOLO'`) trước khi tạo mới kèm `idempotencyKey`.

## Metadata
- **Date created:** 2026-12-30
- **Ưu tiên xét duyệt trong nhóm ADR-0152–0154:** **1/3 · Cao**. Dữ liệu mặc định ẩn gói Solo. Cần cấu hình giá trên Stripe Sandbox để kiểm thử luồng nâng cấp qua Checkout và webhook sau [đợt kiểm thử mô phỏng](../../qa/2026-12-29-offline-subscription-review.md).
- **Scope of impact:** `tradie-kite-api/scripts/setup-stripe-solo.ts`, `tradie-kite-api/package.json` (Backend/DevOps provisioning script only — không đổi schema DB, không thêm route hay phụ thuộc ngoài).
- **Related spec:** [`docs/TradieMate — Feature Guide and Product Specification.md`](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md#group-h-website-and-pricing), [`docs/first-launch.md`](../../first-launch.md)
- **Related decisions:** [ADR-0015 · Scope Freeze](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0044 · Pricing SSoT](2026-12-05-phase-3-pricing-contracts-partner-foundation.md), [ADR-0127 · Offline & Subscription Verification](2026-12-29-offline-subscription-and-review.md)

---

## 1. Context & Problem to Solve

Để mở luồng đăng ký và đối soát gói **Solo** trên môi trường thử nghiệm với tài khoản **Stripe Sandbox** (khoá bí mật đã lưu trong 1Password), hệ thống cần có Product và Price thật (`price_...`) trên Stripe khớp chính xác các ràng buộc nghiêm ngặt trong [`src/services/plan-checkout.service.ts`](../../../tradie-kite-api/src/services/plan-checkout.service.ts) và [`src/services/billing-webhook.service.ts`](../../../tradie-kite-api/src/services/billing-webhook.service.ts):

1. **Ràng buộc trên Stripe (`matchesSoloPrice`):**
   - `active === true`, `livemode === false` (trên Sandbox).
   - `currency === 'aud'`, `unit_amount` thuộc `[1900, 2900]` (tương ứng **A$19.00/tháng** giá sáng lập hoặc **A$29.00/tháng** giá chuẩn, đã gồm GST).
   - `recurring.interval === 'month'`, `recurring.interval_count === 1`, `recurring.usage_type === 'licensed'`.
   - `billing_scheme === 'per_unit'` và `transform_quantity === null`.
2. **Ràng buộc trong PostgreSQL (`configuredSolo` & phân quyền DB):**
   - [`src/db/seed.ts`](../../../tradie-kite-api/src/db/seed.ts) hiện chủ đích tạo dòng `SOLO` với `stripePriceId: ''` và `isPublic: false` để không phát sinh giao dịch giả; do đó `GET /api/v1/billing/plans` ẩn gói Solo và `POST /api/v1/billing/checkout-session` trả `503 PRICE_UNAVAILABLE`.
   - Theo [`drizzle/0013_phase_2_org_tenancy.sql`](../../../tradie-kite-api/drizzle/0013_phase_2_org_tenancy.sql#L175), role runtime `tm_core_runtime` (`DATABASE_URL`) chỉ có quyền `SELECT` trên `subscription_plans` và `plan_entitlements`; việc cập nhật danh mục giá bắt buộc phải đi qua kết nối owner `DIRECT_DATABASE_URL` và không được phụ thuộc vào `src/config/env.ts` (vốn ép đủ mọi biến môi trường của toàn bộ API mới cho phép chạy).

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Script CLI idempotent `setup-stripe-solo.ts` chạy qua `with-1password.mjs` + đồng bộ DB qua `DIRECT_DATABASE_URL`

- **Thiết kế kỹ thuật:**
  1. **Điểm vào & tích hợp 1Password:**
     - Thêm vào `tradie-kite-api/package.json`:
       ```json
       "stripe:setup-solo": "node ../scripts/with-1password.mjs -- tsx scripts/setup-stripe-solo.ts"
       ```
     - Hỗ trợ các tham số CLI (`node:util` `parseArgs`):
       - `--dry-run` *(mặc định)*: Kiểm tra kết nối Stripe Sandbox, liệt kê Product/Prices hiện có và trạng thái dòng `SOLO` trong DB mà không ghi.
       - `--apply`: Tạo Product/Prices còn thiếu trên Stripe Sandbox và cập nhật DB.
       - `--tier=founding|standard` *(mặc định `founding` = `1900` cents / A$19.00; `standard` = `2900` cents / A$29.00)*: Chọn mức giá đang mở bán để gắn vào `subscription_plans.stripe_price_id` (vẫn tạo sẵn cả hai Price trên Stripe Sandbox để sẵn sàng kiểm thử chuyển giá và gia hạn giá sáng lập theo `billing-webhook.service.ts`).
       - `--stripe-only`: Chỉ tạo/kiểm tra trên Stripe Sandbox và in ra `price_...` mà không kết nối hay ghi PostgreSQL.
       - `--allow-remote-db`: Bắt buộc phải truyền nếu muốn ghi vào `DIRECT_DATABASE_URL` không phải loopback (ví dụ DB Neon dev/staging).
  2. **Kiểm tra an toàn & Idempotency trên Stripe:**
     - Kiểm tra `STRIPE_SECRET_KEY` tồn tại, không bắt đầu bằng `op://`, và bắt đầu bằng `sk_test_`.
     - Khởi tạo client `Stripe` riêng trong script; tìm Product đang `active` có `metadata.plan_code === 'SOLO'` (nếu chưa có thì tạo `TradieKite Solo` với `metadata: { app: 'tradiekite', plan_code: 'SOLO' }`).
     - Tìm hoặc tạo 2 Price bằng `lookup_keys` (`tradiekite_solo_founding_monthly_aud` cho `1900` cents và `tradiekite_solo_standard_monthly_aud` cho `2900` cents, `transfer_lookup_key: false`), sau đó kiểm chứng trực tiếp bằng hàm `matchesSoloPrice(price, expectedCents)` để đảm bảo tương thích tuyệt đối với Core API.
  3. **Đồng bộ danh mục PostgreSQL (khi không dùng `--stripe-only`):**
     - Kết nối bằng `postgres` qua `DIRECT_DATABASE_URL` (fallback sang `DATABASE_URL` chỉ khi ở loopback local).
     - Trong một transaction: upsert dòng `SOLO` trong `subscription_plans` (`display_name = 'Solo'`, `price_cents = 1900 | 2900`, `currency = 'AUD'`, `billing_interval = 'MONTH'`, `stripe_price_id = selectedPrice.id`, `is_public = true`, `sort_order = 1`) và upsert `plan_entitlements` (`plan_code = 'SOLO'`, `entitlements = SOLO_ENTITLEMENTS`), rồi đọc lại xác nhận `configuredSolo(plan) === true`.

- **Advantages:**
  - Chạy một lệnh duy nhất với 1Password (`npm run stripe:setup-solo -- --apply`), không cần copy-paste tay `sk_test_...` hay `price_...`, không sợ lệch cấu hình `usage_type` / `currency` / `unit_amount` khiến `plan-checkout.service.ts` từ chối.
  - Chạy lại nhiều lần không sinh rác trên Stripe Sandbox; tách biệt quyền `DIRECT_DATABASE_URL` nên chạy được cả trên DB phân quyền chặt (`tm_core_runtime`).
- **Disadvantages / Trade-offs:**
  - Chỉ khởi tạo **danh mục gói & giá (`Product` + `Price` + `subscription_plans`)** để mở luồng đăng ký thật qua Stripe Checkout; không tự tạo `tradie_subscriptions` giả bỏ qua Checkout (nhằm giữ đúng luồng webhook chuẩn của P0 #5). *(Nếu cần tạo luôn một `Customer` + `Subscription` thử nghiệm trực tiếp trên Stripe cho tài khoản `test@tradiemate.com` dùng thẻ test `pm_card_visa`, có thể mở rộng thêm cờ `--subscribe-test-tradie` nếu chủ dự án yêu cầu).*
- **Risks & mitigations:**
  - *Rủi ro thiếu quyền ghi DB khi `DIRECT_DATABASE_URL` trỏ nhầm vào role `tm_core_runtime`:* Bắt lỗi PostgreSQL `42501` (insufficient_privilege) và in hướng dẫn rõ ràng yêu cầu dùng connection string của role owner cho `DIRECT_DATABASE_URL` (hoặc chạy `--stripe-only`).

### Option B (Alternative considered): Nhúng việc tạo Stripe Product/Price trực tiếp vào `npm run db:seed`
- **Reason for not choosing it:**
  - `db:seed` thường chạy ở môi trường offline/CI hoặc dùng khoá placeholder `sk_test_...`; gọi mạng tới Stripe API trong `db:seed` sẽ làm gãy luồng seed local và trái với nguyên tắc trong `seed.ts` (*"Never invent a sellable Stripe price or overwrite a configured price"*).

---

## 3. Pre-Decision Human Accessibility & UX Audit

`N/A — Backend/Infra CLI script only.` Script này chỉ chạy từ dòng lệnh của nhà phát triển để khởi tạo dữ liệu danh mục trên Stripe Sandbox và bảng `subscription_plans`, không thay đổi mã giao diện Web hay Mobile.

*(Lưu ý gián tiếp tới UI hiện có: Sau khi chạy `--apply`, `GET /api/v1/billing/plans` sẽ trả thêm gói `SOLO` với `checkoutAvailable: true`, kích hoạt nút nâng cấp Solo trên `ProfileScreen` / màn hình Billing vốn đã được kiểm định trợ năng ở [ADR-0127](2026-12-29-offline-subscription-and-review.md)).*

---

## 4. Verification Plan
- [x] `tradie-kite-api`: Chạy `npm run type-check` và `npm test` đảm bảo script mới biên dịch sạch và không ảnh hưởng bộ test hiện hành.
- [x] Bổ sung unit test cho phần kiểm tra an toàn của script (từ chối `sk_live_`, từ chối `op://` chưa giải, chặn DB từ xa khi thiếu `--allow-remote-db`, kiểm tra tham số `--tier` và `--dry-run`).
- [x] Chạy thử `npm run stripe:setup-solo` (chế độ `--dry-run`) qua 1Password CLI để xác nhận đọc được `STRIPE_SECRET_KEY` sandbox.
- [x] Chạy `--apply` theo phạm vi chủ dự án duyệt và kiểm tra `GET /api/v1/billing/plans` trả về `SOLO` (`checkoutAvailable: true`).

---

### Kết quả ngày 30/12/2026 · TRAD-174

- Commit `2940c3b` bổ sung [CLI](../../../tradie-kite-api/scripts/setup-stripe-solo.ts). [Quy tắc Solo](../../../tradie-kite-api/src/domain/solo-plan.ts) dùng chung với Core, giúp CLI hoạt động độc lập với cấu hình khởi động API. Giao dịch cập nhật dòng `SOLO` trước để khóa các lần chạy đồng thời. Vì `plan_entitlements.plan_code` không có ràng buộc duy nhất, chỉ chèn quyền khi chưa có dòng cần cập nhật.
- `npm run type-check`, `npm run check:loopback-db-urls` và 462/462 kiểm thử Core trong 80 tệp đều đạt. Trong đó có [14 kiểm thử CLI và Stripe](../../../tradie-kite-api/tests/unit/setup-stripe-solo.test.ts) và [2 kiểm thử với PostgreSQL](../../../tradie-kite-api/tests/integration/setup-stripe-solo.test.ts). Đã thử chạy lặp, đổi giá, chặn tài khoản chỉ đọc và hoàn tác giao dịch trên dữ liệu thử cục bộ.
- Lần chạy chỉ đọc qua 1Password cho thấy Sandbox chưa có sản phẩm và hai giá tương ứng. DB chưa có dòng `SOLO` và `GET /api/v1/billing/plans` chỉ trả Free.
- Sau khi xác thực lại với 1Password, đã chạy `--apply --tier=founding --allow-remote-db` trên cấu hình dev/staging được duyệt. Stripe Sandbox có một sản phẩm TradieKite Solo và hai giá tháng A$19 và A$29. Cả hai giá đều có `livemode: false`.
- Lần chạy `--dry-run` sau đó nhận lại cùng sản phẩm và hai giá. Đối chiếu trực tiếp DB xác nhận một dòng `SOLO` công khai trỏ tới giá sáng lập 1900 cent và một dòng quyền khớp `SOLO_ENTITLEMENTS`.
- Core chạy cục bộ trả HTTP 200 cho `GET /api/v1/billing/plans`. Kết quả gồm Free và Solo. Solo có `priceCents: 1900`, `currency: AUD`, `billingInterval: MONTH` và `checkoutAvailable: true`. Chưa tạo thuê bao hay thu tiền. Kiểm thử Checkout và webhook với Stripe Sandbox thuộc đợt nghiệm thu riêng.

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** `Chủ dự án`
- **Date approved:** `2026-12-30`
- **Notes / Attached conditions:** `Chủ dự án duyệt triển khai và xác nhận “Stripe Sandbox và DB dev/staging từ 1Password, cho phép --allow-remote-db”. Không tạo thuê bao giả hay thao tác trên Stripe Live.`
