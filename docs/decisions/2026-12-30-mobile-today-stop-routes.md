# ADR-0146 · Nối các điểm hẹn trên bản đồ Today

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Cho phép Today vẽ đường theo lịch giữa các ca còn lại, thay riêng giới hạn về đường nối trong [ADR-0145](2026-12-30-mobile-option-b-app-wide.md).
- [x] Chọn A, dùng đường ô tô từ API hiện có cho từng chặng liên tiếp. Giữ nguyên thứ tự ca, số ghim, lịch và thao tác Navigate.
- [x] Tải đường sau khi ghim đã hiển thị. Nếu không xác định được đường cho một chặng, bỏ riêng nét đó.

## Serious impacts

- [x] Thợ có thể hiểu nhầm hướng đi nếu nối tắt qua sông, bỏ qua một ca hoặc hiển thị tuyến cũ. Chỉ dùng hình học hợp lệ của đúng cặp điểm theo chiều lịch và loại kết quả đã lỗi thời.
- [x] Tọa độ khách hàng được gửi thêm khi mở Today. Chỉ gửi hai cặp tọa độ cần thiết qua API đã xác thực, không kèm tên, số điện thoại, địa chỉ chữ hay GPS của thợ. Không ghi tọa độ hoặc hình tuyến vào log hay bộ nhớ lâu dài trên máy.
- [x] Mở Today nhiều lần có thể tăng chi phí bản đồ. Giới hạn số yêu cầu đồng thời, dùng lại kết quả theo chặng và ngừng tải khi rời màn.

## Metadata

- **Date created:** 2026-12-30
- **Scope of impact:** `tradie-kite-app` · Today trên iOS và Android · TRAD-135
- **Related spec:** [Mobile](../specs/2026-12-25-mobile-construction-style.md) · [Ứng dụng và theo dõi hành trình](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md) · [Thành phần native](../specs/2026-12-02-ui-native-package.md)
- **Related decisions:** [Phạm vi ra mắt](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) · [Theo dõi khi đến nơi](complete/2026-12-13-customer-live-tracking-completion.md) · [Bố cục Option B](2026-12-30-mobile-option-b-app-wide.md)

## 1. Context & Problem to Solve

| [Today hiện tại · iOS](../design/2026-12-30-mobile-option-b/ios-today.webp) | [Mẫu B · hướng hiển thị đề xuất](../design/2026-12-30-tradiekite-option-b/screens/today.webp) |
| --- | --- |
| <img src="../design/2026-12-30-mobile-option-b/ios-today.webp" width="250" alt="Today hiện có ba ghim riêng biệt quanh Brisbane"> | <img src="../design/2026-12-30-tradiekite-option-b/screens/today.webp" width="250" alt="Mẫu B minh họa nét xanh nối ba điểm hẹn theo thứ tự"> |

[DayMap](../../tradie-kite-app/src/components/maps/DayMap.tsx) hiện hiển thị số ca trên từng địa điểm theo phạm vi ADR-0145. Người thợ muốn nhìn được cả hai chặng Paddington → New Farm → Windsor. Mẫu B minh họa đường nối. Hình dạng đường thực tế sẽ phụ thuộc vào đường ô tô mà dịch vụ trả về. Phần còn lại của giao diện, gồm dock, giữ nguyên.

## 2. Proposed Options & Trade-offs

### A · Đường ô tô theo lịch (đề xuất)

- Lấy các ca chưa hoàn thành trong ngày từ [Today](../../tradie-kite-app/src/screens/dashboard/DashboardScreen.tsx). Giữ thứ tự theo [số ca](../../tradie-kite-app/src/components/jobs/dayStops.ts), kể cả khi ca chính được đưa lên đầu danh sách hoặc chỉ hai hàng kế tiếp đang hiển thị. Tách thứ tự ghé khỏi việc gom ghim cùng địa chỉ. Với ba ca ở X → Y → X, cần cả hai chiều. Với X → X → Y, chỉ yêu cầu X → Y.
- Ghép các ca kế tiếp trong lịch còn lại trước khi loại các tọa độ thiếu, ngoài phạm vi API hoặc đang sửa. Nếu ca 2 thiếu tọa độ, giữ các ghim tin cậy và không tự nối 1 → 3. Khi ca đã hoàn thành, tính lại theo lịch còn lại, giữ số gốc. Không tự sắp lại theo khoảng cách.
- Dùng [POST /maps/route](../../tradie-kite-api/src/routes/maps/index.ts) như [Job Detail](../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx) với `origin`, `destination` và `profile: 'driving'`. Ba điểm hợp lệ khác nhau cần hai yêu cầu lần đầu. Mỗi cặp có hướng chỉ tải một lần trong cùng lượt xem. Tối đa hai yêu cầu đồng thời. Dùng lại kết quả trong bộ nhớ tối đa 5 phút theo hồ sơ, ngày và cặp tọa độ có hướng, tận dụng [cache máy chủ](../../tradie-kite-api/src/services/mapbox.service.ts). Không tải theo từng hàng, lần render hay đổi theme. Không thăm dò định kỳ.
- Chỉ tải khi Today đang mở, có mạng, đúng phiên và bản đồ đã sẵn sàng. Hiện ngay ghim, lịch và các nút. Khi lịch, địa chỉ, ngày hay hồ sơ thay đổi, gỡ các chặng không còn khớp, hủy yêu cầu thừa hoặc bỏ qua phản hồi cũ. Ngừng hàng đợi khi rời màn. Không lưu chặng qua đăng xuất.
- [Giải mã polyline](../../tradie-kite-app/src/utils/polyline.ts), kiểm tra điểm đầu, điểm cuối, tọa độ và chiều đi. Vẽ các chặng hợp lệ độc lập bằng lớp đường Mapbox dưới ghim. Dùng nét liền theo màu nhấn của Appearance, viền tương phản mảnh và đầu tròn. Giữ số ghim, nhãn bản quyền và vùng cuộn. Chừa khoảng đệm cho khúc cua, tránh nhảy khung hình theo từng phản hồi.
- Chặng lỗi, hết thời gian chờ hoặc hình tuyến sai thì để trống chặng đó, giữ đường tốt. Giữ cách ẩn bản đồ của ADR-0145 khi bản đồ nền không dùng được hoặc còn dưới hai điểm tin cậy. Không tạo đường thẳng thay thế, ETA, theo dõi trực tiếp, quyền GPS hay tính năng tối ưu tuyến. Giữ Navigate để mở ứng dụng chỉ đường.

