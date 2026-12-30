# ADR-0083 — Làm gọn chi tiết hóa đơn với nét bản vẽ công trình

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Thử trên màn **Invoice Detail** của app. Dùng thẻ tổng tiền xanh đậm, nét khung mái và vạch đo vàng. Gom các dòng tiền, thuế và ngày vào một khối dễ đối chiếu.
- [x] Chỉ ghim một nút chính ở đáy. Đặt các thao tác phụ có biểu tượng và nhãn ở cuối nội dung cuộn. Giữ các điều kiện, xác nhận và quyền truy cập hiện có.
- [x] Giữ thay đổi trong phạm vi màn chi tiết. Chưa áp dụng cho danh sách, tạo hóa đơn, các màn khác, PDF, web hay bộ giao diện dùng chung.

## Serious impacts

- [x] Thợ có thể nhầm thu tiền với ghi nhận khoản đã nhận. Tách rõ **Collect payment** khỏi **Mark as paid**, giữ bước chọn phương thức và xác nhận số tiền trước khi ghi sổ. Giữ thao tác hủy trong menu có xác nhận.
- [x] Trên hóa đơn dài, người dùng có thể bỏ sót lấy chữ ký hoặc ghi nhận tiền mặt. Để hàng này trong luồng cuộn bình thường, không giấu sau menu hoặc cử chỉ. Kiểm tra với hóa đơn nhiều dòng trước khi triển khai rộng.

## Metadata

