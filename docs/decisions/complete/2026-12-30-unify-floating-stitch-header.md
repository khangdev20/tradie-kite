# ADR-0142 · Đồng bộ thanh điều hướng nổi (Floating Header) của trang chủ cho toàn bộ `tradie-kite-web`

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Áp dụng thống nhất kiểu thanh điều hướng nổi bo góc của trang chủ (`sticky top-2 sm:top-4 max-w-[1280px] rounded-2xl border bg-surface-elevated/95 backdrop-blur-md`, chiều cao gọn `62/70px`) cho mọi trang dùng `StitchHeader` (`/`, `/match`, `/find`, `/for-tradies`, `/book` và `PublicLayout`).
- [x] Dùng thống nhất nút `StartFreeLink` (`Start free →` nền Forest Green, mũi tên Kite Gold) ở góc phải trên toàn bộ các trang, bổ sung fallback `text-sm` và easing trong `HomeActions.tsx` để không phụ thuộc riêng `home.css`.
- [x] Đồng bộ đệm đỉnh (`pt-2 sm:pt-4`) cho các trang dùng `StitchHeader`, giữ đường dẫn bản đồ `/find` đầy khung `h-dvh`, và cho nền Forest Green phần mở đầu `/for-tradies` (cũng như nét nền `elevation.svg` ở `/match`) chạy mượt phía sau khoảng hở trên của thanh điều hướng nổi.
- [x] Giữ nguyên toàn bộ hành vi truy cập, menu Product/Industries, ngăn kéo mobile `<dialog>` và `useHomeActionFocus` của trang chủ `/`.

## Serious impacts

- [x] Trên `/find` (bố cục khóa chiều cao `h-dvh`), khoảng đệm mới của thanh điều hướng nổi có thể làm lệch tính toán chiều cao bản đồ hoặc che phần lọc đầu trang. Giữ thanh điều hướng là phần tử flex `shrink-0` với khoảng cách gọn phía trên/dưới để `<main className="flex-1 overflow-hidden">` tự co vừa khít mà không tràn khung nhìn.
- [x] Trên `/for-tradies`, thanh điều hướng nổi màu trắng đặt ngay trên nền Hero màu xanh rừng đậm (`bg-forest-green`) có thể tạo dải viền kem lỡ cỡ phía trên nếu không xử lý nền. Cho nền xanh rừng của Hero phủ lên phía sau khoảng đệm trên (đồng thời tăng `pt` nội dung Hero) để thanh điều hướng trắng nổi sạch sẽ trên nền xanh mà không che chữ hay tiêu điểm.
- [x] Liên kết neo (`#benefits`, `#pricing`, `#walkthrough`,…) trên các trang con có thể bị thanh điều hướng nổi che nhẹ khi cuộn đến. Nâng `scroll-padding-top` dùng chung ở breakpoint `sm` (`>= 40rem`) lên `6rem` để nhất quán với trang chủ.

## Metadata

- **Date created:** 2026-12-30
- **Scope of impact:** `tradie-kite-web` (`components/stitch/StitchHeader.tsx`, `components/stitch/HomeActions.tsx`, `app/match/page.tsx`, `app/match/match-intro.css`, `app/find/page.tsx`, `app/for-tradies/page.tsx`, `app/book/page.tsx`, `components/layout/PublicLayout.tsx`, `app/globals.css`). Không chạm `app/(landing)/page.tsx`, `tradie-kite-api`, `tradie-kite-app` hay `packages/*`.
- **Related decisions:** [ADR-0076 Brand Pack 01A](2026-12-21-tradiekite-web-stitch-redesign.md), [ADR-0136 Trang chủ](../2026-12-29-web-landing-page-design.md), [ADR-0139 Nền Hero trang chủ](../2026-12-29-web-hero-background.md), [ADR-0141 Thiết kế lại `/match`](2026-12-29-smart-match-editorial-redesign.md).

---

## 1. Context & Problem to Solve

Hiện tại [StitchHeader.tsx](../../../tradie-kite-web/components/stitch/StitchHeader.tsx) tách hành vi theo `pathname === "/"` nên gây ra 3 hình dạng header khác nhau trên cùng một website:
- Trang chủ `/` dùng thanh nổi bo góc nền trắng kèm nút `Start free →` (mũi tên vàng).
- Các trang chủ nhà (`/match`, `/find`, `/book`) dùng thanh tràn ngang nền kem kèm `Start free` dạng chữ không nền.
- Trang `/for-tradies` dùng thanh tràn ngang nền kem kèm nút `Start free` xanh đậm không có mũi tên.

Chủ dự án yêu cầu đồng bộ toàn bộ các trang về đúng kiểu header nổi của trang chủ để trải nghiệm điều hướng nhất quán khi chuyển giữa `/`, `/match`, `/find` và `/for-tradies`.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Dùng thống nhất Floating Header & `StartFreeLink` trên mọi trang

1. **`StitchHeader.tsx`:**
   - Bỏ rẽ nhánh giao diện `homePage ? ... : ...` cho thẻ `<header>`, chiều cao thanh (`min-h-[62px] sm:min-h-[70px]`), khoảng cách nav (`px-2 text-sm xl:px-4` giúp mọi liên kết luôn nằm 1 hàng từ `1152px`) và nút `StartFreeLink`.
   - Giữ nguyên `useHomeActionFocus(homePage)` và `data-home-action={homePage ? "sign-in" : undefined}` để bảo toàn kiểm thử Back-focus của trang chủ.
