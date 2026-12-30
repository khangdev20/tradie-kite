# ADR-0163 · Mở rộng đồng bộ kế toán đa nhà cung cấp (Xero, QuickBooks Online, Reckon One, MYOB)

**Status:** `STATUS: PENDING_HUMAN_APPROVAL`

## Decisions for review

- [ ] **Ngoại lệ phạm vi [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) (B2, B3, B8):** Chấp thuận bổ sung 3 nhà cung cấp kế toán ngoài (**QuickBooks Online**, **Reckon One**, **MYOB Business / AccountRight**) cùng **2 bảng logic mới** trong Core DB (`accounting_connections`, `accounting_entity_links`) ngay trong giai đoạn mở rộng hiện tại; giữ nguyên ranh giới B6 (dùng chung quyền lợi gói Solo A$19/A$29, không tạo gói giá mới) và B7 (0% phí nền tảng, không giữ tiền khách).
- [ ] **Tích hợp trực tiếp theo mô hình `AccountingProvider` adapter (không dùng Unified API trung gian):** Xây lớp adapter thống nhất trong `tradie-kite-api/src/services/accounting/` cho 4 nhà cung cấp (`xero`, `qbo`, `reckon`, `myob`) dùng chung vòng lặp đồng bộ 1 chiều (Invoice, Void, Payment, Expense) trên worker BullMQ hiện có.
- [ ] **Mỗi tổ chức chỉ kết nối tối đa 1 phần mềm kế toán tại một thời điểm + bước chọn sổ và ánh xạ tài khoản/thuế GST trên UI:** Lưu ánh xạ tài khoản (`sales`, `salesItem` cho QBO, `expenses`, `bank`) và mã thuế GST Úc (`GST`, `GST-free`) theo từng org trong `accounting_connections.account_mapping`, thay thế dần biến môi trường `XERO_ACCOUNTS_JSON`, đồng thời yêu cầu người dùng xác nhận ánh xạ trước khi chạy đồng bộ.
- [ ] **Mã hoá token OAuth tại rest và tương thích ngược hoàn toàn với Xero hiện có:** Mã hoá `access_token` / `refresh_token` bằng AES-256-GCM trong `accounting_connections`; thêm cụm endpoint `/api/v1/integrations/accounting/:provider/*` và giữ nguyên `/api/v1/integrations/xero/*` cùng hợp đồng kiểm thử cũ trên mobile (`IntegrationsScreen`).
- [ ] **Triển khai 2 chặng tốc độ cao:** Chặng 1 dựng xong lõi adapter, migration, API, giao diện chọn nhà cung cấp/sổ/mapping và đầy đủ 4 adapter kèm kiểm thử fixture (mỗi bên tự trả `503 *_NOT_CONFIGURED` nếu chưa nạp secret OAuth); Chặng 2 kiểm chứng sandbox thật theo thứ tự chi phí thấp → cao (**QBO ($0)** → **Reckon One ($0)** → **Xero** → **MYOB (A$110–A$220/tháng)**) và cập nhật [Điều khoản sử dụng](../legal/terms-and-conditions.md) trước khi mở công khai từng nhà cung cấp.

## Serious impacts

