# ADR-0174 · Sổ thu chi, đối soát Stripe và đồng bộ kế toán trên Business Panel

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Cho Owner xem các đợt Stripe chuyển tiền về ngân hàng, phí thực và khoản chưa đối soát. Core là nguồn số liệu cho Panel, app và báo cáo.
- [x] Cho Owner ghi tiền mặt và hoàn tiền một phần hoặc toàn bộ theo giao dịch gốc. Yêu cầu xác nhận lại trước khi ghi. Giữ tiền đi trực tiếp giữa khách và thợ, phí nền tảng 0%.
- [x] Cho Owner và Manager nhập chi phí trên Panel. Owner duyệt hoặc trả lại bản nháp. Chỉ chi phí đã ghi sổ mới đi vào BAS và kế toán.
- [x] Cho Owner xuất khách hàng, hóa đơn và báo cáo thuế dạng CSV hoặc PDF. Mở kết nối Xero trước, các nhà cung cấp khác phụ thuộc phê duyệt riêng của ADR-0163.
- [x] Xin ngoại lệ B4, B5, B8 cho màn Expenses và các thao tác tài chính dưới đây. Giữ nguyên quyền xem công nợ hiện tại tới khi phần tương ứng của ADR-0173 được duyệt và hoạt động.

## Serious impacts

- [x] **Khách bị thu hoặc hoàn tiền hai lần.** Khóa số dư khi ghi, gắn mã yêu cầu xuyên suốt Core và nhà cung cấp, xử lý kết quả chưa rõ bằng đối soát. Không thử lại bằng một giao dịch mới.
- [x] **Chủ doanh nghiệp báo sai GST hoặc doanh thu.** Tách khoản thu, phí, tiền hoàn và tiền ngân hàng chuyển về. Hiển thị dữ liệu thiếu và thời điểm chốt kỳ. Không tính payout thành doanh thu lần thứ hai.
- [x] **Rò rỉ danh bạ hoặc sổ tài chính.** Kiểm tra quyền lúc tạo và tải tệp, giới hạn thời hạn, che thông tin ngân hàng và ghi nhật ký. Chặn công thức trong ô CSV.
- [x] **Ghi sai sổ kế toán.** Khóa theo tổ chức, kết nối và sổ đích. Khi đổi sổ phải dừng hàng đợi, đối chiếu và yêu cầu Owner xác nhận.

## Metadata

