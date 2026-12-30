# ADR-0170 · Một cuộc gọi trực tiếp vào số Telnyx để thử giọng AI trên Dev

**Status:** `STATUS: APPROVED`

## Decisions for review
- [x] Cho chủ dự án tự gọi thẳng vào số thử đã gán cho Telnyx Dev một lần trong 15 phút kể từ lúc mở. Không chuyển hướng SIM, gọi ra, nhận khách hay mở tính năng sản phẩm.
- [x] Phát lời chào cho thợ giả lập, báo AI và việc xử lý giọng qua OpenAI ở nước ngoài. Chỉ nối âm thanh hai chiều khi người gọi đồng ý bằng mã PIN thử một lần trong 1Password.
- [x] Dùng webhook đã xác minh và cầu âm thanh tạm trên GCP Dev. Giới hạn 90 giây cả cuộc, tối đa 60 giây AI. Đặt ngân sách dự kiến 1 USD Telnyx và 1 USD OpenAI cho lượt thử, ngoài gói cước của người tự gọi.

## Serious impacts
- [x] Một cuộc lạ có thể dùng mất lượt và phát sinh cước chào. Khóa lượt trước khi nhấc máy, không thử lại nếu sai mã hay mất trạng thái. Giới hạn thời lượng và lượt gọi không phải trần hóa đơn của nhà mạng.
- [x] Nhà cung cấp xử lý siêu dữ liệu cuộc gọi và có thể giữ dữ liệu theo chính sách của họ. Chỉ dùng nội dung giả. Không ghi âm, chép lời, ghi mã hay nội dung vào log ứng dụng, tạo việc hoặc lưu lời nhắn.
- [x] Khóa trả phí trên Dev có rủi ro bị lạm dụng. Chỉ dùng khóa Voice riêng và cấu hình bí mật Dev, không ghi vào mã hay ảnh build. Tắt khi hết hạn, mất kết nối hoặc lỗi. Giữ đường quay về bản chỉ xác minh.

## Metadata
- **Date created** 2026-12-31 · TRAD-219
- **Scope of impact** `tradie-kite-api`, GCP Dev và mục thử Telnyx trong 1Password.
- **Related spec** [AI-05](../specs/2026-12-28-ai-features-first-launch.md), [phạm vi](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [thử cuộc gọi nhỡ](2026-12-30-openai-in-job-voice.md).

## 1. Context & Problem to Solve
Chủ dự án muốn tự nghe và trò chuyện ngay khi số thử hoạt động. ADR-0152 đòi bằng chứng cuộc gọi nhỡ, hồ sơ, công việc và khôi phục SIM. Gọi thẳng không có các bằng chứng đó. Ngoại lệ này chỉ kiểm tra âm thanh với dữ liệu giả, tách khỏi bộ điều khiển cuộc gọi nhỡ, không thay đổi điều kiện của ADR-0152.

## 2. Proposed Options & Trade-offs
### Option A · Một phiên thử độc lập
Giữ mặc định chỉ xác minh. Người vận hành cấp một lượt có hạn cho đúng ứng dụng và số Dev. Lấy lượt nguyên tử, ràng buộc cuộc và phiên, chống phát lại. Chỉ gửi âm thanh qua kết nối mã hóa sau khi kiểm tra phím. Dừng cả hai đầu khi hết giờ, mất kết nối hoặc người gọi gác. Không cấp công cụ cho AI. Không tự mở lại khi khởi động lại.

### Option B · Chờ đủ điều kiện chuyển hướng
Kiểm tra được toàn bộ quy trình thật nhưng đòi thay đổi SIM. Phép thử trực tiếp chưa chứng minh được bận, không nghe máy, chuyển SIP, lưu nhắn hoặc khôi phục SIM.

## 3. Pre-Decision Human Accessibility & UX Audit
### 3.1. Semantics & Screen Reader
Nêu tên thợ giả lập và vai trò AI bằng lời rõ ràng. Có hướng dẫn bằng chữ trước cuộc gọi. Không dựa riêng vào âm báo. Không thêm giao diện web hay app, không thay đổi ARIA.
### 3.2. Keyboard & Navigation
Dùng bàn phím số chuẩn của điện thoại, không yêu cầu đọc mã thành tiếng. Cho phép gác bất kỳ lúc nào. Không tự hiểu im lặng là đồng ý.
### 3.3. Visual, Cognitive & Motor
Đọc từng chỉ dẫn ngắn, cho thời gian nhập mã, mỗi lượt hỏi một thông tin. Có thể chuẩn bị mã trước. Dùng bàn phím hệ thống, không thêm vùng chạm, màu, chuyển động hoặc thay đổi WCAG AA và mục tiêu 44/48 px. Người không sử dụng thoại vẫn có phương án thử văn bản ngoại tuyến. Cuộc gọi thử chưa kiểm chứng khả năng tiếp cận thực tế.

## 4. Verification Plan
- [ ] Kiểm tra kiểu, build và kiểm thử API, bao gồm mô phỏng sự kiện ký, sai mã, hết hạn, đồng thời, sự cố kênh âm thanh và ngắt.
- [ ] Kiểm tra trạng thái đóng trên Dev trước khi cấp lượt, đối chiếu phiên bản và phương án quay lui. Không gọi hộ.
- [ ] Chủ dự án kiểm tra bàn phím, lời chào, độ trễ và ngắt. Đối soát cước sau khi có lượt thật.

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Chủ dự án qua Codex
- **Date approved:** 2026-12-31
- **Notes / Attached conditions:** “Duyệt ADR-0170 và chi phí trên, triển khai rồi mở 1 lượt để tôi tự gọi”. Mở sau khi kiểm tra đạt.