- [ ] **Xuất trùng hoá đơn/chi phí hoặc sai sổ khi đổi nhà cung cấp hoặc đổi sổ kế toán:** Nếu một org vừa nối Xero vừa nối QBO, hoặc reconnect sang một sổ/company file khác, dữ liệu thuế BAS sẽ bị nhân đôi hoặc ghi nhầm sổ. Giảm rủi ro: đặt partial unique index `UNIQUE (org_id) WHERE disconnected_at IS NULL` để chỉ cho phép 1 kết nối kế toán đang hoạt động; khoá `external_tenant_id` khi reconnect (từ chối `wrong_organisation` nếu khác sổ cũ); chỉ đánh dấu chứng từ phát sinh sau khi đã kết nối và hoàn tất mapping (không tự xuất hàng loạt dữ liệu cũ); lưu mã tham chiếu ổn định (`TK-invoice-<id>`, `TK-payment-<id>`, `TK-expense-<id>`) và kiểm tra trước khi tạo mới.
- [ ] **Lệch làm tròn 1 cent tiền thuế GST Úc ảnh hưởng tờ khai BAS:** MYOB tính GST theo từng dòng từ trên xuống, QBO dùng Global Tax Model dễ lệch nếu gửi `TaxInclusive`, còn Reckon One từ chối hoá đơn nếu thiếu `SaleTaxId`/`PurchaseTaxId` khi `IsTaxInclusive: true`. Giảm rủi ro: bắt buộc đối chiếu tổng tiền (`totalCents`) và tiền thuế (`gstCents`) trả về từ từng API giống cơ chế `checkTotal` hiện tại; ưu tiên chế độ tính thuế rõ ràng (`TaxExcluded` cho QBO, truyền mã thuế tường minh cho Reckon/MYOB); nếu lệch dù 1 cent thì dừng đồng bộ chứng từ đó, ghi mã lỗi an toàn và báo người dùng kiểm tra thay vì đánh dấu đã đồng bộ.
- [ ] **Rò rỉ hoặc mất đồng bộ OAuth refresh token xoay vòng (đặc biệt QBO và MYOB):** QBO xoay vòng refresh token mỗi lần làm mới và vô hiệu hoá token cũ; MYOB hết hạn access token sau 20 phút. Nếu hai worker cùng refresh sẽ làm đứt kết nối. Giảm rủi ro: khoá hàng connection bằng `FOR UPDATE SKIP LOCKED` trước khi refresh và ghi đè token mới ngay trong cùng giao dịch DB; mã hoá toàn bộ access/refresh token bằng AES-256-GCM; không ghi token hay body lỗi nhà cung cấp vào log hoặc cột `sync_error`.
- [ ] **Chi phí cố định MYOB và ngưỡng chặn đọc của QuickBooks Online:** MYOB Developer Program thu phí cố định **A$110/tháng** (Developer Access) đến **A$220/tháng** (Developer Partner, gồm GST); QBO Builder miễn phí hoàn toàn thao tác ghi (`Core`) nhưng **chặn cứng ở 500.000 lần đọc `CorePlus`/tháng** (gói Silver từ ~US$300/tháng). Giảm rủi ro: lưu cache `Customer`/`Supplier`/`Item`/`TaxCode` vào `accounting_entity_links` và `account_mapping` để hạn chế tối đa request đọc trên QBO; kích hoạt từng nhà cung cấp bằng biến môi trường riêng để chủ dự án chủ động thời điểm trả phí MYOB Developer.

## Metadata

- **Date created:** 2026-12-30
- **Scope of impact:** `tradie-kite-api`, `tradie-kite-app`, `packages/contracts`, `docs/legal/terms-and-conditions.md` *(Business Panel sẽ nối cùng endpoint Core ở đợt kế tiếp nếu cần)*
- **Related spec:** [TradieMate Feature Guide and Product Specification](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md)
- **Related decisions:** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0123](2026-12-28-calendar-offline-xero-and-release.md), [ADR-0046](2026-12-05-ci-database-safety-guards.md)

---

## 1. Context & Problem to Solve

Hiện tại TradieKite chỉ tích hợp **Xero** ([xero-sync.service.ts](../../tradie-kite-api/src/services/xero-sync.service.ts), [integrations/index.ts](../../tradie-kite-api/src/routes/integrations/index.ts), [IntegrationsScreen.tsx](../../tradie-kite-app/src/screens/integrations/IntegrationsScreen.tsx)). Tuy Xero phổ biến nhất tại Úc, một tỷ lệ lớn thợ độc lập (sole trader) và kế toán viên Úc đang dùng **QuickBooks Online**, **MYOB Business / AccountRight**, hoặc **Reckon One** (nhóm khách nhạy cảm giá từ ~A$27/tháng). Nếu chỉ hỗ trợ Xero, TradieKite mất lợi thế chuyển đổi cho gói Solo (A$19 sáng lập / A$29 chuẩn).

