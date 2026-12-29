# ADR-0130 · Mở AI Invoice từ tab Invoices trên bản Debug

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Thêm hàng **AI Invoice · Draft from notes** ngay dưới tổng tiền ở tab Invoices của bản Debug. Khi danh sách rỗng hoặc đang lỗi, giữ lối vào trong phần đầu danh sách. Không đổi bản phát hành.
- [x] Cho chọn việc đã hoàn tất, chưa lập hoá đơn. Mở đúng biểu mẫu `InvoiceBuilder` và phần chọn ghi chú khi Core cho phép. Nếu chưa đủ điều kiện, giải thích ngay tại đó và giữ lối lập hoá đơn thủ công.
- [x] Cho xem thử bằng một ví dụ có nhãn **Sample · No data sent** ngay cả khi Core đang tắt AI. Dùng chung giao diện chọn ghi chú và duyệt dòng. Dữ liệu giả cố định chỉ tồn tại trên máy. Không đổi quyền truy cập hay ngân sách.

## Serious impacts

- [x] Nhầm bản mẫu với chứng từ của khách có thể dẫn đến tính tiền sai. Tách dữ liệu mẫu khỏi việc, hàng đợi ngoại tuyến và biểu mẫu thật. Luôn hiển thị nhãn mẫu, không có thao tác phát hành, ký, gửi hoặc thu tiền trong ví dụ.
- [x] Một nút hiển thị rộng hơn có thể bị hiểu là đã có quyền gửi dữ liệu. Giữ nguyên các điều kiện, xác nhận riêng và hạn mức tại Core. Vào màn hoặc chọn việc không gọi OpenAI.
- [x] Danh sách việc có thể thay đổi khi đổi hồ sơ, mất mạng hoặc đã lập hoá đơn trên máy khác. Xoá lựa chọn cũ, kiểm tra lại khi mở và trước khi thêm dòng, báo rõ khi dữ liệu đã đổi.

## Metadata

- **Date created** 2026-12-29 · Brisbane
- **Scope of impact** `tradie-mate-app` trên iOS và Android, bản Debug. Không thay đổi API, DB, OCR hay quyền phát hành.
- **Related spec** [AI-01, INV-1–8](../specs/2026-12-28-ai-features-first-launch.md) · [Mobile](../specs/2026-12-25-mobile-construction-style.md) · [Feature Guide nhóm C](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md)
- **Related decisions** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) · [ADR-0125](2026-12-29-openai-invoice-line-suggestions.md) · [Sổ hoá đơn](2026-12-27-invoices-ledger.md) · [Điều hướng](2026-12-27-mobile-header-navigation-consistency.md)

## 1. Context & Problem to Solve

[Invoices](../../tradie-mate-app/src/screens/invoices/InvoiceListScreen.tsx) chỉ mở báo giá, chứng từ có sẵn và thanh toán. Stack có đăng ký `InvoiceBuilder` nhưng danh sách chưa điều hướng tới đó. Từ Jobs → Done → việc đã hoàn tất → Generate invoice, [biểu mẫu](../../tradie-mate-app/src/screens/invoices/InvoiceScreen.tsx) chỉ hiện Draft from notes khi Core cho phép. Core đang phục vụ app chưa bật thử nghiệm và chưa có danh sách hồ sơ được phép. [Lần kiểm tra trước](../qa/2026-12-29-ai-openai-verification.md) mở trực tiếp biểu mẫu nên chưa kiểm chứng đường vào.

## 2. Proposed Options & Trade-offs

**Phương án A, đề xuất.** Dùng một hàng có chữ trong vùng cuộn. Giữ Quotes và Search trên thanh tiêu đề. Chỉ tải việc sau khi mở, dùng quyền và dữ liệu Jobs hiện có. Tránh gọi cài đặt cho từng việc trong danh sách. Khi chọn việc, kiểm tra trạng thái qua Core và dùng lại màn lập hoá đơn. Giữ bước chọn báo giá nếu có nhiều báo giá. Khi không có quyền thử hoặc thiếu dữ kiện, thông báo theo điều kiện có thể xác định và đưa lựa chọn phù hợp. Không phỏng đoán nguyên nhân khi Core chỉ trả cờ tắt.

Bản mẫu dùng ví dụ 3 giờ × A$95 trước GST với mô tả và giá minh hoạ cố định. Dùng nút xem gợi ý mẫu và kết thúc bằng đóng ví dụ. Không có nhà cung cấp AI khác. Không gọi dịch vụ trả phí hay ghi dữ liệu cho ví dụ. Gỡ toàn bộ đường mẫu khỏi bản phát hành. Cần kiểm tra thêm một đường điều hướng trên thiết bị.

**Phương án B.** Giữ lối vào từ Jobs và chỉ giải thích khi nút bị ẩn. Ít thay đổi hơn nhưng người tìm tính năng tại Invoices vẫn phải tự tìm đường qua Jobs.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Đặt tên nút đầy đủ cho VoiceOver và TalkBack, đọc tiêu đề, tình trạng mẫu, trạng thái tải, rỗng và lỗi. Phân biệt rõ xem ví dụ với gửi ghi chú. Tôn trọng ngôn ngữ đang chọn. Không đọc tự động nội dung khách hàng.

### 3.2. Keyboard & Navigation

Đưa focus theo thứ tự hiển thị, có chỉ báo focus. Tiêu đề màn con có Back. Back Android, Escape và nút đóng trở về đúng lối vào, giữ bộ lọc và vị trí cuộn. Không thêm phím tắt hay hộp thoại chồng nhau.

### 3.3. Visual, Cognitive & Motor

Dùng token giao diện hiện có và chữ xuống hàng khi cần. Vùng chạm tối thiểu 48 × 48, tương phản chữ thường 4,5:1, chữ lớn và điều khiển 3:1. Có thông báo bằng chữ. Kiểm tra sáng, tối, chữ 200% và Reduce Motion.

## 4. Verification Plan

- [x] Chạy type-check, lint và Jest mobile. Bảo đảm bản phát hành không hiện lối thử. Ví dụ không gọi AI, không ghi sổ, không đưa vào hàng đợi.
- [x] Mở từ tab Invoices qua điều hướng thật trong app Debug với dữ liệu giả. Kiểm tra khi danh sách rỗng, cờ tắt, mất mạng, hồ sơ thay đổi và lúc Core cho phép bằng dữ liệu thử. Thử thêm qua Jobs. Lưu ảnh từ tab gốc đến bước duyệt.
- [x] Kiểm tra chạm, bàn phím, phóng to, tắt hoạt ảnh và tiêu điểm TalkBack trên máy ảo.
- [ ] Xác nhận VoiceOver trên máy thật. iPhone 13 Pro Max đã chạy bản Debug và kết nối Metro. Chưa xác nhận thao tác trong tab Invoices trên máy này.

[Xem kết quả, giới hạn kiểm thử và ảnh từng bước](../qa/2026-12-29-ai-invoice-entry/README.md).

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Khang Vo (chủ dự án, qua hội thoại)
- **Date approved** 2026-12-29
- **Notes** “Duyệt, thêm lối vào và ví dụ trên Debug”. Không mở AI cho dữ liệu khách thật, tăng hạn mức hoặc triển khai TestFlight.
