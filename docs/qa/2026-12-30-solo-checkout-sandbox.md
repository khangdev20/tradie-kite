# Nghiệm thu đăng ký Solo qua Stripe Checkout Sandbox

30/12/2026 · TRAD-175 · Core `d778147` · [Danh mục Solo theo ADR-0154](../decisions/complete/2026-12-30-stripe-sandbox-solo-plan-provisioning-script.md)

**Đạt phần thanh toán và cấp quyền ở Core. Chưa đạt trải nghiệm quay về website.** Safari trên macOS hiển thị Success rồi báo địa chỉ không hợp lệ khi mở `tradiemate://billing/success`. Dù trình duyệt không mở được ứng dụng, Core vẫn nhận webhook và cấp đúng gói. [API hiện tại](../../tradie-kite-api/src/routes/billing/index.ts) chỉ chấp nhận đường dẫn trả về của app.

## Môi trường và cách kiểm tra

- Dùng Core cục bộ, PostgreSQL và Redis riêng. Tạo tài khoản thử qua Better Auth, đặt cờ hoàn tất onboarding bằng tài khoản chủ DB thử. Các lệnh billing dùng phiên đăng nhập thực và quyền DB runtime giới hạn. Không kiểm tra quy trình xét duyệt hồ sơ trong đợt này.
- Dùng danh mục của chính Stripe Sandbox đã cấu hình, kiểm tra chế độ test và đồng bộ giá sáng lập vào DB tạm. Mở Checkout do Core tạo trong Safari riêng tư. Lần đầu dùng [thẻ thử bị từ chối, sau đó thẻ thành công](https://docs.stripe.com/testing) trên cùng trang. Không dùng thẻ thật hoặc lưu thông tin vào Link.
- [Stripe CLI](https://docs.stripe.com/webhooks/test) nhận sự kiện Sandbox. Bộ chuyển tiếp cục bộ chỉ nhận đúng khách thử và chuyển nguyên thân yêu cầu cùng chữ ký đến `POST /webhooks/stripe-billing`. Dùng khóa ký của phiên CLI. Kiểm tra kết quả qua API, bảng `raw_webhooks`, `tradie_subscriptions`, `outbox` và đối tượng Stripe sau khi xử lý bất đồng bộ.

## Kết quả thực tế

| Bước | Quan sát |
| --- | --- |
| Trước khi mua | `GET /api/v1/billing/subscription` trả Free, 30 việc/tháng, Tap to Pay và Xero tắt. |
| Mở Checkout hai lần | `POST /api/v1/billing/checkout-session` trả HTTP 200. Cả hai lần nhận cùng URL. Một phiên `subscription`, `livemode=false`, 1.900 cent AUD/tháng. Core vẫn là Free. |
| Thẻ bị từ chối | Trang hiển thị lỗi thẻ. Stripe trả `card_declined`, hóa đơn chưa thu tiền. Core lưu `INCOMPLETE`, cho quản lý thanh toán nhưng vẫn giữ hạn mức Free. |
| Thử lại thành công | Cùng phiên chuyển sang `complete/paid`. Một hóa đơn đã trả 1.900 cent AUD và một thuê bao `active` đúng giá với số lượng 1. Core trả `SOLO`, bỏ hạn mức việc, bật Tap to Pay và Xero. |
| Đăng ký lần nữa | Core trả HTTP 409 `ALREADY_SUBSCRIBED`. |
| Sai chữ ký và phát lại | Sai chữ ký trả 400. Gửi lại nguyên sự kiện `checkout.session.completed` có chữ ký hợp lệ trả 200. Cùng mã sự kiện chỉ có một dòng, số thông báo thay đổi quyền và trạng thái giữ nguyên. |
| Hẹn hủy cuối kỳ | Đặt `cancel_at_period_end=true` trên Stripe. Core ghi nhận cờ, vẫn giữ quyền Solo. Không chờ đến kỳ tiếp theo. |
| Hủy ngay | Stripe trả `canceled`. Core ghi `CANCELED`, trả Free, 30 việc/tháng, tắt Tap to Pay và Xero. Phát lại sự kiện Checkout thành công cũ vẫn giữ Free. |

Core trả 200 cho **8 sự kiện riêng biệt**. Có 8 mã sự kiện, 8 dòng đã xử lý, không lần xử lý lỗi nào phải thử lại, một dòng thuê bao và 4 sự kiện `entitlements.changed`. Bốn lần phát thông báo tương ứng với thay đổi trạng thái qua các bước, không phải bốn thuê bao.

| Loại sự kiện | Số lần riêng biệt |
| --- | ---: |
| `customer.subscription.created` | 1 |
| `invoice.payment_failed` | 1 |
| `invoice.paid` | 1 |
| `customer.subscription.updated` | 2 |
| `checkout.session.completed` | 1 |
| `invoice.payment_succeeded` | 1 |
| `customer.subscription.deleted` | 1 |

## Giới hạn và dọn dữ liệu

Đã hủy thuê bao, xóa khách thử trên Sandbox và dừng bộ chuyển tiếp, Core, DB và Redis tạm. Giữ sản phẩm và giá chung. Không sửa DB dev/staging hay cấu hình Live. Không lưu URL phiên, chữ ký, khóa hay dữ liệu thẻ trong biên bản.

Chưa kiểm tra trang đăng ký và trang trả về HTTPS trên website, liên kết trên thiết bị di động, webhook công khai của staging, gia hạn thực tế, giá A$29, hoàn tiền, Apple IAP hay Google Play Billing. Khoản khách thanh toán hóa đơn cho thợ qua Stripe Connect thuộc luồng khác.
