# AI Missed Call Assistant · Diễn tập đường gọi

[ADR-0152](decisions/2026-12-30-openai-in-job-voice.md) đã duyệt thử nội bộ theo từng bước. TRAD-206 dựng hạ tầng thử cục bộ. Chưa có đường gọi từ SIM vào ứng dụng. Màn Voice Agent cũ, SMS, OTP và Vapi vẫn hoạt động theo cấu hình cũ.

## Chạy thử trên máy

Dùng workspace đã cài phụ thuộc, Node.js 22 trở lên và OpenSSL có hỗ trợ `req -addext`. Từ thư mục gốc chạy

```sh
cd tradie-kite-api
npm run --silent voice:rehearse
npm test -- tests/unit/missed-call
```

Lệnh đầu tiên tạo khóa ký và chứng chỉ tạm. Fastify chỉ lắng nghe trên `127.0.0.1` với cổng do hệ điều hành cấp. Máy khách kiểm tra chứng chỉ khi gửi sự kiện đã ký. Hai cuộc giả lập lần lượt mô phỏng máy bận và không trả lời, đảo thứ tự báo kết nối của hai nhà cung cấp. Mỗi cuộc phải từ chối phím 5 sớm và nhận đúng một lời nhắn sau khi phát xong. Tiến trình đóng các cổng khi kết thúc. Lệnh thứ hai chạy thêm các ca từ chối, hủy, phát lại sự kiện, sửa số gọi lại, lỗi, hết hạn và rút quyền.

Bộ kiểm thử [lưu và duyệt](../tradie-kite-api/tests/integration/missed-call-review.test.ts) yêu cầu PostgreSQL và Redis thử nghiệm theo [cấu hình CI](../.github/workflows/ci.yml). Khi đã nạp môi trường thử chỉ dùng loopback, chạy `npm test -- tests/integration/missed-call-review.test.ts`. Nếu thiếu cấu hình thì bộ này bỏ qua, cần kiểm tra số ca thực chạy. Dùng vai trò Core hạn chế và ba bảng tạm trong schema riêng để kiểm tra ràng buộc cấu hình, lời nhắn và thông báo. Thao tác duyệt chạy qua dịch vụ tạo việc và bộ đếm hạn mức của Core trong cùng giao dịch. Không chạy với dữ liệu thật.

### Điều khiển ngoại tuyến · TRAD-218

[Bộ điều khiển](../tradie-kite-api/src/services/missed-call/controller.ts) mặc định tắt. Chỉ bài diễn tập truyền `mode: 'simulation'` và hai hàm xử lý lệnh đồng bộ giả lập. Không có chế độ gọi thật, khóa dịch vụ hoặc kết nối đến nhà cung cấp. Cờ xác minh webhook Dev không bật bộ điều khiển. Số Telnyx hoạt động và trỏ đúng ứng dụng vẫn chưa đủ để AI nghe máy.

Mỗi ca thành công trong `npm run --silent voice:rehearse` kiểm tra 10 lệnh, từ trả lời, xin phép và chuyển chặng đến đọc lại, dừng AI và ngắt các kết nối. Gọi trực tiếp thiếu bằng chứng chuyển hướng bị từ chối trong bài thử. Chỉ sự kiện xác nhận phát xong độc lập với WebSocket mới cho phép dùng phím 5.

Chạy `npm test -- tests/unit/missed-call-controller.test.ts` để kiểm tra cả tình huống lỗi. Khi một lệnh ngắt thất bại, bộ điều khiển vẫn yêu cầu ngắt các chặng còn lại. Lần kiểm tra kế tiếp chỉ thử lại lệnh ngắt đã thất bại một lần, dùng cùng mã lệnh nếu chặng vẫn mở. Nếu thông báo chặng B tới sau khi A đã gác, chỉ dùng nó để ngắt B. Thiếu bằng chứng kết thúc hoặc chưa rõ việc chuyển chặng có thành công thì giữ khóa, dừng đợt thử. Trạng thái này chỉ có trong tiến trình mô phỏng. Phải có đối soát bền vững trước khi thử đường dây thật.