2. **`HomeActions.tsx`:**
   - Bổ sung `text-sm` trực tiếp vào nhánh `compact` của `StartFreeLink` và dùng fallback `ease-(--home-ease,cubic-bezier(0.22,1,0.36,1))` để nút hiển thị và chuyển động giống hệt trang chủ kể cả trên những trang không nạp `home.css`.
3. **Bố cục đệm đỉnh cho từng route sử dụng `StitchHeader`:**
   - `app/match/page.tsx`, `app/book/page.tsx`, `components/layout/PublicLayout.tsx`: thêm `pt-2 sm:pt-4` (giống `app/(landing)/page.tsx`). Trong `match-intro.css`, nâng offset `top: -5.5rem` cho `elevation.svg` để bản vẽ phủ mượt sau khoảng hở trên của header nổi giống trang chủ.
   - `app/find/page.tsx`: thêm `pt-2 sm:pt-3` cho vỏ `h-dvh flex-col` và `mt-2 sm:mt-3` cho `<main className="flex-1 overflow-hidden">` để bản đồ nằm gọn bên dưới header nổi.
   - `app/for-tradies/page.tsx`: giữ `pt-2 sm:pt-4` trên nền xanh rừng ở phần đầu (`bg-forest-green` hoặc kéo nền Hero lên sau header với `-mt-[78px] pt-32 sm:-mt-[86px] sm:pt-36`) để thanh điều hướng trắng nổi tự nhiên trên nền xanh đậm.
4. **`app/globals.css`:**
   - Nâng `scroll-padding-top` cho `html:has(#mobile-nav-drawer)` lên `6rem` ở `min-width: 40rem` để liên kết neo không bị header nổi che khuất trên mọi trang.

- **Advantages:** Một kiểu header nhất quán 100% trên toàn website; giảm mã rẽ nhánh thừa trong `StitchHeader.tsx`; bảo toàn toàn bộ kiểm thử trang chủ.
- **Disadvantages / Trade-offs:** Trên các trang chủ nhà (`/match`, `/find`), nút `Start free →` sẽ nổi bật hơn trước; tuy nhiên nhất quán thương hiệu và khớp đúng yêu cầu chủ dự án.
- **Risks & mitigations:** Kiểm tra trực quan cả 4 màn hình (`/`, `/match`, `/find`, `/for-tradies`) ở 320px, 390px, 1152px và 1440px để chắc chắn không lệch chiều cao bản đồ `/find` hay viền nền `/for-tradies`.

### Option B (Alternative considered): Đồng bộ thanh nổi nhưng giữ `Start free` dạng link chữ trên các trang chủ nhà
- **Reason for not choosing it:** Chủ dự án xác nhận muốn dùng chung đúng mẫu header của landing page trên các trang còn lại.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Giữ đúng `<header>`, `<nav aria-label="Primary navigation">`, nút `Open navigation menu` mở `<dialog id="mobile-nav-drawer" aria-modal="true">`, và liên kết `Start free` có tên trợ năng sạch (`Start free`, icon mũi tên mang `aria-hidden="true"`).

### 3.2. Keyboard & Navigation
- Giữ toàn bộ thứ tự Tab, `Escape` đóng dropdown/drawer trả focus về nút kích hoạt, focus ring `2px` rõ nét (`focus-visible:outline-forest-green` / `ring-forest-green`), và `scroll-padding-top: 6rem` khi nhảy neo.

### 3.3. Visual, Cognitive & Motor
- Tương phản nút `Start free →` đạt WCAG AA (`#FFFDF2` trên `#104B38` > 9:1; biểu tượng mũi tên `#FFCB4B` là trang trí đi kèm chữ rõ nét).
- Vùng chạm: nút `Start free` tối thiểu `48 px` chiều cao (`min-h-12`); các liên kết nav tối thiểu `44 px`; nút menu mobile `44 × 44 px`.
- Kiểm tra không bị gãy dòng thanh điều hướng ở `1152 px` và không tràn ngang ở `320 px`; tôn trọng `prefers-reduced-motion` và `forced-colors`.

---

## 4. Verification Plan

- [x] Chạy `npm run type-check`, `npm run lint`, `npx next build` trong `tradie-kite-web` (0 lỗi).
- [x] Kiểm tra trực quan bằng ảnh chụp trên `/`, `/match`, `/find`, `/for-tradies` ở `1440 × 900`, kiểm tra không xuống dòng nav ở `1152 × 720` và không tràn ngang ở `320 × 640` (đồng bộ `headerH: 72px`, `headerW: 1280px`, `radius: 16px`, `ctaH: 48px`, 0 lỗi console).
- [x] Kiểm tra Accessibility Tree (`orca browser snapshot --selector header`) xác nhận cấu trúc `banner` → `navigation "Primary navigation"` → `Start free`.

---

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ dự án (xác nhận `approve nhé` trong cuộc trò chuyện).
- **Date approved:** 2026-12-30
- **Notes / Attached conditions:** Đồng bộ thanh điều hướng nổi của trang chủ cho toàn bộ website theo ADR-0142.