Ràng buộc kỹ thuật và quản trị hiện tại:
- [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) khoá danh sách nhà cung cấp (B2), số bảng DB (B3) và thứ tự phát hành Free/Solo (B8). Việc mở rộng ngay đòi hỏi phê duyệt ngoại lệ tường minh kèm dự toán chi phí.
- Cơ chế ánh xạ tài khoản `XERO_ACCOUNTS_JSON` hiện tại đặt thủ công theo từng `tenantId` trong biến môi trường nên không thể mở rộng cho người dùng tự kết nối trên nhiều nền tảng.
- Xero cho phép tạo `Contact` inline và truyền `AccountCode` trực tiếp trên dòng hoá đơn, nhưng **QBO** (cần `CustomerRef`, `VendorRef`, `ItemRef`, `TaxCodeRef`, `SyncToken`), **Reckon One** (cần `bookId`, `Ocp-Apim-Subscription-Key`, `CustomerId`, `SaleTaxId`/`PurchaseTaxId`) và **MYOB** (cần `CompanyFile.Uri`, `Customer.UID`, `Account.UID`, `TaxCode.UID`, `RowVersion`) đều có ràng buộc định danh và thuế GST Úc chặt chẽ hơn.
- Các bộ kiểm thử hiện có trên mobile (`boardlessScreens.test.tsx`, `profileToolsUpgrade.test.tsx`, `hotfixes.test.tsx`) đang kiểm tra nhãn và trạng thái của `IntegrationsScreen` khi không truyền `navigation` prop.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Lớp `AccountingProvider` tích hợp trực tiếp 4 nhà cung cấp + ánh xạ tài khoản/GST theo org

