# TradieKite · Mức độ hoàn thiện tính năng

**28/12/2026 · App iOS và Android, web, Core API, Business · TRAD-85**

> Đây là ảnh chụp hiện trạng trước khi sửa. Xem [kết quả triển khai 5 đợt và kiểm tra local của TRAD-87](2026-12-28-completeness-verification.md) để đối chiếu lại T1–T10 và các bước còn thiếu trước phát hành.

**Chưa nên mở đăng ký công khai cho Free hoặc Solo.** Tài khoản mới vẫn có thể bị chặn ở Jobs dù hệ thống báo không còn giấy tờ cần bổ sung. Ngay cả khi được kích hoạt thủ công, Free tạo được việc rồi bị chặn khi bắt đầu. Sau khi thu tiền, hai nơi trong app có thể hiển thị số tiền khác nhau.

**Luồng đã chạy được trên máy** là hành trình của một tài khoản Solo thử nghiệm đã kích hoạt, có quyền tracking và tổ chức đã bật GST. Core cho phép xuất bản hồ sơ → tìm qua Find và Smart Match → nhận một yêu cầu → đi đường → dừng chia sẻ vị trí → hoàn thành → lập hóa đơn → ghi tiền mặt → nhận đánh giá. Báo cáo quý ghi nhận đúng mẫu thu và chi. Ca này dùng API cục bộ, có đặt trước các điều kiện và mô phỏng dịch vụ ngoài.

## Quyết định theo hành trình

| Hành trình | Kết luận | Cần đạt trước khi mở |
|---|---|---|
| Người mới tự đăng ký | Bị chặn | Đăng ký và xác minh bằng quy trình thật, có cách duyệt hoặc yêu cầu bổ sung, vào được Today và Jobs sau khi đăng nhập lại. |
| Free làm một việc qua app | Bị chặn | Hoàn tất việc không bắt buộc chia sẻ GPS. Kiểm tra đúng giới hạn đã công bố và có cách thu tiền khả dụng. |
| Solo nhận việc từ web, thu tiền mặt | Qua một phần ở Core | Chốt lịch và địa chỉ, kiểm tra SMS, vị trí nền, gửi chứng từ và đồng nhất số tiền sau khi mở lại app. |
| Báo giá → khách duyệt → job | Chưa chạy được | Tạo và gửi giá, duyệt hoặc từ chối qua link riêng, bấm hai lần chỉ tạo một việc. |
| Gửi hóa đơn → khách tự thanh toán | Chưa chạy được | Có link và QR thật, thanh toán gắn đúng hóa đơn, xác nhận theo kết quả từ Core, có biên nhận. |
| Thu thẻ tại chỗ → nhận tiền | Phải xác minh | Thử Terminal với Stripe test mode, kiểm tra nơi nhận, phí, thất bại, hủy, phát lại webhook và đối soát. |
| Làm việc mất sóng | Giới hạn | Nêu rõ thao tác nào lưu được. Thử mất mạng, tắt app, mở lại, đổi tài khoản, gửi trùng và đối chiếu sau đồng bộ. |
| Chủ doanh nghiệp xem công nợ và thuế | Chưa đáng tin cho mọi trường hợp | Tổng theo khách khớp sổ, không phụ thuộc số dòng được tải. GST nhất quán từ hồ sơ, xem trước, PDF, thu tiền tới báo cáo. |

## Đề xuất thứ tự xử lý

| Thứ tự | Phạm vi | Tiêu chí nghiệm thu |
|---|---|---|
| 1 · P0 | Kích hoạt tài khoản và quyền Free, T1–T3 | Một tài khoản mới đi từ Join tới hoàn tất việc, không cần chỉnh DB. Quyền và giá thống nhất giữa app, web và Core. Không cấp quyền theo dõi vị trí cho Free chỉ để mở bước bắt đầu. |
| 2 · P0 | Số tiền và vòng đời hóa đơn, T4–T7 | Bật hoặc tắt GST đều cho đúng một bộ số. Có cách thay hóa đơn đã void, bảo toàn lịch sử. Sau thu, màn job, khách, hóa đơn, Home và báo cáo thống nhất kể cả trên 50 hóa đơn. |
| 3 · P1 | Hoàn tất phần còn lại của B8 | Ưu tiên báo giá, duyệt qua web, lịch sử khách, đối chiếu chi phí và kỳ báo cáo. Ghi rõ phạm vi ban đầu của B8. Không buộc có OCR hoặc Xero để nghiệm thu riêng phần chi phí. |
| 4 · Trước khi quảng bá và thu tiền | Cổng thanh toán, gửi chứng từ, đồng bộ, lịch, nội dung web | Kiểm tra link, QR và thẻ. Làm rõ cam kết offline, Xero và quyền lợi từng gói. Nếu cần thu hẹp phạm vi, phải chốt quyết định sản phẩm và sửa đồng bộ nội dung công khai. Giữ trang thanh toán mẫu cách ly. |
| 5 · Trước khi mở công khai | Bản staging cố định, 2 tài khoản, 2 tổ chức, 2 nền tảng | Chạy lại các ca cuối báo cáo và lưu bằng chứng theo bản build. Business và các mảng đã hoãn được đánh giá riêng. |

Đây là đề xuất ưu tiên cho các lỗi và phần thiếu. Chưa thay đổi phạm vi đã duyệt, mã sản phẩm, giá, cấu hình phát hành hay dữ liệu từ xa.

## Độ phủ trong Feature Guide

