# Bằng chứng kiểm thử trên bản web cục bộ

[Quay về báo cáo](README.md) · [Xem ảnh theo từng phát hiện](index.html)

## Mẫu kiểm tra

Ngày 29/12/2026, múi giờ Australia/Brisbane. Bản production trên cổng 4319, mã cơ sở `4002086` cùng các thay đổi trong thư mục làm việc sau ADR-0132 và ADR-0133. Giao diện en-AU. Dùng Playwright với Chromium 156.0.8078.4 và WebKit 27.2, bật giảm chuyển động trong các ca rà soát mở rộng. Ảnh là ảnh chụp cửa sổ trình duyệt, kích thước trong báo cáo tính theo CSS px.

| Phép thử | Chromium | WebKit | Cách đếm |
| --- | --- | --- | --- |
| [Hồi quy web](../../../tradie-kite-web/scripts/check-web-ux.mjs) | 16 đạt, 0 trượt | 16 đạt, 0 trượt | 16 kịch bản chạy lại trên hai trình duyệt |
| 390 × 844 và 1440 × 900 | 58 | 58 | 29 đường dẫn hoặc trạng thái mỗi kích thước |
| 320 × 640, 768 × 1024, 1024 × 768 | 48 | — | 16 trạng thái mỗi kích thước, ngoài các ca chuyên biệt |
| axe-core 4.13.0 | 88 | 88 | 176 lượt quét, gồm các ca bổ sung ở 320 px |

**164 lượt tải đã hoàn tất** trong bảng kiểm tra giao diện, gồm 138 phản hồi trang 200 và 26 trang 404 chủ đích với đường dẫn không tồn tại hoặc đường dẫn cũ. Đây là mã HTTP của trang, tách biệt với lỗi API giả lập. Bốn lần mở `/sign-in/complete` chuyển sang Business Panel qua HTTP 307 tới cổng 4200 rồi không kết nối được. Loại các lần này khỏi 164 lượt và chưa xác minh phần sau chuyển hướng. Các phép thử chuyên biệt có thể dùng lại cùng màn hình. Không cộng số lượt tải, lần quét và bài hồi quy với nhau.

- Trang chủ, For Tradies, ưu đãi, Enterprise, đăng ký, đăng nhập, quên và đặt lại mật khẩu.
- Find, truy vấn rỗng, Smart Match, hồ sơ mẫu, hồ sơ có hoặc không có đánh giá, hồ sơ không tồn tại, đặt dịch vụ.
- Theo dõi, báo giá, hóa đơn, quay về từ thanh toán, đánh giá, liên kết thiếu thông tin và trang không tồn tại.
- Các ca tương tác riêng kiểm tra trạng thái đang chờ, 409, 503, 404, 410, dữ liệu đến muộn, mất bản đồ, chuyển tiêu điểm và phục hồi.

Dữ liệu trong các ca này do Playwright trả về tại lớp mạng hoặc lấy từ ví dụ có sẵn. Tài nguyên bản đồ bên ngoài bị chặn trong ca thử bản đồ. Các tên, số tiền, tọa độ, xe và lời nhận xét trong ca thử là minh họa. Đã bỏ giá trị liên kết riêng, mã xác thực và nhật ký thô. Không xác minh giao dịch thật, SMS, dịch vụ bản đồ bên ngoài hoặc tần suất lỗi thực tế.

## 01 · Khả năng hoạt động khi bản đồ lỗi

Trả HTTP 200 cho một chuyến `COMMUTING` có vị trí và đích đến. Chromium chạy với `--disable-webgl`, WebKit mô phỏng việc canvas trả về `null` khi lấy ngữ cảnh WebGL. Cả hai ghi nhận `Failed to initialize WebGL.` và không còn tiêu đề trong main hay nút Refresh status. [Chromium](images/no-webgl-chromium-390.jpg) · [WebKit](images/no-webgl-webkit-390.jpg) · [Find vẫn có danh sách](images/no-webgl-list-chromium-390.jpg).

Ở ca riêng có WebGL nhưng không tải được nền, còn hai phần tử ghim trên nền trống. [Ảnh với vị trí mới](images/track-active-map-chromium-390.jpg). Xem yêu cầu về thông tin dạng chữ trong [ADR-0055](../../decisions/complete/2026-12-13-customer-live-tracking-completion.md).

## 02 · Dữ liệu gửi và dữ liệu đang hiển thị