Lợi ích chính là thấy được đường qua cầu và các khúc rẽ giống ý tưởng mẫu B. Đổi lại, khi chưa có cache, lịch có nhiều ca cần thêm yêu cầu mạng và có thể phát sinh lượt tính phí Mapbox. Dùng lại nhà cung cấp, API và thư viện hiện tại trong phạm vi ADR-0015.

### B · Nét đứt nối thẳng theo thứ tự

Vẽ cục bộ giữa các cặp hợp lệ, không cần gọi dịch vụ tuyến. Nét đứt chỉ diễn tả thứ tự ghé. Với địa hình Brisbane, đoạn thẳng có thể băng qua sông ở nơi không có cầu. A phù hợp hơn với nhu cầu xem trước quãng đường.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ lớp bản đồ ngoài thứ tự đọc. Mỗi ca vẫn có số, tên việc, giờ và khu vực trong lịch, có thể xem đủ qua See all. Không tạo điểm dừng VoiceOver hoặc TalkBack cho đường, không đọc lại lịch khi tải xong.

### 3.2. Keyboard & Navigation

Lớp đường không nhận chạm, không chiếm cuộn và không thêm thao tác bắt buộc. Giữ thứ tự tiêu điểm, bàn phím ngoài, điều khiển công tắc, Open job, Navigate và Back. Không có hộp thoại hay phím tắt mới.

### 3.3. Visual, Cognitive & Motor

Kiểm tra nét với viền tương phản ít nhất 3:1 trên nền sáng và tối, chữ thường 4.5:1 theo [hệ thiết kế](../web_design_system_v2_spec.md). Giữ số thứ tự và lịch làm tín hiệu độc lập với màu. Giữ vùng nhấn tối thiểu 44 × 44 pt trên iOS và 48 × 48 dp trên Android. Không chạy hiệu ứng vẽ đường, bay camera hay thay đổi chiều cao khi dữ liệu tuyến về. Giữ khả năng phóng chữ 200% và Reduce Motion.

## 4. Verification Plan

- [x] Kiểm thử 0, 1, 2, 3 và nhiều ca, ca chính số 2, trùng địa chỉ, quay lại địa chỉ cũ, điểm giữa thiếu tọa độ, đổi giờ, hoàn thành ca và sửa địa chỉ chưa đồng bộ.
- [x] Với 1 → 2 → 3, xác nhận đúng hai chặng có hướng, không truy vấn 1 → 3. Kiểm tra cache, số yêu cầu, thời gian chờ, mất mạng, dữ liệu sai, đổi hồ sơ, rời màn và phản hồi tới muộn. Lỗi 1 → 2 vẫn hiện 2 → 3 nếu hợp lệ.
- [ ] Đối chiếu iOS và Android bằng địa điểm thử có sông và cầu. Kiểm tra số ghim, đường nằm dưới ghim, bản quyền, cuộn, sáng/tối, chữ lớn, bàn phím, VoiceOver, TalkBack và Reduce Motion.
- [x] Chạy `npm run type-check`, `npm run lint` và `npm test -- --runInBand` trong `tradie-kite-app`. Ghi riêng phần kiểm tra bằng dữ liệu mô phỏng và phần dùng API thật.

**Kết quả 30/12/2026.** [Ảnh iOS, Android và phạm vi kiểm thử](../design/2026-12-30-mobile-today-stop-routes/README.md). Đã thử lịch ba điểm, qua sông, lỗi một chặng và thiếu điểm giữa. Đã kiểm tra 707 ca tự động của app và 13 ca API. Kiểm tra công nghệ hỗ trợ trên máy thật còn mở.

**Quay lui.** Gỡ tải tuyến và lớp vẽ mới để trở về bản đồ chỉ có ghim theo ADR-0145. Lịch và dữ liệu ca giữ nguyên.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Chủ sản phẩm, xác nhận trực tiếp trong cuộc trò chuyện
- **Date approved:** 2026-12-30
- **Notes / Attached conditions:** “duyệt A nhé”. Áp dụng đường lái xe theo lịch trên Today. Theo dõi triển khai tại TRAD-136.
