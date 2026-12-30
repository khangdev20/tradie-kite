# ADR-0152 · Nhận cuộc gọi nhỡ bằng OpenAI khi thợ đang làm việc

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Thử AI-05 với một thợ, một hồ sơ, một SIM thử. Giữ số đang dùng. Thợ nghe trước. Chỉ chuyển khi bận hoặc không trả lời. AI chỉ nghe sau khi Core xác nhận đúng thợ đang làm việc và người gọi đồng ý.
- [x] Kiểm chứng đường gọi Telnyx Úc → OpenAI Realtime qua SIP trước khi mở rộng giao diện. Giữ nguyên SMS, OTP và các luồng Twilio, Vapi cũ.
- [x] Lưu lời nhắn đã xác nhận vào danh sách chờ thợ xem. Chỉ tạo việc và tính lượt khi thợ duyệt đủ thông tin. Khi ngoài job, phát lời mời gọi lại hoặc nhắn số cũ nếu vẫn điều khiển được cuộc gọi.
- [x] Duyệt ngoại lệ giới hạn cho [ADR-0015 §4–5, B2/B4/B8](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) và [ADR-0017](2026-12-01-launch-delivery-sequence.md). Thử với dữ liệu giả và đường dây thử được phép sử dụng. Chưa mở đại trà, thêm gói thuê bao, tự mua số hay thay đổi chuyển hướng của SIM.

## Serious impacts

- [x] Khách có thể mất đường vào hộp thư thoại cũ kể cả ngoài giờ làm. Trước khi bật, cho thợ thấy tác động, hướng dẫn kiểm tra và khôi phục hai chuyển hướng. Không chuyển ngược về chính SIM đang chuyển tiếp.
- [x] Người gọi có thể là người thân hoặc gọi nhầm. Giới thiệu AI và xin phép trước khi chuyển âm thanh. Tắt ghi âm, không lưu bản chép cuộc gọi. Khi từ chối, không lưu lời nhắn hay chuyển tiếng nói sang OpenAI.
- [x] Số nhận có thể bị gọi trực tiếp. Số đích giúp tra cấu hình nhưng không chứng minh khách đã gọi số cũ. Giới hạn thử với các máy được kiểm soát, xác minh hai webhook, đối chiếu phiên và không dùng số người gọi để cấp quyền.
- [x] Đồng bộ muộn có thể khiến AI nghe sau khi hết việc. Chặn tự kích hoạt từ hàng đợi ngoại tuyến, cho tắt khẩn cấp và hiển thị rõ lần cuối máy chủ xác nhận. Kiểm tra ngân sách cả cước điện thoại và phí AI.

## Metadata

- **Date created:** 2026-12-30
- **Ưu tiên ngày 31/12/2026 · P1** — Chủ dự án muốn hoàn thiện [AI-05](../specs/2026-12-28-ai-features-first-launch.md) sớm hơn. Ưu tiên xét thử nội bộ trước AI-02 và OCR, song song với kiểm chứng hóa đơn. Giữ nguyên [P0 của Free/Solo](PRIORITIES.md) và ngoại lệ hẹp đã duyệt cho AI-05. Chưa cấp quyền chuyển hướng SIM hoặc chi tiêu.
- **Scope of impact:** TRAD-166, TRAD-206 · `tradie-kite-api`, `tradie-kite-app`, cấu hình điện thoại thử nghiệm. Không thay đổi web, Business Panel hay giá Free/Solo.
- **Related spec:** [AI-05, mục 4–5](../specs/2026-12-28-ai-features-first-launch.md), [hồ sơ](../specs/2026-11-30-auth-flow.md), [sản phẩm, nhóm B/G](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md), [mobile](../specs/2026-12-25-mobile-construction-style.md).
- **Related decisions:** [ADR-0041](2026-12-04-phase-2-organisation-tenancy-and-storefront-sync.md), [ADR-0070](complete/2026-12-21-profile-tools-and-subscreens-upgrade.md), [ADR-0118](2026-12-28-free-activation-and-job-start.md), [ADR-0123](2026-12-28-calendar-offline-xero-and-release.md), [ADR-0145](2026-12-30-mobile-option-b-app-wide.md), [ADR-0149](2026-12-30-mobile-field-ux.md).