Trên cả hai trình duyệt ở 320, 390 và 1440 px, giữ phản hồi ngay sau khi nhận POST tới `/reviews`. Yêu cầu mang `rating=5` và `reviewText=The tap was installed on time.`. Trước khi trả 201, kiểm tra select còn hoạt động và textarea còn sửa được. Trích cây trợ năng khi đã sửa trên Chromium 390 px.

```text
  - combobox "Rating out of 5" [required]:
    - option "2" [selected]
  - textbox "Your review (10 to 2,000 characters)" [required]: The tap is still leaking.
  - button "Publishing…" [disabled]
```

Sau 201, thông báo là “Thanks. Your review has been published.”. Bản ghi thử không được gửi tới dịch vụ thật. Xem [ADR-0096](../../decisions/2026-12-26-customer-link-purpose-and-expiry.md).

## 03 · Vị trí tiêu điểm và phần bị che

Đặt tiêu điểm lên Product và nhấn Enter. Tiếp tục Tab trong Chromium hoặc Option+Tab trong WebKit trên macOS. Xác nhận `document.activeElement`, đo diện tích giao của hai hình chữ nhật so với diện tích phần tử và kiểm tra phần tử nằm trên cùng tại tâm trường.

| Kích thước | Ô mô tả Smart Match bị che | Nút Start Smart Match bị che | Trình duyệt |
| --- | --- | --- | --- |
| 1152 × 720 | 74% | 41% | Cả hai |
| 1440 × 900 | 73% | 40% | Cả hai |

Ở 1152 px, `#find-suburb` từ x ≈ 359 đến 850 và y = 104 đến 148, hoàn toàn trong menu từ x ≈ 201 đến 981 và y ≈ 70 đến 312. Tâm ô trả về liên kết “Quotes & GST invoices” trong `#mega-menu-product` dù chính ô nhập có tiêu điểm. Với Industries, tâm cùng ô vẫn thuộc trường nhập. Kết luận che toàn bộ áp dụng cho Product tại kích thước này.

## 04 · Kiểm tra hóa đơn sau lỗi

Một POST tạo phiên giả lập trả 409 chung, không giả định mọi 409 có cùng nguyên nhân. GET đọc lại trả về SENT và canPay=true. Bấm Check payment status lần thứ nhất, giữ phản hồi. [Ảnh trong lúc chờ](images/invoice-wait-chromium-390.jpg) và trích cây trợ năng bên dưới.

```text
    - alert: Check your payment status before trying again. If you’ve already paid, wait for confirmation.
    - button "Pay $264.00 online"
    - button "Check payment status"
```