- **Technical description:**
  1. **Schema DB mới trong Core (migration tiếp theo sau `0024`):**
     - `accounting_connections`: `(id, org_id, tradie_id, provider, external_tenant_id, external_tenant_name, external_base_uri, access_token_enc, refresh_token_enc, token_expires_at, account_mapping jsonb, mapping_ready boolean, retry_at, failures, last_sync_at, sync_error, connected_at, disconnected_at)` với `UNIQUE (org_id) WHERE disconnected_at IS NULL` (chỉ 1 kết nối kế toán đang hoạt động/org) và `UNIQUE (org_id, provider)`.
     - `accounting_entity_links`: `(id, org_id, provider, entity_type ['customer'|'supplier'|'invoice'|'payment'|'expense'], local_id, external_id, external_version, synced_at, last_error)` với `UNIQUE (org_id, provider, entity_type, local_id)` và `UNIQUE (org_id, provider, entity_type, external_id)` để lưu cache Contact/Vendor và `SyncToken`/`RowVersion`.
     - Mở rộng trigger `app_private.mark_xero_pending()` (đã có từ `0023_xero_delivery.sql`) để đánh dấu dirty bit trên `invoices`/`expenses` khi org có kết nối hoạt động ở `accounting_connections` (với `mapping_ready = true`) **hoặc** `xero_connections`, đảm bảo không xuất ngược chứng từ lịch sử.
  2. **Mã hoá token tại rest:** Thêm helper `encryptSecret` / `decryptSecret` (AES-256-GCM) dùng khóa `ACCOUNTING_TOKEN_KEY` (hoặc dẫn xuất HKDF tách biệt từ khóa mã hoá server nếu chưa cấu hình riêng trên dev, bắt buộc cấu hình riêng trên production).
  3. **Giao diện chuẩn `AccountingProvider` (`tradie-kite-api/src/services/accounting/`):**
     - `types.ts`: định nghĩa chung `AccountingProviderId = 'xero' | 'qbo' | 'reckon' | 'myob'`, cấu trúc `AccountMapping`, `AccountingAccountOption`, `AccountingTaxOption`, `ExternalBook`, và interface `AccountingProvider`.
     - `providers/xero.provider.ts`: chuyển logic từ `xero-sync.service.ts` sang adapter chuẩn, hỗ trợ đọc `Accounts` + `TaxRates` để bỏ dần `XERO_ACCOUNTS_JSON` (fallback đọc `XERO_ACCOUNTS_JSON` cho kết nối cũ chưa migrate mapping).
     - `providers/qbo.provider.ts`: OAuth 2.0 (`appcenter.intuit.com`, `com.intuit.quickbooks.accounting`), `realmId`, hỗ trợ sandbox/prod base URL, xoay vòng refresh token an toàn, `ensureContact` (`Customer`/`Vendor`), `Invoice` (`GlobalTaxCalculation: 'TaxExcluded'`, `ItemRef`, `TaxCodeRef`), `void` kèm `SyncToken`, `Payment` (`LinkedTxn`), `Purchase` (`PaymentType: 'Cash'`, `AccountBasedExpenseLineDetail`).
     - `providers/reckon.provider.ts`: OAuth 2.0 (`identity.reckon.com`), header `Ocp-Apim-Subscription-Key`, liệt kê Books (`bookId`), `ensureContact`, `invoices` v2 (truyền rõ `SaleTaxId`), `payments`, `expenses`/bills (truyền rõ `PurchaseTaxId`), tôn trọng header `Retry-After` khi gặp `429`.
     - `providers/myob.provider.ts`: OAuth 2.0 (`secure.myob.com/oauth2`), header `x-myobapi-key` + `x-myobapi-version: v2` (và tuỳ chọn `x-myobapi-cftoken` nếu user cần cho file AccountRight), liệt kê `CompanyFile` (`Id` + `Uri`), `ensureContact` (`Contact/Customer`, `Contact/Supplier`), `Sale/Invoice/Service`, `Sale/CustomerPayment`, `Banking/SpendMoneyTxn`, kiểm tra làm tròn GST từng cent.
     - `sync.service.ts`: vòng lặp BullMQ thống nhất (kế thừa hàng đợi `xero-sync` hoặc đổi tên queue tương thích), khóa connection `FOR UPDATE SKIP LOCKED`, xử lý token refresh trong giao dịch DB, kiểm tổng tiền/GST và ghi nhận mã lỗi an toàn (`ACCOUNTING_REAUTH`, `ACCOUNTING_MAPPING_REQUIRED`, `ACCOUNTING_SYNC_FAILED`, `ACCOUNTING_RATE_LIMITED`).
  4. **API routes (`tradie-kite-api/src/routes/integrations/`):**
     - Thêm cụm `/accounting/providers` (trả trạng thái cấu hình và kết nối hiện tại của org), `/accounting/:provider/connect`, `/accounting/:provider/callback`, `/accounting/:provider/books` (chọn sổ nếu >1), `/accounting/:provider/options` (lấy danh sách tài khoản Sales/Expense/Bank, Service Item cho QBO, mã thuế GST/GST-free), `/accounting/:provider/mapping` (`PUT` để lưu & bật `mapping_ready`), `/accounting/:provider/retry`, `DELETE /accounting/:provider`.
     - Giữ nguyên `/xero/*` gọi qua cùng lõi adapter để không phá vỡ app mobile đang lưu hành.
  5. **Mobile UI (`tradie-kite-app/src/screens/integrations/IntegrationsScreen.tsx` & `i18n`):**
     - Hiển thị danh sách 4 nhà cung cấp trong mục **Accounting** (Xero Accounting, QuickBooks Online, Reckon One, MYOB). Giữ nguyên tiêu đề `Xero Accounting` và nút `Connect Xero` cho mục Xero để không gãy các test hiện có.
     - Khi đã kết nối 1 nhà cung cấp, vô hiệu hoá nút kết nối của 3 nhà cung cấp còn lại kèm giải thích rõ ("Ngắt kết nối nhà cung cấp hiện tại trước khi chuyển sang phần mềm khác").
     - Thêm luồng cấu hình sau OAuth ngay trong màn (hoặc modal/sheet dễ truy cập): chọn **Sổ / Company File** (nếu tài khoản có nhiều sổ) → chọn **Tài khoản Doanh thu, Chi phí, Ngân hàng, Mã thuế GST 10% & GST-free** (và Service Item cho QBO) → Lưu & bật đồng bộ.
  6. **Dự toán chi phí nhà cung cấp (theo ADR-0015 B2):**
     - **QuickBooks Online:** $0/tháng ở Builder tier (ghi `Core` miễn phí không giới hạn, 500k lượt đọc `CorePlus`/tháng). Khi vượt 500k lượt đọc hoặc cần lên App Store chính thức: Silver ~US$300/tháng.
     - **Reckon One:** $0/tháng (Reckon Developer Partner Program miễn phí).
     - **MYOB:** A$110/tháng (Developer Access) hoặc A$220/tháng (Developer Partner, gồm GST) để có production API key; có thể giữ tắt bằng env cho tới khi sẵn sàng trả phí.
     - **Xero:** $0/tháng (đã có trong baseline ADR-0015).

- **Advantages:**
  - Chi phí khởi điểm chỉ **$0/tháng** cho QBO + Reckon One + Xero (chỉ phát sinh A$110–A$220/tháng khi chủ động bật MYOB), rẻ hơn nhiều so với Unified API (US$250–$650+/tháng).
  - Kiểm soát trực tiếp làm tròn GST từng cent (ATO/BAS), giữ toàn bộ chuẩn bảo mật/idempotency của TradieKite và gỡ luôn điểm nghẽn `XERO_ACCOUNTS_JSON`.
  - Kiến trúc mở rộng tuyến tính: mọi nhà cung cấp đi qua cùng cơ chế hàng đợi, retry, mapping và hiển thị lỗi.