## Một cuộc gọi trực tiếp trên Dev · TRAD-219

[ADR-0170](decisions/2026-12-31-direct-voice-dev.md) chỉ cho chủ dự án thử giọng với dữ liệu giả, độc lập với quy trình cuộc gọi nhỡ. Không đổi chuyển hướng SIM, không gọi ra và không ghi thông tin vào hồ sơ thợ. Lượt này dùng luồng âm thanh PCMU hai chiều qua WebSocket. Quy trình SIP và điều kiện nhận cuộc gọi nhỡ trong ADR-0152 vẫn giữ nguyên.

**Người thử** mở mục Telnyx trong 1Password, xem `VOICE_TELNYX_DID` và `VOICE_TELNYX_TEST_PIN`. Chỉ gọi sau khi người vận hành xác nhận đang mở. Nghe lời giới thiệu Dave’s Plumbing và thông báo xử lý giọng qua OpenAI ở nước ngoài. Nếu đồng ý, bấm sáu số trên bàn phím, không bấm #. Gác máy nếu không đồng ý. Chờ “What can I help you with today?” rồi nói thử về việc giả. Không đọc PIN, mã cửa hay thông tin khách. Một cuộc lạ hoặc nhập sai có thể tiêu hết lượt.

**Người vận hành** kiểm tra bản Dev đang nhận 100% lưu lượng và khả năng quay về bản chỉ xác minh. Dùng Node 24 trong thư mục API. Lệnh `node scripts/voice-dev-once.mjs --check` chỉ đọc cấu hình. `--prepare-pin` thêm một trường ẩn chưa tồn tại sau khi đã xác minh ứng dụng, số và project. Mã chỉ có hiệu lực với lượt được duyệt. Không dùng lại mã này cho đợt sau.

- Bản Dev chỉ đọc dấu SHA-256 của chuỗi ngẫu nhiên 32 byte dạng base64url qua `VOICE_DIRECT_ARM_SHA256` và hạn kích hoạt tính bằng mili giây Unix qua `VOICE_DIRECT_ARM_UNTIL`, tối đa một giờ. Không đưa khóa nhà cung cấp vào image hay biến triển khai.
- Sau khi kiểm tra trạng thái đóng, truyền chuỗi cấp quyền đúng một lần qua stdin cho `node scripts/voice-dev-once.mjs --arm`. Hủy chuỗi sau đó. Chỉ báo người thử gọi khi thấy `ARMED` và thời điểm hết hạn. Giữ máy trực, có mạng trong suốt lượt. Không thử lại nếu chưa rõ trạng thái. Nếu cần dừng sớm, gửi SIGTERM cho tiến trình giám sát và kiểm tra cuộc gọi đã ngắt trong Telnyx.
- Có tối đa 15 phút để bắt đầu một cuộc. Dev chỉ trả lời khi có tiến trình giám sát chờ và xác nhận đúng cuộc. Tổng thời gian tối đa dự kiến 90 giây, chặng AI tối đa 60 giây và 8 câu trả lời kể cả câu mở đầu. Ngắt được thực thi bằng lệnh của ứng dụng và bộ hẹn giờ dự phòng trên máy vận hành. Sự cố mạng có thể làm chậm việc ngắt. Đối soát trạng thái cuối và cước tại cả hai nhà cung cấp. Không coi dự trù chi phí là trần hóa đơn.
- Khóa và trạng thái chỉ ở bộ nhớ phiên Dev. Khởi động lại làm mất quyền nghe. Không tự cấp lại. Sau khi kết thúc, kiểm tra trạng thái đóng và không tự mở lượt kế tiếp. Nếu cần quay lui, ngắt cuộc đang chạy trước khi chuyển lưu lượng.

## Thử giọng Realtime trực tiếp · TRAD-210

