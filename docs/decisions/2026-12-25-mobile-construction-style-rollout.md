# ADR-0085 — Áp dụng thiết kế Invoice theo tác vụ trên mobile

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Áp dụng [spec 45 màn](../specs/2026-12-25-mobile-construction-style.md) theo sáu đợt. Bắt đầu với Today, Jobs, Job Detail, New Job, Quick Job và Calendar.
- [x] Thống nhất khoảng cách, chữ, màu, trạng thái và cách đặt thao tác. Chọn điểm nhấn theo nội dung. Dùng nét bản vẽ có chọn lọc và tối đa một hành động chính ghim ở đáy.
- [x] Giữ điều hướng, quyền, xác nhận, chức năng ngoại tuyến và phạm vi từng tính năng. Chỉ chỉnh giao diện trong app. Không thay mặc định của bộ UI chung hoặc mở tính năng mới.

## Serious impacts

- [x] Thợ có thể bỏ lỡ yêu cầu khách hoặc bấm nhầm bước của công việc. Giữ Accept và Decline cạnh yêu cầu, giữ thao tác trượt theo trạng thái và đường kích hoạt bằng trợ năng.
- [x] Thợ có thể ghi tiền hai lần nếu hiểu nhầm một giao dịch đang chờ. Phân biệt chờ xác nhận, tiền mặt chờ đồng bộ và đã trả. Ẩn ghi tiền mặt khi đang chờ xác nhận thẻ, chặn nhấn lặp và giữ nguyên điều kiện hiện có.
- [x] Khách hoặc thợ có thể bị lộ thông tin khi đổi hồ sơ hoặc chỉnh hiển thị công khai. Giữ ngữ cảnh tổ chức, quyền, lựa chọn chia sẻ giá và lịch riêng biệt. Không bật sẵn hoặc tự công khai khi lưu nháp.

## Metadata

- **Date created:** 2026-12-25
- **Scope of impact:** `tradie-mate-app`, các màn trong ma trận và kiểm thử tương ứng. Phiên soạn thảo này chỉ thay tài liệu.
- **Related spec:** [Mobile construction style](../specs/2026-12-25-mobile-construction-style.md) · [Native UI](../specs/2026-12-02-ui-native-package.md)
- **Prior decisions:** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0058](2026-12-19-mobile-data-states-and-sign-in-accessibility.md), [ADR-0075](2026-12-21-tradiekite-brand-pack-01a.md), [ADR-0083](2026-12-25-invoice-detail-construction-style.md), [ADR-0084](2026-12-25-invoice-list-and-create-construction-style.md) và các ADR theo màn tại mục 6 của spec.

## 1. Context & Problem to Solve

Khu vực thao tác lớn dễ che nội dung trên điện thoại nhỏ. Ba màn Invoice đã được duyệt riêng và có ảnh chạy thực tế trong spec. Trên Today, thứ cần thấy đầu tiên là công việc hiện tại. Trên Signature, người dùng cần diện tích để ký. Trên Settings, người dùng cần tìm và đọc giá trị hiện tại. Các màn này cần chung cách trình bày nhưng khác bố cục.

## 2. Proposed Options & Trade-offs

### Option A (Proposed) — Dùng thành phần hiện có và chỉnh theo nhóm tác vụ

Áp dụng các quy tắc trong spec cho từng màn. Dùng lại `Screen`, `LargeTitle`, `NavHeader`, `ScreenFooter`, `AppText`, `StatusText`, các điều khiển chuyên biệt và theme của `@tradiemate/ui-native`. Nếu nhiều màn cần cùng một hình tĩnh, dùng thành phần trình bày chung trong app, giữ nguyên hành vi ba màn Invoice. Không đưa logic nghiệp vụ vào thành phần trang trí.

Theo thứ tự đề xuất, làm lịch và công việc trước, sau đó ký và sổ sách, khách hàng, hồ sơ, công cụ chuyên biệt, cuối cùng là xác thực. Nghiệm thu theo từng đợt với ma trận ở mục 3. Các quyết định bố cục cũ chỉ được thay thế tại các vị trí nêu trong spec sau khi duyệt. Giữ ngoại lệ như Tax Report dạng danh sách phẳng, vùng ký và phần nhúng Stripe.