- **Disadvantages / Trade-offs:**
  - Đội ngũ phải tự duy trì 4 adapter khi các hãng thay đổi phiên bản API (ví dụ MYOB v2, Reckon v2, QBO minorversion).
  - Cần thêm màn hình/bước chọn sổ và ánh xạ tài khoản/thuế trên mobile, làm tăng số bước thiết lập lần đầu so với kết nối 1 chạm.
  - Cần kiểm thử thật trên 3 sandbox mới trước khi bật cờ cho người dùng thực.

- **Risks & mitigations:**
  - Khác biệt payload giữa tài liệu và sandbox thật của MYOB/Reckon/QBO → Chặng 1 viết adapter theo hợp đồng chính thức + test mock chặt chẽ; **chỉ mở biến môi trường ở staging/production cho từng nhà cung cấp sau khi Chặng 2 xác minh thành công trên sandbox thật của hãng đó**.

### Option B (Alternative considered — nhỏ nhất trong phạm vi ADR-0015): Chỉ thêm xuất tệp CSV / giữ Xero + thêm UI Account Mapping

- **Reason for not choosing it:** Không thêm nhà cung cấp ngoài nào (tránh chạm ADR-0015 B2/B3), nhưng buộc thợ dùng QuickBooks Online, MYOB hoặc Reckon phải tự tải và import CSV thủ công mỗi tuần/tháng — không đáp ứng mục tiêu đa dạng hoá tích hợp tự động mà chủ dự án yêu cầu triển khai ngay.

### Option C (Alternative considered): Dùng Unified Accounting API bên thứ ba (Apideck / Merge / Codat)

- **Reason for not choosing it:** Phí nền tảng cao (US$250–$650+/tháng hoặc tính theo mỗi kết nối khách hàng, làm giảm mạnh biên lợi nhuận gói Solo A$19/A$29), vẫn phải xử lý đặc thù GST Úc và làm tròn từng cent, đồng thời đưa dữ liệu tài chính nhạy cảm qua thêm một bên trung gian.

---

## 3. Pre-Decision Human Accessibility & UX Audit

Áp dụng cho cập nhật trên `tradie-kite-app/src/screens/integrations/IntegrationsScreen.tsx` (danh sách 4 nhà cung cấp kế toán, bước chọn sổ/file và ánh xạ tài khoản + mã thuế GST).

### 3.1. Semantics & Screen Reader
- Dùng cấu trúc tiêu đề tuần tự (`NavHeader` → `Accounting` (`accessibilityRole="header"`) → tên từng nhà cung cấp `Xero Accounting`, `QuickBooks Online`, `Reckon One`, `MYOB` (`accessibilityRole="header"`)).
- Mỗi trạng thái kết nối (`Connected`, `Setup required`, `Sync error`, `Not connected`) hiển thị bằng chữ rõ ràng qua `StatusText`, không chỉ dùng chấm màu.
- Thông báo số chứng từ đang chờ (`pending`) dùng `accessibilityLiveRegion="polite"`; thông báo lỗi đồng bộ / hết hạn đăng nhập / thiếu mapping dùng `accessibilityRole="alert"`.
- Mọi nút hành động có `accessibilityLabel` cụ thể theo từng hãng (ví dụ: `"Connect QuickBooks Online"`, `"Configure account mapping for QuickBooks Online"`, `"Disconnect QuickBooks Online"`) để VoiceOver/TalkBack không đọc chung chung 4 nút `"Connect"`.
- Các trường chọn trong bước ánh xạ tài khoản (Sales account, Service item nếu là QBO, Expense account, Bank account, GST 10% tax code, GST-free tax code) gắn nhãn trường rõ ràng, trạng thái đang chọn (`accessibilityState={{ selected }}`) và liên kết thông báo lỗi khi thiếu trường bắt buộc.

