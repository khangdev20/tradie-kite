# ADR-0143 · Hạ nền web từ kem vàng (`#FFFDF2`) sang trắng ngà dịu (`#FAFAF7`) trên `tradie-kite-web`

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Điều chỉnh token nền chính của `tradie-kite-web` từ Warm Ivory `#FFFDF2` sang Warm Off-White `#FAFAF7` (`--tk-warm-ivory`, `--tm-canvas`, `--bg-base`, `--tk-on-forest-green`, `--tk-on-deep-forest`, và `background_color` trong `site.webmanifest`).
- [x] Cân lại token bề mặt phụ `--tk-warm-sand` / `--tm-fill` / `--bg-surface` / `--stone-pale` từ `#F5F1E6` sang `#F3F2ED` để hài hòa với nền `#FAFAF7` mà không bị ngả vàng.
- [x] Giữ nguyên toàn bộ hệ màu thương hiệu còn lại: Forest Green (`#104B38`), Deep Forest (`#082E23`), Soft Sage (`#E8F1E9`), Kite Gold (`#FFCB4B`), Amber (`#EFAE22`), Ink (`#142D24`), Muted Green (`#52675E`), Border (`#DCE5DE`) và lớp nổi trắng tinh (`#FFFFFF`).
- [x] Giới hạn phạm vi trong `tradie-kite-web/app/globals.css` và `tradie-kite-web/public/site.webmanifest`; không sửa `packages/ui`, Business Panel hay ứng dụng di động.

## Serious impacts

- [x] Độ chênh lệch giữa nền trang `#FAFAF7` và các thẻ nổi/header trắng `#FFFFFF` sẽ nhẹ hơn so với `#FFFDF2`. Giữ nguyên viền `#DCE5DE` (`--tk-border`) và bóng đổ vi mô `--shadow-card` / `--shadow-elevated` để phân tầng bề mặt vẫn rõ ràng dưới ánh nắng ngoài trời và trên màn hình tương phản thấp.

## Metadata

- **Date created:** 2026-12-30
- **Scope of impact:** `tradie-kite-web/app/globals.css`, `tradie-kite-web/public/site.webmanifest`.
- **Related spec:** [Web Design System v2](../../web_design_system_v2_spec.md) (`--bg-base: #FAFAF8`).
- **Related decisions:** [ADR-0076 Brand Pack 01A](2026-12-21-tradiekite-web-stitch-redesign.md), [ADR-0141 `/match`](2026-12-29-smart-match-editorial-redesign.md), [ADR-0142 Floating Header](2026-12-30-unify-floating-stitch-header.md).

---

## 1. Context & Problem to Solve

Nền `#FFFDF2` hiện tại có sắc vàng khá rõ (`RGB 255, 253, 242`), đặc biệt dễ thấy khi thanh điều hướng nổi màu trắng tinh `#FFFFFF` đã được áp dụng đồng bộ trên toàn trang theo ADR-0142. Chủ dự án muốn hạ tông nền sang **off-white** để trang trông sáng, sạch và hiện đại hơn nhưng vẫn giữ sự ấm áp phù hợp với ảnh chụp thợ Úc và không bị lạnh như trắng tuyệt đối `#FFFFFF`.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Warm Off-White `#FAFAF7` + Neutral Sand `#F3F2ED`
- Cập nhật trong [globals.css](../../../tradie-kite-web/app/globals.css):
  - `--tk-warm-ivory`, `--tm-canvas`, `--bg-base`, `--tk-on-forest-green`, `--tk-on-deep-forest`: `#FFFDF2` → `#FAFAF7`
  - `--tk-warm-sand`, `--tm-fill`, `--bg-surface`, `--stone-pale`: `#F5F1E6` → `#F3F2ED`
- Cập nhật `"background_color": "#FAFAF7"` trong [site.webmanifest](../../../tradie-kite-web/public/site.webmanifest).
- **Advantages:** Gần với `#FAFAF8` trong Design System v2 gốc; giao diện sáng sạch, hiện đại hơn hẳn; giữ nguyên toàn bộ tên biến CSS và utility Tailwind (`bg-warm-ivory`, `bg-warm-sand`) nên không phải sửa bất kỳ component nào.
- **Disadvantages / Trade-offs:** Sự tách lớp bằng riêng màu nền giữa `#FAFAF7` và `#FFFFFF` nhẹ hơn một chút (nhưng viền `#DCE5DE` và shadow hiện có vẫn đảm bảo tách lớp rõ).

### Option B (Alternative considered): Chuyển sang trắng tinh `#FFFFFF`
- **Reason for not choosing it:** Làm mất phân tầng giữa nền trang với header nổi và các thẻ `#FFFFFF`, đồng thời kém dịu mắt hơn ngoài nắng.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Không thay đổi cấu trúc DOM, vai trò ARIA hay thứ tự tiêu đề.

### 3.2. Keyboard & Navigation
- Không thay đổi điều hướng bàn phím; vòng tiêu điểm `:focus-visible` (`#104B38` trên nền sáng, `#FFCB4B` trên nền xanh rừng) giữ nguyên độ tương phản cao.

### 3.3. Visual, Cognitive & Motor
- **Tương phản WCAG AA/AAA kiểm chứng trên `#FAFAF7`:**
  - Ink (`#142D24`) trên `#FAFAF7`: **~14,0:1** (AAA).
  - Forest Green (`#104B38`) trên `#FAFAF7`: **~9,7:1** (AAA).
  - Muted Green (`#52675E`) trên `#FAFAF7`: **~5,8:1** (vượt AA 4,5:1).
  - Muted Green (`#52675E`) trên `#F3F2ED`: **~5,4:1** (vượt AA 4,5:1).
  - `#FAFAF7` trên Forest Green (`#104B38`): **~9,7:1** (AAA); trên Deep Forest (`#082E23`): **~14,1:1** (AAA).
- Không ảnh hưởng vùng chạm hay chuyển động.

---

## 4. Verification Plan

- [x] Chạy `npm run type-check`, `npm run lint` trong `tradie-kite-web` (0 lỗi).
- [x] Kiểm tra trực quan qua hot reload trên `http://127.0.0.1:4319` tại `/` và `/match` (xác nhận `bodyBg: rgb(250, 250, 247)`, `--tk-warm-ivory: #fafaf7`, `--tk-warm-sand: #f3f2ed`, header nổi và thẻ trắng vẫn tách lớp rõ).

---

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ dự án (xác nhận `approve` trong cuộc trò chuyện).
- **Date approved:** 2026-12-30
- **Notes / Attached conditions:** Duyệt phương án A theo ADR-0143 (`#FAFAF7` + `#F3F2ED`).
