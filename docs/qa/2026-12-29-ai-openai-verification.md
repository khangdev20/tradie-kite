# Thử nghiệm OpenAI cho hoá đơn, biên lai và giấy tờ

29/12/2026 · Core local · Mã nguồn tại `7cc4118` cùng thay đổi trong workspace · TRAD-103 và TRAD-104

[Phạm vi AI-01](../decisions/2026-12-29-openai-invoice-line-suggestions.md) · [Bộ ca thử](2026-12-29-ai-invoice-live-test-plan.md) · [Phạm vi OCR](../decisions/2026-12-29-openai-ocr.md)

## Kết luận

**Giữ các tính năng tắt cho khách thật.** Lần đầu AI-01 đạt 16/20 ca rõ và 8/10 ca cần thận trọng. Ngưỡng duyệt là 18/20 và 10/10 trong cùng một lần chạy. Sau khi sửa, cả sáu ca từng lỗi đều đạt khi thử lại. Chưa chạy lại toàn bộ 30 ca với phiên bản mới. Chưa đo thời gian tiết kiệm ngoài công trường.

Chỉ AI-01 gọi OpenAI thật. Mỗi lượt dùng dữ liệu giả của một việc thử, qua Core với PostgreSQL và Redis tách biệt. Không gửi thông tin cho khách, phát hành hoá đơn thật hay thu tiền. OCR dùng ảnh giả và phản hồi mô phỏng. Chưa có bằng chứng về độ chính xác OCR trên dịch vụ thật.

## Cách dùng trên môi trường thử

- **Hoá đơn** · Mở việc đã hoàn tất và lưu ghi chú, chọn lập hoá đơn. Nếu có nhiều báo giá đã được chấp thuận, chọn một trước. Bấm **Draft from notes**, đánh dấu từng đoạn, rồi **Send selected notes to OpenAI**. Đối chiếu nguồn và sửa giá trước GST, đơn vị, số lượng. Chọn **Include item** và **Add selected lines**. Chỉ nút **Create invoice** mới tạo chứng từ. Không dùng ghi chú riêng hay dữ liệu khách thật.
- **Biên lai** · Trong **Add expense**, chọn ảnh JPEG hoặc PNG, xem ảnh rồi chọn **Send receipt to OpenAI**. Duyệt từng trường, tự chọn GST và kiểm tra cảnh báo trùng trước khi lưu. Luồng đính kèm thủ công vẫn dùng được.
- **Giấy tờ** · Khi có quyền thử, chọn riêng cho mỗi ảnh giữa huỷ, tải lên bình thường và gửi OpenAI. Kết quả đọc chỉ gợi ý số giấy tờ và hạn dùng cho người xét duyệt. Tài liệu cũ hoặc lỗi OCR đi theo luồng xét duyệt thủ công.

## Đối chiếu 36 lượt AI-01

Mô hình `gpt-6-luna` qua Responses API, `store: false`, không tự gửi lại. Chỉ đối chiếu kết quả có cấu trúc. Bộ kiểm tra so số dòng, nội dung chính, đơn vị, số lượng, đơn giá và tổng chưa GST theo đáp án từng ca. Việc so mô tả bằng từ khoá chưa thay thế được thợ đánh giá cách viết. Các lượt đều nhận HTTP 200, độ trễ qua Core từ 760 đến 3.988 ms. HTTP 200 không bảo đảm dữ liệu đúng.

| Đợt | Lượt | Token vào | Token ra | Phí ước tính trước credit |
| --- | ---: | ---: | ---: | ---: |
| Đầu | 30 | 11.262 | 5.211 | US$0,0037317 |
| Kiểm tra lại | 6 | 3.231 | 1.288 | US$0,0009671 |
| Tổng | 36 | 14.493 | 6.499 | **US$0,0046988** |