- **Date created** 2027-01-01 · TRAD-225 · [Bằng chứng hiện trạng](../qa/2027-01-01-business-panel-four-pillars/index.html#money)
- **Scope of impact** `tradie-kite-business/panel`, `tradie-kite-api` và worker Core, `packages/contracts`. Kiểm tra hồi quy luồng app dùng chung. Không phụ thuộc Website Add-on, xuất bản hoặc `siteId`.
- **Related spec** [Money](../specs/2026-12-02-business-panel-modules.md#6-module-4-money), [khoảng trống API](../specs/2026-12-05-panel-api-gaps-v2.md), [chi phí và thuế](../specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md), [sản phẩm nhóm C, D, F](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Design System v2](../web_design_system_v2_spec.md).
- **Related decisions** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [0040](2026-12-04-phase-1-payment-integrity-and-tenant-isolation.md), [0047](2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md), [0119](2026-12-28-invoice-correctness-and-customer-ledger.md), [0121](2026-12-28-expense-tax-completion.md), [0123](2026-12-28-calendar-offline-xero-and-release.md), [0156](2026-12-30-business-panel-operations.md), [0162](2026-12-30-cash-receipt-and-invoice-due-dates.md), [0163](2026-12-30-multi-provider-accounting-sync.md), [0173](2027-01-01-business-panel-growth-and-dispatch-features.md), [0176](2027-01-01-business-panel-security-settings-and-calendar.md).

---

## 1. Context & Problem to Solve

[Payments](../../tradie-kite-business/panel/app/dashboard/payments/page.tsx) đã mở, phát hành và nhắc hóa đơn cho Owner. Chỉ số khoản chi trả kế tiếp không cho biết từng lần tiền về ngân hàng. Cột `fee_cents` trong [sổ thanh toán](../../tradie-kite-api/src/db/schema/org-payments.ts) mặc định bằng 0 nên cần phân biệt chưa có dữ liệu và phí thật sự bằng 0. Core có [ghi tiền mặt](../../tradie-kite-api/src/routes/payments/index.ts), [chi phí](../../tradie-kite-api/src/routes/earnings/index.ts) và [Xero](../../tradie-kite-api/src/routes/integrations/index.ts). Panel còn thiếu các thao tác tương ứng.

## 2. Proposed Options & Trade-offs

### Option A (Proposed) · Dùng sổ Core và mở từng nhóm quyền

Giữ ranh giới [ADR-0036](2026-12-02-internal-api-v2.md). Trình duyệt chỉ gọi `/v1` của Panel. Core kiểm tra lại hồ sơ, quyền thao tác, gói hiện hành và quan hệ cùng tổ chức trên `/internal/orgs/:orgId`. Mọi lệnh ghi kiểm tra Origin, `X-Expected-Profile-Id`, `Idempotency-Key` và phiên bản nếu thay đổi đối tượng. Khóa dùng lại với dữ liệu khác trả 409. Không chép sổ tài chính sang DB Business.

| Chức năng trên Panel | Owner | Manager | Tradie |
| --- | --- | --- | --- |
| Payments, hoàn tiền, phí, Payouts, BAS, xuất tệp, quản lý kết nối | Có, theo gói | Không | Không |
| Công nợ và nhắc riêng | Có | Chỉ khi bật quyền của ADR-0173 | Không |
| Chi phí | Nhập, duyệt, trả lại, điều chỉnh | Nhập và xem theo quyền chi phí hiện hành, không duyệt | Không |

**Đợt 1 · Đọc và đối soát.** Đề xuất `GET /v1/payments/payouts` phân trang và chi tiết từng đợt. Luôn xác định tài khoản Stripe từ tổ chức ở Core. Đối chiếu [Direct Charges](https://docs.stripe.com/connect/direct-charges) và [Balance Transactions](https://docs.stripe.com/api/balance_transactions/object) bằng mã giao dịch của đúng tài khoản. Hiển thị số gộp, phí thực, khoản hoàn, điều chỉnh, số ròng, trạng thái và ngày dự kiến hoặc thực nhận. Phân biệt khoản chưa ghép, đang chuyển và thất bại. Không tự gán một hóa đơn vào một payout chỉ vì số tiền trùng nhau.

Dùng cent nguyên AUD, quy ước dấu thống nhất. Ghi phí đã xác nhận vào `fee_cents` khi lập bút toán mới, giữ nguồn và mã giao dịch ở `providerData`. Khi phí về muộn, giữ bút toán gốc bất biến, ghi điều chỉnh phí có mã duy nhất, không thay đổi số khách đã trả. Dùng `reconciliation_issues` khi lệch. Ví dụ thử, thu 10.000 cent, phí 180 cent, số ròng 9.820 cent. Công nợ giảm 10.000 cent.

**Đợt 2 · Thu và hoàn.** Mở thao tác trên chi tiết hóa đơn và các lệnh `POST /v1/payments/invoices/:id/cash`, `POST /v1/payments/transactions/:id/refunds`. Hiển thị khách, hóa đơn, hình thức, thời điểm thực tế, số tiền, lý do và số dư sau thao tác. Core kiểm tra trạng thái, số dư mong đợi, khoản cọc đã ghi nhận và lần thu khác đang chờ. Giữ thời điểm nhận tiền theo ADR-0162. Bắt buộc xác thực lại Owner cho hoàn tiền.

Giới hạn hoàn ở số đã thu trừ khoản đã hoàn hoặc đang chờ. Hoàn thẻ trên đúng giao dịch Connect. Tiền mặt ghi nhận việc đã trả lại thực tế. Chỉ cập nhật sổ khi có xác nhận phù hợp. Phân biệt hoàn do thu sai với giảm giá trị hóa đơn, không tự tạo nợ mới khi thiếu quyết định điều chỉnh. Tạm dừng nhắc nợ khi có tranh chấp. Khi lỗi mạng, hiển thị trạng thái chờ đối soát và truy vấn cùng mã giao dịch. Webhook lặp, đảo thứ tự hoặc trễ không được sinh bút toán thứ hai.

**Đợt 3 · Expenses, Reports và xuất tệp.** Thêm `/dashboard/expenses` và `/v1/expenses` với nháp, gửi duyệt, trả lại có lý do và ghi sổ. Dùng trạng thái bổ sung trên `expenses`. Xem bản ghi cũ và lệnh ghi đã duyệt của app là đã ghi sổ. Nháp không được lọt vào bất kỳ tổng hợp nào ở Core, app, Xero hoặc Insights. Kiểm tra ngày, nhà cung cấp, tiền, GST, công việc, ảnh riêng tư và trùng biên lai. Giữ lịch sử khi sửa sai. Duyệt đồng thời chỉ thành công một lần.

Tổng chi phí và GST cùng kỳ phải khớp Core theo múi giờ tổ chức. Ghi rõ BAS chỉ là ước tính. Xuất đúng tổ chức, kỳ, bộ lọc và thời điểm chốt. Dùng cùng truy vấn đọc cho CSV và PDF, ghi số dòng, tổng và trạng thái thiếu dữ liệu. Kiểm tra quyền khi tải, liên kết riêng hết hạn sau 10 phút. Không xuất token, đường dẫn biên lai hay dữ liệu ngân hàng đầy đủ.

**Đợt 4 · Kế toán.** Dùng luồng kết nối do Core quản lý, trạng thái đồng bộ thật, lần thành công gần nhất và lỗi có thể thử lại. Bổ sung đích trả về Panel cho OAuth theo danh sách cho phép, giữ đích app. Khóa xuất theo tổ chức, sổ đích, loại chứng từ, mã và phiên bản. Chỉ thử lại bản lỗi. Ngắt kết nối dừng tác vụ mới, giữ lịch sử đối chiếu. Chỉ bật QuickBooks Online, Reckon One và MYOB sau khi [ADR-0163](2026-12-30-multi-provider-accounting-sync.md) được duyệt, đã có adapter và kiểm chứng sandbox cho từng bên. Không cấp quyền hay chi phí nhà cung cấp mới qua ADR này.

**Đánh đổi và lùi bản.** Tái sử dụng tuyến, bảng, outbox và worker hiện có, không thêm gói giá, bảng logic hoặc nhóm route Core. Phải kiểm tra mọi nơi đang đọc chi phí và khoản thu. Mở theo tổ chức lần lượt từ đọc tới ghi. Nếu đối soát lệch, dừng lệnh ghi và đồng bộ mới, tiếp tục nhận thông báo xác nhận, giữ quyền xem và đối chiếu trước khi mở lại.

### Option B (Alternative considered) · Chỉ thêm xuất tệp

Ít thay đổi hơn nhưng người dùng vẫn cần app để ghi tiền và chi phí, không giải quyết khoản hoàn hoặc sai lệch phí. Sao chép sổ riêng trên Panel còn tạo thêm nguồn số dư, nên không chọn.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Dùng một `main`, `h1` rồi `h2` theo tác vụ. Bảng có caption, tiêu đề hàng/cột, ghi rõ AUD, GST, dấu âm và kỳ. Nút hoàn tiền nêu mã giao dịch. Đọc số dư thay đổi bằng `aria-live="polite"`, lỗi gắn với trường nhập. PDF có cấu trúc đọc, kèm bản HTML tương đương.

### 3.2. Keyboard & Navigation

Đi theo thứ tự lọc, bảng, chi tiết, xác nhận. Có `:focus-visible`. Hộp thoại giữ tiêu điểm, đặt bước mặc định ở lựa chọn an toàn. Escape thoát và trả tiêu điểm về dòng ban đầu. Không dùng phím tắt gửi tiền. Nếu rời trang khi đang chờ, mở lại cùng giao dịch.

### 3.3. Visual, Cognitive & Motor

Theo WCAG AA, tương phản chữ thường 4.5:1, chữ lớn và điều khiển 3:1. Vùng bấm tối thiểu 44×44 px, thao tác ngoài hiện trường 48×48 px. Ghi rõ chờ, lỗi, thành công bằng chữ. Tôn trọng `prefers-reduced-motion`, cho phóng chữ và đọc bảng theo từng dòng trên màn hẹp.

## 4. Verification Plan

- [ ] Thử ba vai trò, quyền bị hạ khi hộp thoại mở, hai tổ chức, đổi hồ sơ lúc tải tệp và yêu cầu trực tiếp vào API. Không trả trường tài chính ngoài quyền.
- [ ] Stripe test mode, tài khoản kết nối khác nhau, phí 0 và chưa biết phí, webhook trễ/lặp, payout thất bại, cọc, thu một phần, hoàn một phần, thu tiền mặt đồng thời từ app và Panel. Đối chiếu từng cent và lịch sử.
- [ ] Kiểm tra nháp, duyệt hai lần, dữ liệu cũ, giao quý, GST bật/tắt, CSV chứa công thức, PDF nhiều trang và liên kết hết hạn. Thử lại đồng bộ qua sandbox hoặc mô phỏng có ghi nhãn, không gửi dữ liệu thật.
- [ ] Chạy `npm run type-check` và `npm test` cho Core, cùng `npm run ci:db-tests` trên PostgreSQL và Redis tạm. Đối chiếu hợp đồng Zod, OpenAPI và client. Thử migration trên dữ liệu giả lập, lặp sự kiện, tắt tính năng và khôi phục an toàn.
- [ ] Panel chạy `npm run type-check`, `npm run lint`, `npm test`, `npm run test:server` và `npm run build`. Kiểm tra toàn luồng với tổ chức không có site, mất quyền website và tổ chức khác, khi storefront và worker dựng site đều tắt.
- [ ] Kiểm tra 320/390/720/1440 px, zoom 200%, chỉ bàn phím, NVDA, VoiceOver, TalkBack khi có giao diện di động, giảm chuyển động và cây trợ năng. Lưu ảnh và kết quả từng đợt. Nếu sửa web chính, chạy type-check, lint, build và `browser_snapshot` khi có Playwright MCP.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ dự án (xác nhận trong cuộc trò chuyện: "ok duyệt cả 4 ADR nhé, bắt đầu triển khai ADR-0173 trước giúp tôi để Business Panel hoạt động độc lập hoàn toàn với Website Add-on")
- **Date approved:** `2027-01-01`
- **Notes / Attached conditions:** Duyệt Option A của ADR-0174. Triển khai sau khi hoàn tất phần nền tảng độc lập của ADR-0173; các nhà cung cấp kế toán ngoài Xero vẫn giữ phụ thuộc phê duyệt riêng của ADR-0163.
