# ADR-0143 · Xử lý 9 vấn đề UI/UX của TradieKite mobile từ TRAD-128

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] **01 · P1** Hiện đúng khách, mã hóa đơn và số tiền. Yêu cầu xác nhận trước khi ghi nhận tiền mặt hoặc đưa vào hàng đợi.
- [x] **02 · P1** Giữ nút tạo việc trên Today hoàn toàn tách khỏi thông báo mất mạng.
- [x] **03 · P1** Bảo vệ nội dung chưa lưu khi rời New job và màn lập hóa đơn.
- [x] **04 · P2** Từ Invoices chưa có hóa đơn, đưa thợ đến việc đã hoàn tất để lập hóa đơn đầu tiên.
- [x] **05 · P2** Mở đúng danh sách từ Outstanding và Jobs today, giữ lựa chọn khi chuyển tab thủ công.
- [x] **06 · P2** Đưa yêu cầu khách chờ phản hồi lên trước lịch tương lai, phân biệt với bản nháp cá nhân.
- [x] **07 · P2** Ưu tiên phương thức thu khả dụng và giữ khóa khi đang chờ kết quả thanh toán.
- [x] **08 · P2** Cho tìm lại hóa đơn đã hủy dưới dạng chỉ đọc, loại khỏi tổng tiền và thao tác thu.
- [x] **09 · P3** Dùng nhất quán tiếng Anh Úc và tiếng Trung giản thể từ Jobs đến New job.

## Serious impacts

- [x] Thợ có thể ghi nhầm hóa đơn hoặc khách bị yêu cầu trả lần nữa. Đối chiếu hồ sơ, chứng từ và trạng thái tại lúc xác nhận. Chặn nhấn lặp, giữ khóa giao dịch và phân biệt chờ đồng bộ với đã thu.
- [x] Người làm việc ngoài hiện trường có thể bấm nhầm hoặc mất dữ liệu khi mất sóng. Đo vùng chạm thật, giữ nội dung khi hủy thoát hoặc gửi lỗi và chỉ bỏ khi có lựa chọn rõ ràng.
- [x] Người dùng có thể thấy dữ liệu của doanh nghiệp trước sau khi đổi hồ sơ. Ràng buộc dữ liệu hiển thị, thao tác chờ và bộ lọc với đúng hồ sơ. Hủy ý định cũ khi đổi phiên.
- [x] Thợ có thể bỏ sót yêu cầu, hiểu nhầm hóa đơn hủy là đã trả hoặc làm theo kết quả lọc sai. Dùng nhãn trạng thái rõ ràng, giữ quyền truy cập và đối chiếu danh sách với nguồn dữ liệu.

## Metadata

