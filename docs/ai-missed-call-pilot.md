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
| [Webhook](../tradie-kite-api/src/services/missed-call/ingress.ts) | Chỉ nhận JSON gốc, tối đa 64 KiB. `POST /webhooks/voice/telnyx` kiểm tra chữ ký Telnyx và chặng gọi. `POST /webhooks/voice/openai` kiểm tra chữ ký riêng của project và mã SIP. Cả hai đường dẫn chỉ được đăng ký trong bài diễn tập. Không đưa nội dung vào kho webhook chung. |
| [Chuyển SIP](../tradie-kite-api/src/services/missed-call/transport.ts) | Phím 1 cho phép chuyển. Đích cố định theo project. Mã một lần trong `target_leg_client_state` và `X-Tradie-Session` phải khớp trong 20 giây. Cần kiểm chứng thực tế trường liên kết, chiều cuộc gọi, TLS và SRTP theo [Telnyx Transfer](https://developers.telnyx.com/api-reference/call-commands/transfer-call) và [OpenAI SIP](https://developers.openai.com/api/docs/guides/voice-sip?api=realtime&site_locale=en). |
| [Phiên gọi](../tradie-kite-api/src/services/missed-call/session.ts) | Mỗi lượt do Core cho phép. Bản đề xuất phải hợp lệ và phản hồi phải hoàn tất. Chỉ chấp nhận phím 5 sau bằng chứng đã phát hết đúng phiên bản. Xóa quyền xác nhận khi sửa, ngắt hoặc hết hạn. [Sự kiện Realtime](https://developers.openai.com/api/reference/resources/realtime/server-events) phân biệt sinh xong với rút hết bộ đệm. Cả hai vẫn chưa chứng minh người gọi đã nghe hết. |
| [Lời nhắn](../tradie-kite-api/tests/fixtures/missed-call-store.ts) | Không lưu bản chép, ghi âm hoặc tự tạo khách. Chỉ lưu bản xác nhận và thông báo chung. Xóa chi tiết khi xử lý, đóng tài khoản hoặc hết bảy ngày. Chỉ thợ được chọn khách, địa chỉ, lịch và tạo việc. Đây là kiểm chứng trong DB thử, chưa có migration hoặc tác vụ dọn dẹp trên hệ thống thật. |

## Trước khi mở một đợt thử thật

1. Xác định người được phép dùng SIM và gọi thử, nhà mạng, khung giờ, cách kiểm tra và khôi phục riêng hai đích cũ. Bảo đảm thợ có thể tự trả lời trước. Không tự mua số, sửa SIM hoặc chuyển ngược về SIM đó.
2. Kiểm tra số Telnyx Úc, quyền Realtime của project riêng, tín dụng, thông báo xin phép bằng tiếng Anh Úc và quyền riêng tư. Xác minh riêng cước chuyển hướng của SIM, cước cả hai chặng, lệnh chuyển, phí cố định và thuế. [Bảng giá Voice API](https://telnyx.com/pricing/voice-api) không thay thế báo giá của tài khoản. Số tiền trong bài thử chỉ là số giả lập.
3. Chuẩn bị nơi chạy HTTPS được phép, liên kết đúng hồ sơ và bằng chứng độc lập về chuyển hướng bận hoặc không trả lời. Cần nối điều khiển thật của hai nhà cung cấp, WebSocket, đo mức sử dụng, đồng hồ chặng A, ngắt cả hai chặng và xác nhận đã kết thúc. Cần giữ giới hạn và chống lặp qua lần khởi động lại. Bộ nhớ trong một tiến trình của bài diễn tập chỉ phù hợp với chạy cục bộ.
4. Dùng [phiếu tối đa năm cuộc](decisions/2026-12-30-openai-in-job-voice.md#4-verification-plan), một lần một phiên, tính cả lỗi và từ chối. Dừng nếu không chứng minh được mã liên kết, phím 5 sau phát lại, giới hạn thời gian, chi phí hoặc trạng thái ngắt. Khôi phục từng đích cũ và kiểm tra voicemail. Không ghi số hoặc nội dung vào bằng chứng.
5. Chỉ nối giao diện, thông báo thật và thao tác duyệt tạo việc sau khi đường dây đạt. Cần xét riêng trước khi mời khách thật.
