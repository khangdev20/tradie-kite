# ADR-0153 · Rà soát và gỡ bỏ hoàn toàn tàn dư của các third-party provider đã ngừng dùng

**Status:** `STATUS: PENDING_HUMAN_APPROVAL`

## Decisions for review
- [ ] **Gỡ bỏ toàn bộ tàn dư của Supabase:** Xoá hai lockfile mồ côi `tradie-kite-api/package-lock.json` (hiện vẫn khoá `@supabase/supabase-js@2.105.4` và 6 gói `@supabase/*`) cùng `tradie-kite-web/package-lock.json` để dùng thống nhất root workspace `package-lock.json`; sửa hướng dẫn xác thực cũ dùng Supabase trong `AGENTS.md`, sửa tiền tố `sb_publishable_` trong `tradie-kite-app/.env.example`, và làm sạch các chú thích/toast mẫu còn nhắc Supabase.
- [ ] **Gỡ bỏ hoàn toàn AWS Textract khỏi tài liệu pháp lý, đặc tả và trần nhà cung cấp:** Chính thức rút `AWS Textract` khỏi danh mục nhà cung cấp được phép trong [ADR-0015 §2.3](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md); cập nhật `docs/legal/privacy-policy.md`, `docs/legal/terms-and-conditions.md` (đang được hiển thị trực tiếp trong app mobile tại `SettingsInfoScreen`) và đặc tả sản phẩm để phản ánh đúng kiến trúc hiện tại (Cloudflare R2 cho lưu trữ tệp; OpenAI cho OCR/trích xuất khi tính năng được bật và người dùng chủ động xác nhận).
- [ ] **Đồng bộ mã phiên bản tài liệu pháp lý sang `2026-12-30`:** Cập nhật đồng bộ `CURRENT_LEGAL_VERSIONS` / `LEGAL_VERSIONS` từ `2026-11-29` sang `2026-12-30` tại `docs/legal/*.md`, `tradie-kite-api/src/domain/legal.ts`, `tradie-kite-web/legal/constants.ts`, `tradie-kite-app/src/store/auth.store.ts` và bộ test onboarding.
- [ ] **Chuẩn hoá tên module lưu trữ nội bộ từ `S3` sang `R2` (giữ nguyên SDK giao thức S3 và SES):** Đổi `tradie-kite-api/src/services/s3.service.ts` (`uploadToS3`, `getSignedS3Url`, `downloadFromS3Url`) thành `r2-storage.service.ts` (`uploadToR2`, `getSignedR2Url`, `downloadFromR2`) trên các file nội bộ của `tradie-kite-api` và sửa comment schema cũ `S3 URL (ap-southeast-2)`. Giữ nguyên `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (dùng nối giao thức S3 tới Cloudflare R2) và `@aws-sdk/client-ses` (dùng cho driver email Amazon SES).
- [ ] **Khẳng định chỉ dùng First-Party Analytics & bổ sung cổng kiểm tra tự động `check:retired-providers`:** Xác nhận toàn repo không có SDK/script analytics bên thứ ba; thêm script nhẹ `scripts/check-retired-providers.mjs` vào CI (`db-guards`) để chặn tái xuất hiện `@supabase/*`, `@aws-sdk/client-textract`, third-party analytics SDKs, chuỗi `AWS Textract`/`sb_publishable_` và các `package-lock.json` con trong npm workspaces.

## Serious impacts
- [ ] **Thông tin quyền riêng tư hiển thị sai nhà cung cấp xử lý ảnh nhạy cảm (biên lai, giấy phép hành nghề):** `SettingsInfoScreen` trên mobile hiện nạp trực tiếp `docs/legal/privacy-policy.md` và `docs/legal/terms-and-conditions.md`, khiến người dùng vẫn đọc thấy dữ liệu được gửi qua `AWS Textract` dù hệ thống đã chuyển sang `OpenAI` theo [ADR-0129](2026-12-29-openai-ocr.md). Cập nhật hai tệp này giúp thông báo minh bạch đúng bên nhận dữ liệu theo Privacy Act 1988 (APPs), đồng thời giữ nhãn `Draft — pending Australian legal review` trước khi mở công khai.
- [ ] **Lệch mã phiên bản điều khoản (`TERMS_VERSION_MISMATCH` / `PRIVACY_VERSION_MISMATCH`) khi nâng lên `2026-12-30`:** Nếu Core API được deploy bản mới lên môi trường dev/staging trước khi Web hoặc bản build Mobile được cập nhật (hoặc ngược lại), thao tác hoàn tất onboarding mới sẽ bị từ chối mã phiên bản consent. Vì sản phẩm chưa phát hành công khai ([first-launch.md](../first-launch.md)), giảm thiểu rủi ro bằng cách cập nhật nguyên tử cả 3 workspace trong cùng một commit và deploy đồng bộ Core + Web + bản build thử Mobile.
- [ ] **Nguy cơ xoá nhầm AWS SDK vẫn đang phục vụ R2 và SES hoặc chạm vào lịch sử bất biến:** Gỡ nhầm `@aws-sdk/client-s3` hoặc `@aws-sdk/client-ses` sẽ làm hỏng lưu trữ Cloudflare R2 và gửi email mật khẩu; sửa nhầm migration SQL cũ sẽ làm gãy `check:migration-immutability`. Giới hạn phạm vi tuyệt đối không gỡ hai SDK trên và không chạm vào `drizzle/*.sql`, `docs/decisions/*` cũ hay `docs/migration/*`.

## Metadata
- **Date created:** 2026-12-30
- **Ưu tiên xét duyệt trong nhóm ADR-0152–0154:** **2/3 · Trung bình**. Trước khi dùng ảnh thật cho [OCR](2026-12-29-openai-ocr.md), cần sửa thông tin nhà cung cấp và đồng bộ phiên bản điều khoản giữa Core, web và app. Ưu tiên phần này trước việc đổi tên module và dọn lockfile.
- **Scope of impact:** `tradie-kite-api`, `tradie-kite-app`, `tradie-kite-web`, `docs/legal/`, `docs/`, `scripts/`, `.github/workflows/ci.yml`, `AGENTS.md`, `README.md`
- **Related spec:** [`docs/TradieMate — Feature Guide and Product Specification.md`](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [`docs/legal/privacy-policy.md`](../legal/privacy-policy.md), [`docs/legal/terms-and-conditions.md`](../legal/terms-and-conditions.md)
- **Related decisions:** [ADR-0015 · Scope Freeze](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0020 · Email & Mobile Sign-in](2026-12-01-mobile-sign-in-flow-completion.md), [ADR-0046 · CI Safety Guards](2026-12-05-ci-database-safety-guards.md), [ADR-0054 · Private Cloudflare R2](2026-12-11-r2-private-media-and-short-lived-invoice-pdf.md), [ADR-0129 · OpenAI OCR](2026-12-29-openai-ocr.md)

---

## 1. Context & Problem to Solve

Qua quá trình chuyển đổi kiến trúc trước ngày phát hành đầu tiên, nền tảng đã loại bỏ hoặc thay thế ba nhóm dịch vụ bên thứ ba:
1. **Supabase** → Thay hoàn toàn bằng **Better Auth** (chạy trong Core API) + **Managed PostgreSQL** (Neon/Railway) + **Cloudflare R2**.
2. **AWS S3 & AWS Textract** → Lưu trữ đối tượng chuyển sang **Cloudflare R2** ([ADR-0054](2026-12-11-r2-private-media-and-short-lived-invoice-pdf.md)); quét OCR giấy tờ và biên lai chuyển sang **OpenAI Responses API** ([ADR-0129](2026-12-29-openai-ocr.md)).
3. **Third-party Product Analytics** → Không sử dụng bên thứ ba; thu thập sự kiện nội bộ trực tiếp vào bảng PostgreSQL `analytics_events`.

Tuy mã runtime chính đã chuyển đổi xong, kết quả rà soát toàn bộ monorepo ngày `2026-12-30` phát hiện các tàn dư còn sót lại dưới đây:

### Bảng kiểm kê chi tiết các tàn dư phát hiện trong repo

| Nhóm | Tệp / Vị trí | Nội dung còn sót | Đánh giá & Xử lý |
| --- | --- | --- | --- |
| **Supabase** | `tradie-kite-api/package-lock.json` (dòng 18, 3588–3666) & `tradie-kite-web/package-lock.json` | Lockfile con mồ côi nằm trong npm workspace; riêng bản của API vẫn khoá `@supabase/supabase-js@2.105.4` và 6 gói `@supabase/*`. | **Xoá cả 2 lockfile con** (root `package-lock.json` đã quản lý toàn bộ workspaces; chỉ `tradie-kite-app/package-lock.json` là độc lập). Cập nhật `README.md` dùng lệnh workspace từ root. |
| **Supabase** | `AGENTS.md` (dòng 93–98) | Hướng dẫn dev/agent rằng `seed.ts` gọi Supabase Auth, `auth.middleware.ts` gọi `${SUPABASE_URL}/auth/v1/user` qua `supabaseAdmin.auth.getUser`, và nhắc tới `src/middleware/requireAuth.ts` không còn tồn tại. | **Cập nhật lại** theo đúng cơ chế `Better Auth` và tài khoản seed hiện tại. |
| **Supabase** | `tradie-kite-app/.env.example` (dòng 10) | Ghi chú `STRIPE_PUBLISHABLE_KEY` bắt đầu bằng `pk_ hoặc sb_publishable_` (`sb_publishable_` là tiền tố key của Supabase, không phải Stripe). | **Sửa chú thích** thành `pk_test_ hoặc pk_live_`. |
| **Supabase** | `tradie-kite-api/src/config/env.ts:45`, `src/config/auth.ts:49`, `tradie-kite-api/.env.example:11`, `docs/TradieMate_Design_System.html:2150` | Comment nhắc lại Supabase và câu toast demo `Synchronizing with Supabase & Xero...`. | **Làm sạch** comment và chuỗi toast mẫu. |
| **AWS Textract** | `docs/legal/privacy-policy.md` (dòng 40, 63, 74) & `docs/legal/terms-and-conditions.md` (dòng 72) | Vẫn công bố `AWS Textract` là nhà cung cấp đọc ảnh biên lai/giấy tờ (hiển thị trực tiếp trong mobile app qua `SettingsInfoScreen.tsx`). | **Gỡ bỏ `AWS Textract`**; cập nhật danh sách nhà cung cấp thực tế (thêm OpenAI cho tính năng AI/OCR có xác nhận, làm rõ Mapbox/Google Maps và Firebase FCM/Firestore). |
| **AWS Textract** | `docs/TradieMate — Feature Guide and Product Specification.md` (dòng 220, 291) & trần [ADR-0015 §2.3](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) | Đặc tả vẫn ghi dùng `AWS Textract`; ADR-0015 §2.3 vẫn giữ tên `AWS Textract` trong trần tích hợp. | **Cập nhật đặc tả** sang OpenAI OCR và ghi nhận trong ADR này rằng `AWS Textract` đã bị rút khỏi trần nhà cung cấp hợp lệ. |
| **AWS S3** | `tradie-kite-api/src/services/s3.service.ts` (`uploadToS3`, `getSignedS3Url`, `downloadFromS3Url`) & `src/db/schema/invoices.ts:46` | Module lưu trữ thực chất chỉ kết nối Cloudflare R2 (`getR2Client()`) nhưng vẫn mang tên file/hàm `S3` trên 9 file route/service và 8 file test; schema `invoices.ts` còn comment `// S3 URL (ap-southeast-2)`. | **Đổi tên sạch** sang `r2-storage.service.ts` (`uploadToR2`, `getSignedR2Url`, `downloadFromR2`) và sửa comment trong `invoices.ts`. Không đổi tên cột DB hay API response. |
| **Analytics** | `tradie-kite-app/src/services/analytics.ts`, `tradie-kite-api/src/services/analytics.service.ts`, toàn bộ `package*.json`, `Podfile`, `build.gradle` | **0 tàn dư bên thứ ba** (không có Google Analytics/`gtag`, Firebase Analytics, PostHog, Mixpanel, Segment, Amplitude). Sự kiện gửi thẳng về `POST /analytics/events` lưu Postgres nội bộ. | **Giữ nguyên kiến trúc nội bộ**, khoá bằng script kiểm tra CI để không tự ý cài thêm analytics bên thứ ba. |

> **Các tệp lịch sử bất biến được giữ nguyên chủ đích (Out of cleanup):**
> - `tradie-kite-api/drizzle/0006_better_auth.sql` (comment SQL trong file migration đã phát hành — được bảo vệ bởi `npm run check:migration-immutability`).
> - Các bản ghi quyết định cũ trong `docs/decisions/*.md`, biên bản `docs/qa/*.md`, kế hoạch chuyển đổi lịch sử `docs/migration/*`, và tài liệu GTM/slide cũ (`docs/TradieMate_GTM_Phases.md`, `*.pptx`).

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Dọn sạch toàn diện tàn dư code/lockfile/tài liệu pháp lý, chuẩn hoá tên module R2 và khoá cổng kiểm tra CI

1. **Xoá lockfile mồ côi & làm sạch dấu vết Supabase:**
   - Xoá `tradie-kite-api/package-lock.json` và `tradie-kite-web/package-lock.json`.
   - Cập nhật `README.md` mục Backend API sang thao tác qua npm workspace tại thư mục gốc (`npm install` ở root và `npm run dev:api`), tránh sinh lại lockfile con.
   - Viết lại mục seed & xác thực dev trong `AGENTS.md` theo đúng `Better Auth` (`src/db/seed.ts` tạo user `test@tradiemate.com`, session/bearer qua Better Auth, cờ `AUTH_DEV_MOCK=1` chỉ dùng cho OTP dev local).
   - Sửa chú thích `tradie-kite-app/.env.example`, `tradie-kite-api/.env.example`, `src/config/env.ts`, `src/config/auth.ts` và chuỗi toast mẫu trong `docs/TradieMate_Design_System.html`.
2. **Gỡ bỏ AWS Textract khỏi tài liệu pháp lý, đặc tả & đồng bộ phiên bản consent `2026-12-30`:**
   - Cập nhật `docs/legal/privacy-policy.md` (mục 4, 7, 8) và `docs/legal/terms-and-conditions.md` (mục 9): xoá `AWS Textract`, mô tả đúng việc quét OCR/trích xuất bằng **OpenAI** (chỉ khi tính năng được bật và người dùng chủ động gửi ảnh để gợi ý dữ liệu, `store: false`), đồng thời cập nhật mô tả bản đồ (**Mapbox** và **Google Maps**) và **Firebase** (Cloud Messaging & Firestore cho theo dõi hành trình trực tiếp).
   - Nâng phiên bản `Version` lên `2026-12-30` (Effective date: `30 December 2026`) và đồng bộ hằng số `CURRENT_LEGAL_VERSIONS` / `LEGAL_VERSIONS` tại `tradie-kite-api/src/domain/legal.ts`, `tradie-kite-web/legal/constants.ts`, `tradie-kite-app/src/store/auth.store.ts`, cùng 2 file test onboarding của API.
   - Cập nhật 2 dòng còn ghi `AWS Textract` trong `docs/TradieMate — Feature Guide and Product Specification.md`.
   - Chính thức ghi nhận `AWS Textract` bị loại khỏi danh mục nhà cung cấp được cấp phép của [ADR-0015 §2.3](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md).
3. **Đổi tên module lưu trữ nội bộ `s3.service.ts` → `r2-storage.service.ts`:**
   - Đổi tên file `tradie-kite-api/src/services/s3.service.ts` thành `r2-storage.service.ts`; đổi tên 3 hàm mang hậu tố S3 (`uploadToS3` → `uploadToR2`, `getSignedS3Url` → `getSignedR2Url`, `downloadFromS3Url` → `downloadFromR2`), giữ nguyên các hàm trung tính (`getPresignedUploadUrl`, `headObjectSize`, `headPrivateObject`, `getObjectBuffer`) và toàn bộ hành vi fail-closed theo [ADR-0054](2026-12-11-r2-private-media-and-short-lived-invoice-pdf.md).
   - Cập nhật import/mock tại 9 file source và 8 file test nội bộ của `tradie-kite-api`; sửa comment tại `tradie-kite-api/src/db/schema/invoices.ts:46`.
   - Giữ nguyên `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` (dùng cho giao thức S3 của Cloudflare R2) và `@aws-sdk/client-ses` (dùng cho driver email Amazon SES).
4. **Thêm cổng kiểm tra tự động `scripts/check-retired-providers.mjs`:**
   - Thêm script Node thuần (không thêm package mới) chạy qua `npm run check:retired-providers` và tích hợp vào job `db-guards` trong `.github/workflows/ci.yml`.
   - Tự động báo lỗi CI nếu phát hiện:
     - Gói bị loại bỏ trong bất kỳ `package.json` / `package-lock.json` nào (`@supabase/*`, `@aws-sdk/client-textract`, `posthog*`, `mixpanel*`, `@amplitude/*`, `@segment/*`, `@react-native-firebase/analytics`).
     - Lockfile con xuất hiện lại trong các workspace thuộc root (`tradie-kite-api`, `tradie-kite-web`, `tradie-kite-business/*`, `packages/*`).
     - Chuỗi cấu hình/tài liệu cấm (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE`, `supabaseAdmin`, `sb_publishable_`, `AWS Textract`, `TEXTRACT_`) trong mã nguồn active, `.env.example`, `AGENTS.md` và `docs/legal/*.md`.

- **Advantages:**
  - Triệt tiêu hoàn toàn nguy cơ cài nhầm `@supabase/*` từ lockfile cũ, cấu hình nhầm bởi AI agent đọc `AGENTS.md`, hoặc công bố sai bên xử lý dữ liệu (`AWS Textract`) trên màn hình pháp lý của ứng dụng.
  - Tên module `r2-storage.service.ts` phản ánh đúng hạ tầng Cloudflare R2 thực tế mà không ảnh hưởng DB schema hay API contract.
  - Có chốt chặn tự động trên CI ngăn tàn dư quay trở lại.
- **Disadvantages / Trade-offs:**
  - Chạm đồng thời nhiều file nội bộ (9 route/service + 8 test cho đợt đổi tên `r2-storage.service.ts`, và 5 file cho mã phiên bản `LEGAL_VERSIONS`).
  - Cần deploy đồng bộ Core API, Web và Mobile trên môi trường dev/staging khi mã phiên bản pháp lý đổi sang `2026-12-30`.
- **Risks & mitigations:**
  - *Rủi ro sót mock trong test Vitest khi đổi `s3.service` → `r2-storage.service`:* Đã định vị đầy đủ toàn bộ 8 file unit/integration test mock `s3.service`; xác minh bằng `npm run type-check` và `npm test` trong `tradie-kite-api`.
  - *Rủi ro hiểu nhầm việc dùng `@aws-sdk/client-s3` là còn dùng AWS S3:* Ghi chú rõ trong `r2-storage.service.ts`, `config/r2.ts` và whitelist của `check-retired-providers.mjs` rằng Cloudflare R2 dùng giao thức tương thích S3 (`*.r2.cloudflarestorage.com`) và Amazon SES chỉ phục vụ `EMAIL_DRIVER=ses`.

### Option B (Alternative considered): Chỉ sửa tài liệu và xoá lockfile cũ, giữ nguyên `s3.service.ts` và giữ mã phiên bản `2026-11-29`, không thêm CI guard
- **Reason for not choosing it:**
  - Giữ `s3.service.ts` (`uploadToS3`, `getSignedS3Url`) tiếp tục gây nhầm lẫn trong các đợt kiểm toán bảo mật/nhà cung cấp tiếp theo; giữ mã phiên bản `2026-11-29` khi danh sách third-party nhận dữ liệu cá nhân trong Privacy Policy đã thay đổi đi ngược lại quy tắc quản lý phiên bản ở Điều 16 Privacy Policy; và thiếu CI guard khiến lockfile con hoặc tham chiếu cũ dễ tái xuất hiện khi merge nhánh.

---

## 3. Pre-Decision Human Accessibility & UX Audit

Thay đổi này chủ yếu thuộc hạ tầng, dọn mã nội bộ và tài liệu, **nhưng có tác động trực tiếp tới nội dung hiển thị cho người dùng** trên màn hình pháp lý `SettingsInfoScreen` (`tradie-kite-app/src/screens/settings/SettingsInfoScreen.tsx` nạp trực tiếp `docs/legal/privacy-policy.md` và `docs/legal/terms-and-conditions.md`) cũng như luồng đồng ý điều khoản tại `/join` (`tradie-kite-web/app/join/JoinWizard.tsx`) và `ABNScreen` (`tradie-kite-app/src/screens/auth/ABNScreen.tsx`).

### 3.1. Semantics & Screen Reader
- **Bảo toàn cấu trúc tiêu đề Markdown cho trình đọc màn hình trên Mobile:** `SettingsInfoScreen.tsx` phân tách từng dòng Markdown và gán `accessibilityRole="header"` (`accessibilityLanguage="en-AU"`) cho các dòng bắt đầu bằng `#`. Mọi chỉnh sửa trong `docs/legal/privacy-policy.md` và `docs/legal/terms-and-conditions.md` bắt buộc giữ nguyên phân cấp `#` (tiêu đề tài liệu) → `##` (tiêu đề điều khoản đánh số tuần tự `1.` đến `16.` / `15.`), không dùng bảng Markdown hay HTML thô để VoiceOver và TalkBack đọc mạch lạc từng mục và từng dòng danh sách (`• Provider — mục đích`).
- **Luồng đồng ý điều khoản trên Web (`/join`) và Mobile (`ABNScreen`):** Không thay đổi cấu trúc thẻ `<Checkbox>`, `aria-invalid`, `aria-describedby`, `ErrorSummary` trên Web hay `accessibilityRole="checkbox"`, `accessibilityState={{ checked }}` trên Mobile.

### 3.2. Keyboard & Navigation
- Không thêm/bớt màn hình, modal hay thay đổi thứ tự Tab/focus trên `JoinWizard.tsx`, `ABNScreen.tsx` và `SettingsInfoScreen.tsx`. Các liên kết chuyển qua lại giữa `Privacy`, `Terms` và `Community Standards` ở cuối `SettingsInfoScreen` giữ nguyên hành vi điều hướng bàn phím / Switch Control.

### 3.3. Visual, Cognitive & Motor
- **Ngôn ngữ rõ ràng, giảm tải nhận thức (Cognitive clarity):** Viết bằng tiếng Anh Úc (`en-AU`) ngắn gọn, giải thích minh bạch khi nào dữ liệu ảnh được gửi tới bên xử lý OCR (chỉ khi tính năng quét được bật và người dùng chọn quét ảnh để lấy gợi ý, luôn có thể nhập tay thay thế).
- **Tương phản, vùng chạm & chuyển động:** Không thay đổi style, màu sắc hay kích thước thành phần giao diện — các nút liên kết trong `SettingsInfoScreen` giữ nguyên `minHeight: 48` (`≥ 48dp` chuẩn thao tác hiện trường), tương phản chữ chuẩn WCAG AA và tôn trọng `prefers-reduced-motion` / Reduce Motion hiện có.

---

## 4. Verification Plan
- [ ] Chạy `node scripts/check-retired-providers.mjs` (`npm run check:retired-providers`) để xác nhận toàn repo đạt 0 vi phạm về `@supabase/*`, `AWS Textract`, `sb_publishable_`, third-party analytics SDKs và lockfile con mồ côi.
- [ ] Chạy kiểm tra an toàn hiện có của repo: `npm run check:migrations`, `npm run check:migration-immutability`, `npm run check:loopback-db-urls`.
- [ ] **`tradie-kite-api`:** Chạy `npm run type-check` và `npm test` (đảm bảo toàn bộ route/service/test sau khi đổi `s3.service.ts` → `r2-storage.service.ts` và nâng `CURRENT_LEGAL_VERSIONS` sang `2026-12-30` đều vượt qua).
- [ ] **`tradie-kite-web`:** Chạy `npm run type-check`, `npm run lint`, `npm run build` (xác nhận `/join` build sạch với `LEGAL_VERSIONS = '2026-12-30'`). Nếu có Playwright MCP khi thực thi Stage 3, mở `/join` và chụp Accessibility Tree (`browser_snapshot`) xác minh cấu trúc ARIA của ô đồng ý điều khoản.
- [ ] **`tradie-kite-app`:** Chạy `npm run type-check`, `npm run lint` (0 lỗi), và `npm test -- --runInBand` (xác nhận `SettingsInfoScreen` và `auth.store.ts` hoạt động đúng với bản cập nhật `docs/legal/*.md`).

---

## 5. Human Sign-off
- **Decision:** `PENDING_HUMAN_APPROVAL`
- **Approver:** `<Name / Handle>`
- **Date approved:** `<YYYY-MM-DD>`
- **Notes / Attached conditions:** `<None / Details of requested changes>`
