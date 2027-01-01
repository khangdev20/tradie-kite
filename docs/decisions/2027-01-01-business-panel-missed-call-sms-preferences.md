# ADR-0180 · Ghi nhận STOP và kiểm soát SMS sau cuộc gọi nhỡ trên Business Panel

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Cho phép Core bổ sung một bảng PostgreSQL dùng chung cho các hồ sơ trong cùng doanh nghiệp để ghi nhận đồng ý, STOP và lần giữ lượt gửi gần nhất. Đây là ngoại lệ có giới hạn cho [ADR-0036](2026-12-02-internal-api-v2.md).
- [x] Để tùy chọn trả lời cuộc gọi nhỡ mặc định tắt. Chỉ Owner được bật khi nguồn sự kiện, đầu gửi, cơ chế hủy và liên kết nhận yêu cầu đã đủ điều kiện. Việc duyệt ADR này không cấp phép mở đường dây thật.
- [x] Core đối chiếu số, mục đích và doanh nghiệp lúc xếp hàng và ngay trước khi gửi. Chặn khi không xác minh được, bao gồm lúc mất kết nối kho dữ liệu. Tối đa một tin trong 24 giờ cho mỗi số tại mỗi doanh nghiệp, từ 08 giờ đến trước 19 giờ địa phương.

## Serious impacts

- [x] Khách đã từ chối có thể bị nhắn lại qua hồ sơ khác hoặc sau khi khởi động lại Redis. STOP có hiệu lực cho mọi hồ sơ cùng tổ chức và chặn cả tin đang đợi. Tạo lại khách không xóa lệnh chặn.
- [x] Thông tin liên hệ có thể bị lộ. Dùng định danh số được bảo vệ theo tổ chức, RLS và phân quyền Core. Không ghi số, liên kết cá nhân hay nội dung SMS vào log. Chỉ giữ dữ liệu tối thiểu để thực thi lựa chọn và truy vết.
- [x] Khách có thể nhận hai tin hoặc bị trừ lượt khi nhà cung cấp trả lời chậm. Khóa theo tổ chức và số, giữ lượt trước khi gửi, đối soát kết quả chưa rõ trước khi cho phép gửi tiếp.

## Metadata

- **Date created** 2027-01-01 · TRAD-231
- **Scope of impact** `tradie-kite-api`, `tradie-kite-business/panel`, `packages/contracts`
- **Related spec** [Business Panel API](../specs/2026-12-02-business-panel-api.md)
- **Related decisions** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0036](2026-12-02-internal-api-v2.md), [ADR-0152](2026-12-30-openai-in-job-voice.md), [ADR-0170](2026-12-31-direct-voice-dev.md), [ADR-0173](2027-01-01-business-panel-growth-and-dispatch-features.md)

## 1. Context & Problem to Solve

[Core SMS](../../tradie-kite-api/src/services/sms.service.ts) tra cứu STOP trong Redis khi Redis sẵn sàng. Một số điện thoại có thể thuộc nhiều khách hàng hoặc chưa có hồ sơ. Lưu lựa chọn theo khách hàng, theo hồ sơ nhân viên hoặc theo cuộc gọi sẽ bỏ sót các trường hợp này. ADR-0173 yêu cầu duyệt riêng trước khi tạo bảng. Bản Enquiries hiện tại chỉ lưu lời nhắn đã xác nhận và giữ `textBackEnabled=false`. Cuộc gọi thử trực tiếp của ADR-0170 phải tiếp tục tách biệt.

## 2. Proposed Options & Trade-offs

### Option A · Core ghi nhận lựa chọn theo số điện thoại