- **Date created** 2026-12-30
- **Scope of impact** `tradie-kite-app` trên iOS và Android, Free và Solo. Chỉ mở rộng tùy chọn bố cục của `LargeTitle` trong `packages/ui-native` nếu cần cho mục 02.
- **Tracking** TRAD-129 · [Báo cáo TRAD-128](../design/2026-12-30-mobile-ux-audit/README.md) · [53 ảnh đối chiếu](../design/2026-12-30-mobile-ux-audit/index.html) · [Số đo và cách tái hiện](../design/2026-12-30-mobile-ux-audit/evidence.md).
- **Related spec** [Đặc tả sản phẩm](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [bố cục mobile](../specs/2026-12-25-mobile-construction-style.md), [UI Native](../specs/2026-12-02-ui-native-package.md), [phiên và hồ sơ](../specs/2026-11-30-auth-flow.md), [Design System v2](../web_design_system_v2_spec.md).
- **Related decisions** [ADR-0015 · Giới hạn phát hành](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0085 · Thiết kế mobile](2026-12-25-mobile-construction-style-rollout.md), [ADR-0117 · Trợ năng](complete/2026-12-28-mobile-accessibility-device-qa.md). Các quyết định nghiệp vụ liên quan nằm cạnh từng đề xuất.

## 1. Context & Problem to Solve

TRAD-128 ghi nhận ba vấn đề có thể dẫn đến ghi nhận sai, chặn thao tác hoặc mất phần đang nhập. Năm vấn đề khác làm người dùng khó tìm đúng việc, chứng từ và phương thức thu. Một vấn đề còn lại làm ngôn ngữ thay đổi giữa danh sách và biểu mẫu.

Bằng chứng đến từ iPhone 17 Simulator và Android Emulator API 37, dùng mã giao diện hiện tại, dữ liệu mẫu và API mô phỏng. Chưa đo tần suất ngoài thực tế hay xác nhận có giao dịch thật bị ghi sai. Kết quả triển khai sau phê duyệt nằm ở mục 4.

**Giới hạn đề xuất** — Giữ bốn tab, nhận diện Forest và Construction Yellow, phân quyền, cách tính GST, quy tắc phát hành hóa đơn, sổ thu tiền và đồng bộ theo hồ sơ. Dùng API, thư viện và thành phần hiện có. Không thêm màn hình độc lập, dịch vụ, bảng, trường dữ liệu máy chủ hay kho lưu bản nháp. Không đổi web, Business Panel, Core, giá gói hoặc phạm vi [AI Invoice trong Debug](2026-12-29-mobile-ai-invoice-entry.md).

## 2. Proposed Options & Trade-offs

### Option A · Đề xuất sửa theo hai đợt trong các màn hiện tại

Đợt 1 bảo vệ thao tác có hậu quả khó khôi phục. Đợt 2 giải quyết đường đi, cách hiển thị và ngôn ngữ. Đánh số theo TRAD-128 để kiểm tra từng mục độc lập.

#### Đợt 1 · An toàn khi thao tác

##### [01 · P1 · Xác nhận đúng khoản thu](../design/2026-12-30-mobile-ux-audit/index.html#case-1)

Hai nút Collect cho INV-0041 và INV-0042 cùng A$286 mở hai màn giống hệt nhau. [PaymentScreen](../../tradie-kite-app/src/screens/invoices/PaymentScreen.tsx#L137) ghi tiền ngay. [Mark as paid](../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx#L290) đã có xác nhận.

- Giữ tên khách, mã hóa đơn và tổng AUD cạnh nhau trên màn thu và trong hộp xác nhận. Truyền ngữ cảnh tối thiểu qua [cả hai ngăn điều hướng](../../tradie-kite-app/src/app/navigation/types.ts#L38), gồm lối vào từ danh sách, chi tiết và [sau khi ký](../../tradie-kite-app/src/screens/invoices/SignatureScreen.tsx#L74). Đối chiếu theo hồ sơ và ID hóa đơn. Bổ sung từ dữ liệu đã lưu đúng hồ sơ hoặc API chi tiết hiện có khi thiếu.
- Với hóa đơn cục bộ chưa được cấp số, ghi rõ đang chờ đồng bộ, kèm việc và khách đã biết. Không dùng số giả hay tên dòng vật tư để nhận diện khách. Nếu chưa phân biệt được chứng từ, giữ nội dung, hướng dẫn mở chi tiết hoặc thử lại và chưa cho ghi.
- Dùng chung bước xác nhận tiền mặt với lựa chọn hủy an toàn. Giữ riêng cách ghi của từng đường. Chỉ Collect mới có thể xếp hàng tiền mặt ngoại tuyến theo điều kiện hiện tại. Không thay đổi chuyển khoản. Trước khi ghi, kiểm tra lại hồ sơ, ID kể cả ánh xạ cục bộ, tổng, khả năng thu, khóa thẻ và mục tiền mặt đang chờ. Nếu dữ liệu hoặc cách ghi thay đổi, yêu cầu đối chiếu lại.
- Khóa ngay từ lần xác nhận đầu. Khi chưa rõ kết quả, cho kiểm tra lại trước khi ghi tiếp. Chỉ báo đã thu khi Core xác nhận. Giữ [ADR-0040](2026-12-04-phase-1-payment-integrity-and-tenant-isolation.md), [ADR-0124](2026-12-28-accepted-quote-to-payment.md), [ADR-0127](complete/2026-12-29-offline-subscription-and-review.md) và [ADR-0131](2026-12-29-tap-to-pay-recovery.md).

**Nghiệm thu** — Mỗi đường vào phân biệt được hai khách cùng số tiền. Hủy không gửi yêu cầu hoặc tạo mục chờ. Nhấn xác nhận liên tiếp chỉ tạo một lần ghi hoặc một mục chờ. Thử thêm mất mạng, mở lại màn, đổi hồ sơ, hóa đơn vừa thanh toán và thẻ đang chờ đối soát.

##### [02 · P1 · Today khi mất mạng](../design/2026-12-30-mobile-ux-audit/index.html#case-2)

Trên Android rộng khoảng 411 dp, chữ 100%, thông báo chiếm 105 trong 126 px chiều cao nút tạo việc. Chạm tâm nút mở Offline & sync. Ưu tiên xử lý trong [DashboardScreen](../../tradie-kite-app/src/screens/dashboard/DashboardScreen.tsx#L398). Khi có cảnh báo hoặc cụm ngày và nút không vừa, xếp thành các hàng có chiều cao tự nhiên. Đặt lời chào và nút + sau toàn bộ hàng trên. Nếu [LargeTitle](../../packages/ui-native/src/components/ds/LargeTitle.tsx#L44) cần hỗ trợ ép xuống hàng, chỉ Today bật tùy chọn này. Giữ mặc định của các màn khác.

Gộp lời nhắc mất mạng bị lặp. Giữ số mục đang chờ, lối vào đồng bộ, dữ liệu cục bộ và nút thử lại đúng phần bị lỗi. Giữ hành vi thanh tiêu đề thu gọn theo [ADR-0110](complete/2026-12-27-today-header-actions.md) và [ADR-0114](complete/2026-12-28-mobile-interaction-polish.md).

**Nghiệm thu** — Tái hiện ngày “Wednesday 30 December” với mạng tắt và cả hai yêu cầu đọc thất bại. Vùng nút + và cảnh báo không giao nhau. Chạm tâm và các cạnh bên trong nút đều mở Add a job. Chạm cảnh báo mở đồng bộ. Thử thêm tên dài, có mục chờ, lỗi một phần, cuộn về đầu và kết nối lại.

##### [03 · P1 · Giữ nội dung khi quay lại](../design/2026-12-30-mobile-ux-audit/index.html#case-3)

So sánh nội dung hiện tại với dữ liệu ban đầu của [New job](../../tradie-kite-app/src/screens/jobs/NewJobScreen.tsx#L43) và [Invoice](../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L164), kể cả đường InvoiceBuilder. Tính cả hẹn giờ, lựa chọn báo giá, dòng đang sửa, số lượng, mô tả và giá chưa thêm. Dữ liệu điền sẵn hoặc vừa tải không tự làm biểu mẫu thành đã sửa. Nhắc lại tên việc và khách khi lập hóa đơn.

Dùng cơ chế chặn rời màn của React Navigation cho mũi tên, Back Android và vuốt iOS. Đóng bảng chọn đang mở trước. Khi còn thay đổi, mặc định **Tiếp tục nhập**. Chỉ **Bỏ thay đổi** mới tiếp tục đúng thao tác rời màn ban đầu. Không hỏi khi dữ liệu chưa đổi, đã hoàn nguyên, đã lưu hoặc xếp hàng thành công. Chặn gửi lặp khi đang lưu, giữ dữ liệu nếu lỗi và không cản chuyển sang ký sau khi tạo thành công. Khi buộc đăng xuất hoặc đổi hồ sơ, ưu tiên cách ly phiên.

**Nghiệm thu** — Sau khi nhập khách và điện thoại hoặc thêm một giờ công A$95 với tổng A$104.50, hủy thoát phải giữ nguyên nội dung, tổng và tiêu điểm. Bỏ thay đổi phải rời màn đúng một lần. Thử cả dữ liệu điền trước và lỗi lưu. Không tạo việc hoặc hóa đơn khi chỉ đóng hộp thoại. Áp dụng [ADR-0113](complete/2026-12-28-mobile-form-inputs.md).

#### Đợt 2 · Tìm đúng việc, chứng từ và hành động

##### [04 · P2 · Lập hóa đơn đầu tiên](../design/2026-12-30-mobile-ux-audit/index.html#case-4)

Tại [Invoices](../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L492), tách trạng thái chưa từng lập hóa đơn, có bản nháp, không còn khoản phải thu và không khớp bộ lọc. Chỉ kết luận sau khi đọc đủ dữ liệu. Khi chưa có hóa đơn, đổi View jobs thành **View completed jobs** và mở thẳng Jobs → Done với từ khóa cũ được dọn. Nếu chưa có việc đã hoàn tất, giải thích điều kiện và cho mở Jobs hoặc tạo việc theo quyền.

Giữ [Generate invoice](../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L381) trong chi tiết việc và kiểm tra trạng thái, quyền, hóa đơn còn hiệu lực, báo giá và đồng bộ như hiện tại. Không tự lập hóa đơn cho mọi việc ở Done.

**Nghiệm thu** — Với đúng một việc hoàn tất đủ điều kiện, từ Invoices đến biểu mẫu qua ba lần chạm gồm View completed jobs → chọn việc → Generate invoice. Không qua Upcoming trống. Kiểm tra thêm chưa có việc, chỉ có bản nháp, đã thu hết, lỗi tải và tìm kiếm không khớp.

##### [05 · P2 · Lối tắt từ Today](../design/2026-12-30-mobile-ux-audit/index.html#case-5)

[Today](../../tradie-kite-app/src/screens/dashboard/DashboardScreen.tsx#L704) gửi yêu cầu lọc một lần đến danh sách đích. Xử lý được khi tab chưa mở, đã mở hoặc đang giữ vị trí cuộn. Xóa yêu cầu sau khi áp dụng, đóng ô tìm kiếm cũ và đưa danh sách về đầu. Điều hướng tab thông thường giữ trạng thái người dùng đã chọn. Dùng cùng cách mở Done cho mục 04.

- **Outstanding** mở Unpaid ở mọi ngày, chỉ gồm `SENT` và `OVERDUE` của hồ sơ hiện hành. Giữ định nghĩa của [ADR-0099](complete/2026-12-27-today-work-and-money.md).
- **Jobs today** mở Jobs → All với điều kiện Today hiển thị rõ, có thể bỏ. Gồm việc đang làm và đã xong trong ngày. Áp dụng cùng phạm vi trạng thái và ranh giới ngày của [thống kê Core](../../tradie-kite-api/src/routes/tradies/handler.ts#L17) cho dữ liệu đã đồng bộ. Đối chiếu với việc cục bộ theo ID, ghi rõ phần đang chờ. Không đổi công thức tổng, đích Collected today hoặc bộ lọc ở màn khác.

**Nghiệm thu** — Từ Paid có lọc ngày và từ Done có từ khóa, mở lại qua từng chỉ số. Với dữ liệu mẫu, Outstanding A$572 hiện đúng hai hóa đơn A$286 và Jobs today hiện ba việc hôm nay. Lặp lại sau khi thay bộ lọc, qua nửa đêm và khi múi giờ thiết bị khác Australia/Sydney. Không áp lại yêu cầu cũ khi chạm tab.

##### [06 · P2 · Yêu cầu cần phản hồi](../design/2026-12-30-mobile-ux-audit/index.html#case-6)

Trong [Jobs](../../tradie-kite-app/src/screens/jobs/JobListScreen.tsx#L149) ở Upcoming và All, tạo nhóm **Needs response** trước các ngày tương lai. Dùng cùng điều kiện với [Job detail](../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L460) cho yêu cầu `CUSTOMER_BOOKING` có `enquiryId` và trạng thái `DRAFT`. Hiện nhãn Customer request và giữ hành động Accept, Decline trong chi tiết. Mỗi việc thuộc một nhóm sau khi tìm kiếm. Giữ thứ tự lịch và ưu tiên việc đang làm theo [ADR-0100](2026-12-27-jobs-agenda.md). Phân biệt bản nháp cá nhân với yêu cầu đã nhận nhưng còn thiếu lịch theo [ADR-0123](2026-12-28-calendar-offline-xero-and-release.md).

**Nghiệm thu** — Trộn mười lịch tương lai, yêu cầu chưa hẹn, bản nháp thường và việc đã nhận chưa chốt giờ. Chỉ yêu cầu chờ quyết định vào nhóm mới. Nhận hoặc từ chối thành công phải cập nhật đúng nhóm và số lượng. Nếu lỗi, giữ yêu cầu và lối thử lại. Thử thêm Done, All, tìm kiếm và mở từ thông báo.

##### [07 · P2 · Hành động chính khi thu tiền](../design/2026-12-30-mobile-ux-audit/index.html#case-7)

[PaymentScreen](../../tradie-kite-app/src/screens/invoices/PaymentScreen.tsx#L221) chọn tối đa một hành động chính theo trạng thái thực, quyền, thiết bị và kết nối. Hiện lý do ngắn khi thẻ không khả dụng. Không tự khởi tạo phương thức, phát hành bản nháp hoặc đóng phiên thanh toán. Giữ xác nhận phát hành và chuyển phương thức theo [ADR-0122](2026-12-28-invoice-payment-links-and-receipts.md).

| Trạng thái | Hành động và giới hạn |
| --- | --- |
| Sẵn sàng, thẻ dùng được | Ghim Start Tap to Pay. Giữ link/QR và tiền mặt trong nội dung nếu được phép. |
| Sẵn sàng, thẻ không dùng được | Ưu tiên Payment link or QR nếu hợp lệ. Đặt tiền mặt cạnh số tiền. Nếu chỉ có tiền mặt, nút chính mở xác nhận ở mục 01. Không lặp nút đã ghim. |
| Chưa đủ dữ liệu hoặc chưa có phương thức hợp lệ | Nêu điều kiện cần khắc phục, cho thử lại khi có thể. Không tự chuyển sang tiền mặt. |
| Đang xử lý, đang hiển thị QR hoặc chờ kết quả | Khi đang xử lý, khóa gửi lặp. Với QR hoặc giao dịch chờ, ưu tiên kiểm tra trạng thái. Chỉ cho tiếp tục thẻ khi được xác nhận `resumable`. Không mở tiền mặt khi còn khóa. |
| Đã thu hoặc đã xếp hàng | Hiện Done kèm đúng trạng thái. Chỉ cho chia sẻ biên nhận khi đã xác nhận thu. |

**Nghiệm thu** — So sánh Free và Solo cùng hóa đơn, tắt mạng hoặc quyền thẻ, giả lập thiết bị không hỗ trợ, bản nháp, QR đang mở, thẻ bị gián đoạn và tiền mặt đang chờ. Ở 320 dp, chữ 200%, đọc và chạm được toàn bộ phương án hợp lệ khi cuộn. Không có đường thu lần hai.

##### [08 · P2 · Tra cứu hóa đơn đã hủy](../design/2026-12-30-mobile-ux-audit/index.html#case-8)

[API danh sách](../../tradie-kite-api/src/routes/invoices/index.ts#L116) và [mã đọc trên app](../../tradie-kite-app/src/services/invoiceListRead.ts#L25) đã hỗ trợ `VOID`. Thêm **Voided** vào [bộ lọc trạng thái](../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L50). Dùng ngày tạo có nhãn rõ ràng. Khi tìm mã, khách hoặc tên việc khớp hóa đơn hủy ngoài nhóm đang chọn, cho chuyển sang Voided và giữ từ khóa. Hiển thị rõ khoảng ngày còn áp dụng và cách bỏ lọc.

Giữ Unpaid mặc định. Chứng từ hủy chỉ để xem, không có Collect, ký, phát hành, đánh dấu đã trả hay hủy lại. Loại khỏi công nợ, quá hạn và tổng đã thu. Dùng thông báo trung tính khi không còn khoản phải thu. Giữ hàng phẳng của [ADR-0101](2026-12-27-invoices-ledger.md).

**Nghiệm thu** — Với chỉ INV-0042 đã hủy, tìm 0042 từ mặc định phải có đường đến đúng chứng từ và nhãn Voided. Không báo đã trả hết. Thử riêng bộ lọc Voided, danh sách nhiều trang, bộ lọc ngày, dữ liệu lưu trên máy và hồ sơ khác. Tổng tiền không thay đổi khi thêm bản ghi đã hủy.

##### [09 · P3 · Ngôn ngữ từ Jobs đến New job](../design/2026-12-30-mobile-ux-audit/index.html#case-9)

Mở rộng [ADR-0115](complete/2026-12-28-mobile-settings-localisation.md) cho [New job](../../tradie-kite-app/src/screens/jobs/NewJobScreen.tsx#L80) và các điều khiển nhập lịch tại đó. Dùng i18next hiện có cho `en-AU` và `zh-Hans`, gồm tiêu đề, ví dụ, nhãn, ngày giờ, thời lượng, lỗi, cảnh báo thoát, trạng thái đang lưu, kết quả và nhãn trợ năng. Mọi chuỗi mới của 01–08 cũng có đủ hai bản dịch. Giữ nguyên dữ liệu người dùng, AUD, giá trị thời gian, mã trạng thái và dữ liệu gửi API.

**Nghiệm thu** — Thử hai ngôn ngữ với thiết lập thủ công và theo hệ thống. Từ Jobs bấm +, nhập thiếu để hiện lỗi, chọn lịch, thử hủy thoát và lưu. Không còn nhãn tiếng Anh cố định trong luồng tiếng Trung. Đổi ngôn ngữ không làm mất nội dung đang nhập.

### Đánh đổi của phương án A

**Lợi ích của A** — Tận dụng bộ lọc, chi tiết, hàng đợi và đường ghi đã có. Giảm rủi ro thao tác nhầm mà vẫn giữ lựa chọn nhanh khi đang làm việc. Hai đợt dùng chung điều kiện an toàn tiền mặt của mục 01.

**Chi phí của A** — Thêm một bước trước khi ghi tiền mặt. Việc tách hàng tiêu đề và nhóm yêu cầu có thể đẩy lịch xuống. Chỉ hỏi bỏ nội dung khi có thay đổi, chỉ hiện nhóm khi có yêu cầu, chỉ ép tách hàng khi cần. Các lần đọc thống kê và danh sách có thể lệch thời điểm. Giữ trạng thái đang tải, lỗi, dữ liệu cũ và lối làm mới thay vì tự điều chỉnh số tiền.

### Option B · Chỉ sửa nhãn và khoảng cách

Ít thay đổi nhưng hai đường ghi tiền vẫn khác nhau về bước xác nhận. Người dùng vẫn có thể mất nội dung khi quay lại và thấy danh sách lọc sai.

### Option C · Thêm kho bản nháp tự lưu và màn thu tiền mới

Có thể khôi phục sau khi hệ điều hành đóng app nhưng cần quy tắc lưu giữ dữ liệu khách, xử lý xung đột và kiểm tra đồng bộ mới. Chưa cần mở rộng phạm vi để giải quyết chín tình huống đã quan sát. Mục 03 chỉ bảo vệ khi rời biểu mẫu trong phiên hiện tại.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Dùng `accessibilityRole="header"` cho tiêu đề màn và nhóm theo thứ tự đọc. Nút có tên mô tả đích, trạng thái lọc có `selected`, trạng thái đang ghi có `busy` và `disabled` phù hợp. Không gộp hàng mở chứng từ và nút Collect thành một vùng bấm.
- VoiceOver và TalkBack phải đọc được tên khách, mã hoặc trạng thái chờ cấp số, tổng tiền và phương thức trước khi xác nhận. Tách rõ đã thu, đang chờ, đã hủy và chưa xác định. Chỉ thông báo thay đổi một lần. Ẩn biểu tượng trang trí khỏi cây trợ năng.
- Khi lọc từ Today, thông báo bộ lọc đang áp dụng và số kết quả sau khi tải xong. Đọc được Customer request, Voided và lý do phương thức không khả dụng. Mỗi trường có nhãn thường trực, thông báo lỗi nêu cách sửa theo ngôn ngữ đã chọn.

### 3.2. Keyboard & Navigation

- Thứ tự tiêu điểm đi theo tiêu đề, thông tin cần đối chiếu rồi thao tác. Hỗ trợ bàn phím ngoài, Tab, Shift+Tab, Enter và Space theo điều khiển native, có dấu tiêu điểm rõ. Giữ lối All filters cho người không vuốt ngang. Không thêm phím tắt.
- Khi mở hộp xác nhận, giới hạn tiêu điểm trong hộp và ưu tiên lựa chọn an toàn. Back hoặc Escape khi được nền tảng hỗ trợ chỉ đóng lớp trên cùng. Không ghi tiền hay bỏ dữ liệu khi đóng. Trả tiêu điểm về nút mở hoặc trường đang sửa. Nếu hàng cũ biến mất, chuyển về tiêu đề kết quả.
- Khi rời biểu mẫu, không chặn thao tác đóng bàn phím. Kiểm tra cả cử chỉ iOS bị hủy giữa chừng. Cuộn trường lỗi đầu tiên lên trên bàn phím và giữ đường quay lại theo ngăn điều hướng gốc.

### 3.3. Visual, Cognitive & Motor

- Tương phản WCAG AA tối thiểu 4,5:1 cho chữ thường, 3:1 cho chữ lớn và thành phần giao diện cần nhận biết. Kèm nhãn chữ cho trạng thái, tiền, cảnh báo và lỗi ở cả giao diện sáng và tối.
- Vùng chạm hữu dụng tối thiểu 44 × 44 pt trên iOS và 48 × 48 dp trên Android. Đo sau khi tính lớp phủ, bàn phím, thanh tab và vùng an toàn. Khi thiếu chỗ, cho xuống dòng, chuyển một cột và cuộn tới nút cuối. Không cắt số tiền, mã hoặc nội dung xác nhận.
- Tôn trọng Reduce Motion và thiết lập giảm hoạt ảnh của hệ điều hành, tương ứng với `prefers-reduced-motion` trên web. Khi giảm chuyển động, đổi trạng thái và tiêu điểm trực tiếp. Không dựa vào hoạt ảnh hay màu để truyền đạt kết quả.

## 4. Verification Plan

TRAD-130 · [Kết quả từng mục và 42 ảnh sau khi sửa](../design/2026-12-30-mobile-ux-audit/verification.md) · [Hiện trạng ban đầu của TRAD-128](../design/2026-12-30-mobile-ux-audit/README.md). Đã kiểm tra trên Android Emulator và iPhone Simulator với API mô phỏng.

- [x] Sau từng đợt, chạy `npm run type-check`, `npm run lint` và `npm test -- --runInBand` trong `tradie-kite-app`. Yêu cầu không có lỗi lint. Nếu chạm `packages/ui-native`, chạy thêm `npm run type-check`, `npm test -- --runInBand` và `npm run check:contrast` trong gói đó.
- [x] Viết kiểm thử hồi quy cho 01–03 và 07 với dữ liệu mô phỏng. Đếm số yêu cầu và mục hàng đợi khi hủy, xác nhận, chạm lặp, đổi hồ sơ, mất phản hồi và kết nối lại. Thử cả hai đường sau ký và thu từ danh sách. Kiểm tra nhập liệu, thoát và giữ lại nội dung.
- [x] Với 04–06 và 08–09, thử điều hướng thật với danh sách trống, có dữ liệu và bộ lọc cũ. Kiểm tra phân trang và lỗi tải bằng kiểm thử tự động. Đối chiếu ID, tổng tiền, số việc và hai ngôn ngữ. Giữ kiểm thử các đường Debug riêng.
- [x] Kiểm tra iOS và Android sáng/tối, Android 320, 360, 384, 390 và khoảng 411 dp với chữ 100%, 150%, 200%. Trên iPhone thử kích thước mặc định và Dynamic Type trợ năng. Đo lại điểm chạm (954, 525) trên cấu hình gốc và tâm nút sau sửa. Điểm cũ chỉ được kích hoạt phần tử thực sự nhìn thấy tại đó.
- [x] Kiểm tra cây trợ năng, tiêu điểm TalkBack khi xác nhận và hủy, sự kiện phím qua ADB và chế độ giảm chuyển động. Dùng dữ liệu mẫu và không thu tiền thật.
- [ ] Xác minh thêm trên máy thật với VoiceOver, lời đọc đầy đủ của TalkBack và bàn phím ngoài.
- [x] Lưu ảnh trước và sau, kết quả kiểm thử và đối chiếu đủ 01–09 trong Coship. Kiểm tra lại toàn luồng Jobs → Invoice → Signature → Payment sau khi ghép hai đợt. Nếu phải hoàn tác phần ưu tiên phương thức ở 07, vẫn giữ bảo vệ xác nhận ở 01 và khóa của ADR-0131.

## 5. Human Sign-off

- **Decision** `APPROVED` · Phương án A, cả hai đợt 01–09
- **Approver** Chủ dự án, xác nhận trực tiếp trong cuộc trò chuyện
- **Date approved** 2026-12-30
- **Notes / Attached conditions** “duyệt phương án A, triển khai cả 2 đợt giúp tôi nhé” · Triển khai TRAD-130.
