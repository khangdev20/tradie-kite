# ADR-0185 · Áp dụng bố cục Sau cho 48 màn hình TradieKite

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Lấy cột **Sau** của [TRAD-251](../qa/2027-01-02-mobile-screen-gallery/index.html) làm chuẩn nhóm và phân cấp thông tin trên iOS và Android. Phạm vi gồm 48 màn hình, 3 trạng thái bổ sung và các đường dẫn dùng lại chúng. Khi có hiệu lực, quyết định này thay đề xuất hẹp ở [ADR-0184](2027-01-02-mobile-row-alignment.md).
- [x] Chỉ đổi phần trình bày trong `tradie-kite-app`. Giữ nguyên nội dung, điều kiện hiển thị, thao tác và logic, kể cả những gì ảnh mẫu không thể hiện. Dùng màu hiện có theo theme người dùng chọn.
- [x] Giữ dock và thành phần Ready for jobs theo ADR-0145. Đặt chúng trong bố cục mới mà không vẽ lại. Khi thiếu chỗ, xếp dọc thay cho các cột trong ảnh, ưu tiên đọc đủ và thao tác đúng.

## Serious impacts

- [x] Thợ có thể nhìn nhầm giờ, địa chỉ hoặc khách khi hàng đổi chiều cao. Giữ mã việc, điểm dừng, giờ và thao tác trong cùng nhóm. Thử tên dài, chữ lớn, mất mạng và đổi hồ sơ.
- [x] Thợ có thể thu nhầm tiền hoặc xóa nhầm chứng từ. Giữ số tiền, hạn và trạng thái bên đúng chứng từ. Để nút Collect, biên lai và xóa độc lập với vùng mở chi tiết. Giữ xác nhận, khóa chống bấm lặp và giới hạn quyền.
- [x] Người dùng chữ lớn, bàn phím hoặc trình đọc màn hình có thể bỏ sót trường nhập, cảnh báo hay nút cuối trang. Cho nhóm tự tăng chiều cao, giữ nhãn và thứ tự tương tác, tính cả bàn phím, thanh cố định và vùng an toàn.

## Metadata

- **Date created** 2027-01-02 · TRAD-252
- **Scope of impact** `tradie-kite-app` · Auth, Today, Jobs, Invoices, Profile
- **Related spec** [Bố cục mobile](../specs/2026-12-25-mobile-construction-style.md) · [Option B](2026-12-30-mobile-option-b-app-wide.md) · [Danh sách](2026-12-30-mobile-compact-lists.md) · [Nghiệp vụ tại công trình](2026-12-30-mobile-field-ux.md) · [Appearance](2027-01-01-mobile-appearance-accent-only-themes.md)

## 1. Context & Problem to Solve

Người dùng đã duyệt cột Sau tại `cb86783` và yêu cầu giữ nguyên nội dung, màu, theme và logic. Cần kiểm tra một thợ mở lịch, nhận diện việc kế tiếp, liên hệ đúng khách, lập hóa đơn và kiểm tra số tiền còn nợ. Mốc này có ảnh mẫu, chưa có bản React Native của bố cục Sau.

Trong mã hiện tại, [AccountScreen](../../tradie-kite-app/src/screens/profile/AccountScreen.tsx) đặt Earnings và Expenses trong Business & clients. Bản Sau đặt hai mục này trong Money & billing. [AppearanceScreen](../../tradie-kite-app/src/screens/settings/AppearanceScreen.tsx) xếp theme theo từng hàng. Bản Sau dùng hai cột khi đủ chỗ. [ProfileNavigator](../../tradie-kite-app/src/screens/profile/ProfileNavigator.tsx) dùng lại các màn việc, ký và thanh toán. Chỉnh thành phần gốc một lần để mọi lối vào hiển thị nhất quán.

## 2. Proposed Options & Trade-offs

### A · Nhóm theo công việc của từng màn

Dùng View và kiểu trình bày cục bộ, tái sử dụng các thành phần hiện có cho tiêu đề, nền, dòng thông tin và nút. Giữ cây tương tác ổn định khi đổi chiều hoặc cỡ chữ để không mất dữ liệu đang nhập. Chỉ đổi thứ tự trình bày khi mẫu yêu cầu, như hai mục thu chi trong Profile. Không đổi thứ tự dữ liệu, bộ lọc hoặc thứ tự các bước nghiệp vụ.

| Nhóm | Màn | Điểm đối chiếu với cột Sau |
| --- | ---: | --- |
| Công việc và lịch | 10 | Bản đồ, việc đang làm và nút liên hệ cùng nhóm. Căn giờ theo việc, tách yêu cầu và các lịch sau. Nhóm khách, địa chỉ, ghi chú và ảnh theo ngữ cảnh. |
| Hóa đơn và báo giá | 7 | Đặt trạng thái, tiền và kỳ hạn theo chứng từ. Tách hạng mục, tổng, chữ ký và thao tác. Kiểm tra thêm chọn khách báo giá, báo giá đã duyệt, hóa đơn chưa gắn việc. |
| Khách hàng và đội ngũ | 5 | Phân biệt người, vai trò, liên hệ, lịch sử, người được chọn và tin nhắn xem trước. |
| Thu chi và thuế | 5 | Ghép kỳ, tổng và biểu đồ. Tách thông tin thuế, biên lai và điều kiện nhận tiền. Giữ đơn vị, múi giờ và cảnh báo. |
| Hồ sơ và doanh nghiệp | 7 | Phân nhóm menu, hạn mức, gói, tình trạng hồ sơ, giấy tờ, vùng phục vụ và tích hợp. Giữ nguyên kiểm soát quyền và trạng thái khóa. |
| Cài đặt và hỗ trợ | 5 | Gom lựa chọn và trạng thái đang dùng. Giữ đủ bảy theme, lựa chọn hệ thống, xem trước và mọi trang dùng chung SettingsInfo. |
| Đăng nhập và thiết lập | 9 | Ghép trường, hướng dẫn, lỗi và hành động liên quan. Giữ đặt tiêu điểm, bàn phím, đếm ngược, điều khoản và các cách đăng nhập. |