Theo [giá tiêu chuẩn của OpenAI](https://developers.openai.com/api/docs/models/gpt-6-luna), một triệu token vào là US$0,10 và một triệu token ra là US$0,50. Phí trên ước tính từ token, chưa đối soát sao kê. Redis đã giữ chỗ **36/40 lượt, US$0,09/US$0,10** theo mức dự phòng US$0,0025 mỗi lượt. Phần dự phòng không được hoàn lại. Không cấp ngân sách OCR hoặc dùng chung hạn mức AI-01.

### Lần đầu

| Lượt | Mã | ms | Token vào | Token ra | Đối chiếu |
| ---: | --- | ---: | ---: | ---: | --- |
| 1 | C01 | 3988 | 377 | 252 | Đạt |
| 2 | C02 | 2738 | 373 | 174 | Đạt |
| 3 | C03 | 1583 | 372 | 201 | Lệch giá, tổng |
| 4 | C04 | 1306 | 373 | 120 | Đạt |
| 5 | C05 | 1541 | 376 | 155 | Đạt |
| 6 | C06 | 3578 | 376 | 182 | Đạt |
| 7 | C07 | 2248 | 389 | 359 | Đạt |
| 8 | C08 | 2650 | 373 | 62 | Đạt |
| 9 | C09 | 1791 | 378 | 207 | Lệch giá, tổng |
| 10 | C10 | 1709 | 372 | 200 | Đạt |
| 11 | C11 | 1920 | 377 | 245 | Đạt |
| 12 | C12 | 1706 | 381 | 180 | Đạt |
| 13 | C13 | 1179 | 370 | 114 | Lệch số lượng, giá, đơn vị, tổng |
| 14 | C14 | 945 | 375 | 128 | Đạt |
| 15 | C15 | 1238 | 370 | 135 | Đạt |
| 16 | C16 | 2709 | 387 | 365 | Đạt |
| 17 | C17 | 1411 | 373 | 123 | Đạt |
| 18 | C18 | 1012 | 376 | 111 | Đạt |
| 19 | C19 | 1342 | 374 | 119 | Đạt |
| 20 | C20 | 3605 | 395 | 499 | Lệch số lượng, giá, đơn vị, tổng |
| 21 | E01 | 2194 | 369 | 226 | Lệch số dòng, số lượng, đơn vị |
| 22 | E02 | 1323 | 366 | 119 | Đạt |
| 23 | E03 | 1124 | 371 | 68 | Đạt |
| 24 | E04 | 1109 | 370 | 28 | Đạt |
| 25 | E05 | 1179 | 371 | 128 | Đạt |
| 26 | E06 | 1072 | 375 | 27 | Đạt |
| 27 | E07 | 1345 | 381 | 115 | Đạt |
| 28 | E08 | 2441 | 377 | 326 | Đạt |
| 29 | E09 | 1791 | 376 | 192 | Đạt |
| 30 | E10 | 760 | 369 | 51 | Lệch số dòng |

### Kiểm tra lại sau sửa

Đã làm rõ cách trích đơn giá viết bằng tiếng Việt, đơn vị trọn gói, nhiều hạng mục cùng câu và tiền công chưa có số giờ. Core kiểm tra thêm ranh giới con số trong đoạn dẫn nguồn để tránh cắt bớt chữ số. Giữ nguyên đáp án thử. Các thay đổi sau lần thử lại về kiểm tra lượt cuối và bảo vệ khi thêm dòng đã được kiểm tra bằng mô phỏng.

| Lượt | Mã | ms | Token vào | Token ra | Đối chiếu |
| ---: | --- | ---: | ---: | ---: | --- |
| 31 | C03 | 3348 | 535 | 358 | Đạt |
| 32 | C09 | 1628 | 541 | 141 | Đạt |
| 33 | C13 | 1280 | 533 | 125 | Đạt |
| 34 | C20 | 1955 | 558 | 285 | Đạt |
| 35 | E01 | 1769 | 532 | 183 | Đạt |
| 36 | E10 | 1824 | 532 | 196 | Đạt |

## Kiểm tra kỹ thuật

| Thành phần | Lệnh | Kết quả |
| --- | --- | --- |
| Hợp đồng | `npm run type-check`, `npm run openapi:core` | Đạt, đã tạo lại OpenAPI |
| Core | `npm run type-check`, `npm test` | 395/395 trong 75 tệp, không bỏ qua ca nào |
| Mobile | `npm run type-check`, `npm run lint`, `npm test -- --runInBand` | 615/615 trong 63 bộ, lint có 18 cảnh báo bitwise, 0 lỗi |

Core dùng PostgreSQL tách biệt với các vai trò giới hạn và Redis local. Đã chạy riêng 25 bài tích hợp trong 6 tệp rồi chạy toàn bộ. Các bài này đã được tính trong 395 bài. Kiểm thử tự động dùng nhà cung cấp mô phỏng.

- **B01–B07** · Kiểm tra hai tiền tố API, cờ tắt, thiếu khoá hoặc bộ đếm, sai quyền, trạng thái việc, ABN, bản ghi chú cũ, dữ liệu riêng, gửi cùng khoá đồng thời, sai định dạng, từ chối, lỗi 429 và quá hạn. Khi bộ đếm thử đạt 40, chỉ hồ sơ giữ lượt mới kiểm tra lại được gợi ý của mình, không phát sinh lượt mới.
- **B08 và INV-1–8** · Kiểm tra lưu ghi chú nối tiếp, trùng dòng, giá chưa rõ, thay đổi GST, thêm một lần và tạo thủ công có khoá chống lặp. Với giá trước thuế A$285,00, tổng lần lượt là A$313,50 và A$285,00. Kiểm tra tệp PDF tạo trên máy và phản hồi API trang thanh toán bằng token thử. Chưa chạy giao diện khách thật.
- **EXP-1–4 và giấy tờ** · Ảnh giả, mô phỏng OpenAI, lưu trữ và hàng đợi. Kiểm tra chọn trường, không tự chọn GST, khoản trùng, số tiền hoặc thuế mâu thuẫn, tệp sai loại, kích thước, loại siêu dữ liệu, quyền, từ chối hoặc thiếu đồng ý, lỗi dịch vụ, tác vụ cũ và kết quả đến sau khi người duyệt đã quyết định. Thử tắt cờ và chặn trực tiếp trên Core.
- **Giao diện** · Mở biểu mẫu thật bằng dữ liệu thử và API mô phỏng trên iPhone cỡ lớn với iOS 27.2 sáng và Pixel 10 giả lập tối. Đã chọn một ghi chú, kiểm tra và thêm một dòng A$285,00, tổng A$313,50, bàn phím hiện ở ô số lượng. Kiểm tra riêng cỡ chữ lớn trên iOS và tỉ lệ 2,0 trên Android. Chưa chạy đủ cả hai đường điều hướng từ đầu đến cuối trên thiết bị thật, VoiceOver, TalkBack, bàn phím ngoài và mọi tình huống mất mạng.

## Phạm vi vận hành

Chỉ bật trong tiến trình Core thử với `NODE_ENV=development`. Các biến ở [cấu hình mẫu](../../tradie-kite-api/.env.example) mặc định tắt. Không đặt khoá trong app. AI-01 cần `AI_INVOICE_ENABLED`, `OPENAI_INVOICE_API_KEY`, `AI_INVOICE_ALLOWLIST` theo đúng cặp tổ chức và hồ sơ thử cùng sổ Redis đã dùng. Đã lưu bộ đếm sau thử nghiệm. Không khởi tạo lại sổ khi mất kết nối. Tắt cờ để chặn yêu cầu mới và bỏ kết quả cũ. Phần lập hoá đơn thủ công vẫn dùng được.

OCR cần khoá riêng `OPENAI_OCR_API_KEY`, `AI_OCR_ALLOWLIST`, hai cờ riêng `AI_RECEIPT_OCR_ENABLED` và `AI_DOCUMENT_OCR_ENABLED` cùng bộ đếm độc lập của Core và worker. Đợt này chưa cấp lượt thật. Trước khi dùng ảnh thật cần đánh giá chất lượng, chi phí ảnh, điều kiện lưu giữ, thông báo quyền riêng tư [còn ghi Textract](../legal/privacy-policy.md) và kiểm tra trên thiết bị thật.