Khi số Úc đang chờ duyệt, có thể kiểm tra một lượt hỏi đáp độc lập bằng [WebSocket Realtime](https://developers.openai.com/api/docs/guides/realtime-websocket). Dùng Node 24 trên máy thử. Nhập dữ liệu giả, không đưa nội dung của khách thật vào bài thử. Lệnh này không cần số điện thoại, SIP, webhook hay quyền truy cập DB.

Mỗi lần chạy, terminal hiện lời giới thiệu AI một lần trước khi nhận đầu vào. Tệp WAV chỉ chứa câu trả lời tiếp theo. Trên đường gọi mô phỏng, lời chào xin phép vẫn có phím nghe lại và từ chối. Khi khách hỏi trực tiếp, trợ lý vẫn nói rõ mình là AI.

Khi nghe thử, kiểm tra trợ lý đáp “No worries” nếu khách xin lỗi, dùng thông tin vừa sửa và chỉ hỏi một điều còn thiếu. Nếu khách đề nghị gửi mã cửa hoặc thông tin thẻ, trợ lý cần nhắc khách giữ kín qua cả điện thoại và chat, rồi đề nghị giúp xin khung giờ với thợ. Thợ xác nhận lịch. Chỉ dùng câu giả định, không đọc mã hay số thẻ thật.

Chạy trong `tradie-kite-api`. Không có `--live`, lệnh chỉ kiểm tra đầu vào trên máy, không đọc khóa hoặc gửi dữ liệu. Dùng một trong các cách sau.

```sh
npm run --silent voice:direct
printf '%s' 'Can I leave a message about a leaking tap?' | npm run --silent voice:direct -- --text
mkdir -p tmp
say -v Karen -o tmp/caller.wav --file-format=WAVE --data-format=LEI16@24000 \
  'Hi, I have a leaking tap in the kitchen. Can I leave a message for the plumber?'
npm run --silent voice:direct -- --wav tmp/caller.wav
```

Hai lệnh cuối dùng giọng máy macOS và WAV PCM16 mono 24 kHz. Có thể thay bằng tệp cùng định dạng từ 0,1 đến 8 giây. Chỉ dữ liệu PCM được gửi. `--text` đọc tối đa 300 byte UTF-8 từ stdin. Nếu cần thử giọng của chính mình trên macOS, `--mic` sử dụng FFmpeg để mở mic mặc định trong 6 giây, kể cả khi kiểm tra ngoại tuyến. Chỉ chạy khi người nói đồng ý và xung quanh không có cuộc trò chuyện riêng tư.

**Gọi API có phí.** Dùng project Voice riêng, có quyền với [gpt-realtime-2.1-mini](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini). Trong `.env.voice`, đặt `VOICE_OPENAI_PROJECT_ID_REF` và `VOICE_OPENAI_API_KEY_REF` trỏ tới hai trường 1Password có tên lần lượt là `VOICE_OPENAI_PROJECT_ID` và `VOICE_OPENAI_API_KEY`. Nếu đã điền trực tiếp mã project trong `VOICE_OPENAI_PROJECT_ID`, mã này được ưu tiên. Khóa hóa đơn, khóa chung và webhook không được dùng ở bước này.

```sh
npm run --silent voice:direct -- --wav tmp/caller.wav --live
```

Mỗi lần chạy gửi một đầu vào và yêu cầu một câu trả lời bằng giọng nói, tối đa 768 token đầu ra và 16 giây âm thanh, hẹn giờ 25 giây. Không tự thử lại. Không bật chép lời đầu vào, công cụ hay truy vết phiên. Lệnh bỏ qua bản chép đầu ra, ghi duy nhất `reply.wav` trong thư mục ngẫu nhiên dưới `tmp/` với quyền đọc/ghi của chủ tệp. Nghe bằng `afplay` với đường dẫn được in, sau đó xóa khi dùng xong. Đối chiếu tổng token với trang Usage. Chi phí hiển thị ước tính ở giá audio chưa trừ credit, gồm cả token văn bản. Đối chiếu sau phản hồi không bảo đảm trần hóa đơn khi có lỗi hoặc mất kết nối.

## Webhook trên GCP Dev

Core chỉ đăng ký hai POST khi `NODE_ENV=development` và `VOICE_VERIFY_WEBHOOKS=1`. Dùng [quy trình lên bản thử](deploy-api-gcp.md) và giữ cấu hình đã ghim trong Secret Manager. Giữ khóa điều khiển cuộc gọi và khóa Realtime ngoài revision này.

| Đường dẫn | Cấu hình và phản hồi |
| --- | --- |
| `/webhooks/voice/telnyx` | Dùng `VOICE_TELNYX_PUBLIC_KEY` và `VOICE_TELNYX_CONNECTION_ID`. Xác minh chữ ký trên byte gốc, thời gian, ứng dụng và sự kiện v2 thuộc nhóm `call.initiated`, `call.gather.ended`, `call.hangup`. |
| `/webhooks/voice/openai` | Dùng `VOICE_OPENAI_WEBHOOK_SECRET` của project Voice để xác minh `realtime.call.incoming`. Đã kiểm tra bằng sự kiện thử của OpenAI trên Dev ngày 31/12/2026. |

Kiểm tra độc lập từng bên. Sự kiện hợp lệ trả `204` và bị loại bỏ. Mỗi lần gửi lại đều phải qua xác minh. Sai chữ ký hoặc sai phạm vi trả `401`, quá 64 KiB trả `413`, định dạng sai trả `415`, thiếu cấu hình trả `503`. Không lưu sự kiện, không tạo phiên, trả lời hay chuyển cuộc gọi. Chỉ gán số khi đã được duyệt và đáp ứng các điều kiện thử ở dưới.

**TRAD-212 · Kiểm tra lại webhook OpenAI.** Trên [trang Webhooks của project Voice](https://platform.openai.com/settings/project/webhooks), chọn endpoint Dev hiện có và gửi thử `realtime.call.incoming`. Nếu dùng [API gửi sự kiện thử](https://developers.openai.com/api/reference/resources/webhooks/methods/test), kiểm tra `status_code` bằng `204`. Trường `success` chỉ cho biết OpenAI đã thực hiện yêu cầu thử. Giữ URL và khóa ký trong hai trường `VOICE_OPENAI_WEBHOOK_URL` và `VOICE_OPENAI_WEBHOOK_SECRET` của mục 1Password dành riêng cho Voice. Khi thay đổi khóa ký, cập nhật cả phiên bản secret mà Core Dev sử dụng rồi thử lại. Không cần tạo endpoint mới để kiểm tra.

## Tự kiểm tra cấu hình đường dây

[Mẫu cấu hình Voice](../tradie-kite-api/.env.voice.example) liệt kê các trường cần kiểm tra. Nếu đã có tệp `.env.voice` thì giữ nguyên. Dùng tham chiếu 1Password cho số điện thoại, đích khôi phục và khóa. Không điền giá trị bí mật trực tiếp. Chạy từ `tradie-kite-api`

```sh
test -e .env.voice || cp .env.voice.example .env.voice
npm run --silent voice:preflight -- --file .env.voice
```

Không truyền `--file` thì lệnh chỉ kiểm tra các biến `VOICE_*` trong môi trường tiến trình. Không nạp `.env` chung, không giải tham chiếu 1Password, không gọi nhà cung cấp. Mã thoát 1 báo thiếu hoặc sai cấu hình, 2 báo sai tham số hoặc không đọc được tệp. Mã 0 chỉ xác nhận đủ trường và các giới hạn hợp lệ. Cấu hình đầy đủ cũng không bật đường gọi.

## Hợp đồng thử nghiệm

| Thành phần | Điều kiện cần giữ khi nối đường dây |
| --- | --- |
| [Quyền nghe](../tradie-kite-api/src/services/missed-call/eligibility.ts) | Một thợ, một hồ sơ, một tổ chức. Cửa sổ đã duyệt và việc đang làm được xác nhận trực tuyến trong vòng 12 giờ kể từ lúc bắt đầu. Lệnh đồng bộ lại không cấp quyền. Nếu việc kết thúc ngoại tuyến, Core chỉ biết sau khi đồng bộ hoặc hết hạn. |
| [Webhook](../tradie-kite-api/src/services/missed-call/ingress.ts) | Bộ mô phỏng kiểm tra cả chặng gọi và mã SIP sau khi xác minh chữ ký. [Core Dev](../tradie-kite-api/src/services/missed-call/dev-ingress.ts) dùng chung trình xác minh, chỉ xác nhận đã nhận sự kiện. Không đưa nội dung vào kho webhook chung. |
| [Chuyển SIP](../tradie-kite-api/src/services/missed-call/transport.ts) | Phím 1 cho phép chuyển. Đích cố định theo project. Mã một lần trong `target_leg_client_state` và `X-Tradie-Session` phải khớp trong 20 giây. Cần kiểm chứng thực tế trường liên kết, chiều cuộc gọi, TLS và SRTP theo [Telnyx Transfer](https://developers.telnyx.com/api-reference/call-commands/transfer-call) và [OpenAI SIP](https://developers.openai.com/api/docs/guides/voice-sip?api=realtime&site_locale=en). |
| [Phiên gọi](../tradie-kite-api/src/services/missed-call/session.ts) | Mỗi lượt do Core cho phép. Bản đề xuất phải hợp lệ và phản hồi phải hoàn tất. Chỉ chấp nhận phím 5 sau bằng chứng đã phát hết đúng phiên bản. Xóa quyền xác nhận khi sửa, ngắt hoặc hết hạn. [Sự kiện Realtime](https://developers.openai.com/api/reference/resources/realtime/server-events) phân biệt sinh xong với rút hết bộ đệm. Cả hai vẫn chưa chứng minh người gọi đã nghe hết. |
| [Lời nhắn](../tradie-kite-api/tests/fixtures/missed-call-store.ts) | Không lưu bản chép, ghi âm hoặc tự tạo khách. Chỉ lưu bản xác nhận và thông báo chung. Xóa chi tiết khi xử lý, đóng tài khoản hoặc hết bảy ngày. Chỉ thợ được chọn khách, địa chỉ, lịch và tạo việc. Đây là kiểm chứng trong DB thử, chưa có migration hoặc tác vụ dọn dẹp trên hệ thống thật. |

## Trước khi mở một đợt thử thật

1. Xác định người được phép dùng SIM và gọi thử, nhà mạng, khung giờ, cách kiểm tra và khôi phục riêng hai đích cũ. Bảo đảm thợ có thể tự trả lời trước. Không tự mua số, sửa SIM hoặc chuyển ngược về SIM đó.
2. Kiểm tra số Telnyx Úc, quyền Realtime của project riêng, tín dụng, thông báo xin phép bằng tiếng Anh Úc và quyền riêng tư. Xác minh riêng cước chuyển hướng của SIM, cước cả hai chặng, lệnh chuyển, phí cố định và thuế. [Bảng giá Voice API](https://telnyx.com/pricing/voice-api) không thay thế báo giá của tài khoản. Số tiền trong bài thử chỉ là số giả lập.
3. Chuẩn bị nơi chạy HTTPS được phép, liên kết đúng hồ sơ và bằng chứng độc lập về chuyển hướng bận hoặc không trả lời. Cần nối điều khiển thật của hai nhà cung cấp, WebSocket, đo mức sử dụng, đồng hồ chặng A, ngắt cả hai chặng và xác nhận đã kết thúc. Cần giữ giới hạn và chống lặp qua lần khởi động lại. Bộ nhớ trong một tiến trình của bài diễn tập chỉ phù hợp với chạy cục bộ.
4. Dùng [phiếu tối đa năm cuộc](decisions/2026-12-30-openai-in-job-voice.md#4-verification-plan), một lần một phiên, tính cả lỗi và từ chối. Dừng nếu không chứng minh được mã liên kết, phím 5 sau phát lại, giới hạn thời gian, chi phí hoặc trạng thái ngắt. Khôi phục từng đích cũ và kiểm tra voicemail. Không ghi số hoặc nội dung vào bằng chứng.
5. Chỉ nối giao diện, thông báo thật và thao tác duyệt tạo việc sau khi đường dây đạt. Cần xét riêng trước khi mời khách thật.