- Tạo `org_sms_preferences` với khóa duy nhất theo tổ chức và định danh số chuẩn hóa E.164. Dùng HMAC có khóa chuyên dụng, lưu phiên bản khóa, tra cả phiên bản cũ trong lúc xoay khóa và chặn gửi nếu không đọc được lịch sử. Khóa không phụ thuộc vòng đời tài khoản, hồ sơ khách hàng hay khóa đăng nhập.
- Lưu thời điểm STOP, nguồn, mục đích, phiên bản nội dung và thời điểm đồng ý rõ ràng cho phản hồi cuộc gọi nhỡ. Ghi dấu sự kiện vào nhật ký kiểm toán hiện có. Lệnh STOP ưu tiên hơn dữ liệu nhập CSV hoặc sự kiện cũ. Chỉ cho phép nhận lại sau một hành động đồng ý mới, có thể kiểm chứng của chính người nhận. Cuộc gọi nhỡ tự nó không chứng minh đồng ý.
- Xác minh webhook, ánh xạ đường dây về tổ chức và chống xử lý lặp. Chỉ hỗ trợ đầu gửi có đường nhận STOP xác định được tổ chức hoặc có cơ chế hủy tương ứng. Với đầu gửi một chiều, kèm liên kết hủy miễn phí, một chạm, không cần đăng nhập và còn hiệu lực tối thiểu 30 ngày. Không đặt số điện thoại trong URL. Khi hủy, ghi bền vững trước khi xác nhận, vô hiệu hóa tin còn chờ và loại khỏi lần gửi kế tiếp. Không thể thu hồi tin nhà cung cấp đã nhận.
- Chỉ tạo yêu cầu gửi cho đường dây đã xác minh khi không nối được AI hoặc người gọi kết thúc sớm. Tách mục đích phản hồi khỏi tiếp thị và OTP. Kiểm tra trạng thái chặn ở đường gửi SMS của Panel, không áp dụng hạn mức cuộc gọi nhỡ cho thao tác trả lời thủ công. Không mở rộng các luồng nhắc báo giá hay đánh giá trong thay đổi này.
- Dùng outbox và khóa xử lý lặp hiện có. Worker đọc lại cấu hình, bằng chứng đồng ý và phiên bản liên kết nhận yêu cầu của đúng tổ chức, sau đó giữ lượt trong giao dịch có khóa. Bỏ tin nếu liên kết bị thu hồi, đã xoay, hết thời hạn, ngoài giờ, không xác định được múi giờ hoặc trạng thái chặn chưa rõ. Không gửi bù khi bật lại tính năng. Dùng mẫu giao dịch có nhận diện doanh nghiệp, chỉ dẫn hủy và liên kết biểu mẫu Panel.
- Thêm thao tác ghi và kiểm tra khi gửi. Đổi lại, việc chặn không phụ thuộc Redis hay số lượng hồ sơ. Không đặt khóa ngoại xóa dây chuyền từ khách hàng. Trước khi bật, xác minh dữ liệu STOP cũ, kế hoạch lưu giữ, xóa dữ liệu và quy trình xoay khóa. Nếu chưa đối chiếu được, giữ tắt.

### Option B · Chỉ dùng Redis hoặc gắn cờ trên khách hàng

Dễ triển khai hơn nhưng mất trạng thái sau khi xóa bộ nhớ đệm hoặc khi cùng số được lưu trên nhiều khách hàng. Trong thời gian chờ duyệt, duy trì trả lời thủ công và giữ tắt tin tự động.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Trang cài đặt dùng một `main`, `h1`, mục `h2` và công tắc có nhãn tiếng Anh rõ ràng, mô tả giới hạn gửi, chi phí và lý do chưa thể bật. Trang hủy có tiêu đề rõ, thông báo kết quả bằng `role="status"` và lỗi qua `role="alert"`. Không đọc to số điện thoại đầy đủ.

### 3.2. Keyboard & Navigation

Bảo đảm thứ tự Tab theo nội dung và focus hiển thị rõ. Hỗ trợ Space, Enter và Escape trong hộp thoại xác nhận bật, giữ focus trong hộp thoại, trả focus về công tắc khi đóng. Không đặt phím tắt mới. Hủy nhận tin không đòi hỏi đăng nhập hay đi qua hộp thoại phụ.

### 3.3. Visual, Cognitive & Motor

Dùng độ tương phản WCAG AA từ 4,5 trên 1 cho chữ thường và 3 trên 1 cho chữ lớn, viền điều khiển. Vùng chạm tối thiểu 44 × 44 px và 48 × 48 px cho nút chính trên điện thoại. Hiện trạng thái bằng chữ, cho phép thử lại khi lỗi và tôn trọng `prefers-reduced-motion`.

## 4. Verification Plan

- [x] Chạy kiểm tra kiểu, lint, build, test API và Panel. Kiểm tra RLS, hai hồ sơ, hai doanh nghiệp, nhiều định dạng cùng số, khách bị xóa, nhập CSV, Redis mất dữ liệu và xoay khóa.
- [x] Mô phỏng STOP đến giữa lúc chờ, webhook trùng hoặc sai nguồn, mất DB, nhà cung cấp timeout, lịch đổi giờ mùa hè, mốc 08 giờ, 19 giờ và cửa sổ 24 giờ. Mọi phép thử dùng đầu gửi giả.
- [x] Kiểm tra liên kết hủy, liên kết đã thu hồi, công tắc Owner, quyền Manager và lựa chọn không đồng ý. Kiểm thử bằng bàn phím, cây trợ năng và màn hình 320 px.
- [ ] Kiểm thử thủ công bằng VoiceOver, NVDA và thu phóng trình duyệt 200%.
- [x] Xác minh khả năng tắt tức thời và không gửi lại tin cũ. Không mở đầu số thực trong bước này.

Hướng dẫn triển khai và đối soát tại [Missed-call text-back](../business-panel-missed-call-sms.md).

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ dự án, xác nhận trực tiếp trong phiên Codex
- **Date approved** 2027-01-01
- **Notes** “ok duyệt ADR-0180, triển khai tiếp phần SMS tự động sau cuộc gọi nhỡ giúp tôi nhé”. TRAD-232 triển khai với đầu gửi giả. Chưa được mở đường dây thật.