Mỗi đợt có thể đối chiếu và hoàn tác riêng. Trong thời gian chuyển tiếp, hai phong cách có thể cùng xuất hiện. Thao tác phụ có thể phải cuộn thêm. Đặt hành động quan trọng cạnh đối tượng liên quan, kiểm tra cả đường vào từ nhiều tab và giữ số bước của tác vụ chính.

### Option B — Đổi mặc định của toàn bộ thành phần dùng chung

Giảm số vị trí phải sửa nhưng ảnh hưởng cả ba màn đã duyệt và các bề mặt chưa kiểm tra. Một mẫu thẻ và footer cố định có thể che nội dung của lịch, bàn phím hoặc vùng ký. Khó xác định phạm vi khi cần hoàn tác một nhóm màn.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Đọc tiêu đề, ngữ cảnh, trạng thái, dữ liệu và hành động theo thứ tự hiển thị. Dùng `accessibilityRole`, `accessibilityLabel`, `accessibilityState` và gợi ý khi cần. Nhãn nút lặp lại phải có đối tượng, biểu đồ có giá trị đọc được, lỗi và kết quả được thông báo một lần. Không gộp nút phụ vào vùng mở bản ghi. Loại hình trang trí và khung chờ dư thừa khỏi cây trợ năng.

### 3.2. Keyboard & Navigation

Kiểm tra thứ tự tiêu điểm trên bàn phím ngoài, Switch Control, VoiceOver và TalkBack. Mục được chọn luôn thấy được khi bàn phím mở. Hộp thoại giới hạn tiêu điểm, hỗ trợ Back hoặc Escape khi có thể hủy và trả về nút mở. Giữ thao tác xác nhận tương đương khi không thể trượt. Không thêm phím tắt.

### 3.3. Visual, Cognitive & Motor

WCAG AA từ 4,5:1 cho chữ thường và 3:1 cho chữ lớn, biểu tượng chức năng và viền tiêu điểm. Vùng chạm mới hoặc bố trí lại đạt ít nhất 48 × 48 pt/dp, giữ tối thiểu 44 × 44 cho điều khiển chung hiện có. Dùng chữ cho cảnh báo, lỗi và cách khắc phục. Tôn trọng cỡ chữ hệ thống và Reduce Motion, ẩn họa tiết trước khi giảm diện tích nội dung. Kiểm tra sáu theme sáng và tối.

## 4. Verification Plan

- [ ] Đối chiếu từng màn và đường vào với ma trận, bao gồm lỗi, dữ liệu cũ, quyền, ngoại tuyến và chế độ xem thử. Không thay hợp đồng API hoặc cơ sở dữ liệu.
- [ ] Chạy `npm run type-check`, `npm run lint`, `npm test -- --runInBand` trong app và `npm run check:contrast` trong `packages/ui-native` cho từng đợt.
- [ ] Nghiệm thu theo mục 5 của spec, gồm ảnh trước và sau, 320 dp và 390 pt, chữ lớn, hai nền tảng, điều hướng trợ năng, bàn phím, vùng chạm và giảm chuyển động.
- [ ] Kiểm tra hồi quy ba màn Invoice và các bước giao nhau giữa các tab, đặc biệt khi thanh toán đang chờ hoặc hồ sơ vừa thay đổi.

### Đợt 1 · Kết quả ngày 25/12/2026

| Today | Jobs | Job Detail |
| --- | --- | --- |
| ![Việc đang làm đứng trước thống kê](../design/assets/adr-0085/today.png) | ![Danh sách việc theo ngày](../design/assets/adr-0085/list.png) | ![Chi tiết việc khi chưa có tọa độ](../design/assets/adr-0085/detail.png) |

| New Job | Quick Job | Calendar |
| --- | --- | --- |
| ![Biểu mẫu và một nút lưu](../design/assets/adr-0085/new.png) | ![Nhập nhanh và chọn mốc giờ](../design/assets/adr-0085/quick.png) | ![Lịch tháng và công việc theo giờ](../design/assets/adr-0085/calendar.png) |

