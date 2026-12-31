# ADR-0171 · Chuẩn hoá Tax Invoice PDF theo quy định ATO (đơn từ A$1,000)

**Status:** `STATUS: PENDING_HUMAN_APPROVAL`

## Decisions for review

- [ ] **Lưu ảnh chụp tên người mua trên hoá đơn (`buyer_name_at_issue`).** Thêm 1 cột nullable `buyer_name_at_issue text` vào bảng `invoices` (migration `0025_invoice_buyer_snapshot.sql`, cùng mẫu với `issuer_name_at_issue` và `abn_at_issue` ở ADR-0119). Ghi từ `customers.name` khi tạo nháp và chốt lại khi phát hành (`DRAFT → SENT`), để lịch sử Tax Invoice không bị biến đổi nếu sau này sửa hoặc ẩn danh hồ sơ khách.
- [ ] **Bắt buộc có tên khách hàng cho Tax Invoice từ A$1,000 trở lên.** Khi tổ chức đăng ký GST (`gst_registered = true`) và tổng hoá đơn `total_cents >= 100000` (A$1,000.00 gồm GST), Core từ chối tạo/phát hành nếu thiếu khách hàng hợp lệ (`409 INVOICE_BUYER_REQUIRED`). Giữ nguyên hành vi cho đơn dưới A$1,000 hoặc tổ chức không đăng ký GST. Không thêm trường `customers.abn` trong đợt này (ATO chấp nhận *danh tính người mua **hoặc** ABN*).
- [ ] **Đủ 8 tiêu chí ATO trên PDF hoá đơn.** Cập nhật `pdf.service.ts` để hiển thị `Bill to: <buyerName>`, đơn giá (`Unit price`) cạnh số lượng và thành tiền từng dòng, cùng câu xác nhận chịu thuế (`Total price includes GST`) khi `gstRegistered = true` (và đánh dấu theo dòng nếu có dòng `gst_free`). Giữ nguyên chứng từ PDF cũ đã lưu trên R2; các bản nháp mới và hoá đơn phát hành mới dùng mẫu mới.
- [ ] **Giữ nguyên nguyên tắc không lộ PII trên link web công khai `/invoice`.** Thêm trường không phải PII `gstRegistered: boolean` vào `GET /public/invoice`. Trang web khách hiển thị `Tax invoice` (hoặc `Receipt · Tax invoice` khi đã trả) và `Total price includes GST` khi `gstRegistered = true`; với đơn từ A$1,000 trở lên, hiện một dòng hướng dẫn ngắn lấy bản **Tax Invoice PDF** từ thợ nếu cần tên người mua cho hồ sơ GST/ATO.

## Serious impacts

- [ ] **Thợ tạo hoá đơn ≥ A$1,000 cho job chưa gắn khách sẽ bị chặn.** Ảnh hưởng luồng nhập nhanh hoặc đồng bộ ngoại tuyến trên mobile. Giảm thiểu bằng kiểm tra sớm ngay trên màn lập hoá đơn (`InvoiceScreen.tsx`) với thông báo hướng dẫn gắn khách trước khi lưu, và giữ nguyên hàng đợi offline có lối sửa khi Core trả `INVOICE_BUYER_REQUIRED` (tương tự ADR-0162).
- [ ] **Giữ tên người mua trong `buyer_name_at_issue` khi ẩn danh khách hàng / đóng tài khoản.** Ảnh hưởng tuân thủ lưu giữ thuế ATO (5 năm) so với xoá PII (Privacy Policy §§10–11, ADR-0097). Giảm thiểu bằng cách xoá `buyer_name_at_issue` trên bản `DRAFT` và `VOID` khi đóng tài khoản, chỉ giữ trên hoá đơn đã phát hành/đã thanh toán (`SENT`/`OVERDUE`/`PAID`) thuộc hồ sơ thuế bắt buộc, và không đưa `buyer_name_at_issue` ra link công khai `/public/invoice`.
- [ ] **Đổi hợp đồng `/public/invoice` và PDF có thể làm lệch client cũ hoặc tràn lề PDF với tên dài.** Giảm thiểu bằng cách để `gstRegistered` là trường bổ sung tương thích ngược, cập nhật Core trước web/app, và kiểm tra ngắt dòng (`width`) trong PDFKit với tên doanh nghiệp/khách hàng dài và ký tự đặc biệt.

