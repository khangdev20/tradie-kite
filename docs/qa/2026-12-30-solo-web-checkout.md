# Đăng ký Solo trên website qua Stripe Sandbox

30/12/2026 · TRAD-177 · [ADR-0155](../decisions/2026-12-30-solo-web-stripe-and-native-iap.md) · Đăng nhập `602acc7` · Core `0a8b96a` · Trang quản lý `f9115da`

**Đạt trên HTTPS cục bộ.** Từ bảng giá, người dùng chọn **Review Solo**, đăng nhập bằng tài khoản đã hoàn tất hồ sơ, kiểm tra giá rồi chủ động chọn **Continue to Stripe**. Sau khi có quyền Solo, cùng trang `/billing` hiển thị **Manage subscription**.

## Giao dịch Sandbox đã thực hiện

Dùng Chromium với bản build Next.js, Core, PostgreSQL và Redis cục bộ riêng. Dùng HTTPS cho web và Core trên hai cổng khác nhau. Tạo tài khoản thử bằng Better Auth và đặt trạng thái đã duyệt cho hồ sơ trong DB tạm. Dùng giá sáng lập đã có trong [danh mục Sandbox](../decisions/complete/2026-12-30-stripe-sandbox-solo-plan-provisioning-script.md). Stripe CLI chuyển tiếp các sự kiện của khách thử tới `/webhooks/stripe-billing` với thân gốc và chữ ký. Xem [hướng dẫn thẻ thử của Stripe](https://docs.stripe.com/testing) và [kiểm thử webhook](https://docs.stripe.com/webhooks/test).

| Thao tác | Quan sát |
| --- | --- |
| Mở từ bảng giá rồi đăng nhập bằng email | Trở lại `/billing`, đúng tài khoản, Free và A$19/tháng. Đăng nhập không tự mở Checkout. |
| Mở Checkout và chọn Back | Stripe đưa trình duyệt về `/billing?return=cancel` qua HTTPS. Trang giữ Free và cho tiếp tục đúng phiên cũ. |
| Dùng thẻ thử bị từ chối | Stripe hiển thị lỗi. Core ghi `INCOMPLETE`, API vẫn trả Free. Quay lại web, bấm **Resume checkout** và xác nhận ID phiên không đổi. |
| Dùng thẻ thử thành công | Đúng một phiên Checkout, `complete/paid`, 1.900 cent AUD. Stripe trả về `/billing?return=success`. Core xác nhận Solo và trang hiển thị ngày thu tiếp theo. |
| Mở Customer Portal | Portal hiển thị đúng thuê bao Solo A$19/tháng. Back đưa về `/billing?return=portal` qua HTTPS. Trang kiểm tra lại quyền. |
| Hủy thuê bao thử qua API Stripe | Webhook cập nhật trạng thái `CANCELED`. **Check again** hiển thị Free. Đã xóa khách thử và dừng môi trường cục bộ. |

Cả **7/7** sự kiện riêng biệt nhận HTTP 200 và được xử lý trong `raw_webhooks`, không có lỗi ghi nhận. Gồm tạo, cập nhật và xóa thuê bao, hóa đơn thanh toán thất bại, thanh toán thành công, hóa đơn đã trả và Checkout hoàn tất. DB có một dòng thuê bao. Không đổi cấu hình Live, DB dev/staging hay tài khoản thật.

## Kiểm thử tự động và khả năng truy cập

- Core đạt `npm run type-check` và `npm test` với 473/473 ca trong 82 tệp. Các ca [tích hợp](../../tradie-kite-api/tests/integration/free-activation.test.ts) dùng PostgreSQL với quyền giới hạn, cookie Better Auth và Stripe mô phỏng. Kiểm tra nguồn gửi, hồ sơ, không nhận giá hoặc URL từ trình duyệt, phiên trùng giữa app và web, thẻ bị từ chối, webhook và cổng quản lý.
- Web đạt `npm run type-check`, `npm run lint`, `npm run build`. Chạy [bộ kiểm thử giao diện](../../tradie-kite-web/scripts/check-web-ux.mjs) trên bản build cuối với Core và đích Stripe mô phỏng, 45/45 ca trên Chromium và 45/45 trên WebKit. Có ca giá A$29, quay lại sau đăng ký, OAuth lỗi, mất mạng, bấm hai lần, đổi hồ sơ, hết phiên, sai đường dẫn và webhook đến chậm. Cổng của `WEB_APP_URL` khi build và lúc chạy phải khớp với `WEB_TEST_ORIGIN` để kiểm tra ảnh chia sẻ trang chủ.
- Kiểm tra cây truy cập bằng Playwright `ariaSnapshot()`, vai trò liên kết và nút, một `h1`, vùng báo trạng thái, tiêu điểm về tiêu đề sau khi Stripe trả về, kích hoạt bằng Enter, nút mua cao ít nhất 48 px, không tràn ngang ở 320 px với chữ 200% và chế độ giảm chuyển động. Chưa thử bằng trình đọc màn hình thật.

## Phạm vi còn lại trước khi mở bán

- Trên staging, cấu hình `WEB_APP_URL` cùng nguồn HTTPS trên web và Core. Đặt `CORE_AUTH_URL` trỏ tới `/api/auth` của Core, `BETTER_AUTH_URL` và `BUSINESS_PANEL_URL` đúng môi trường. Giữ kiểm tra hồ sơ và dùng khóa Sandbox. Xác minh cookie trên tên miền triển khai và webhook công khai với khóa ký của chính endpoint staging.
- Kiểm tra đường về trên bản app nội bộ bằng thiết bị thật. Lần này không triển khai IAP và không đổi luồng Stripe Connect.
- Chưa thử giá A$29, gia hạn hoặc hoàn tiền trực tiếp với Stripe trong đợt này. Giữ thu ngay theo ADR-0127 trong Sandbox. Nội dung dùng thử 7 ngày trong [điều khoản](../legal/terms-and-conditions.md) cần được chốt trước khi mở bán. Web hiện chỉ chấp nhận khóa Stripe test.