- Ảnh dùng dữ liệu mẫu trên iOS giả lập 390 pt. TRAD-36 có ảnh trước và sau, bản tối Android 320 dp, chữ lớn, bàn phím và TalkBack. Ảnh trước của Job Detail dùng vùng giữ chỗ cho bản đồ. Ảnh sau dùng thành phần thật khi thiếu tọa độ.
- Nút tạo việc chuyển lên cạnh tiêu đề Today và Jobs để tránh che lịch. Job Detail hiển thị trạng thái thiếu vị trí thay cho địa điểm minh họa. Dùng chung hình mái đã duyệt với Invoice. Không đổi API, cơ sở dữ liệu hoặc mặc định của bộ UI.
- Đã thử tìm khách trong Jobs, [đặt giờ ngày mai từ 9 đến 11 giờ](../design/assets/adr-0085/duration.png), phóng chữ 155%, nhập sai và chuyển trường. TalkBack trả tiêu điểm về nút mở sau khi đóng bảng tạo việc bằng Back và bảng chọn giờ bằng Escape khi tắt hoạt ảnh.
- Đạt type-check, lint 0 lỗi và 18 cảnh báo, 430 kiểm thử thuộc 51 bộ và kiểm tra tương phản 12 bảng màu. Dùng kiểm thử tự động cho luồng tạo Invoice, ký và thu tiền. Chưa thử VoiceOver trên iPhone thật hoặc định tuyến Mapbox ngoài thực địa. Trên màn 320 dp, mỗi ô trong bảy cột lịch rộng khoảng 44 dp và cao 48 dp.

### Đợt 2 · Kết quả ngày 25/12/2026

| Signature | Payment | Earnings | Payout Setup |
| --- | --- | --- | --- |
| ![Tóm tắt cuộn riêng bên trên vùng ký](../design/assets/adr-0085/signature.png) | ![Số cần thu, lựa chọn tiền mặt và một nút đáy](../design/assets/adr-0085/payment.png) | ![Tổng theo tháng, các cột theo ngày và lối tắt](../design/assets/adr-0085/earnings.png) | ![Bước tiếp theo của tài khoản và lịch trả tiền](../design/assets/adr-0085/payout.png) |

| Expenses | Add Expense | Tax Report | Snap Docket |
| --- | --- | --- | --- |
| ![Số tiền, GST và nút xóa riêng cho từng khoản](../design/assets/adr-0085/expenses.png) | ![Số tiền và GST trước thông tin mua hàng](../design/assets/adr-0085/add.png) | ![Các dòng BAS phẳng và nút chia sẻ trên tiêu đề](../design/assets/adr-0085/tax.png) | ![Chỉ xem thử thông tin mẫu và GST](../design/assets/adr-0085/docket.png) |

- Ảnh trên dùng dữ liệu mẫu trên iOS 390 pt. TRAD-37 lưu ảnh trước và sau trên cả iOS và Android 320 dp. Với Android, đã thử ký và xóa nét, bàn phím, báo lỗi khi chữ 155% và TalkBack khi tắt hoạt ảnh. Escape đóng bảng chọn lịch và đưa tiêu điểm về Schedule.
- Payment chỉ ghim một nút. So sánh [thẻ chờ xác nhận](../design/assets/adr-0085/payment-pending.png), [thẻ đã trả](../design/assets/adr-0085/payment-paid.png) và [tiền mặt chờ đồng bộ](../design/assets/adr-0085/payment-queued.png). Khi thử lại thẻ gặp lỗi trong lúc chờ, người dùng vẫn có thể kiểm tra trạng thái, không thể ghi tiền mặt. Kiểm thử tự động bao gồm nhấn lặp và lưu chữ ký ngoại tuyến bị lỗi.
- Earnings giữ số liệu theo kỳ và có nút trước/sau 48 dp để đọc từng cột hẹp. Tax Report và Expenses dùng khoảng ngày của BAS từ API. [Core trả BAS quý hiện tại](../../tradie-mate-api/src/services/tax-report.service.ts) ngay cả khi lọc tháng hoặc năm. Màn báo cáo ghi rõ kỳ riêng khi khác kỳ lọc và Share ghi đúng kỳ của số liệu. API chi phí chưa trả danh mục nên dòng phụ dùng ngày và GST thực tế.
- Snap Docket chỉ xem thử ba loại chứng từ. Không lưu, gửi hoặc quét ảnh. Các thử nghiệm dùng phiên Stripe và API mô phỏng. Chưa kiểm tra VoiceOver trên iPhone thật, thu tiền NFC thật hoặc đồng bộ với máy chủ thật.
- Đạt type-check, lint 0 lỗi và 18 cảnh báo, 441 kiểm thử thuộc 52 bộ, kiểm tra tương phản 12 bảng màu. Không đổi API, cơ sở dữ liệu hay mặc định của bộ UI.

