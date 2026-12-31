# ADR-0172 · Gắn lối vào văn bản pháp lý trên Website và thông báo riêng tư ở `/book`

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] **Thêm 3 liên kết pháp lý vào Footer chính ([StitchFooter.tsx](../../tradie-kite-web/components/stitch/StitchFooter.tsx)).** Đặt `Terms & Conditions` (`/legal/terms`), `Privacy Policy` (`/legal/privacy`) và `Community Standards` (`/legal/community`) vào cột `Resources` hiện có (dùng chung kiểu `footerLink` tối thiểu 44×44 px), giúp mọi trang công khai (`/`, `/for-tradies`, `/find`, `/match`, `/book`, `/billing`, `/sign-in`) đều có lối vào trực tiếp.
- [x] **Bỏ chữ `Pty Ltd` chưa đăng ký khỏi dòng bản quyền Footer.** Đổi `© 2026 TradieKite Pty Ltd · tradiekite.com.au` thành `© TradieKite · tradiekite.com.au` để tránh vi phạm quy định sử dụng danh xưng pháp nhân chưa đăng ký (Corporations Act 2001 s 156) cho tới khi hoàn tất đăng ký công ty với ASIC.
- [x] **Thêm thông báo thu thập dữ liệu (APP 5 Collection Notice) trên `/book` ([BookScreen.tsx](../../tradie-kite-web/app/book/BookScreen.tsx)).** Đặt một dòng ngắn ngay cạnh bước xác nhận yêu cầu đặt việc, giải thích thông tin liên hệ được chuyển cho thợ để phản hồi báo giá/đặt lịch và gắn liên kết tới `/legal/privacy` và `/legal/terms` mở sang tab mới để không làm mất dữ liệu khách đang nhập.
- [x] **Bổ sung thanh điều hướng gọn cho 3 trang `/legal/[doc]` ([page.tsx](../../tradie-kite-web/app/legal/%5Bdoc%5D/page.tsx)).** Thêm `<nav aria-label="Legal navigation">` phía trên `<article>` với liên kết quay về trang chủ (`/`) và chuyển nhanh giữa `Terms & Conditions`, `Privacy Policy`, `Community Standards`, giữ nguyên cấu trúc `<article>` để tương thích hoàn toàn với `check-join-legal.mjs`.

## Serious impacts

- [x] **Liên kết mở cùng tab trong biểu mẫu `/book` có thể làm khách mất dữ liệu đã nhập.** Giảm thiểu bằng cách mở `/legal/privacy` và `/legal/terms` trong tab mới (`target="_blank" rel="noreferrer"`) kèm văn bản trợ năng `(opens in a new tab)`, giữ nguyên trạng thái biểu mẫu hiện tại.
- [x] **Thay đổi trong `StitchFooter` hoặc `/legal/[doc]` có thể làm trượt kiểm thử hồi quy giao diện / tương phản.** Giảm thiểu bằng cách tái sử dụng class `footerLink` (`min-h-11`), đảm bảo mọi liên kết trong `<main>` của `/legal/[doc]` đạt tương phản ≥ 4,5:1 ở cả chế độ sáng/tối và không tràn ngang ở cỡ chữ 200% trên màn 320 px (`check-web-ux.mjs` và `check-join-legal.mjs`).

## Metadata

- **Date created:** 2027-01-01
- **Scope of impact:** `tradie-kite-web` (chỉ giao diện web công khai: `StitchFooter.tsx`, `BookScreen.tsx`, `JobRequest.tsx`, `app/legal/[doc]/page.tsx` và script kiểm thử web). Không thay đổi Core API, database, mobile app, Business Panel hay gói thuê bao.
- **Related spec:** [Web Design System v2](../web_design_system_v2_spec.md), [UI Component System Greenfield](../specs/2026-11-30-ui-component-system-greenfield.md), [Feature Guide & Product Specification](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md).
- **Related decisions:** [ADR-0008](2026-11-29-legal-documents-terms-privacy-community.md), [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0167](2026-12-31-ocr-image-privacy.md).

---

## 1. Context & Problem to Solve

`tradie-kite-web` đã xây dựng sẵn 3 trang tĩnh `/legal/terms`, `/legal/privacy` và `/legal/community` đọc trực tiếp từ [docs/legal/](../legal/terms-and-conditions.md) qua [LegalArticle.tsx](../../tradie-kite-web/legal/LegalArticle.tsx) và [page.tsx](../../tradie-kite-web/app/legal/%5Bdoc%5D/page.tsx).

Tuy nhiên, kiểm tra thực tế trên website cho thấy 4 khoảng trống:

1. **Chỉ có 1 lối vào duy nhất ở `/join`** ([LegalLinks.tsx](../../tradie-kite-web/app/join/LegalLinks.tsx)): Footer chính của trang chủ và `PublicLayout` ([StitchFooter.tsx](../../tradie-kite-web/components/stitch/StitchFooter.tsx)) chưa gắn bất kỳ liên kết nào tới `/legal/terms`, `/legal/privacy` hay `/legal/community`. Người dùng vào `/`, `/find`, `/book`, `/billing` hay `/sign-in` không tìm thấy chỗ đọc điều khoản và chính sách quyền riêng tư.
2. **Thiếu thông báo thu thập dữ liệu (APP 5) ở `/book`:** Khách hàng nhập tên, số điện thoại, địa chỉ và mô tả sự cố tại [BookScreen.tsx](../../tradie-kite-web/app/book/BookScreen.tsx#L305-L345) nhưng không có liên kết tới Privacy Policy giải thích cách xử lý dữ liệu cá nhân.
3. **Trang `/legal/[doc]` là trang cụt:** Khi mở trực tiếp `/legal/privacy` hoặc `/legal/terms`, trang chưa có đường quay lại trang chủ `/` hoặc chuyển nhanh sang 2 tài liệu pháp lý còn lại.
4. **Dòng bản quyền Footer ghi `Pty Ltd` sớm:** Dòng 67 của [StitchFooter.tsx](../../tradie-kite-web/components/stitch/StitchFooter.tsx#L67) đang ghi cứng `© 2026 TradieKite Pty Ltd`, cần gỡ chữ `Pty Ltd` cho tới khi đăng ký pháp nhân chính thức với ASIC (Corporations Act 2001 s 156).

Thay đổi này chỉ bổ sung điều hướng tới các trang pháp lý đã có (ADR-0008), giữ nguyên ranh giới phạm vi Free/Solo và không thêm route, package hay nhà cung cấp mới (ADR-0015).

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed) · Gắn link trong `StitchFooter`, thêm APP 5 notice mở tab mới ở `/book` và thanh điều hướng gọn ở `/legal/[doc]`

- **`StitchFooter.tsx`:**
  - Trong nhóm `Resources` hiện có (đang chỉ có `FAQs` ở production), bổ sung 3 mục:
    - `Terms & Conditions` → `/legal/terms`
    - `Privacy Policy` → `/legal/privacy`
    - `Community Standards` → `/legal/community`
  - Giữ nguyên bố cục lưới 6 cột (`lg:grid-cols-6`), không thêm cột mới; dùng nguyên class `footerLink` (`inline-flex min-h-11 min-w-11 items-center`) để giữ vùng chạm ≥ 44×44 px và tương phản AA trên nền `bg-deep-forest`.
  - Cập nhật dòng bản quyền dưới cùng thành `© TradieKite · tradiekite.com.au` (bỏ `Pty Ltd` cho tới khi có giấy phép đăng ký công ty).
- **`BookScreen.tsx` (bước xác nhận yêu cầu đặt việc):**
  - Ngay dưới ô đồng ý trực tiếp với thợ (`agreed`), thêm 1 đoạn ngắn (cỡ chữ 13–14 px, tương phản AA):
    `Your details are shared with {tradie.businessName} to respond to your request. See our Privacy Policy and Terms & Conditions.`
  - Hai liên kết `/legal/privacy` và `/legal/terms` dùng `target="_blank" rel="noreferrer"` kèm `<span className="sr-only"> (opens in a new tab)</span>`, vùng chạm tối thiểu `min-h-11` khi hiển thị tách dòng/inline-flex để bảo toàn toàn bộ dữ liệu khách đang nhập.
- **`app/legal/[doc]/page.tsx`:**
  - Đặt `<header>` + `<nav aria-label="Legal navigation">` gọn ở phía trên `<LegalArticle doc={doc} />` (bên trong `<main>` hoặc ngay trên `<main>` sao cho `main article h1` vẫn đúng 1 thẻ và độ tương phản của mọi liên kết đạt ≥ 4,5:1 ở cả sáng và tối):
    - Link `← Back to TradieKite` (`/`)
    - 3 link chuyển đổi `Terms & Conditions`, `Privacy Policy`, `Community Standards` với `aria-current="page"` cho tài liệu đang mở.
  - Không nhúng `StitchFooter` nặng vào `/legal/[doc]` để giữ trang pháp lý nhẹ, chạy tốt cả khi tắt JavaScript và giữ sạch kết quả kiểm thử `check-join-legal.mjs`.

- **Advantages:**
  - Người dùng ở mọi trang công khai đều mở được cả 3 văn bản pháp lý trong 1 chạm.
  - Đáp ứng yêu cầu công khai Privacy Policy URL cho Apple App Store, Google Play và APP 5 ở `/book`.
  - Không cần hộp thoại JS mới trên `/book`, hoạt động kể cả khi trình duyệt không dùng JS và không làm mất dữ liệu đang nhập.
  - Sửa luôn rủi ro pháp lý về chữ `Pty Ltd` ở Footer.
- **Disadvantages / Trade-offs:**
  - Mở tab mới ở `/book` chuyển người dùng sang tab thứ hai thay vì xem ngay trong hộp thoại; đổi lại đơn giản, ổn định và nhất quán với liên kết ngoài của web.

### Option B (Alternative considered) · Tái sử dụng hộp thoại `LegalLinks` (modal dialog) ngay trên `/book`

- **Reason for not choosing it:** Cần thêm state dialog và xử lý focus trap / Escape / History trên `BookScreen.tsx` vốn đã có nhiều bước form, tăng độ phức tạp và rủi ro lỗi bàn phím mà lợi ích không đáng kể so với mở trang tĩnh `/legal/*` ở tab mới.

### Option C (Alternative considered) · Chỉ gắn link ở Footer, bỏ qua `/book` và thanh điều hướng `/legal/[doc]`

- **Reason for not choosing it:** Không giải quyết được thông báo APP 5 ngay tại điểm thu thập thông tin khách hàng trên `/book`, và người dùng mở trực tiếp `/legal/privacy` từ App Store/Google Play vẫn gặp trang cụt không có lối quay lại trang chủ hay chuyển sang Terms.

---

## 3. Pre-Decision Human Accessibility & UX Audit

Thay đổi trực tiếp giao diện web trên `tradie-kite-web`.

### 3.1. Semantics & Screen Reader

- **`StitchFooter.tsx`:** Dùng thẻ `<Link>` (`<a>`) thật trong danh sách `<ul><li>` dưới tiêu đề cột `Resources`, nhãn mô tả rõ ràng (`Terms & Conditions`, `Privacy Policy`, `Community Standards`) — không dùng nhãn chung chung như `"Click here"`.
- **`BookScreen.tsx`:** Giữ nguyên thứ tự heading hiện có; 2 liên kết mở tab mới có nhãn rõ và `<span className="sr-only"> (opens in a new tab)</span>` để VoiceOver/NVDA báo trước khi mở tab mới. Không thêm vùng `aria-live` thừa.
- **`app/legal/[doc]/page.tsx`:** Giữ duy nhất 1 thẻ `<h1>` trong `<main><article>` (tên tài liệu pháp lý), thanh điều hướng dùng `<nav aria-label="Legal navigation">` và gắn `aria-current="page"` cho mục đang xem.

### 3.2. Keyboard & Navigation

- Thứ tự `Tab` / `Shift+Tab` tự nhiên: trên Footer đi tuần tự qua các cột liên kết; trên `/book` đi qua checkbox đồng ý → liên kết `Privacy Policy` → `Terms & Conditions` → nút `Edit details` → nút gửi yêu cầu; trên `/legal/[doc]` đi qua `Back to TradieKite` → 3 liên kết tài liệu → nội dung bài viết.
- Mọi liên kết giữ viền tiêu điểm `:focus-visible` rõ nét (`outline-2` / `outline-kite-gold` trên nền tối, `outline-forest-green` trên nền sáng). Không thêm phím tắt mới, không tạo bẫy focus.

### 3.3. Visual, Cognitive & Motor

- **Độ tương phản (WCAG AA):** Đạt ≥ 4,5:1 cho chữ thường ở cả light mode và dark mode (`text-warm-ivory/80` trên `bg-deep-forest`, `text-forest-green` trên `bg-warm-ivory`, `text-warm-ivory` trên `bg-deep-forest` ở dark mode — sẽ xác minh bằng tính luminance trong `check-join-legal.mjs`).
- **Vùng chạm:** Mọi liên kết trên Footer, `/book` và thanh điều hướng `/legal/[doc]` đạt tối thiểu `44×44 px` (`min-h-11`).
- **Phóng chữ & Không tràn ngang:** Toàn bộ liên kết cho phép xuống dòng (`flex-wrap`), không tràn ngang ở viewport 320 px và cỡ chữ 200%.
- **Giảm chuyển động:** Không thêm hiệu ứng chuyển động; giữ tôn trọng `prefers-reduced-motion`.

---

## 4. Verification Plan

- [x] `tradie-kite-web`: `npm run type-check`, `npm run lint`, `npm run build` đều đạt 0 lỗi (30/30 trang tĩnh kết xuất thành công).
- [x] Chạy `scripts/check-join-legal.mjs` (4/4 đạt) và ca footer của `scripts/check-web-ux.mjs` (đạt) trên bản production local (light & dark mode, 320 px ở cỡ chữ 200%, tắt JS cho `/legal/*`), xác nhận 3 link `/legal/*` trong `footer`, chiều cao ≥ 44 px, không còn `Pty Ltd`, và link ở `/book` mở tab mới giữ nguyên dữ liệu form (`Sam Example`).
- [x] Kiểm tra điều hướng bàn phím (`Tab` qua `#main` → `/` → `/legal/terms` → `/legal/privacy` → `/legal/community`) trên `/legal/privacy` và kích thước vùng chạm ≥ 44 px trên `/`, `/book`, `/legal/*`.
- [x] Chụp cây trợ năng Playwright (`ariaSnapshot`) cho Footer, thanh `Legal navigation` và form xác nhận `/book`, lưu ảnh kiểm chứng trong [báo cáo QA](../qa/2027-01-01-adr-0172-web-legal-links/index.html).

---

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ dự án (xác nhận trong cuộc trò chuyện: "approved")
- **Date approved:** `2027-01-01`
- **Notes / Attached conditions:** Duyệt Option A — gắn 3 link pháp lý vào `StitchFooter`, bỏ chữ `Pty Ltd`, thêm thông báo APP 5 mở tab mới ở `/book`, và bổ sung thanh điều hướng gọn cho `/legal/[doc]`.