Các khối mới giúp nhận biết nhóm thông tin nhưng tăng chiều cao. Chỉ dùng nền và đường viền khi có tác dụng phân nhóm. Giữ danh sách ảo hóa, phân trang, phần cuối cuộn được và thanh hành động hiện có. Không lấy ảnh chụp làm giao diện hoặc đưa số liệu mẫu vào mã.

Theo [phạm vi ra mắt](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), không mở tính năng, thay API, trạng thái, i18n, dữ liệu lưu, đồng bộ, gói dịch vụ, bản đồ hay nhà cung cấp. Website Add-on và màn công cụ nội bộ nằm ngoài bộ đã duyệt. Không thay mã thư viện giao diện chung hoặc thay màu mặc định toàn hệ thống.

### B · Bọc đồng loạt mọi màn trong một khung

Ít điểm sửa nhưng không tách được thao tác theo từng hóa đơn, có thể lồng vùng bấm và làm hẹp biểu mẫu. Không chọn vì không đạt cách nhóm trong ảnh.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ vai trò tiêu đề, trường, nút, trạng thái chọn và vô hiệu hóa. Không đặt accessible cho khối chứa nhiều nút con. Giữ nhãn, thông báo lỗi và cập nhật động. Ẩn biểu tượng trang trí với trình đọc. Thử VoiceOver và TalkBack theo từng nhóm, từ tên đến giờ hoặc số tiền, rồi tới thao tác của chính dòng đó.

### 3.2. Keyboard & Navigation

Giữ thứ tự tiêu điểm khớp thứ tự đọc, chỉ báo tiêu điểm, phím Back, cách đóng và trả tiêu điểm khi rời bảng chọn. Kiểm tra bàn phím ngoài, bàn phím ảo, vùng cuộn tới lỗi và nút cuối. Không thêm bước, thay route hoặc thay cử chỉ hoàn thành.

### 3.3. Visual, Cognitive & Motor

Dùng token sáng và tối của theme hiện tại cho nền, chữ, đường viền và nhãn. Tương phản WCAG AA tối thiểu 4,5:1 cho chữ thường và 3:1 cho chữ lớn cùng điều khiển. Luôn có chữ hoặc biểu tượng kèm trạng thái. Giữ vùng chạm ít nhất 44 × 44 pt trên iOS và 48 × 48 dp trên Android, không chồng lấn. Cho phép xuống dòng ở 200%, không giới hạn cỡ chữ để khớp ảnh. Tôn trọng Reduce Motion và tùy chọn giảm chuyển động của hệ thống, không thêm hiệu ứng.

## 4. Verification Plan

- [x] Đối chiếu năm nhóm điều hướng và bộ 51 cặp tại `cb86783`. Ảnh cột Sau là mockup, không phải kết quả chạy app.
- [x] Đối chiếu 51 trường hợp trên iOS 27.2 Simulator 390 pt và Android 17 Emulator 360 dp với dữ liệu mô phỏng en-AU. Thử các màn đại diện ở 320 dp, zh-Hans và chữ 200%. Kiểm tra bảy theme sáng và tối trong Appearance, đổi và lưu lựa chọn bằng Jest.
- [x] Thử tên việc dài, danh sách rỗng, từ chối quyền vị trí, trạng thái chưa có Tap to Pay và bàn phím ảo. Trên Android, nhập hạng mục 14,50 AUD trong Invoice. Giá và nút thêm cùng hiện trên bàn phím, tổng sau khi thêm là 15,95 AUD gồm GST. Dừng trước khi tạo hóa đơn.
- [x] Tại `7b32a40`, app đạt `npm run type-check`, `npm run lint` (0 lỗi, 11 cảnh báo ngoài tệp thay đổi) và `npm test -- --runInBand` (966/966, 78 bộ). `npm run check:contrast` trong `packages/ui-native` đạt 33 cặp trên cả 14 bảng màu.
- [ ] Kiểm tra trên thiết bị thật với VoiceOver, TalkBack, bàn phím ngoài, tải chậm, lỗi, mất mạng, đồng bộ, đổi hồ sơ, ký và vuốt. Android hiển thị bản đồ và điểm đánh dấu với tọa độ mẫu. Trên iOS mới kiểm tra trạng thái thiếu bản đồ. Chưa xác minh tuyến đường thật.

[Báo cáo TRAD-252](../qa/2027-01-02-mobile-screen-grouping/index.html) · 02/01/2027 · 102 ảnh của 51 trường hợp trên hai nền tảng và 41 ảnh bổ sung. Dùng bản Debug cục bộ với mã React Native và API mô phỏng. Kết quả này không xác nhận Dev, staging hay phát hành.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ sản phẩm trong cuộc trò chuyện
- **Date approved** 2027-01-02
- **Notes / Attached conditions** “Duyệt ADR-0185, triển khai toàn bộ”. Chủ sản phẩm đã duyệt bản Sau ngày 02/01/2027 và yêu cầu áp dụng toàn app, giữ nguyên nội dung, màu, theme và logic hiện tại.