- **Date created:** 2026-12-25
- **Scope of impact:** `tradie-mate-app/src/screens/invoices/InvoiceDetailScreen.tsx` và kiểm thử liên quan
- **Related spec:** [Native UI](../specs/2026-12-02-ui-native-package.md), [Product guide, Group C](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [Design rules](../design/design-rules.json)
- **Prior decisions:** [ADR-0015](./2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0059](./2026-12-21-mobile-header-and-ux-optimization.md), [ADR-0063](./2026-12-21-invoice-and-customer-management-upgrade.md), [ADR-0071](./complete/2026-12-21-invoice-screens-v2-card-redesign.md), [Appearance](./complete/2026-12-21-vscode-style-theme-presets-and-appearance-settings.md), [ADR-0075](./2026-12-21-tradiekite-brand-pack-01a.md)

## 1. Context & Problem to Solve

Sau lần thu gọn, hóa đơn nháp chưa ký vẫn ghim ba hàng nút, chiếm 160 pt trước phần đệm. Hóa đơn đã gửi chưa ký ghim hai hàng, chiếm 104 pt. Người dùng muốn thấy nhiều nội dung hơn và thích bố cục ít viền, mảng màu có chủ đích, biểu tượng mềm mại trong ba ảnh tham khảo.

![Phác thảo hai trạng thái của cùng một hóa đơn, bên trái là bản nháp và bên phải là chờ thanh toán](../design/assets/adr-0083/invoice-detail.png)

Ảnh minh họa dùng dữ liệu mẫu. Khi triển khai, hiển thị đầy đủ các ngày, thông tin liên hệ, liên kết công việc và trạng thái đồng bộ có thật dù hình chỉ minh họa một phần.

## 2. Proposed Options & Trade-offs

### Option A (Proposed) — Một nút chính cố định

- Dùng lại `Screen`, `NavHeader`, `ScreenFooter` và các thành phần native. Giữ tiêu đề, nút quay lại, menu và vùng an toàn. Chỉ thay bố cục cục bộ đã mô tả ở ADR-0071.
- Nền ngà, thẻ trắng bo 16 pt, khoảng cách 12–16 pt. Theo theme mặc định, dùng cặp `inverse` và `onInverse` cho thẻ tổng tiền, `accent` và `onAccent` cho nút chính. Trên nền tối dùng `surface` và `text`. Các preset giữ màu riêng. Không thêm bóng, chuyển sắc hoặc đổi token toàn app.
- Mã hóa đơn và trạng thái bằng chữ ở trên. Tổng AUD dùng chữ số có độ rộng cố định. Vẽ khung mái tĩnh bằng nét vector ở góc phải, nhấn một nét vàng từ Brand Pack 01A. Ẩn hình khi thiếu chỗ cho tiền, trạng thái hoặc chữ lớn. Đây là chi tiết nhận diện, không biểu thị loại nghề hay tiến độ.
- Thẻ khách giữ lối mở hồ sơ, gọi, nhắn tin và mở công việc riêng biệt nếu có. Nhóm hạng mục, đơn giá, thành tiền, tạm tính, GST và các ngày trong một thẻ, căn phải theo cùng một cột. Không tính lại tiền, không bỏ thông tin thanh toán.

| Trạng thái | Nút ghim | Thao tác trong nội dung cuộn |
| --- | --- | --- |
| Draft | Send invoice | Get signature, Collect payment, View PDF, Mark as paid |
| Đã gửi hoặc quá hạn, chưa thanh toán | Collect payment | Get signature, View PDF, Mark as paid |
| Đã thanh toán, đã hủy hoặc đang chờ đồng bộ tiền mặt | View PDF | Giữ thông báo tương ứng, không hiện thao tác thu tiền |

Ẩn Get signature khi đã ký. Ưu tiên trạng thái chờ đồng bộ trên trạng thái nháp. Giữ nguyên điều kiện ngoại tuyến, trạng thái đang xử lý, lỗi và hành vi thử lại. Khi chuyển từ nháp sang đã gửi, chặn nhấn lặp trong lúc xử lý để tránh kích hoạt nhầm nút mới.

Ở cỡ chữ mặc định, vùng nút cố định cao 48 pt trước phần đệm. Hàng phụ đặt ngay sau thông tin hóa đơn, hiển thị tối đa bốn mục có nhãn. Trên màn hẹp hoặc khi phóng chữ, giảm số cột và cho nhãn xuống dòng. Đổi lại, hóa đơn dài cần cuộn để tiếp cận hàng phụ.

### Option B — Giữ mọi thao tác cố định

Tiếp cận nhanh khi có nhiều hạng mục, nhưng biểu tượng kèm nhãn sẽ tăng chiều cao cố định, nhất là khi phóng chữ. Phương án này đi ngược mục tiêu ban đầu của người dùng.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ vai trò tiêu đề cho Invoice và nhóm hạng mục. Đọc mã, trạng thái, tổng tiền, khách và từng dòng tiền theo thứ tự hiển thị. Ẩn hình trang trí khỏi VoiceOver và TalkBack. Mỗi thao tác là một nút có nhãn rõ, trạng thái disabled/busy và gợi ý khi ngoại tuyến. Giữ mã hóa đơn trong nhãn ghi nhận thanh toán.

### 3.2. Keyboard & Navigation

Điều hướng bàn phím ngoài và Switch Control theo thứ tự hiển thị. Tự cuộn để mục đang chọn không bị nút ghim che. Khi mở bảng chọn, giữ tiêu điểm trong bảng, hỗ trợ Back hoặc Escape và trả tiêu điểm về nút gọi khi đóng. Tránh tự chuyển tiêu điểm sang thao tác thanh toán mới sau khi gửi.

### 3.3. Visual, Cognitive & Motor

Đảm bảo tương phản WCAG AA tối thiểu 4,5:1 cho chữ thường, 3:1 cho chữ lớn và biểu tượng chức năng. Kiểm tra từng theme sáng và tối. Dùng chữ kèm chấm trạng thái, nêu lỗi và cách xử lý bằng lời. Vùng chạm thao tác tối thiểu 48 × 48 pt/dp kể cả khi hình tròn nhỏ hơn. Không rút gọn số tiền. Hỗ trợ Dynamic Type, giữ Reduce Motion và không thêm hiệu ứng chuyển động.

## 4. Verification Plan

- [x] Chạy `npm run type-check`, `npm run lint`, `npm test -- --runInBand` trong app. Cập nhật kiểm thử bố cục và giữ kiểm thử nghiệp vụ thu tiền, chữ ký, xác nhận, PDF và điều hướng.
- [x] So sánh với ảnh mẫu trên màn rộng 320 và 390 pt, chữ mặc định và phóng lớn, sáng và tối. Kiểm tra mã dài, số tiền lớn, nhiều hạng mục, dữ liệu khách thiếu và vùng an toàn.
- [x] Kiểm tra Draft, Sent, Overdue, Paid, Void, đã ký, ngoại tuyến, tiền mặt chờ đồng bộ, trạng thái tải và lỗi. Xác minh một nút ghim, không lặp hành động, hàng cuối cuộn được trọn vẹn.
- [ ] Thử VoiceOver, TalkBack, bàn phím ngoài, kích thước vùng chạm, tương phản và Reduce Motion. So sánh số bước ghi nhận thanh toán với bản hiện tại.

### Kết quả ngày 25/12/2026

- Type-check đạt, lint có 18 cảnh báo và 0 lỗi. Cả 418 kiểm thử trên 50 bộ đều đạt. Kiểm tra tương phản đạt trên 12 bảng màu.
- Đã dùng dữ liệu mẫu trên iPhone 14 giả lập và Android giả lập, gồm màn hẹp 320 dp, hóa đơn 10 dòng, cỡ chữ lớn và số tiền dài. Ảnh kiểm tra đính kèm TRAD-33.
- Đã kiểm tra tiêu điểm TalkBack khi đóng bảng chọn bằng Escape và Back, mở lại bảng và cuộn khi tắt hoạt ảnh Android. Ghi nhận thủ công vẫn gồm chọn thao tác, chọn phương thức và xác nhận. Chưa kiểm tra trực tiếp VoiceOver trên thiết bị iOS thật.

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Người dùng trong phiên làm việc này
- **Date approved:** 2026-12-25
- **Notes / Attached conditions:** “duyệt nhé, triển khai Invoice Detail trước giúp tôi nhé” — chỉ màn chi tiết trên mobile.