## Metadata

- **Date created:** 2026-12-31
- **Scope of impact:** `tradie-kite-api`, `packages/contracts`, `tradie-kite-web`, `tradie-kite-app` (chỉ phạm vi Free và Solo; không thêm bảng logic mới, không thêm route group, không mở Business Panel hay dịch vụ ngoài).
- **Related spec:** [Feature Guide & Product Specification](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [B8 Launch Slices 1–2](../specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md), [Database Schema Review](../specs/2026-11-29-database-schema-review.md).
- **Related decisions:** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) (B3, B5, B8), [ADR-0054](2026-12-11-r2-private-media-and-short-lived-invoice-pdf.md), [ADR-0096](2026-12-26-customer-link-purpose-and-expiry.md), [ADR-0097](2026-12-26-account-controls-and-reauthentication.md), [ADR-0119](2026-12-28-invoice-correctness-and-customer-ledger.md), [ADR-0122](2026-12-28-invoice-payment-links-and-receipts.md), [ADR-0162](2026-12-30-cash-receipt-and-invoice-due-dates.md).

---

## 1. Context & Problem to Solve

Theo quy định của Sở Thuế Úc — ATO (*A New Tax System (Goods and Services Tax) Act 1999 (Cth) s 29-70*):

1. Mọi **Tax Invoice** dưới A$1,000 (gồm GST) phải thể hiện đủ **7 thông tin**: chữ `"Tax invoice"`, danh tính người bán, ABN người bán, ngày phát hành, mô tả ngắn kèm số lượng và giá của từng hạng mục, số tiền GST phải trả (hoặc ghi rõ tổng đã gồm 1/11 GST), và mức độ chịu thuế của từng mục.
2. Mọi **Tax Invoice từ A$1,000 trở lên (gồm GST)** — rất phổ biến trong ngành xây dựng/điện/nước tại Úc — bắt buộc có đủ 7 thông tin trên **cộng thêm danh tính hoặc ABN của người mua** (*buyer's identity or ABN*).

Đối chiếu mã nguồn hiện tại cho thấy các thiếu sót cụ thể:

- [pdf.service.ts](../../tradie-kite-api/src/services/pdf.service.ts) và nơi gọi [invoices/index.ts](../../tradie-kite-api/src/routes/invoices/index.ts#L31-L65) đã in `TAX INVOICE` / `INVOICE`, tên thợ, ABN thợ, ngày phát hành, số hoá đơn, dòng mô tả/số lượng/thành tiền và tổng GST, nhưng:
  - **Chưa truyền và chưa in tên người mua (`customerName`)** lên PDF.
  - **Chưa in câu xác nhận mức độ chịu thuế** (ví dụ `Total price includes GST`) và chưa hiện đơn giá (`unitPriceCents`) trên bảng chi tiết PDF.
- [invoices.ts](../../tradie-kite-api/src/db/schema/invoices.ts) đã có `abn_at_issue`, `issuer_name_at_issue`, `gst_registered_at_issue` (ADR-0119 / migration `0020_invoice_integrity.sql`) nhưng **chưa có snapshot tên người mua**; trong khi `issueInvoice` ([invoice-issue.service.ts](../../tradie-kite-api/src/services/invoice-issue.service.ts)) xoá `pdfUrl` về `null` khi phát hành và sinh lại PDF theo yêu cầu (`GET /invoices/:id/pdf`). Nếu hồ sơ khách bị sửa hoặc ẩn danh thành `"Deleted customer"`, PDF sinh lại sẽ mất tên người mua thật lúc phát hành.
- [invoice-write.service.ts](../../tradie-kite-api/src/services/invoice-write.service.ts#L59-L68) hiện cho phép lập hoá đơn không gắn `customerId` trên luồng mobile kể cả khi `gstRegistered = true` và `totalCents >= 100000`.
- Trang web khách [CustomerInvoice.tsx](../../tradie-kite-web/app/invoice/CustomerInvoice.tsx#L126-L154) và [public/invoice.ts](../../tradie-kite-api/src/routes/public/invoice.ts) luôn hiển thị tiêu đề `"Invoice"` / `"Receipt"` ngay cả khi `gstRegistered = true` và không giải thích cho khách rằng bản in web không thay thế PDF Tax Invoice khi hoá đơn từ A$1,000 trở lên.

Đề xuất này nằm trong phạm vi ưu tiên ra mắt Free/Solo (Invoices & Tax, ADR-0015 B8), chỉ thêm đúng 1 cột vào bảng hiện có (tuân thủ ADR-0015 B3, B5), giữ nguyên 0% phí nền tảng (B7) và giữ nguyên chính sách không lộ PII khách trên link công khai (ADR-0096).

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed) · Snapshot `buyer_name_at_issue` + PDF đạt chuẩn 8 mục ATO + làm rõ GST trên trang web không lộ PII

- **Schema & Migration (`tradie-kite-api`):**
  - Thêm 1 cột nullable `buyer_name_at_issue text` vào bảng `invoices` trong [invoices.ts](../../tradie-kite-api/src/db/schema/invoices.ts) qua migration mới `0025_invoice_buyer_snapshot.sql` (cùng mẫu với `0020_invoice_integrity.sql` của ADR-0119; hoá đơn cũ giữ `NULL`, không backfill phỏng đoán).
  - Trong [account-deletion.service.ts](../../tradie-kite-api/src/services/account-deletion.service.ts): khi đóng tài khoản, xoá `buyer_name_at_issue = null` với các hoá đơn `DRAFT` / `VOID` trong personal org, giữ nguyên trên hoá đơn đã phát hành/đã thu tiền (`SENT` / `OVERDUE` / `PAID`) như hồ sơ thuế theo Privacy Policy §§10–11.
- **Core write & issue guards (`tradie-kite-api`):**
  - Định nghĩa hằng `ATO_BUYER_REQUIRED_THRESHOLD_CENTS = 100_000` (A$1,000.00) trong `invoice.service.ts` / `@tradiemate/domain`.
  - Trong `prepareInvoiceDraft` và `writeInvoiceDraft` ([invoice-write.service.ts](../../tradie-kite-api/src/services/invoice-write.service.ts)):
    - Đọc `customers.name` (đã `trim()`) cho `linkedCustomerId` trong cùng `orgId` và lưu vào `invoices.buyerNameAtIssue`.
    - Nếu `gstRegistered === true` và `totals.totalCents >= 100_000`, bắt buộc phải có `customerId` và tên khách hợp lệ (không rỗng, không phải chuỗi ẩn danh `"Deleted customer"`). Nếu thiếu, ném `AppError('Add a customer name before creating a tax invoice of $1,000 or more.', 409, 'INVOICE_BUYER_REQUIRED')`.
  - Trong `issueInvoice` ([invoice-issue.service.ts](../../tradie-kite-api/src/services/invoice-issue.service.ts)):
    - Kiểm tra lại điều kiện tương tự cho nháp cũ chuyển sang `SENT`. Nếu nháp đã có `customerId` nhưng `buyerNameAtIssue` còn `null` (nháp trước migration), đọc `customers.name` trong cùng `orgId` và chốt vào `buyer_name_at_issue` trong cùng giao dịch phát hành.
    - Không thay đổi mã số hoá đơn, không mở lại hoá đơn đã `PAID` hoặc `VOID`.
- **PDF Tax Invoice (`tradie-kite-api/src/services/pdf.service.ts` & `routes/invoices/index.ts`):**
  - Trong `ensureInvoicePdfKey` ([invoices/index.ts](../../tradie-kite-api/src/routes/invoices/index.ts#L31-L65)): truyền `buyerName` lấy từ `invoice.buyerNameAtIssue` (fallback `customers.name` trong cùng `orgId` chỉ khi `buyerNameAtIssue` là `null` và không phải `"Deleted customer"`).
  - Bố cục PDF trong [pdf.service.ts](../../tradie-kite-api/src/services/pdf.service.ts):
    - Giữ tiêu đề `TAX INVOICE` (khi `gstRegistered = true`) hoặc `INVOICE` (khi `false`).
    - Hiển thị khối **`Bill to`** (`Bill to: <buyerName>`) ngay dưới thông tin người bán khi có `buyerName`, dùng `width` có giới hạn để tự xuống dòng an toàn với tên dài.
    - Mở rộng bảng dòng hàng thành 4 cột rõ ràng: `Description`, `Qty`, `Unit price`, `Amount` (đáp ứng trọn vẹn mục #5 của ATO về mô tả, số lượng và giá).
    - Khi `gstRegistered = true`: giữ dòng `GST (10%): ...` và thêm dòng xác nhận chịu thuế rõ ràng dưới tổng tiền: `Total price includes GST` (chỉ in câu này khi tất cả dòng đều chịu GST; nếu tồn tại dòng `gstFree === true`, gắn nhãn `(GST)` / `(GST-free)` cho từng dòng).
    - Không ghi đè các tệp PDF đã phát hành trước đó đang lưu trên R2; các bản nháp mới, hoá đơn phát hành mới (`issueInvoice` vốn xoá `pdfUrl`) và hoá đơn chưa có tệp sẽ tự sinh theo mẫu mới.
- **Web khách hàng (`tradie-kite-api/src/routes/public/invoice.ts`, `packages/contracts`, `tradie-kite-web/app/invoice/CustomerInvoice.tsx`):**
  - Trả thêm trường `gstRegistered: boolean` (`invoice.gstRegisteredAtIssue ?? invoice.gstCents > 0`) từ `GET /public/invoice`. **Không trả `buyerName` hay bất kỳ PII khách hàng nào** trên endpoint công khai này để bảo toàn ranh giới bảo mật của ADR-0096 và `public/quote.ts`.
  - Cập nhật [CustomerInvoice.tsx](../../tradie-kite-web/app/invoice/CustomerInvoice.tsx):
    - Khi `gstRegistered = true`: tiêu đề hiển thị `Tax invoice` (hoặc `Receipt · Tax invoice` khi đã thanh toán), nhãn thuế ghi `GST (10%)`, và có dòng chú thích ngắn `Total price includes GST` (giúp bản in web của các đơn **dưới A$1,000** cũng đủ 7 tiêu chí ATO).
    - Khi `gstRegistered = true` và `totalCents >= 100_000`: hiển thị một dòng ghi chú rõ ràng ở phần tổng / in biên nhận: `Invoices of $1,000 or more require buyer details for GST records. Ask your tradie for the PDF tax invoice.`
- **Mobile app (`tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx`, `InvoiceDetailScreen.tsx`):**
  - Trên `InvoiceScreen.tsx`: khi `settings.gstRegistered === true`, `totals.total >= 100_000` và chưa có khách gắn với job/hoá đơn, hiển thị thông báo inline rõ ràng (kèm trạng thái nút lưu) hướng dẫn gắn khách hàng trước khi lập Tax Invoice từ A$1,000 trở lên.
  - Trên `InvoiceDetailScreen.tsx` và luồng replay offline: hiển thị thông điệp thân thiện khi nhận mã `INVOICE_BUYER_REQUIRED`, giữ nguyên mục trong hàng đợi offline nếu phát sinh lỗi đồng bộ.

- **Advantages:**
  - Khắc phục triệt để lỗ hổng pháp lý ATO Tax Invoice cho cả đơn dưới và từ A$1,000 trở lên.
  - Bảo toàn tính bất biến của chứng từ thuế sau khi phát hành (nhất quán với ADR-0119).
  - Không làm lộ PII khách hàng trên link thanh toán công khai (nhất quán với ADR-0096).
  - Phạm vi nhỏ gọn: 1 cột nullable, 0 bảng mới, 0 nhà cung cấp mới.
- **Disadvantages / Trade-offs:**
  - Khách trả hoá đơn ≥ A$1,000 qua link web vẫn cần thợ gửi file PDF Tax Invoice nếu muốn dùng cho khấu trừ GST (không tự in đủ 8 mục ngay từ trang web).
  - Chưa lưu riêng `customer.abn` cho khách doanh nghiệp (B2B); tuy nhiên ATO chấp nhận tên pháp lý hoặc tên thương mại của người mua nên không chặn tuân thủ.

### Option B (Alternative considered) · Đọc trực tiếp `customers.name` khi sinh PDF, không thêm cột snapshot

- **Reason for not choosing it:** Tránh được 1 migration, nhưng nếu thợ sửa tên khách hoặc hệ thống ẩn danh khách thành `"Deleted customer"` trước khi PDF được sinh lại, hoá đơn thuế lịch sử sẽ bị sai hoặc mất danh tính người mua — vi phạm tính toàn vẹn chứng từ thuế tương tự vấn đề `issuer_name_at_issue` đã phải sửa ở ADR-0119.

### Option C (Alternative considered) · Đưa `buyerName` ra `/public/invoice` và thêm trường `customers.abn`

- **Reason for not choosing it:** Phá vỡ nguyên tắc không lộ PII khách hàng trên link bearer không đăng nhập (ADR-0096, `public/quote.ts`), đồng thời mở rộng schema/UI khách hàng cho `customers.abn` chưa cần thiết cho launch Free/Solo theo ADR-0015 B5. Có thể xét tách riêng nếu sau này phát triển luồng B2B.

---

## 3. Pre-Decision Human Accessibility & UX Audit

Thay đổi có giao diện trên `tradie-kite-web` (`CustomerInvoice.tsx`) và `tradie-kite-app` (`InvoiceScreen.tsx`, `InvoiceDetailScreen.tsx`) cùng tài liệu PDF.

### 3.1. Semantics & Screen Reader

- **Web (`CustomerInvoice.tsx`):** Giữ cấu trúc semantic `<article>`, `<header>`, một `<h1>` (`Tax invoice` / `Invoice` / `Receipt · Tax invoice`), `<h2>` cho tên thợ, `<dl>` cho bảng tổng tiền. Dòng chú thích `Total price includes GST` và ghi chú xin PDF cho đơn ≥ A$1,000 dùng văn bản thường gắn liền ngữ cảnh bảng tổng, không tạo live region lặp lại khi tải.
- **Mobile (`InvoiceScreen.tsx`, `InvoiceDetailScreen.tsx`):** Thông báo yêu cầu gắn khách cho đơn ≥ A$1,000 dùng `accessibilityRole="alert"` hoặc `accessibilityLiveRegion="polite"` đọc đúng một lần khi chạm ngưỡng A$1,000 mà thiếu khách; nút hành động bị khoá giữ `accessibilityState={{ disabled: true }}` và nhãn mô tả lý do.
- **PDF:** Văn bản thật (không raster hoá thành ảnh), thứ tự đọc tự nhiên từ tiêu đề `TAX INVOICE` → người bán → `Bill to` → thông tin hoá đơn → bảng dòng hàng → tổng tiền → ghi chú GST.

### 3.2. Keyboard & Navigation

- **Web:** Không thêm nút hoặc hộp thoại mới trên `CustomerInvoice.tsx`. Giữ nguyên thứ tự Tab (nút thanh toán / `Print or save receipt`), viền `:focus-visible` rõ và chế độ in (`@media print`) in đầy đủ tiêu đề `Tax invoice`, câu GST và ghi chú đơn ≥ A$1,000.
- **Mobile:** Thứ tự focus VoiceOver/TalkBack đi qua cảnh báo inline trước nút lưu; người dùng quay lại gắn khách không bị mất danh sách hạng mục đang nhập.

### 3.3. Visual, Cognitive & Motor

- **Độ tương phản (WCAG AA):** Giữ nguyên token Design System v2 (`>= 4.5:1` cho chữ thường, `>= 3:1` cho chữ lớn và điều khiển; trên bản in web giữ chữ đen trên nền trắng).
- **Vùng chạm:** Giữ tối thiểu `44×44` trên web/iOS và `48×48` trên Android cho nút tạo hoá đơn, `View PDF`, thanh toán và in biên nhận.
- **Rõ ràng về nhận thức:** Dùng câu chữ ngắn, tiếng Anh Úc dễ hiểu; không chỉ dùng màu sắc để báo lỗi `INVOICE_BUYER_REQUIRED` mà luôn kèm chữ hướng dẫn cụ thể.
- **Chuyển động:** Không thêm hiệu ứng chuyển động mới; giữ tôn trọng `prefers-reduced-motion` và Reduce Motion.

---

## 4. Verification Plan

- [ ] **Migration & DB (`tradie-kite-api`):** Chạy migration `0025_invoice_buyer_snapshot.sql` sạch trên PostgreSQL thử nghiệm; kiểm tra RLS và quyền role `tm_core_runtime` không bị ảnh hưởng; kiểm tra dữ liệu hoá đơn cũ có `buyer_name_at_issue = NULL` vẫn đọc và sinh PDF bình thường.
- [ ] **Core API tests (`npm run type-check`, `npm test`):**
  - Tạo & phát hành hoá đơn GST `< A$1,000` (có và không có khách) → thành công; PDF có `TAX INVOICE`, `Total price includes GST`, và `Bill to` nếu có khách.
  - Tạo & phát hành hoá đơn GST `= A$1,000.00` (`100_000` cents) và `> A$1,000.00` khi thiếu khách hoặc tên rỗng → từ chối `409 INVOICE_BUYER_REQUIRED`.
  - Tạo & phát hành hoá đơn `>= A$1,000.00` khi tổ chức **không** đăng ký GST (`gst_registered = false`) → thành công, PDF ghi `INVOICE`, không ghi `Total price includes GST`.
  - Sửa tên khách hoặc ẩn danh khách sau khi phát hành → `buyer_name_at_issue` giữ nguyên tên lúc phát hành và PDF sinh lại vẫn đúng tên ban đầu.
  - Đóng tài khoản (`closeAccount`) → `DRAFT`/`VOID` bị xoá `buyer_name_at_issue`, hoá đơn đã phát hành/đã thu giữ nguyên hồ sơ thuế.
  - `GET /public/invoice` trả `gstRegistered`, tuyệt đối không chứa `buyerName` hoặc PII khách hàng.
- [ ] **Web (`npm run type-check`, `npm run lint`, `npm run build`):** Kiểm thử `CustomerInvoice.tsx` ở 4 trạng thái (GST `< A$1,000`, GST `>= A$1,000`, non-GST, đã thanh toán); chụp cây trợ năng (`browser_snapshot` qua Playwright) và kiểm tra bản in/phóng chữ 200%.
- [ ] **Mobile (`npm run type-check`, `npm run lint`, `npm test -- --runInBand`):** Kiểm tra cảnh báo inline ≥ A$1,000 thiếu khách, giữ mục khi đồng bộ offline trả `INVOICE_BUYER_REQUIRED`, và `View PDF` mở đúng tệp mới.

---

## 5. Human Sign-off

- **Decision:** `PENDING_HUMAN_APPROVAL`
- **Approver:** `<Chủ dự án>`
- **Date approved:** `<YYYY-MM-DD>`
- **Notes / Attached conditions:** Chờ duyệt phương án (Option A, B hay C) trước khi chỉnh sửa mã nguồn hoặc tạo migration.