## 1. Context & Problem to Solve

Chủ dự án muốn tận dụng credit OpenAI hiện có khi thợ đang làm việc. Thợ vẫn được bắt máy trước. AI-05 từng hoãn do phí, quyền riêng tư và rủi ro hứa lịch. Quyết định này chỉ thay thứ tự cho thử nghiệm đó. AI-02 vẫn là thợ tự đọc để điền việc.

[Màn Voice Agent](../../tradie-kite-app/src/screens/voice-agent/VoiceAgentScreen.tsx) và [API cấu hình](../../tradie-kite-api/src/routes/voice-agent/index.ts) hiện dựa vào quyền Team và cấu hình theo tài khoản. [Webhook Vapi](../../tradie-kite-api/src/routes/integrations/index.ts) còn trả kết quả mẫu rằng có lịch, đã tạo việc và ETA 30 phút. [CallToJobService](../../tradie-kite-api/src/services/call-to-job.service.ts) dùng tổ chức cá nhân, lưu bản chép và mặc định giờ hẹn ngày mai. Không đưa cuộc gọi mới qua các hành vi này.

**Vì sao đổi cách lưu nháp sau rà soát.** [Nút Accept](../../tradie-kite-app/src/screens/notifications/NotificationsScreen.tsx#L389) của `CALL_JOB_CREATED` đổi thẳng sang `UPCOMING`. [Core](../../tradie-kite-api/src/services/job.service.ts#L258) chỉ kiểm tra một số nguồn yêu cầu khi xếp lịch. Nháp cuộc gọi có thể đi tắt qua kiểm tra khách, địa chỉ, giờ hẹn và [hạn mức tạo việc](../../tradie-kite-api/src/services/job.service.ts#L162). Giữ lời nhắn tách khỏi Jobs cho đến khi thợ duyệt cũng tránh tính nhầm việc trên Today và Calendar.

## 2. Proposed Options & Trade-offs

### Phương án A đề xuất · Giữ số cũ và thử đường gọi trước

**Thứ tự triển khai sau khi được duyệt**

**Mốc đầu tiên · Mô phỏng không phát sinh cước.** Dùng dữ liệu giả cho một thợ đang làm việc. Kiểm tra một cuộc bận và một cuộc không trả lời, từ lúc Core kiểm tra quyền đến khi khách xác nhận gửi lời nhắn. Bấm 1 chỉ cho phép nói với AI. Bấm 5 trước khi nghe xong, từ chối, gác máy, đổi hồ sơ hoặc phát lại sự kiện đều không được tạo thêm lời nhắn. Sau xác nhận hợp lệ có đúng một lời nhắn chờ, chưa có lịch hẹn hay lượt tạo việc. Dùng phản hồi mô phỏng cho hai nhà cung cấp, giữ tắt đường gọi thật.

Trong lúc kiểm tra mô phỏng, chuẩn bị thông tin SIM, đường dây và chi phí ở bước 1. Không cần chờ đợt thử AI-01, AI-02 hoặc OCR. Các bước sau vẫn phụ thuộc vào kết quả thử đường dây.

1. **Kiểm tra điều kiện.** Xác nhận SIM cho phép chuyển tới số Úc thông thường và ghi lại hai đích cũ. Ví dụ [Vodafone AU](https://www.vodafone.com.au/support/device/call-forwarding) chỉ cho prepaid chuyển tới voicemail hoặc Call Catcher. Kiểm tra số Telnyx đã kích hoạt, [hồ sơ đăng ký](https://support-v2.telnyx.com/en/articles/3505912-australia-did-requirements), giá, webhook HTTPS và quyền Realtime trong tổ chức API có credit. Thiếu điều kiện thì chỉ chạy mô phỏng, không đổi SIM hay tự mua dịch vụ.
2. **Thử đường gọi.** Dùng cấu hình thử cố định và dữ liệu giả. Kiểm tra cả hai kiểu chuyển, khả năng giữ mã liên kết qua SIP, âm thanh hai chiều, phím bấm, ngắt cuộc gọi và chi phí. Dừng nếu sai hồ sơ, không đối chiếu được phiên, không ngắt được cuộc gọi hay không khôi phục được cấu hình cũ.
3. **Nối vào sản phẩm.** Khi đường gọi đã đạt, nối màn Voice Agent, thông báo và hành động xác nhận tạo việc vào Core. Giữ nguyên thiết lập thật của thợ. Chỉ xét mở cho khách thật sau khi có bằng chứng thử nghiệm, rà quyền riêng tư và duyệt riêng.

#### Khi nào AI được nghe

- **Thiết lập.** Cờ thử độc lập với `isEnabled` của Vapi và quyền Team. Mặc định tắt, chỉ một số nhận xác minh cho đúng tổ chức, hồ sơ và thợ. Dùng nhóm route `voice-agent` hiện có. API cũ chỉ trả trường cũ, không được đọc hay sửa cấu hình thử. Mọi thao tác trong app kiểm tra phiên, quyền và hồ sơ dự kiến. Máy chủ quản lý ánh xạ số, tách khỏi số OTP và số công khai.
- **Nhà mạng.** Chỉ cấu hình bận và không trả lời, giữ nguyên mọi điều kiện khác. Thử với [cuộc gọi chờ](https://www.vodafone.com.au/support/device/call-waiting) và [Live Voicemail](https://www.telstra.com.au/support/mobiles-devices/messagebank-call-forwarding-ring-time) vì điện thoại có thể xử lý cuộc gọi trước khi nhà mạng chuyển. Tắt AI trong app không gỡ chuyển hướng. Kiểm tra khôi phục từng đích cũ trên SIM trước khi ngừng hoặc cấp lại số nhận. [Hướng dẫn Telstra](https://www.telstra.com.au/small-business/online-support/mobiles-devices/forward-calls-on-mobile).
- **Core.** Chỉ xét cuộc đến tại kết nối và số nhận đã gán. Kiểm tra đúng tổ chức và đúng hồ sơ được giao việc. Khi chưa phân công, chỉ cho phép chủ trong hồ sơ cá nhân với việc của chính họ. Cần ít nhất một việc `IN_PROGRESS` đã xác nhận trực tuyến. Đề xuất quyền nhận cuộc gọi tự hết hạn sau 12 giờ tính từ lúc bắt đầu việc để tránh bỏ quên. Đi đường, đã đến, nháp, đã xong và đã hủy không đủ điều kiện. Kiểm tra lại trước khi chuyển và ngay trước khi chấp nhận SIP.
- **Mất mạng.** [Đồng bộ](../../tradie-kite-api/src/routes/sync/index.ts#L97) có thể phát lại lệnh bắt đầu và [Core ghi giờ hiện tại](../../tradie-kite-api/src/services/job.service.ts#L346). Gắn quyền nghe với đúng việc và lần chuyển trạng thái trực tuyến hoặc thợ bật lại khi đã có mạng. Lệnh phát lại không được tự mở hay gia hạn quyền. Nếu thợ kết thúc ngoại tuyến, Core có thể vẫn thấy đang làm việc đến khi đồng bộ hoặc hết hạn. Báo rõ trên app. Không hiển thị đã tắt khi máy chủ chưa xác nhận.

#### Từ cuộc gọi tới lời nhắn

1. **Chặng A, khách gọi đến.** Xác minh chữ ký Telnyx trên thân gốc, thời gian, mã sự kiện và chiều cuộc gọi. Chỉ nhận cuộc thử trong khung giờ đã bật trên đường dây thử, khóa một phiên và kiểm tra giới hạn trước khi [trả lời](https://developers.telnyx.com/api-reference/call-commands/answer-call). Tách sự kiện cuộc gọi đến khỏi sự kiện của chặng SIP do hệ thống tạo. Không chuyển ngược về SIM.
2. **Xin phép.** Chỉ khi thợ đủ điều kiện mới phát lời chào thu sẵn bằng tiếng Anh Úc. Nêu doanh nghiệp, AI xử lý giọng nói có thể ở nước ngoài và gửi tóm tắt cho thợ. [Bấm 1 để nói với AI](https://developers.telnyx.com/api-reference/call-commands/gather-using-audio), 2 để nghe lại, 0 để từ chối. Im lặng hoặc bấm sai sau một lần nhắc thì chuyển sang lời nhắn cố định. Không tiết lộ công việc, khách hay vị trí hiện tại.
3. **Chặng B, kết nối AI.** [Telnyx chuyển SIP](https://developers.telnyx.com/api-reference/call-commands/transfer-call) tới đích OpenAI cố định. Kiểm chứng TLS cho tín hiệu và SRTP cho âm thanh. Dùng mã ngẫu nhiên một lần, hết hạn nhanh, gắn với chặng A đã đồng ý. Khả năng mã đi xuyên SIP cần thử thật. Xác minh [chữ ký OpenAI](https://developers.openai.com/api/docs/guides/webhooks) bằng bí mật riêng của project, kiểm tra mã và phiên còn hiệu lực. Thiếu hoặc sai thì từ chối. Không tin riêng `From`, `To` hay `Call-ID`. Chỉ [Realtime](https://developers.openai.com/api/docs/guides/voice-sip?voice-api=realtime) xử lý nhận hoặc từ chối. Liên kết mã cuộc gốc, hai chặng và `data.call_id`. Chống lặp cả webhook lẫn lệnh điều khiển.
4. **Thu thập.** Sau khi OpenAI nhận phiên, đợi WebSocket điều khiển sẵn sàng rồi mới cho AI nói. Xem lời người gọi là dữ liệu, bỏ qua yêu cầu thay đổi quy tắc hay truy cập hệ thống. Hỏi tên, số gọi lại, khu vực, việc cần làm và thời điểm mong muốn. Cho sửa hoặc hủy. Không sử dụng số chuyển tiếp làm số khách. Không yêu cầu mã cửa, nhận thông tin thẻ, tư vấn khẩn cấp, hứa ETA, báo giá hay chốt lịch. Không cấp cho AI quyền đọc hồ sơ khách hoặc thay đổi lịch.
5. **Xác nhận riêng.** Core kiểm tra cấu trúc, độ dài và số gọi lại khi phản hồi đã hoàn tất. [Sự kiện kết thúc đối số](https://developers.openai.com/api/reference/resources/realtime/server-events) vẫn có thể đến khi AI bị ngắt. Yêu cầu `response.done` với trạng thái `completed`. Đọc lại nội dung đã kiểm tra. Đề xuất chỉ nhận phím 5 sau khi phát hết lời đọc lại để gửi đúng phiên bản đó. Phím 1 trước đó chỉ là đồng ý nói với AI. Sửa nội dung, ngắt giữa chừng hoặc hết hạn làm mất hiệu lực xác nhận cũ. Chỉ báo đã chuyển lời khi Core lưu thành công. Không lưu nếu bên gọi gác máy trước khi xác nhận.
#### Lưu và xử lý yêu cầu

- [Các bảng dùng chung](../../tradie-kite-api/drizzle/0013_phase_2_org_tenancy.sql#L167) cần bộ lọc tường minh. Thêm trường tổ chức, hồ sơ và trạng thái cho dữ liệu thử trong `voice_agent_configs` và `call_logs`. Giữ tương thích hàng cũ, ràng buộc duy nhất số nhận đang dùng và mã cuộc gốc theo nhà cung cấp. Kiểm tra lại phạm vi khi ghi, đọc, đánh dấu đã xem, bỏ và xác nhận.
- Lưu một lời nhắn chờ xử lý trong `call_logs` và thông báo cùng tổ chức trong cùng giao dịch. Chỉ lưu số gọi lại đã xác nhận trong dữ liệu có hạn lưu. Gửi push chung sau commit theo [mẫu yêu cầu công khai](../../tradie-kite-api/src/services/public-request.service.ts#L170). Dùng loại sự kiện riêng cho lời nhắn và mã tham chiếu không chứa dữ liệu khách. Ngoại lệ đối với [mục 4 của spec AI](../specs/2026-12-28-ai-features-first-launch.md) chỉ cho phép báo có lời nhắn khi người gọi đã xác nhận gửi. Lọc theo hồ sơ cả danh sách, số chưa đọc và [mở từ push](../../tradie-kite-app/src/services/notifications.ts#L136). Không tự đổi hồ sơ hoặc dùng nút Accept cũ. Thợ có thể mở lại danh sách ngay cả khi push lỗi.
- Thợ có thể gọi lại, bỏ qua hoặc tạo việc. Chỉ khi thợ chọn đúng khách, xác nhận địa chỉ và giờ hẹn, Core mới khóa yêu cầu còn hiệu lực, kiểm tra quyền, trừ một lượt theo gói và tạo việc `PHONE_CALL` trong cùng giao dịch. Ràng buộc duy nhất liên kết cuộc gọi với việc mới. Bấm lặp trả cùng kết quả. Hết quota hoặc lỗi thì giữ lời nhắn. Không tự tạo khách, gửi SMS hoặc điền lịch giả.

#### Mất kết nối và tắt AI

| Tình huống | Hành vi cần kiểm tra |
| --- | --- |
| Ngoài job, người gọi từ chối, vượt hạn mức AI | Không nối OpenAI. Nếu chặng A còn điều khiển được và trong hạn mức điện thoại, phát lời mời gọi lại hoặc nhắn tới số gốc, rồi ngắt. |
| Chặng B thất bại trước khi nối | Chỉ phát lời nhắn nếu chặng A còn hoạt động. Chặn phát lại hoặc nối lại từ sự kiện đến muộn. |
| Core mất kết nối hoặc lỗi sau khi đã nối | [URL dự phòng Telnyx](https://developers.telnyx.com/docs/voice/programmable-voice/voice-api-fundamentals) chỉ nhận webhook. Không bảo đảm phát được lời nhắn hay trở lại voicemail. Thiết lập giới hạn phía Telnyx và ngắt khi hết thời gian. |
| Mất WebSocket, rút quyền hoặc tắt AI | Ngừng sinh phản hồi, yêu cầu kết thúc cả phiên OpenAI lẫn cuộc Telnyx, xác minh trạng thái kết thúc. Không suy ra cuộc gọi đã ngắt từ việc mất socket. Bỏ dữ liệu chưa xác nhận. |
| Thợ kết thúc việc | Không nhận thêm phiên mới nếu hết việc đủ điều kiện. Phiên đang nói được hoàn tất trong thời lượng còn lại nếu quyền vẫn hợp lệ. |

**Dữ liệu.** Giữ khóa phía máy chủ, dùng project Voice riêng. Tắt ghi âm, tính năng chép lời đầu vào và lưu vết phiên AI. Không đưa âm thanh, bản chép, nội dung webhook hay thông tin liên hệ vào log, Redis, hàng đợi hoặc analytics. Với cột số bắt buộc trong log cũ, dùng giá trị đã che. Xóa chi tiết lời nhắn khi thợ xử lý xong, xóa tài khoản hoặc sau 7 ngày, tùy thời điểm nào tới trước. Việc đã xác nhận theo vòng đời Jobs. Chỉ giữ mã chống lặp và số liệu vận hành tối thiểu theo hạn lưu. [OpenAI có thể giữ nhật ký giám sát lạm dụng tới 30 ngày theo mặc định](https://developers.openai.com/api/docs/guides/your-data). Kiểm tra [khu vực xử lý](https://developers.openai.com/api/docs/guides/data-residency), Telnyx và [thông báo riêng tư](../legal/privacy-policy.md) trước khi mời khách thật.

**Chi phí và giới hạn thử đề xuất.** Dùng credit API đủ điều kiện của project. Chưa xác minh số dư hay hạn dùng. [GPT-Realtime-2.1 mini](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini) có giá audio US$10 vào và US$20 ra mỗi triệu token. Với [cách tính token](https://developers.openai.com/api/docs/guides/voice-latency-cost?voice-api=realtime), 60 giây khách nói và 60 giây AI nói tương ứng khoảng US$0,03 cho phần audio mới. Lịch sử hội thoại, văn bản và lần xử lý lỗi có thể cộng phí. [Số Úc Telnyx](https://telnyx.com/phone-numbers/australia) từ US$2/tháng. [Voice API](https://telnyx.com/pricing/voice-api) niêm yết US$0,002/phút mỗi chiều, thêm cước mạng, SIP và các chặng phát sinh. Kiểm tra báo giá Úc và phí chuyển hướng trên SIM. Credit OpenAI chỉ bù phần API OpenAI.

**Giới hạn thử đề xuất.** Tối đa 5 cuộc chuyển tiếp vào Telnyx, một phiên đồng thời. Tính cả cuộc từ chối và cuộc lỗi vào số lần thử. Chặng A có thời hạn tổng, gồm lời chào và thời gian chờ. Đặt `time_limit_secs = 120` trên chặng B tại Telnyx và đồng hồ độc lập tại Core. Chặng A có thể tốn phí cả khi không mở AI. Chưa có báo giá tổng cho SIM và hai chặng. Phải xác định ngân sách điện thoại trước khi thử thật.

Mục tiêu OpenAI US$1 cho cả đợt trước credit. [Giới hạn nhà cung cấp có độ trễ](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform). Tắt [tự sinh phản hồi](https://developers.openai.com/api/docs/guides/realtime-conversations) từ lúc nhận cuộc gọi, kiểm tra ngân sách trước từng lượt, giới hạn token và số lượt. Đối chiếu cả token lịch sử, lượt bị ngắt và lỗi. Dừng khi không đủ dự phòng hoặc thiếu số liệu. Chi phí thực có thể vượt US$1 nếu hệ thống chậm cập nhật. Không tự nạp tiền, mua số hoặc phát sinh cước điện thoại chưa được phép.

### Phương án B · Giữ nguyên phạm vi hiện tại

Thợ dùng hộp thư nhà mạng rồi nhập tay. Đây là lựa chọn ít thay đổi nhất nhưng không giải quyết việc nhận yêu cầu ngay khi thợ bận. Tái sử dụng Vapi cần thêm một lớp tính phí và thay luồng mẫu. Công bố số mới cho khách sẽ thay thói quen gọi số cũ. Chọn A với chi phí vận hành thêm cho định tuyến và kiểm soát phiên.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ [Option B](../design/2026-12-30-mobile-option-b/README.md). Dùng tiêu đề có vai trò header, công tắc có nhãn, trạng thái bật, khóa và đang lưu cho VoiceOver/TalkBack. Phân biệt bằng chữ ba trạng thái chuyển hướng nhà mạng chưa kiểm tra, AI chờ thợ bắt đầu việc và AI sẵn sàng. Không báo đã bật khi lưu thất bại. Đọc thông báo lỗi và kết quả lưu một lần.

### 3.2. Keyboard & Navigation

Thứ tự tiêu đề, trạng thái, hướng dẫn nhà mạng, công tắc, lưu và tắt. Có chỉ báo focus, hỗ trợ bàn phím và Switch Control, giữ focus trong hộp thoại, Back/Escape trả về nút mở. Không thêm phím tắt. Người gọi nghe lại được hướng dẫn và có thể chọn SMS trực tiếp.

### 3.3. Visual, Cognitive & Motor

Theo [Design System v2](../web_design_system_v2_spec.md), tương phản WCAG AA 4,5:1 cho chữ thường, 3:1 cho chữ lớn và điều khiển. Vùng chạm tối thiểu 44×44, ưu tiên 48×48 cho thao tác tại công trường. Kiểm tra chữ 200%, sáng/tối, Reduce Motion, không chỉ dùng màu hoặc âm thanh. Lời chào ngắn, từng câu hỏi một, cho sửa số gọi lại và từ chối.

## 4. Verification Plan

### Phiếu nghiệm thu đường dây thử · Tối đa 5 cuộc chuyển tiếp

Trước khi gọi, chốt giới hạn tổng thời gian chặng A, trần cước viễn thông gồm chuyển hướng và cả hai chặng, quyền dùng SIM thử và cách khôi phục từng đích cũ. Mục tiêu chi OpenAI ở trên chỉ áp dụng cho AI. Kiểm tra thợ tự bắt máy trước, khi đó số cuộc chuyển tiếp phải bằng 0. Dừng nếu điều kiện này sai và tính mọi cuộc đã chuyển vào hạn mức.

| Lượt chuyển tiếp | Dữ liệu giả trên SIM thử | Bằng chứng cần có |
| --- | --- | --- |
| 1 | Thợ không có việc đang làm | Không chuyển âm thanh sang OpenAI, không lưu lời nhắn. |
| 2 | Đang làm việc, khách chọn 2 rồi 0 | Nghe lại được, từ chối được, không mở phiên AI. |
| 3 | Máy bận, khách đồng ý và xác nhận | Mã phiên đúng qua SIP, âm thanh hai chiều, phím 5 sau lời đọc lại cho đúng một kết quả. |
| 4 | Không trả lời, khách sửa số gọi lại | Phím 5 sớm không có hiệu lực. Chỉ xác nhận bản cuối sau khi phát hết. |
| 5 | Không ghép được mã phiên SIP | Từ chối phiên, không giữ nội dung, kiểm tra kết thúc hai chặng và tổng phí. |

Khi thử đường dây, đối chiếu sự kiện xác nhận bằng dữ liệu giả. Kiểm tra lưu lời nhắn và tạo việc trong mô phỏng, rồi nghiệm thu lại trên sản phẩm sau bước 3. Không dùng thời điểm mô hình sinh xong câu trả lời để kết luận khách đã nghe hết. Nếu chưa chứng minh được thời điểm phát xong hoặc chưa nhận được phím 5 sau chuyển SIP, dừng trước khi nối app. Khi kết thúc hoặc dừng sớm, khôi phục và kiểm tra riêng chuyển hướng lúc bận, lúc không trả lời và hộp thư thoại. Không ghi số điện thoại hay nội dung cuộc gọi vào báo cáo.

### Kiểm tra tích hợp

**31/12/2026 · TRAD-206** — [Hướng dẫn chạy](../ai-missed-call-pilot.md) · [Ảnh kiểm chứng](../qa/2026-12-31-missed-call-pilot/index.html). Đã chạy cục bộ với Fastify qua HTTPS, khóa tạm, dòng sự kiện Realtime giả lập và schema thử trên PostgreSQL. Không có kết nối nhà cung cấp, giao diện sản phẩm hoặc migration triển khai trong mốc này.

- [x] Core chạy `npm run type-check`, `npm test` và build. Kiểm tra migration và hồi quy Twilio/Vapi. Không đổi web.
- [x] Mô phỏng hai tổ chức, nhiều hồ sơ, nhận trực tiếp vào số ẩn, trạng thái đến sai thứ tự, đổi hồ sơ, gửi lại lệnh bắt đầu ngoại tuyến, kết thúc khi chưa đồng bộ, hết hạn và rút quyền. Xác minh luồng Vapi cũ không bật được thử nghiệm.
- [x] Kiểm tra từ chối, giấu số, sai chữ ký, thiếu mã SIP, mất WebSocket, hết credit, nói chen, sửa số, bấm gửi sớm hoặc hai lần. Trước xác nhận không có lời nhắn lưu trong hệ thống. Sau xác nhận chỉ có một lời nhắn, chưa có việc. Hai lần duyệt đồng thời chỉ sinh một việc và một lượt. Thử xóa dữ liệu và push lỗi trong mô phỏng.
- [ ] Sau khi thử đường dây đạt, nối mobile, chạy `npm run type-check`, `npm run lint`, `npm test -- --runInBand` và kiểm tra bàn phím, VoiceOver, TalkBack và chữ 200%.
- [ ] **Đường dây thử.** Sau khi mô phỏng đạt và có quyền thử thật, dùng phiếu trên với SIM thử và dữ liệu giả. Không gắn số khách thật. Đối soát cước, giờ ngắt từng chặng và việc khôi phục cả hai đích cũ. Ghi rõ ca chưa kiểm chứng nếu phải dừng.

## 5. Human Sign-off

- **Decision** `APPROVED` · Phương án A
- **Approver** Chủ dự án qua hội thoại
- **Date approved** 2026-12-31
- **Notes / Attached conditions** “Duyệt ADR-0152, triển khai AI Missed Call Assistant luôn nhé”. TRAD-166 ghi nhận quyết định. TRAD-206 triển khai mốc mô phỏng với dữ liệu giả và chuẩn bị kiểm tra đường dây. Chỉ thử thật sau khi có SIM thử được phép dùng, các đích để khôi phục, quyền dịch vụ và ngân sách đã xác nhận. Chỉ nối giao diện và các hành động vào sản phẩm sau khi đường dây đạt yêu cầu. Chủ dự án ưu tiên “xây hạ tầng trước nhé”. Chưa cho phép thay đổi chuyển hướng, mua dịch vụ, phát sinh cước hay dùng dữ liệu khách thật.