Bấm kiểm tra lần thứ hai khi vẫn chờ, tổng số GET từ đầu kịch bản tăng từ 3 lên 4. Giao diện hủy lần đọc trước. Đó là yêu cầu **đọc trạng thái**, không phải hai yêu cầu trả tiền. Khi 503, nút Pay vẫn hoạt động. Khi PAID, hiện Payment confirmed và nút in biên nhận. Đối chiếu [luồng báo giá](../../../tradie-kite-web/app/quote/QuoteDecision.tsx#L137-L151), [các nguyên nhân 409](../../../tradie-kite-api/src/services/invoice-checkout.service.ts#L15) và [ADR-0122](../../decisions/2026-12-28-invoice-payment-links-and-receipts.md).

## 05 · Tín hiệu và thông tin đọc tự động

Khi vị trí cũ 600 giây, cờ isStale có thể cùng tồn tại với ước tính giờ đến trong [phản hồi theo dõi](../../../tradie-kite-api/src/routes/public/index.ts#L146-L174). Trích các dòng liên quan trong cây trợ năng Chromium 390 px.

```text
  - status: Alex is about 12 minutes away.
    - text: Signal lost
    - paragraph: ~12 min
    - definition: 2.4 km
    - paragraph: Location hasn't updated for a minute. Alex may be in a low-signal area.
  - 'figure "Green pin: Alex. Dark pin: your address. Updated 600 s ago. Refreshes every 10 seconds."':
    - text: "Green pin: Alex. Dark pin: your address. Updated 600 s ago. Refreshes every 10 seconds."
```

Cảnh báo có mặt trong nội dung trang. Vùng status tự thông báo riêng thiếu ngữ cảnh mất tín hiệu. Đây là kết quả từ cây trợ năng Playwright, chưa nghe trực tiếp bằng VoiceOver hay NVDA.

## 06 · Khoảng trống giữa hai số tiền

Đợi `document.fonts.ready`, chọn nội dung từng con số bằng `Range` rồi tính khoảng cách ngang giữa mép phải số đầu và mép trái số sau. Giá trị âm cho biết hai vùng chữ chồng nhau, không nhất thiết mọi nét chữ đều đè lên nhau. Kết quả làm tròn đến CSS px giống nhau trên cả hai trình duyệt.

| Rộng màn hình | 320 | 340 | 350 | 360 | 375 | 380 | 390 | 393 | 414 | 430 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Business insights | −29 | −19 | −14 | −9 | −2 | 1 | 6 | 7 | 18 | 26 |

Ở 640, 768, 820, 900, 1024, 1120 và 1152 px, hai số trong Business insights đều có khoảng cách dương. Riêng hình Business Panel ở 768 px, số thứ hai kết thúc tại x ≈ 576, đường kẻ dọc nằm ở x ≈ 570. Kiểm tra ranh giới từng cột ngoài việc so khoảng cách giữa hai số.

## 07 · Nội dung từng đánh giá

Mục Verified customer reviews của hồ sơ thử trong WebKit 390 px. [Ảnh đối chiếu](images/profile-stars-webkit-390.jpg) có 5 sao và 2 sao.

```text
    - text: 3.5 average · 2 total
    - article:
      - text: 21/12/2026
      - paragraph: Came out on time and fixed the leak.
    - article:
      - text: 17/12/2026
      - paragraph: The job needed another visit.
```

Kiểm tra 2 trình duyệt × 3 chiều rộng (320, 390, 1440) × 2 kiểu hồ sơ có đánh giá. Cả **12 lượt** đều có `aria-prohibited-attr` mức serious, 2 phần tử mỗi hồ sơ thử và 3 phần tử mỗi [hồ sơ mẫu](images/sample-stars-chromium-390.jpg). Tổng 30 trường hợp phần tử, cùng một lỗi triển khai. Có thể đối chiếu trên `/p/daves-plumbing-co?preview=sample`.

Trong 176 lượt quét axe, 12 lượt nêu trên có vi phạm tự động. 54 lượt có ít nhất một kết quả cần xem xét thủ công (`incomplete`), có thể trùng nhóm có vi phạm. Các mục này thuộc aria-valid-attr-value, aria-prohibited-attr và color-contrast. Đã bật các nhóm wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa và best-practice. Kết quả không đủ để chứng nhận tuân thủ WCAG.

## 08 · Số lần gọi sau khi báo liên kết hết hạn

Dùng đoạn định danh giả lập đúng định dạng, không thao tác thêm, giữ trang ở phía trước. Thời điểm GET tính bằng mili giây kể từ đầu phép thử, bỏ qua OPTIONS.

| HTTP | Chromium | WebKit |
| --- | --- | --- |
| 404 | 127, 10134, 20141 | 181, 10185, 20191 |
| 410 | 159, 10171, 20185 | 203, 10209, 20222 |

Đối chiếu quy tắc dừng sau 404 và 410 trong [ADR-0055](../../decisions/complete/2026-12-13-customer-live-tracking-completion.md). Ảnh hết hạn chỉ chứng minh nội dung hiển thị. Chuỗi thời gian ở trên chứng minh hành vi lặp.

## 09 · Chiều cao phần chọn số sao

Ở bốn chiều rộng 320, 390, 768 và 1440 px, hình chữ nhật của select luôn cao 25 px trên WebKit và 48 px trên Chromium. Nhãn bao ngoài lần lượt khoảng 59 và 82 px. Đây là khác biệt kích thước hiển thị so với [mục tiêu dự án](../../../AGENTS.md), chưa thể suy ra toàn bộ vùng nhận chạm của hệ điều hành.

## 10 · Điều hướng trên trang ưu đãi

Ở 390 px, hai lần Tab đầu tiên trên Chromium và hai lần Option+Tab đầu tiên trên WebKit tới hai liên kết riêng cùng đích `#main`. Đối chiếu [trang chủ](images/home-chromium-390.jpg), [đầu trang ưu đãi](images/offer-chromium-390.jpg) và [vị trí sau khi đi từ Check offer terms](images/offer-arrival-chromium-390.jpg). Mức giá A$19 và A$29 đúng. Đề xuất liên quan đến thứ tự đọc và tính nhất quán.