### Đợt 3 · Kết quả ngày 26/12/2026

| Customers | Customer Detail | Notifications |
| --- | --- | --- |
| ![Tên và số điện thoại ở cùng hàng khách](../design/assets/adr-0085/customers.png) | ![Liên hệ trước lịch sử của khách](../design/assets/adr-0085/customer.png) | ![Nhãn chưa đọc và thao tác cạnh yêu cầu](../design/assets/adr-0085/notifications.png) |

| Knock-off | Deadlines | Nearby Supplies |
| --- | --- | --- |
| ![Giờ kết thúc và các ngày được chọn](../design/assets/adr-0085/knockoff.png) | ![Ngày hạn BAS minh họa và liên kết báo cáo](../design/assets/adr-0085/deadlines.png) | ![Khoảng cách và trạng thái cửa hàng theo dữ liệu có sẵn](../design/assets/adr-0085/supplies.png) |

- Customers tách bộ nhớ đệm theo hồ sơ và dùng ID để mở đúng khách khi trùng tên. [Tìm khách](../design/assets/adr-0085/search.png) và [thêm hoặc sửa](../design/assets/adr-0085/customer-add.png) vẫn dùng API hiện có. Kiểm thử bao gồm hủy sửa, lỗi lưu, chạm lặp, mở liên hệ, việc và hóa đơn.
- Notifications tách vùng mở bản ghi khỏi các nút quyết định. Yêu cầu công khai không khớp tổ chức hiện tại sẽ ẩn nội dung riêng và các hành động. Kiểm tra TalkBack và bàn phím trên [yêu cầu việc](../design/assets/adr-0085/talkjobs.png) và [lỗi quyền vị trí](../design/assets/adr-0085/talkerror.png). Trên Android 320 dp, View details cao 48 dp, Accept và Decline cao 56 dp.
- Knock-off và [thêm hạn](../design/assets/adr-0085/deadline-next.png) chỉ cập nhật trạng thái cục bộ. Không gửi trả lời tự động, đặt lịch nhắc hoặc lưu khi rời màn. Tax report giữ điều kiện quyền của Expenses. Nearby Supplies phân biệt lỗi vị trí, kết quả trống, bộ lọc không khớp và dữ liệu mẫu. Với nguồn `mock` hoặc `fallback`, không chỉ đường tới tọa độ minh họa hay báo cửa hàng đang mở.
- Ảnh trên dùng API mô phỏng trên iOS 390 pt. TRAD-40 có ảnh trước và sau trên iOS và Android 320 dp, phông chữ 155%, tên dài, số tiền lớn và bàn phím. Đã thử điều hướng khi tắt hoạt ảnh Android. Chưa kiểm tra VoiceOver, Switch Control, định vị ngoài thực địa và máy chủ thật.
- Type-check đạt, lint 0 lỗi và 18 cảnh báo. Jest đạt 465/465 kiểm thử trong 53 bộ. Kiểm tra tương phản đạt 12 bảng màu. Không đổi API, cơ sở dữ liệu hay mặc định của bộ UI chung.
- Các ô nghiệm thu chung ở trên dành cho toàn bộ sáu đợt. Profile thuộc đợt 4 đã triển khai riêng theo [ADR-0087](2026-12-26-profile-identity-and-readiness.md).

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** Người dùng trong phiên làm việc này
- **Date approved:** 2026-12-25
- **Notes / Attached conditions:** “duyệt cả 6 đợt, triển khai đợt 1 trước giúp tôi nhé”. Duyệt toàn bộ sáu đợt, chỉ triển khai đợt 1 trong lượt này.
