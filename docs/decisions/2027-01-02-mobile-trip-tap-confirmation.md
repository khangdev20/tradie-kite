# ADR-0186 · Dùng chung thanh chia sẻ hành trình cho cả vuốt và chạm

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Ở màn Job có thể chia sẻ hành trình, bỏ nút Start trip riêng. Giữ thanh Slide to share trip và Start work now. Giữ thông tin người nhận cùng cảnh báo chia sẻ vị trí trước khi thao tác.
- [x] Vuốt đủ vẫn khởi hành như hiện tại. Chạm thanh, dùng bàn phím hoặc kích hoạt qua trình đọc màn hình mở cùng hộp xác nhận. Đặt chỉ dẫn ngắn về cách chạm cạnh thông tin chia sẻ.
- [x] Thay riêng cách thực hiện phương án không cần vuốt ở mục 05 của [ADR-0149](2026-12-30-mobile-field-ux.md). Giữ nguyên mọi thanh thao tác khác, màu, theme và điều kiện chia sẻ.

## Serious impacts

- [x] Chạm nhầm có thể làm lộ vị trí của thợ cho khách. Chạm chỉ mở xác nhận. Hủy, vuốt thiếu hoặc ngắt cử chỉ không khởi hành. Giữ kiểm tra lại hồ sơ, công việc và người nhận trước khi gửi, chống kích hoạt trùng.
- [x] Người khó kéo có thể mất cách khởi hành. Cho phép chạm trên chính thanh, có hướng dẫn nhìn thấy được, hỗ trợ kích hoạt bằng công nghệ trợ năng. Giữ cách bắt đầu làm tại chỗ độc lập.

## Metadata

- **Date created** 02/01/2027 · TRAD-254
- **Scope of impact** `tradie-kite-app` · `packages/ui-native` · iOS và Android
- **Related spec** [Bố cục mobile](../specs/2026-12-25-mobile-construction-style.md) · [ADR-0185](2027-01-02-mobile-screen-grouping.md) · [Theo dõi hành trình](complete/2026-12-13-customer-live-tracking-completion.md)

## 1. Context & Problem to Solve

Tại `3903dfd`, [JobDetailScreen](../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx) hiển thị hai cách khởi hành có nhãn khác nhau. Nút Start trip mở hộp thoại, sau xác nhận gọi cùng hàm với thanh vuốt. [SlideAction](../../packages/ui-native/src/components/ds/SlideAction.tsx) hiện không nhận chạm thường khi tắt trình đọc màn hình. Chỉ xóa nút sẽ làm mất cách dùng một chạm cho người khó kéo.

## 2. Proposed Options & Trade-offs

### A · Chạm để mở xác nhận trên chính thanh chia sẻ

Tách thao tác chạm tùy chọn khỏi thao tác kéo thành công. Chỉ bật tùy chọn mới cho chuyến đi đủ điều kiện. Dùng lại hộp thoại có thông tin người nhận. Người dùng có thể hủy hoặc xác nhận bắt đầu chia sẻ. Giữ ngưỡng vuốt, kiểm tra số điện thoại, mất mạng, kết quả SMS và khóa chống gửi lặp. Khi thiếu số, dùng lời giải thích hiện có về liên kết theo dõi. Start work now chuyển thẳng sang làm việc tại chỗ, không chia sẻ hay gửi SMS.

Giao diện bớt một nút. Cách chạm khó tự nhận ra nên bổ sung chỉ dẫn ngắn bằng tiếng Anh và tiếng Trung giản thể. Không thay đổi API, trạng thái lưu, nhà cung cấp hoặc điều kiện quyền theo [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md).

### B · Chỉ dựa vào kích hoạt bằng trình đọc màn hình

Ít thay đổi nhưng bỏ sót người gặp khó khăn khi vuốt mà không bật trình đọc màn hình. Không chọn.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Thanh chia sẻ là một điểm tập trung có vai trò nút. Nhãn nêu thao tác, gợi ý đọc người nhận và việc mở xác nhận. VoiceOver, TalkBack và Switch Control có thể kích hoạt. Không đọc lặp tay nắm. Giữ trạng thái vô hiệu hóa và thông báo kết quả.

### 3.2. Keyboard & Navigation

Thứ tự tiêu điểm đi từ thanh chia sẻ đến Start work now. Duy trì chỉ báo tiêu điểm, hỗ trợ kích hoạt native qua bàn phím. Hộp xác nhận giữ tiêu điểm khi mở, hủy bằng nút hoặc phím hệ thống phù hợp và trả tiêu điểm về thanh khi đóng.

### 3.3. Visual, Cognitive & Motor

Giữ vùng chạm ít nhất 44 × 44 pt trên iOS và 48 × 48 dp trên Android. Kiểm tra chữ 200%, bố cục hẹp, nội dung cuộn, tương phản 4,5:1 cho chữ thường và 3:1 cho chữ lớn cùng điều khiển. Giữ Reduce Motion. Không thêm hiệu ứng.

## 4. Verification Plan

- [x] [Ảnh trước và sau cùng kết quả TRAD-254](../qa/2027-01-02-mobile-trip-tap/index.html) tại `36ebdcc` ngày 02/01/2027. Kiểm tra hiển thị trên iOS 27.2 Simulator và Android 17 Emulator với dữ liệu mẫu, API, GPS và SMS mô phỏng. Có ảnh số bị che, thiếu số, tiếng Anh, tiếng Trung giản thể, Forest sáng và tối, màn 320 dp với chữ 200%.
- [x] Trên Android, chạm chữ hoặc tay nắm mở xác nhận. Hủy hoặc kéo dở không tạo chuyến đi. Vuốt đủ và chạm rồi xác nhận mỗi cách gửi một yêu cầu khởi hành. Start work now chỉ cập nhật trạng thái. Tab đến thanh, Enter và Space mở xác nhận, Back trả tiêu điểm về thanh. Jest kiểm tra kích hoạt qua trợ năng, chống gửi lặp, đổi người nhận và các thanh khác.
- [x] App đạt type-check và 967/967 kiểm thử Jest. Lint báo 0 lỗi và 11 cảnh báo ngoài thay đổi. Thư viện ui-native đạt type-check, 464/464 kiểm thử Jest và kiểm tra tương phản 14 bảng màu.
- [ ] Còn thử tương tác trực tiếp trên iOS, thiết bị thật, bàn phím vật lý, VoiceOver, TalkBack và Switch Control. Chưa thử GPS hoặc SMS thật.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Chủ sản phẩm trong cuộc trò chuyện
- **Date approved** 02/01/2027
- **Notes / Attached conditions** “Duyệt ADR-0186, triển khai”. Giữ hai thao tác và hỗ trợ người không thể vuốt.