### 3.2. Keyboard & Navigation
- Thứ tự focus đi tự nhiên từ trên xuống dưới: danh sách nhà cung cấp → trạng thái & hành động của nhà cung cấp đang kết nối → bước ánh xạ tài khoản → nút ngắt kết nối.
- Nếu dùng modal/sheet chọn sổ hoặc chọn tài khoản: giữ focus bên trong hộp thoại (focus trap), hỗ trợ đóng bằng nút Back/Escape và trả focus về trường/nút vừa mở.
- Giữ an toàn cho điều hướng khi không có `navigation` prop (`navigation?.goBack?.()`) và giữ hành vi quay lại ở cả trạng thái đang tải lẫn đã tải xong (tuân thủ `hotfixes.test.tsx`).
- Không thêm phím tắt toàn cục.

### 3.3. Visual, Cognitive & Motor
- Dùng hoàn toàn token của `@tradiemate/ui-native` đảm bảo tương phản WCAG AA tối thiểu `4.5:1` cho chữ thường và `3:1` cho chữ lớn / điều khiển trên cả Light và Dark mode.
- Mọi nút bấm (`Connect`, `Set up accounts`, `Retry sync`, `Disconnect`, hàng chọn sổ/tài khoản) đạt vùng bấm tối thiểu `48×48px` (ưu tiên thao tác ngoài hiện trường theo Design System v2).
- Hỗ trợ phóng chữ hệ thống lên 200% (`wrapLabel` trên nút, bố cục `flexWrap` cho tiêu đề + nhãn trạng thái để không cắt chữ ở màn hình hẹp 320dp).
- Tôn trọng cài đặt giảm chuyển động (Reduce Motion) khi mở/đóng sheet chọn tài khoản và trạng thái skeleton.
- Trình bày lỗi rõ nguyên nhân và cách xử lý bằng văn bản cụ thể (ví dụ: phân biệt *hết hạn đăng nhập cần kết nối lại*, *chưa chọn tài khoản kế toán*, *đang chờ thử lại do giới hạn tốc độ API* và *nhà cung cấp chưa bật trên môi trường này*).

---

## 4. Verification Plan

- [ ] **Core API (`tradie-kite-api`):**
  - `npm run check:migrations`, `npm run check:migration-immutability`, `npm run check:loopback-db-urls`.
  - `npm run type-check -w tradie-kite-api` và `npm test -w tradie-kite-api` (bổ sung unit + integration tests với HTTP mock cho cả 4 adapter: OAuth callback + state + đổi sổ bị chặn, xoay vòng refresh token trong transaction, mã hoá/giải mã token, lưu mapping tài khoản/GST, đồng bộ Invoice/Void/Payment/Expense, đối chiếu tổng GST lệch 1 cent, xử lý `429 Retry-After`, và tương thích ngược `/xero/*`).
  - Kiểm tra trigger DB đảm bảo chứng từ cũ không tự đẩy hàng loạt khi vừa kết nối và chỉ đánh dấu pending khi `mapping_ready = true`.
- [ ] **Mobile app (`tradie-kite-app`):**
  - `npm run type-check`, `npm run lint` (0 lỗi), `npm test -- --runInBand` (giữ xanh 100% `boardlessScreens.test.tsx`, `profileToolsUpgrade.test.tsx`, `hotfixes.test.tsx` + thêm test cho chọn nhà cung cấp, chọn sổ, lưu mapping, trạng thái chỉ nối 1 bên và nhãn A11y).
  - Kiểm tra thủ công/giả lập trên màn hẹp 320dp, cỡ chữ 200%, VoiceOver/TalkBack, Light/Dark mode và vùng bấm `48×48px`.
- [ ] **Chặng 2 — Xác minh sandbox thật (trước khi bật từng nhà cung cấp cho người dùng):**
  - Xác nhận OAuth + đẩy Invoice (có GST 10% và GST-free), Payment, Void và Expense thật trên sandbox **QuickBooks Online**, **Reckon One**, **Xero** và (khi kích hoạt gói Developer) **MYOB**; đối chiếu từng cent trên báo cáo GST/BAS của từng phần mềm.
  - Cập nhật [terms-and-conditions.md](../legal/terms-and-conditions.md) liệt kê các nhà cung cấp được kích hoạt.

---

## 5. Human Sign-off

- **Decision:** `PENDING_HUMAN_APPROVAL`
- **Approver:** `<Name / Handle>`
- **Date approved:** `<YYYY-MM-DD>`
- **Notes / Attached conditions:** `<None / Details of requested changes>`