Đối chiếu [Feature Guide](../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md) với [phạm vi Free và Solo](../decisions/2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [thứ tự phát hành](../decisions/2026-12-01-launch-delivery-sequence.md), [B8](../specs/2026-12-05-b8-launch-slices-1-2-trust-and-expenses-tax.md) và [checklist phát hành](../first-launch.md). Khi tài liệu cũ khác quyết định đã duyệt, dùng quyết định mới để đánh giá việc cần phát hành.

66 dòng trong 8 nhóm còn **64 mục** khi gộp C10 vào F6 (Xero), H4 vào E6 và E8 (hồ sơ và tìm thợ). Giữ Join trên app và trên web riêng vì có hai điểm vào và hai cách kiểm tra. Mã A1–H4 là số thứ tự trong từng nhóm của báo cáo này. B8 trong ADR-0015 là ưu tiên phát hành, khác với dòng ảnh B8 trong bảng công việc.

- **Đã nối** · Có đường xử lý chính từ giao diện tới dữ liệu hoặc thao tác đích trong phạm vi hiện hành. Mức này dựa trên mã và các ca thử được nêu rõ, chưa xác nhận sẵn sàng production.
- **Một phần** · Dùng được một đoạn có ích, còn thiếu hành vi hoặc điều kiện trong Guide.
- **Vướng** · Có đường triển khai nhưng một ca chính bị chặn, sai số hoặc mâu thuẫn với quyền và giá cam kết.
- **Bản mẫu** · Chỉ có giao diện, thông báo sắp có hoặc màn mẫu bị chủ động cách ly.
- **Chưa thấy** · Chưa tìm thấy luồng sử dụng trong các thành phần đã rà.

Mỗi mục nhận đúng một trạng thái. Các mục có độ khó và tác động khác nhau. Số lượng chỉ phản ánh độ phủ, không quy đổi thành phần trăm sẵn sàng phát hành.

| Nhóm | Đã nối | Một phần | Vướng | Bản mẫu | Chưa thấy | Tổng |
| --- | --- | --- | --- | --- | --- | --- |
| A · Tài khoản và xác minh | 3 | 5 | 1 | 0 | 0 | 9 |
| B · Công việc và lịch | 2 | 5 | 1 | 0 | 1 | 9 |
| C · Báo giá và hóa đơn | 1 | 4 | 2 | 2 | 0 | 9 |
| D · Thu tiền và nhận tiền | 3 | 3 | 0 | 1 | 3 | 10 |
| E · Trải nghiệm của khách | 4 | 3 | 0 | 2 | 0 | 9 |
| F · Chi phí và báo cáo thuế | 1 | 5 | 0 | 1 | 0 | 7 |
| G · Khách hàng, thông báo và ngoại tuyến | 1 | 4 | 1 | 1 | 1 | 8 |
| H · Website và giá | 1 | 1 | 1 | 0 | 0 | 3 |
| **Tổng** | 16 | 30 | 6 | 7 | 5 | 64 |

## Các ca kiểm tra có thể lặp lại

Dùng API Fastify trực tiếp với PostgreSQL và Redis tạm trên máy. Các đoạn có ghi “theo mã” là kết quả đối chiếu nguồn. Mô phỏng tra ABN, geocoding, push, Twilio, Firestore và PDF khi cần. Dữ liệu dựng trước được nêu từng ca. Không dùng dữ liệu của người dùng thật.

| Mã | Thao tác và điều kiện | Kết quả quan sát | Khi kiểm tra lại |
|---|---|---|---|
| T1 | Đăng ký bằng email, gửi hồ sơ hợp lệ. Dựng hai giấy tờ VERIFIED trong DB, gọi refreshDocumentStatus, đọc onboarding/status và Jobs. | Tạo tài khoản 201, hồ sơ PROFILE_SUBMITTED. Sau đó DOCS_SUBMITTED, blockers rỗng, can_access_app=false, GET /jobs trả 403. Chưa thấy đường bật isOnboarded trong Core ngoài seed. | Nếu phải duyệt thủ công, chứng minh bước duyệt, vai trò, thông báo và thời điểm cấp quyền. Chưa kiểm tra upload hay quy trình vận hành ngoài repo. |
| T2 | Bật quyền truy cập app trực tiếp trong fixture, không có thuê bao. Tạo việc Free qua POST /jobs rồi dùng start-commute như app. Thử riêng đổi thẳng sang IN_PROGRESS. | Tạo 201 UPCOMING. Bắt đầu 403 SUBSCRIPTION_REQUIRED. Đổi thẳng 400 INVALID_JOB_TRANSITION. JobDetail online chỉ đưa hành động đi đường. | Cho phép hoàn tất việc hợp lệ không phụ thuộc tracking. Kiểm tra luôn tài khoản vừa hết hạn Solo và khi từ chối GPS. |
| T3 | Free mặc định tạo 11 việc. Dựng trạng thái hoàn thành để kiểm tra riêng 6 hóa đơn. Dùng owner Free gọi tạo chi phí và xem tax report. | Việc thứ 11 và hóa đơn thứ 6 đều 403. Hạn mức là 10 và 5. Chi phí 201, báo cáo 200. Web ghi 30 việc, xếp chi phí và báo cáo ở Solo. Guide chưa nêu trần 5 hóa đơn. | So sánh danh mục gói, quyền app, Core và checkout. Kiểm tra mốc 30, 31, đổi tháng, gia hạn và điều kiện ưu đãi. |
| T4 | Giả lập ABN có GST, đọc lại hai cờ. Dùng hàm tính thật trên app và API tạo dòng A$100. Chạy lại khi bật GST cho tổ chức. | Cờ trên tradie đúng, tổ chức vẫn tắt. App mặc định hiện A$110, Core lưu A$100 gồm GST A$0. Theo mã, Payment sẽ tính GST A$9.09. Khi tổ chức bật, Core lưu A$110 gồm GST A$10. | Quyết định nguồn GST của tổ chức theo ADR, lưu số đã chốt của từng hóa đơn và hiển thị đúng ở mọi nơi. Không tự động đổi hồ sơ chỉ vì ABN khác. |
| T5 | Dùng tài khoản đã bật thủ công, thiếu ABN, job UPCOMING. Tạo, phát hành, void, tạo lại cho cùng job với khóa mới. | Lần lượt 201 DRAFT, 200 SENT, 200 VOID, 409 INVOICE_ALREADY_EXISTS. Khóa duy nhất theo job vẫn giữ bản void. Trường hợp thiếu ABN được dựng để kiểm tra quy tắc API. | Kiểm tra điều kiện phát hành, sửa sai, giữ số cũ và chống tạo trùng. Xác định cách thay hợp lệ khi đã hủy. |
| T6 | Thu tiền mặt A$110 trên hóa đơn có khách, đọc lại chi tiết, danh sách, khách, job và DB. | Hóa đơn và lịch sử đều PAID, nợ bằng 0. customers.total_spent_cents vẫn 0, là trường app dùng cho Total paid. Job vẫn COMPLETED, giao diện theo mã còn thao tác tạo hóa đơn. | Sổ thu, tổng khách và job phải phản ánh cùng một lần thu. Mở lại dẫn tới hóa đơn đã có. Thử cả tiền mặt, chuyển khoản và thẻ. |
| T7 | Tạo 51 hóa đơn SENT, mỗi hóa đơn A$100 cho một khách. Ở ca khác dựng 28 công việc và đọc trang đầu. | Home, Earnings cùng A$5,100. Danh sách hóa đơn có đủ 51. Khách chỉ trả 50 dòng, tổng A$5,000. Jobs trả 25 việc và có trang tiếp, mã Jobs và Calendar chưa đọc tiếp. | Tính tổng trên toàn bộ giao dịch đủ điều kiện, tách khỏi giới hạn lịch sử. Kiểm tra trang 2, tìm và lọc, kể cả ngày chỉ có việc ngoài trang 1. |
| T8 | Dựng Solo active, đã kích hoạt và có tracking. Xuất bản hồ sơ, tìm và match cùng nghề, vùng. Gửi hai yêu cầu đồng thời cùng khóa rồi nhận việc. | Cả Find và Match thấy hồ sơ. Hai lần gửi 200 cùng mã tham chiếu, một thông báo. Nhận 200 thành UPCOMING, scheduledAt trống. Vùng và giờ mong muốn là thông tin sơ bộ theo ADR. | Phân biệt yêu cầu với lịch đã xác nhận. Kiểm tra hướng dẫn liên hệ, bổ sung giờ và địa chỉ, xem trong Calendar và điều hướng đúng nơi. |
| T9 | Bắt đầu đi đường từ T8, dựng một tọa độ cho phiên, kiểm tra link trước và sau end-commute rồi chuyển trạng thái làm việc. | Bắt đầu 201, khi active có tọa độ, sau kết thúc vẫn HTTP 200 nhưng isActive=false và không có vị trí. Chuyển IN_PROGRESS và COMPLETED đều 200. | Xác minh trên hai điện thoại qua SMS thật, đi nền, hủy, mất mạng và đổi chuyến. |
| T10 | Trên cùng luồng Solo, GST bật, tạo A$110, phát hành, thu tiền mặt, thêm A$11 chi phí có GST, yêu cầu review. | BAS quý có A$10 thu, A$1 đầu vào, A$9 chênh lệch. Chọn năm trả kỳ từ 01/07/2026 và BAS từ 01/10/2026. Review 201, dùng lại link 401. Hai lần trả lời khác nhau cùng 200. | Hiển thị rõ BAS của quý hiện tại. Áp dụng quy tắc trả lời một lần ở Core hoặc chốt lại quy tắc. |

**Ranh giới bằng chứng** · Ca thu tiền dùng API ghi tiền mặt. Trạng thái SENT chỉ cho biết Core ghi nhận phát hành. Chưa có xác nhận khách nhận hóa đơn, được ghi có qua ngân hàng hoặc có dữ liệu trong Xero. Các ca thăm dò chạy ngoài bộ test thường trực, cần chuyển kỳ vọng đã duyệt thành test hồi quy khi sửa lỗi.

## Danh mục 64 tính năng

Cột đối chiếu dẫn đến giao diện, API hoặc nơi xử lý dữ liệu. Với phần chưa thấy triển khai, liên kết trỏ đến nơi liên quan gần nhất. Kết quả thử T1–T10 ở trên nêu rõ phần đã chạy thực tế trên máy.

### A · Tài khoản và xác minh

| Mã | Tính năng | Trạng thái | Đã có và phần còn thiếu | Đối chiếu |
| --- | --- | --- | --- | --- |
| A1 | Welcome | Đã nối | Màn đăng nhập dùng chung lối vào đăng ký và đăng nhập. App mở thẳng Login. Chưa thấy bước giới thiệu riêng ở lần mở đầu như Guide cũ. | [App 22](../../tradie-kite-app/src/app/navigation/AuthNavigator.tsx#L22) · [App](../../tradie-kite-app/src/screens/auth/LoginScreen.tsx) |
| A2 | Join trên app | Vướng | Tạo được tài khoản và nộp hồ sơ. Khi hai giấy tờ đã VERIFIED, không còn mục thiếu nhưng vẫn bị chặn ở Jobs. Xem T1. | [App](../../tradie-kite-app/src/screens/auth/RegisterScreen.tsx) · [Core 310](../../tradie-kite-api/src/services/onboarding.service.ts#L310) · [App 74](../../tradie-kite-app/src/app/navigation/RootNavigator.tsx#L74) |
| A3 | Đăng nhập và lấy lại mật khẩu | Đã nối | Có email, OTP, Apple, Google, lưu phiên, mở khóa sinh trắc học nếu đã bật và đặt lại mật khẩu. Cần thử OTP thật, liên kết mở app và phiên hết hạn trên hai máy. | [App](../../tradie-kite-app/src/screens/auth/LoginScreen.tsx) · [App](../../tradie-kite-app/src/screens/auth/ResetPasswordScreen.tsx) · [App 411](../../tradie-kite-app/src/store/auth.store.ts#L411) · [API](../../tradie-kite-api/src/routes/auth/index.ts) · [Web](../../tradie-kite-web/app/sign-in/sign-in-form.tsx) |
| A4 | ABN | Một phần | Có kiểm tra định dạng, tra cứu và dự phòng xác minh thủ công. Kết quả GST của ABN chưa khớp tổ chức. Ca tài khoản đã được bật thủ công vẫn có thể phát hành khi thiếu ABN. | [App](../../tradie-kite-app/src/screens/auth/ABNScreen.tsx) · [Core](../../tradie-kite-api/src/services/abn.service.ts) · [Core 163](../../tradie-kite-api/src/services/onboarding.service.ts#L163) |
| A5 | Verify | Một phần | Có nộp và theo dõi giấy phép, bảo hiểm. Cần chứng minh đường duyệt cuối, xử lý từ chối, nộp lại và quyền vào app. | [App](../../tradie-kite-app/src/screens/onboarding/DocumentUploadScreen.tsx) · [Core 335](../../tradie-kite-api/src/services/onboarding.service.ts#L335) |
| A6 | Ready for jobs | Một phần | Có checklist theo hồ sơ và giấy tờ. Cần thống nhất trạng thái sẵn sàng với quyền thật, GST, tài khoản nhận tiền và điều kiện nhận yêu cầu. | [App](../../tradie-kite-app/src/screens/profile/ReadinessScreen.tsx) · [App](../../tradie-kite-app/src/screens/profile/ProfileScreen.tsx) |
| A7 | Documents | Đã nối | Có tải ảnh hoặc PDF, lưu riêng tư, xem lại bằng liên kết tạm và xử lý tài liệu nền. Cần kiểm tra R2, OCR và gia hạn trên staging. | [App](../../tradie-kite-app/src/screens/documents/DocumentsScreen.tsx) · [API](../../tradie-kite-api/src/routes/documents/index.ts) · [Worker](../../tradie-kite-api/src/queues/worker.ts) |
| A8 | Nhắc giấy tờ hết hạn | Một phần | Có lịch 60, 30, 7 ngày và thông báo hết hạn. Chưa thấy SMS đủ các mốc. Cảnh báo trong app rộng hơn điều kiện dừng nhận yêu cầu, nhất là police check. | [Core](../../tradie-kite-api/src/services/document-expiry.service.ts) · [Core 24](../../tradie-kite-api/src/services/public-request.service.ts#L24) · [App 202](../../tradie-kite-app/src/screens/documents/DocumentsScreen.tsx#L202) |
| A9 | Tài khoản doanh nghiệp | Một phần | Xem, sửa một phần thông tin, chuyển doanh nghiệp và mở cài đặt nhận tiền. Cần xác nhận logo, địa chỉ và xác thực lại khi đổi ngân hàng. | [App](../../tradie-kite-app/src/screens/profile/AccountScreen.tsx) · [App](../../tradie-kite-app/src/screens/profile/ProfileScreen.tsx) · [App](../../tradie-kite-app/src/screens/profile/PayoutSetupScreen.tsx) |

### B · Công việc và lịch

| Mã | Tính năng | Trạng thái | Đã có và phần còn thiếu | Đối chiếu |
| --- | --- | --- | --- | --- |
| B1 | Today | Đã nối | Có việc đang làm, việc tiếp theo, trạng thái đồng bộ, tiền phải thu và đã thu. Tổng nợ khớp Earnings ở ca 51 hóa đơn. Danh sách phụ gọi 10 việc. | [App 92](../../tradie-kite-app/src/screens/dashboard/DashboardScreen.tsx#L92) · [API](../../tradie-kite-api/src/routes/tradies/handler.ts) |
| B2 | Next job | Đã nối | Có giờ, địa điểm, tên khách và hành động gọi, nhắn tin, chỉ đường, mở chi tiết. Đích chỉ đường phụ thuộc độ chính xác của địa chỉ. | [App](../../tradie-kite-app/src/screens/dashboard/DashboardScreen.tsx) · [App](../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx) |
| B3 | Jobs | Một phần | Có tìm kiếm và nhóm theo ngày, trạng thái. Mới đọc trang đầu, có thể thiếu việc khi lọc. Việc đã thu tiền vẫn hiện COMPLETED trong ca T6. | [App 126](../../tradie-kite-app/src/screens/jobs/JobListScreen.tsx#L126) · [App 22](../../tradie-kite-app/src/services/jobListRead.ts#L22) · [API](../../tradie-kite-api/src/routes/jobs/index.ts) |
| B4 | Job detail | Một phần | Có khách, địa chỉ, liên hệ, ghi chú và trạng thái. Ghi chú phụ thuộc mạng. Thiếu quy trình đầy đủ cho ảnh và vật tư. Job nhận từ web còn chờ chốt lịch. | [App 157](../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L157) · [App 434](../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L434) |
| B5 | Slide to start | Vướng | Solo có quyền tracking bắt đầu được. Free không đi qua được bước bắt đầu trên app khi online vì thao tác này đòi quyền tracking. Xem T2. | [App 278](../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L278) · [API 202](../../tradie-kite-api/src/routes/jobs/index.ts#L202) · [Core 19](../../tradie-kite-api/src/services/job.service.ts#L19) |
| B6 | Mark arrived | Một phần | Kết thúc chuyến thủ công hoạt động, liên kết ngừng trả tọa độ. Chưa thấy tự đến nơi trong bán kính 100 m và SMS lúc đến. | [App 251](../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L251) · [App](../../tradie-kite-app/src/services/location.ts) · [API](../../tradie-kite-api/src/routes/jobs/index.ts) |
| B7 | Tạo việc | Một phần | New và Quick Job có khách, địa chỉ, giờ, mô tả và hàng đợi. Thiếu giá dự kiến và thao tác chốt hoặc đổi lịch sau khi nhận việc trong app. | [App](../../tradie-kite-app/src/screens/jobs/NewJobScreen.tsx) · [App](../../tradie-kite-app/src/screens/jobs/QuickJobScreen.tsx) · [API 325](../../tradie-kite-api/src/routes/jobs/index.ts#L325) |
| B8 | Ảnh trước và sau | Một phần | Có vùng hiển thị ảnh đã có. Chưa thấy chuỗi chụp, nén, gắn vào việc, tải lại sau mất mạng rồi chuyển sang hóa đơn. | [App 543](../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx#L543) · [App](../../tradie-kite-app/src/hooks/useOfflineQueue.ts) |
| B9 | Checklist vật tư | Chưa thấy | Chưa thấy chọn vật tư, ghi lượng dùng và chuyển thành dòng hóa đơn. Có thể thêm dòng thủ công ở màn lập hóa đơn. | [App](../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx) · [App](../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx) |

### C · Báo giá và hóa đơn

| Mã | Tính năng | Trạng thái | Đã có và phần còn thiếu | Đối chiếu |
| --- | --- | --- | --- | --- |
| C1 | Báo giá | Bản mẫu | Quote trên app đang chờ triển khai. Có schema và panel đọc, nhắc báo giá. Thiếu tạo, sửa, gửi, khách duyệt một lần và tạo hoặc xác nhận việc. TRAD-8. | [App 18](../../tradie-kite-app/src/screens/invoices/QuoteScreen.tsx#L18) · [Panel](../../tradie-kite-business/panel/app/dashboard/quotes/page.tsx) |
| C2 | Lập và điều chỉnh hóa đơn | Vướng | Tạo từ job với nhiều dòng và khóa chống gửi trùng. Hủy được nhưng lập lại trên cùng job bị 409. Tạo offline đang bị chặn có chủ đích. Xem T5. | [App 238](../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L238) · [Core 101](../../tradie-kite-api/src/services/invoice-write.service.ts#L101) · [DB 15](../../tradie-kite-api/src/db/schema/invoices.ts#L15) |
| C3 | GST | Vướng | Với tiền công A$100, app dự tính A$110, Core lưu A$100 khi tổ chức chưa bật GST. Màn thu tiền còn tự chia 11. Xem T4. | [App 127](../../tradie-kite-app/src/screens/invoices/InvoiceScreen.tsx#L127) · [App 4](../../tradie-kite-app/src/utils/gst.ts#L4) · [Core 77](../../tradie-kite-api/src/services/invoice-write.service.ts#L77) · [App 189](../../tradie-kite-app/src/screens/invoices/PaymentScreen.tsx#L189) |
| C4 | Tax invoice và PDF | Một phần | Có dòng hàng, tổng, liên kết PDF riêng tư. Mẫu luôn ghi TAX INVOICE, GST 10%, chỉ hiện ABN nếu có và lấy ngày tạo PDF. Cần dùng đúng dữ liệu lúc phát hành. | [Core 29](../../tradie-kite-api/src/services/pdf.service.ts#L29) · [API 357](../../tradie-kite-api/src/routes/invoices/index.ts#L357) |
| C5 | Chữ ký | Đã nối | Có thu và lưu chữ ký, xếp hàng khi mất mạng, từ chối hóa đơn bị khóa. Cần thử ngắt mạng, tắt hẳn app rồi đồng bộ lại. | [App](../../tradie-kite-app/src/screens/invoices/SignatureScreen.tsx) · [App](../../tradie-kite-app/src/hooks/useOfflineQueue.ts) · [Core 131](../../tradie-kite-api/src/services/invoice-write.service.ts#L131) |
| C6 | Danh sách và chi tiết hóa đơn | Một phần | Có tải tiếp, tìm, lọc và xem từng dòng. Đã có phần hiển thị của TRAD-12. Thiếu sự kiện khách đã xem, cần đối chiếu tổng với Customer Detail. | [App 52](../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx#L52) · [App](../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx) · [API](../../tradie-kite-api/src/routes/invoices/index.ts) |
| C7 | Tiền phải thu và nhắc nợ | Một phần | Có nợ, ngày quá hạn, chia sẻ thủ công. Chưa gộp báo giá chờ trả lời, chưa có gửi nhắc theo từng khách kèm bằng chứng giao nhận. | [App](../../tradie-kite-app/src/screens/invoices/InvoiceListScreen.tsx) · [App](../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx) |
| C8 | Snap a docket | Bản mẫu | Màn xem trước. Chưa có luồng nhận ảnh, đọc, người dùng duyệt giá trị chưa chắc chắn và lưu chứng từ thật. | [App 86](../../tradie-kite-app/src/screens/invoices/SnapDocketScreen.tsx#L86) |
| C9 | Gửi hóa đơn | Một phần | PATCH send đổi sang SENT và đặt hạn thanh toán. Chia sẻ thủ công riêng. Chưa có bằng chứng SMS hoặc email chứa link thanh toán được giao. | [API 238](../../tradie-kite-api/src/routes/invoices/index.ts#L238) · [App 293](../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx#L293) |

### D · Thu tiền và nhận tiền

| Mã | Tính năng | Trạng thái | Đã có và phần còn thiếu | Đối chiếu |
| --- | --- | --- | --- | --- |
| D1 | Tap to Pay | Đã nối | App có Stripe Terminal, Core có Connect, PaymentIntent và webhook. Chế độ phát triển dùng thiết bị mô phỏng. Cần giao dịch test bằng thiết bị đủ điều kiện và kiểm tra đối soát. | [App 58](../../tradie-kite-app/src/services/stripeTerminal.ts#L58) · [API](../../tradie-kite-api/src/routes/payments/index.ts) · [Core](../../tradie-kite-api/src/services/stripe-webhook.service.ts) |
| D2 | Payment link | Chưa thấy | Chưa thấy cấp link thanh toán theo hóa đơn, phiên thanh toán cho khách và xử lý kết quả. Link tracking và review có mục đích riêng. | [Core](../../tradie-kite-api/src/services/customer-link.service.ts) · [API](../../tradie-kite-api/src/routes/payments/index.ts) |
| D3 | QR thanh toán | Chưa thấy | Chưa có mã QR mở đúng phiên thanh toán của hóa đơn. Phụ thuộc D2 và D7. | [App](../../tradie-kite-app/src/screens/invoices/PaymentScreen.tsx) · [Web](../../tradie-kite-web/app/pay/page.tsx) |
| D4 | PayID | Chưa thấy | Có đánh dấu chuyển khoản thủ công. Chưa thấy thông tin PayID đi qua hóa đơn và bước xác nhận tương ứng. | [App](../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx) · [API](../../tradie-kite-api/src/routes/payments/index.ts) |
| D5 | Tiền mặt | Một phần | Ghi nhận thành công, hóa đơn sang PAID, số thu đi vào báo cáo, có hàng đợi. Thiếu tính tiền thừa, gửi biên nhận và cập nhật đủ tổng theo khách. | [App](../../tradie-kite-app/src/screens/invoices/PaymentScreen.tsx) · [API](../../tradie-kite-api/src/routes/payments/index.ts) · [App](../../tradie-kite-app/src/hooks/useOfflineQueue.ts) |
| D6 | Chọn cách thanh toán | Một phần | App có thẻ và tiền mặt, chi tiết hóa đơn có ghi nhận thủ công. Thiếu link, QR và phí trước khi xác nhận. | [App](../../tradie-kite-app/src/screens/invoices/PaymentScreen.tsx) · [App](../../tradie-kite-app/src/screens/invoices/InvoiceDetailScreen.tsx) |
| D7 | Trang khách thanh toán | Bản mẫu | Bản build production trả 404 cho /pay theo ADR-0094. Chưa có checkout thật và biên nhận. Giữ chặn đến khi xác minh trạng thái từ Core. | [Web](../../tradie-kite-web/app/pay/page.tsx) · [Web](../../tradie-kite-web/scripts/check-customer-prototypes.mjs) |
| D8 | Minh bạch phí | Một phần | Màn kết quả nêu Stripe thu phí. Chưa cho thấy đủ phí Stripe, phí nền tảng và số thực nhận trước khi thu. | [App 262](../../tradie-kite-app/src/screens/invoices/PaymentScreen.tsx#L262) · [Core](../../tradie-kite-api/src/services/stripe.service.ts) |
| D9 | Thiết lập nhận tiền | Đã nối | Có onboarding Stripe Connect trong app và phương án mở trang Stripe. Cần thử tiếp tục sau gián đoạn và tài khoản bị hạn chế trên staging. | [App](../../tradie-kite-app/src/screens/profile/PayoutSetupScreen.tsx) · [App](../../tradie-kite-app/src/services/stripeConnect.ts) · [API](../../tradie-kite-api/src/routes/earnings/index.ts) |
| D10 | Earnings | Đã nối | Có tổng theo kỳ, lịch sử và thao tác payout. Đã so nợ với Home. Chưa đối chiếu một kỳ chi trả với Stripe thật. | [App](../../tradie-kite-app/src/screens/earnings/EarningsScreen.tsx) · [API](../../tradie-kite-api/src/routes/earnings/index.ts) |

### E · Trải nghiệm của khách

| Mã | Tính năng | Trạng thái | Đã có và phần còn thiếu | Đối chiếu |
| --- | --- | --- | --- | --- |
| E1 | Theo dõi chuyến | Đã nối | Có GPS, link hết hạn sau 4 giờ và bản đồ web. Trong T9 sau khi đến, mở lại link trả trạng thái dừng và không có vị trí. Cần chạy GPS nền thật. | [App](../../tradie-kite-app/src/services/location.ts) · [API 155](../../tradie-kite-api/src/routes/public/index.ts#L155) · [Web](../../tradie-kite-web/screens/TrackPage.tsx) |
| E2 | SMS báo đến | Một phần | Có gửi lúc đi và chia sẻ lại. Cần kiểm tra giao SMS, từ chối nhận tin, trạng thái thất bại và bổ sung thông báo khi đến. | [API](../../tradie-kite-api/src/routes/jobs/index.ts) · [Core](../../tradie-kite-api/src/services/sms.service.ts) |
| E3 | Nhận diện thợ trên trang theo dõi | Một phần | Có thông tin tên và biển số. Chưa đủ ảnh và điểm đánh giá trong dữ liệu dành cho khách đang theo dõi. | [API](../../tradie-kite-api/src/routes/public/index.ts) · [Web](../../tradie-kite-web/screens/TrackPage.tsx) |
| E4 | Guide cho khách | Bản mẫu | Bản hướng dẫn mẫu bị chặn ở /guide và /welcome trong production theo ADR-0094. | [Web](../../tradie-kite-web/app/guide/page.tsx) · [Web](../../tradie-kite-web/app/welcome/page.tsx) |
| E5 | Customer home | Bản mẫu | Trang /home mẫu đã cách ly. Chưa có lịch sử công việc, báo giá, hóa đơn dành cho đúng khách qua link giới hạn quyền. | [Web](../../tradie-kite-web/app/home/page.tsx) |
| E6 | Hồ sơ công khai | Đã nối | Thợ chủ động xuất bản, có vùng phục vụ, giá, điều kiện nhận việc và trang riêng. Đã thử xuất bản rồi tìm lại ở T8. Cần kiểm tra sau khi tắt và khi giấy tờ hết hạn. | [App](../../tradie-kite-app/src/screens/profile/PublicProfileScreen.tsx) · [API](../../tradie-kite-api/src/routes/tradies/public-profile.ts) · [Web](../../tradie-kite-web/screens/PublicProfilePage.tsx) |
| E7 | Book và nhận yêu cầu | Đã nối | Gửi hai lần cùng khóa chỉ tạo một thông báo, chấp nhận thành UPCOMING. Theo thiết kế thợ gọi để chốt thời gian, chưa có lịch tự động. | [Web](../../tradie-kite-web/app/book/JobRequest.tsx) · [Core 152](../../tradie-kite-api/src/services/public-request.service.ts#L152) · [App](../../tradie-kite-app/src/components/jobs/RequestActions.tsx) |
| E8 | Find a Tradie | Đã nối | Tìm theo nghề, khu vực, lọc và bản đồ nối API danh bạ công khai. Hồ sơ thử xuất hiện đúng vùng. Cần thử vị trí thật, tải chậm và khu vực không có kết quả. | [Web](../../tradie-kite-web/app/find/page.tsx) · [API](../../tradie-kite-api/src/routes/public/directory.ts) · [Test 364](../../tradie-kite-api/tests/integration/public-directory.test.ts#L364) |
| E9 | Đánh giá | Một phần | Link 14 ngày sau thanh toán cho gửi đánh giá một lần. Lần thứ hai bị từ chối. App ẩn nút sau khi trả lời nhưng API cho ghi đè câu trả lời. Xem T10. | [App](../../tradie-kite-app/src/screens/reviews/ReviewsScreen.tsx) · [Core 21](../../tradie-kite-api/src/services/customer-link.service.ts#L21) · [Web](../../tradie-kite-web/app/review/page.tsx) · [API 76](../../tradie-kite-api/src/routes/reviews/index.ts#L76) |

### F · Chi phí và báo cáo thuế

| Mã | Tính năng | Trạng thái | Đã có và phần còn thiếu | Đối chiếu |
| --- | --- | --- | --- | --- |
| F1 | Danh sách chi phí | Một phần | Có dữ liệu thật, phân trang và xóa mềm. Chưa có bộ chứng từ ảnh, phân loại và lưu offline đầy đủ như Guide. | [App](../../tradie-kite-app/src/screens/expenses/ExpensesScreen.tsx) · [Core](../../tradie-kite-api/src/services/expense.service.ts) |
| F2 | Thêm chi phí | Một phần | Có nhà cung cấp, số tiền, ngày, lựa chọn GST và khóa chống lặp. Thiếu ảnh, danh mục, gắn job và lưu offline. Phạm vi B8 đầu hẹp hơn Guide. | [App](../../tradie-kite-app/src/screens/expenses/AddExpenseScreen.tsx) · [API 353](../../tradie-kite-api/src/routes/earnings/index.ts#L353) |
| F3 | Tax report | Một phần | Owner chọn kỳ tháng, quý, năm. Phần BAS vẫn tính quý hiện tại. Chưa thấy xuất PDF hoặc CSV năm tài chính. Cần ghi rõ kỳ cho từng số. | [App](../../tradie-kite-app/src/screens/expenses/TaxReportScreen.tsx) · [Core 35](../../tradie-kite-api/src/services/tax-report.service.ts#L35) |
| F4 | BAS | Đã nối | Với tổ chức đăng ký GST, A$10 thu trừ A$1 ở chi phí ra A$9. Khi chưa bật, API trả bas rỗng. Chỉ là ước tính quý theo phạm vi B8. | [Core](../../tradie-kite-api/src/services/tax-report.service.ts) · [App](../../tradie-kite-app/src/screens/expenses/TaxReportScreen.tsx) |
| F5 | Deadlines | Bản mẫu | Màn còn dữ liệu mẫu. Chưa có đầy đủ nguồn hạn thực tế và lịch nhắc 14, 7, 3, 1 ngày. | [App 190](../../tradie-kite-app/src/screens/jobs/DeadlinesScreen.tsx#L190) |
| F6 | Xero, gồm C10 | Một phần | Có OAuth, trạng thái kết nối, ngắt và worker hóa đơn. Chưa tìm thấy nơi phát việc xero-sync khi gửi hoặc thu tiền. Thiếu đồng bộ thanh toán, chi phí và trạng thái thử lại trên app. | [App](../../tradie-kite-app/src/screens/integrations/IntegrationsScreen.tsx) · [API](../../tradie-kite-api/src/routes/integrations/index.ts) · [Worker 67](../../tradie-kite-api/src/queues/worker.ts#L67) |
| F7 | Chia sẻ với kế toán | Một phần | Đang chia sẻ văn bản qua hệ điều hành. Chưa có PDF hoặc liên kết chỉ đọc giới hạn người nhận và thời gian. | [App 135](../../tradie-kite-app/src/screens/expenses/TaxReportScreen.tsx#L135) |

### G · Khách hàng, thông báo và ngoại tuyến

| Mã | Tính năng | Trạng thái | Đã có và phần còn thiếu | Đối chiếu |
| --- | --- | --- | --- | --- |
| G1 | Customers | Vướng | Tạo, sửa, tìm, ghi chú và lịch sử có dữ liệu. Total paid vẫn A$0 sau thu A$110, outstanding chỉ cộng tối đa 50 hóa đơn trong mẫu thử. Xem T6 và T7. | [App](../../tradie-kite-app/src/screens/customers/CustomersScreen.tsx) · [App 461](../../tradie-kite-app/src/screens/customers/CustomerDetailScreen.tsx#L461) · [API 125](../../tradie-kite-api/src/routes/customers/index.ts#L125) |
| G2 | Mời khách | Một phần | Có chia sẻ đường dẫn qua hệ điều hành. Mời SMS riêng còn mẫu, chưa xác minh đồng ý nhận và gửi. Quyết định ADR-0005 còn chờ. | [App 72](../../tradie-kite-app/src/screens/customers/CustomersScreen.tsx#L72) · [App](../../tradie-kite-app/src/screens/profile/InviteScreen.tsx) |
| G3 | Notifications | Một phần | Có danh sách, đánh dấu đã đọc, xử lý yêu cầu nhận việc và push. Chưa đủ sự kiện như khách xem hóa đơn. Cần kiểm chứng giao push khi app đóng. | [App](../../tradie-kite-app/src/screens/notifications/NotificationsScreen.tsx) · [API](../../tradie-kite-api/src/routes/notifications/index.ts) · [App](../../tradie-kite-app/src/services/notifications.ts) |
| G4 | Tùy chọn thông báo | Chưa thấy | Chưa thấy lựa chọn push, SMS, email theo từng loại và cơ chế duy trì thông báo quan trọng theo Guide. | [App](../../tradie-kite-app/src/screens/settings/SettingsScreen.tsx) · [App](../../tradie-kite-app/src/services/notifications.ts) |
| G5 | Knock-off | Bản mẫu | Có giao diện mẫu. Thiếu lưu giờ yên tĩnh, trả lời tự động, ngoại lệ khẩn, tổng kết sáng và thực thi phía máy chủ. | [App 65](../../tradie-kite-app/src/screens/jobs/KnockoffScreen.tsx#L65) |
| G6 | Dữ liệu ngoại tuyến | Một phần | Có hàng đợi cho một số thao tác. Kho Job và Invoice trên máy còn hàm rỗng hoặc tắt. Chưa bảo đảm mở lại app khi mất mạng vẫn xem đủ khách, việc, ảnh và hóa đơn. | [App](../../tradie-kite-app/src/offline/repositories/jobRepository.ts) · [App 64](../../tradie-kite-app/src/offline/repositories/invoiceRepository.ts#L64) |
| G7 | Sync | Một phần | Có hàng đợi theo tài khoản, tự gửi lại và Sync Health. Hỗ trợ tạo việc, đổi trạng thái, ký, ghi tiền mặt. Cần giữ customerId và ánh xạ ID tạm khi đồng bộ việc, thử khởi động lại và đổi tổ chức. | [App](../../tradie-kite-app/src/hooks/useOfflineQueue.ts) · [App](../../tradie-kite-app/src/hooks/useAutoSync.ts) · [API 131](../../tradie-kite-api/src/routes/sync/index.ts#L131) · [App](../../tradie-kite-app/src/screens/settings/SyncHealthScreen.tsx) |
| G8 | Settings | Đã nối | Có giao diện, ngôn ngữ, trợ giúp, quyền riêng tư, đăng xuất và xóa tài khoản. Còn chuỗi tiếng Anh cố định. Xem thêm kiểm tra vòng đời tài khoản bên dưới. | [App](../../tradie-kite-app/src/screens/settings/SettingsScreen.tsx) · [App](../../tradie-kite-app/src/screens/settings/AppearanceScreen.tsx) · [App](../../tradie-kite-app/src/screens/settings/LanguageScreen.tsx) · [App](../../tradie-kite-app/src/screens/profile/useAccountControls.ts) |

### H · Website và giá

| Mã | Tính năng | Trạng thái | Đã có và phần còn thiếu | Đối chiếu |
| --- | --- | --- | --- | --- |
| H1 | Landing và For tradies | Một phần | Trang chạy được. Nút cửa hàng còn dẫn đến Join. Một số nội dung quảng bá báo giá, ảnh offline, link Apple Pay vượt quá luồng thực tế. Cấu hình domain chia sẻ còn thiếu. | [Web 721](../../tradie-kite-web/app/%28landing%29/page.tsx#L721) · [Web](../../tradie-kite-web/app/for-tradies/page.tsx) |
| H2 | Join trên web | Đã nối | Đã chuyển từ waitlist sang đăng ký, OTP và onboarding có ghi nhận đồng ý. Cần qua T1 để thực sự dùng Jobs. Biểu mẫu Team riêng còn xác nhận cục bộ. | [Web](../../tradie-kite-web/app/join/JoinWizard.tsx) · [Web 427](../../tradie-kite-web/components/stitch/HomepageInteractive.tsx#L427) |
| H3 | Ưu đãi và hạn mức | Vướng | Trang Offer hiển thị giảm 50% còn A$14.50 trong 3 tháng. Landing công bố A$19 sáng lập, A$29 chuẩn. Quyền Free thực thi cũng khác thông tin công khai. Xem T3. | [Web 50](../../tradie-kite-web/app/offer/page.tsx#L50) · [Core 25](../../tradie-kite-api/src/services/entitlement.service.ts#L25) · [App 29](../../tradie-kite-app/src/hooks/useEntitlements.ts#L29) |

## Các luồng bổ sung ngoài 64 mục

Các luồng này bổ sung hoặc cắt ngang nhiều nhóm của Guide. Đánh giá riêng để không tăng số tính năng chỉ vì thêm màn hình.

| Hạng mục | Trạng thái | Ghi nhận | Đối chiếu |
| --- | --- | --- | --- |
| Smart Match | Đã nối | Ưu tiên theo nghề, vùng, độ phù hợp và lịch khả dụng do thợ cấu hình, có so sánh tối đa 3 kết quả. T8 trả đúng hồ sơ thử. Chưa chứng minh chất lượng xếp hạng trên tập lớn, lịch trống chỉ là gợi ý. Kiểm tra múi giờ, ngoài giờ, hồ sơ ẩn và thiếu tọa độ. | [Web 102](../../tradie-kite-web/app/match/MatchClient.tsx#L102) · [Web](../../tradie-kite-web/app/match/MatchResults.tsx) · [API](../../tradie-kite-api/src/routes/public/smart-match.ts) · [Core](../../tradie-kite-api/src/services/match-schedule.ts) |
| Calendar và đổi lịch | Một phần | Có lịch ngày và API reschedule. Calendar bỏ qua việc thiếu scheduledAt, chưa thấy app gọi API đổi lịch cho việc đã nhận. Chốt giờ qua điện thoại có thể khiến lịch trên máy vẫn trống. | [App 143](../../tradie-kite-app/src/screens/calendar/CalendarScreen.tsx#L143) · [App 164](../../tradie-kite-app/src/screens/calendar/CalendarScreen.tsx#L164) · [API 325](../../tradie-kite-api/src/routes/jobs/index.ts#L325) |
| Quyền tài khoản và tổ chức | Đã nối | Có đổi profile, xác thực lại, đăng xuất mọi phiên, yêu cầu xóa và dọn tài liệu nền. Cần thử hai tổ chức, hàng đợi còn việc và tệp R2 lỗi. Xóa tài khoản không tự hủy thuê bao bên nhà cung cấp. | [App](../../tradie-kite-app/src/screens/profile/useAccountControls.ts) · [Core](../../tradie-kite-api/src/services/account-controls.service.ts) · [Core](../../tradie-kite-api/src/services/account-cleanup.service.ts) · [Test](../../tradie-kite-api/tests/integration/phase-2-tenancy.test.ts) |
| Thuê bao Free và Solo | Vướng | Có danh sách gói, checkout, portal, webhook. Cần đồng nhất T3, giá thực, điều kiện giá sáng lập, dùng thử 7 ngày, giới hạn khi hết hạn. Dữ liệu seed có tên gói và mã giá mẫu. | [API](../../tradie-kite-api/src/routes/billing/index.ts) · [Core](../../tradie-kite-api/src/services/billing-webhook.service.ts) · [DB 175](../../tradie-kite-api/src/db/seed.ts#L175) · [App 121](../../tradie-kite-app/src/screens/profile/ProfileScreen.tsx#L121) |
| Hoàn tiền và credit note | Chưa thấy | Hóa đơn chưa thu cho phép void. Sau khi thu có lời hướng dẫn, chưa thấy thao tác hoàn tiền và lập chứng từ điều chỉnh liên kết giao dịch. Cần kiểm tra quy trình hỗ trợ trước khi bật thẻ. | [App 178](../../tradie-kite-app/src/screens/invoices/PaymentScreen.tsx#L178) · [API](../../tradie-kite-api/src/routes/invoices/index.ts) · [API](../../tradie-kite-api/src/routes/payments/index.ts) |
| Thông báo nền và đối soát | Một phần | Có worker tài liệu, webhook inbox, replay, outbox và ghi nhận sự kiện. Chưa chứng minh tiến trình được vận hành liên tục, cảnh báo, thử lại và đối soát sau gián đoạn ở staging. | [Worker](../../tradie-kite-api/src/queues/worker.ts) · [Core](../../tradie-kite-api/src/services/webhook-replay.service.ts) · [Core](../../tradie-kite-api/src/services/outbox.service.ts) · [API](../../tradie-kite-api/src/routes/analytics/index.ts) |
| Trợ năng, giao diện và ngôn ngữ | Một phần | Có theme, giảm chuyển động, bộ thành phần chung và đợt QA thiết bị riêng. Cần xác nhận các luồng thật từ đăng ký tới thu tiền bằng VoiceOver, TalkBack, chữ lớn, mạng yếu và ngôn ngữ phụ. | [App](../../tradie-kite-app/src/screens/settings/AppearanceScreen.tsx) · [App](../../tradie-kite-app/src/screens/settings/LanguageScreen.tsx) · [ADR](../../docs/decisions/complete/2026-12-28-mobile-accessibility-device-qa.md) |

## Business và các mảng đã hoãn

Website doanh nghiệp là add-on riêng. Các luồng dưới đây được rà theo mã, test panel, API và worker. Chưa thực hiện mua website, bật nhà cung cấp hoặc thay đổi DNS. Không tính các mục này vào điều kiện mở Free và Solo.

| Hạng mục | Trạng thái | Ghi nhận | Đối chiếu |
| --- | --- | --- | --- |
| Panel và dữ liệu Core | Một phần | Có phiên, tổng quan, khách, hóa đơn, báo cáo, lịch, review, theo dõi và báo giá đọc hoặc nhắc. Nhiều nút tạo việc, tạo báo giá, xuất báo cáo vẫn ở chế độ mẫu. Kiểm tra tách tổ chức và quyền ghi từng thao tác. | [API](../../tradie-kite-business/panel/server/business-routes.ts) · [Panel](../../tradie-kite-business/panel/lib/queries/facade.ts) · [Panel](../../tradie-kite-business/panel/app/dashboard/page.tsx) |
| Enquiries và Traffic | Một phần | Có nhận yêu cầu, theo dõi truy cập và chuyển yêu cầu thành job Core. Kiểm tra gửi lặp, quyền xem và chống spam công khai. Có giới hạn tần suất, chưa thấy Turnstile cho luồng này. | [API](../../tradie-kite-business/panel/server/routes/public.ts) · [API](../../tradie-kite-business/panel/server/routes/enquiries.ts) · [Core](../../tradie-kite-api/src/services/job-from-enquiry.service.ts) |
| Editor và xuất bản website | Một phần | Có tạo, lưu nháp, publish v2, worker dựng Astro và lưu bản lên R2. Phần Puck mẫu còn tồn tại. Cần xác nhận build lỗi, xem trước, phát hành, quay lui và phục vụ bản thật. | [Panel](../../tradie-kite-business/panel/app/edit-site/Editor.tsx) · [API](../../tradie-kite-business/panel/server/routes/sites.ts) · [Worker](../../tradie-kite-business/worker/src/jobs/build-site.ts) |
| Template, tài sản, tên miền | Một phần | Có API mẫu, checkout, tệp và kiểm tra DNS. Còn bước giới thiệu hoặc chọn mẫu hiển thị dữ liệu mẫu. Chưa thử trọn đường mua, gắn domain và xuất bản với dịch vụ ngoài. | [API](../../tradie-kite-business/panel/server/routes/templates.ts) · [API](../../tradie-kite-business/panel/server/routes/assets.ts) · [API](../../tradie-kite-business/panel/server/routes/domains.ts) |
| Các trang quản trị phụ | Bản mẫu | Payments và Payouts còn phần mẫu, cùng Team, Integrations, Plan, SMS, Digest, Insights và Settings. Kiểm tra từng hành động trước khi bán kèm add-on. Website trên app vẫn báo sắp có. | [Panel](../../tradie-kite-business/panel/app/dashboard/payments/page.tsx) · [Panel](../../tradie-kite-business/panel/app/dashboard/plan/page.tsx) · [Panel](../../tradie-kite-business/panel/app/dashboard/insights/page.tsx) · [App](../../tradie-kite-app/src/screens/profile/WebsiteScreen.tsx) |
| Tạo website với AI | Chờ duyệt | ADR đang chờ duyệt. Chưa đưa vào cam kết phát hành. | [ADR](../../docs/decisions/2026-12-22-ai-assisted-website-drafts.md) |
| Team | Đã hoãn | Có thành viên và lời mời phía quản trị. Chưa chứng minh quy trình dùng chung lịch, phân quyền và thuê bao Team. Mẫu chờ trên web chưa lưu bền vững. | [App](../../tradie-kite-app/src/screens/team/TeamScreen.tsx) · [API](../../tradie-kite-api/src/routes/admin/index.ts) · [Web 427](../../tradie-kite-web/components/stitch/HomepageInteractive.tsx#L427) |
| Voice Agent và Supplies | Đã hoãn | Có cấu hình, nhận cuộc gọi qua Twilio hoặc Vapi và đường tạo nháp job. Tìm vật tư có kết quả mẫu dự phòng. Chưa chạy thử dịch vụ thực. | [App](../../tradie-kite-app/src/screens/voice-agent/VoiceAgentScreen.tsx) · [Core](../../tradie-kite-api/src/services/call-to-job.service.ts) · [App](../../tradie-kite-app/src/screens/supplies/SuppliesScreen.tsx) · [API](../../tradie-kite-api/src/routes/supplies/index.ts) |
| Enterprise, đối tác và marketplace | Đã hoãn | Có màn điều phối, API lead và webhook đối tác ở mức nền tảng. Chưa thấy route marketplace cũ được đăng ký vào app Core. Giữ ngoài đợt Free và Solo. | [Web](../../tradie-kite-web/screens/EnterprisePortalPage.tsx) · [API](../../tradie-kite-api/src/routes/enterprise/index.ts) · [API](../../tradie-kite-api/src/routes/partner/index.ts) · [Core](../../tradie-kite-api/src/services/partner-webhook.service.ts) · [Core](../../tradie-kite-api/src/app.ts) |

## Kiểm chứng kỹ thuật và điều kiện phát hành

**Bản được kiểm tra** · Nhánh dev tại `7cc4118` kèm 208 mục thay đổi sẵn có trong Git. Môi trường macOS, Node 24.14, PostgreSQL 17 và Redis tạm. Dùng Drizzle áp dụng 20 migration Core (0000–0019) và 4 Business (0000–0003) trên DB cục bộ riêng. Không chạy migration từ xa.

| Phạm vi | Kết quả cục bộ |
|---|---|
| TypeScript | Type-check qua ở app, Core, web, panel, worker, sites, Business DB và UI Native. |
| Mobile | Jest 552/552 trong 59 suite. Lint 0 lỗi, 18 cảnh báo. |
| UI Native | Jest 446/446 trong 45 suite. Kiểm tra 32 cặp tương phản qua ở cả 12 bảng màu. |
| Core | Theo biến CI lần đầu qua 343/344. Sau chỉnh biến môi trường thử riêng, qua 344/344 trong 65 suite. Chi tiết bên dưới. |
| Business | API 87/87, worker 13/13, panel 110/110. Lint panel 0 lỗi, 5 cảnh báo. |
| Web | Lint và Next production build qua. Next cảnh báo metadataBase mặc định về localhost. 11/11 ca kiểm tra URL qua trên bản build cục bộ. Bốn trang mẫu trả 404 kể cả khi thêm tham số xem trước. |

**Sai khác CI cần xử lý** · [Cấu hình CI](../../.github/workflows/ci.yml#L96) dùng R2_BUCKET=fixture. [Test URL cũ](../../tradie-kite-api/tests/unit/r2.private-media.test.ts#L22) gắn cứng tradiemate-docs, còn [hàm chuẩn hóa](../../tradie-kite-api/src/config/r2.ts#L42) chỉ bỏ tên bucket đang cấu hình. Chỉ đổi biến môi trường của lần chạy cục bộ sang tradiemate-docs rồi chạy lại `npm run ci:db-tests`. Các suite DB qua và không bỏ qua ca nào. Cần đồng nhất fixture và chạy lại ở cấu hình CI gốc trước khi xác nhận CI xanh. Chưa kết luận đây là lỗi storage production.

**Cách chạy lại** · Trong từng workspace dùng `npm run type-check`, lint nơi có hỗ trợ, `npm test -- --runInBand` cho app, Vitest cho panel, `next build` cho web. Dùng [script kiểm tra trang mẫu](../../tradie-kite-web/scripts/check-customer-prototypes.mjs) trên bản build cục bộ, lần này chỉ đổi cổng trong bản sao tạm. Chuẩn bị DB riêng và role theo CI cho bộ tích hợp. Không chạy bộ ghi thử vào DB dùng chung.

### Bộ test liên quan theo nhóm

Các bài dưới đây đã có trong repo. Mỗi bài chỉ chứng minh hành vi mà bài đó kiểm tra. Cột cuối là phần cần khóa bằng test hồi quy hoặc ca staging riêng.

| Nhóm | Bài kiểm tra hiện có | Khoảng trống cần bổ sung |
|---|---|---|
| A · Tài khoản | [Đăng nhập](../../tradie-kite-api/tests/unit/auth.otp.test.ts), [hồ sơ](../../tradie-kite-api/tests/unit/onboarding.complete-profile.test.ts), [giấy tờ](../../tradie-kite-app/__tests__/screens/documentsUpload.test.tsx), [phân quyền](../../tradie-kite-api/tests/integration/phase-2-tenancy.test.ts) | T1 từ đăng ký tới lần mở Jobs đầu tiên, không dựa vào tài khoản seed. |
| B · Công việc | [Trạng thái job](../../tradie-kite-api/tests/unit/job.service.test.ts), [tạo việc](../../tradie-kite-app/__tests__/screens/newJobUpgrade.test.tsx), [Today](../../tradie-kite-app/__tests__/screens/todayDashboardUpgrade.test.tsx) | T2, T7, nhận việc chưa có lịch, tìm việc trang 2, đổi trạng thái khi mất GPS. |
| C · Hóa đơn | [Route hóa đơn và khách](../../tradie-kite-api/tests/unit/invoices-and-customers.routes.test.ts), [app](../../tradie-kite-app/__tests__/screens/invoiceAndCustomerUpgrade.test.tsx), [phạm vi B8](../../tradie-kite-app/__tests__/screens/b8-slice1-trust.test.tsx) | T4–T6, báo giá, sửa sau khi void và phân biệt đã phát hành với đã giao. |
| D · Thanh toán | [Core](../../tradie-kite-api/tests/integration/phase-1-payments.test.ts), [ghi đã trả](../../tradie-kite-app/__tests__/screens/invoiceMarkPaid.test.tsx), [Connect](../../tradie-kite-app/__tests__/screens/stripeConnectEmbedded.test.tsx) | Kiểm tra tài khoản nhận trên Stripe, thiết bị và phương tiện thanh toán thử được hỗ trợ, nhận webhook lặp, lỗi và hoàn tiền. |
| E · Khách đặt việc | [Danh bạ và yêu cầu](../../tradie-kite-api/tests/integration/public-directory.test.ts), [Smart Match](../../tradie-kite-api/tests/unit/smart-match.test.ts), [vị trí](../../tradie-kite-app/__tests__/services/location.test.ts) | T8–T10 trên hai máy, gửi SMS và push, hết hạn link, không cho ghi đè phản hồi. |
| F · Chi phí và thuế | [Core](../../tradie-kite-api/tests/integration/earnings-expenses.test.ts), [chi phí](../../tradie-kite-app/__tests__/screens/expenses.test.tsx), [thuế](../../tradie-kite-app/__tests__/screens/taxReport.test.tsx) | T4 và T10 qua mốc đổi quý, đổi năm, tổ chức tắt GST, thử quyền thành viên. |
| G · Khách và đồng bộ | [Khách](../../tradie-kite-api/tests/integration/customers.test.ts), [đồng bộ](../../tradie-kite-api/tests/integration/sync-rules.test.ts), [thông báo và ký](../../tradie-kite-app/__tests__/screens/notificationsSignature.test.tsx) | T6–T7, giữ liên kết khách sau offline và sự cố giữa lúc đồng bộ. |
| H · Giá và web | [Quyền sử dụng](../../tradie-kite-api/tests/unit/entitlement.service.test.ts), [trang mẫu](../../tradie-kite-web/scripts/check-customer-prototypes.mjs) | T3 qua toàn bộ trang giá, đăng ký, checkout, hóa đơn thuê bao và quyền hiệu lực. |
| Business | [Panel](../../tradie-kite-business/panel/server/test/facade-routes.test.ts), [xuất bản](../../tradie-kite-business/panel/server/test/publish.test.ts), [worker](../../tradie-kite-business/worker/test/phase-2-publish.test.ts) | Xem site đã xuất bản trên domain thử, xác minh quay lui và nhận yêu cầu vào đúng tổ chức. |

### Các bước cần có bằng chứng staging

- [ ] Chốt một bản sạch có SHA, phiên bản app, migration, phương án quay lui và kết quả build. Không suy từ trạng thái ticket sang mức hoàn thiện.
- [ ] Thực hiện T1–T3 với tài khoản mới và tài khoản hết hạn. Kiểm tra OTP thật, quyền của hai tổ chức, đổi hồ sơ, đăng xuất mọi phiên, xóa tài khoản, dọn tệp và quy trình hủy thuê bao (TRAD-11, TRAD-13).
- [ ] Thực hiện T4–T7 trên hai nền tảng, gồm GST bật và tắt, tiền mặt, thu trùng, lỗi mạng, PDF, void, đối soát và lịch sử khách (TRAD-12).
- [ ] Thực hiện T8–T10 giữa trình duyệt di động và app. Kiểm tra link tách quyền, hết hạn, thu hồi, SMS thực, chống spam và push khi app đã đóng (TRAD-9, TRAD-10).
- [ ] Hoàn tất yêu cầu → báo giá → duyệt một lần → việc → hóa đơn → thanh toán thành công, thất bại, hủy, webhook lặp → biên nhận. Xác nhận Stripe test mode ghi đúng tài khoản thợ, phí nền tảng 0% theo phạm vi đã duyệt và sổ chỉ ghi một lần (TRAD-8, TRAD-14).
- [ ] Thử mất sóng, tắt và mở lại, kiểm tra lịch worker, hàng đợi lỗi và cách khôi phục. Kiểm tra VoiceOver, TalkBack, chữ 200%, giảm chuyển động và điều hướng khi lỗi với dữ liệu thử. Lưu bằng chứng đã che thông tin cá nhân.

### Tài liệu quyết định dùng khi đối chiếu

- [Quy tắc GST theo tổ chức](../decisions/complete/2026-12-05-phase-3-pricing-contracts-partner-foundation.md), [phần đã nối của app](../decisions/2026-12-10-app-launch-screens-wiring.md), [Join trên web](../decisions/complete/2026-12-13-web-tradie-join-wiring.md) và [lời mời qua SMS](../decisions/2026-11-28-mobile-invite-screen.md).
- [Find và yêu cầu việc](../decisions/2026-12-23-find-tradie-publication-and-job-requests.md), [Smart Match](../decisions/2026-12-25-smart-match-live-ranking-and-availability.md), [cách ly trang mẫu](../decisions/2026-12-26-isolate-customer-payment-prototypes.md), [link theo mục đích](../decisions/2026-12-26-customer-link-purpose-and-expiry.md) và [quyền tài khoản](../decisions/2026-12-26-account-controls-and-reauthentication.md).
- [Khoảng trống của panel](../specs/2026-12-05-panel-api-gaps-v2.md) và [editor website](../specs/2026-12-05-panel-editor-wiring.md).

**Giới hạn** · Đánh giá dựa trên mã hiện tại và kiểm thử cục bộ. Chưa chạy trọn luồng bằng thiết bị thật, môi trường staging, hệ thống thanh toán hoặc dịch vụ bên ngoài trong lần rà soát này. Các nhận xét về hóa đơn và GST đối chiếu với yêu cầu nội bộ của sản phẩm. Chưa đánh giá tuân thủ pháp lý hay kiểm toán bảo mật.
