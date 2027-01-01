# ADR-0184 · Căn hàng ở Today và Job, giữ nguyên nội dung và giao diện hiện có

**Status:** `STATUS: REJECTED`

## Decisions for review

- [ ] Ở **Today → Later today**, căn số điểm dừng và giờ theo dòng đầu của tên việc khi các cột nằm ngang. Giữ cách xếp dọc trên màn hẹp và khi tăng cỡ chữ.
- [ ] Ở **Job**, dùng cùng khoảng cách 8 pt/dp từ đường phân cách đến hàng tiêu đề Notes và Photos. Căn mép phải chữ Edit với Add photo, giữ nguyên diện tích chạm.
- [ ] Giới hạn ở hai chỗ trên. Giữ nguyên nội dung, thứ tự, màu sắc, bảy chủ đề, kiểu chữ, biểu tượng, bản đồ, thanh điều hướng và mọi thao tác.

## Serious impacts

- [ ] Thợ có thể đọc giờ của việc bên cạnh nếu tên dài. Giữ giờ cùng hàng với tên việc tương ứng, cho chữ xuống dòng và kiểm tra khi phóng to.
- [ ] Căn chữ sát lề có thể làm khó chạm. Giữ vùng bấm hiện có, kiểm tra bằng trình đọc màn hình và không để hai thao tác chồng nhau.

## Metadata

- **Date created** 2027-01-02 · TRAD-249
- **Scope of impact** `tradie-kite-app` · iOS và Android · Today và Job
- **Related spec** [Bố cục mobile](../specs/2026-12-25-mobile-construction-style.md) · [So sánh Fieldora](../qa/2027-01-02-fieldora-tradiekite/index.html) · [Minh họa để duyệt](../qa/2027-01-02-mobile-row-alignment/index.html)

## 1. Context & Problem to Solve

Thợ xem việc kế tiếp trong Today, mở Job để ghi chú hoặc chụp ảnh. Cần kiểm tra liệu mắt có thể đi thẳng từ tên việc sang giờ hẹn và tìm hai nút bên phải cùng một mép. Đây là đề xuất về trình bày. Chưa có bằng chứng thợ thao tác nhầm.

Đối chiếu tại `e566b52` và ảnh QA mô phỏng từ `409ecbb` cho thấy hai khác biệt cụ thể.

- [ScheduleCard](../../tradie-kite-app/src/components/jobs/ScheduleCard.tsx) căn giữa theo chiều cao của hàng xem trước. Khi tên hoặc địa chỉ xuống dòng, số và giờ có thể trôi xuống. Jobs đã có cách căn đầu hàng. Chỉ dùng Jobs làm mốc đối chiếu.
- [JobDetailScreen](../../tradie-kite-app/src/screens/jobs/JobDetailScreen.tsx) dùng khoảng trên 12 cho Notes. [JobPhotos](../../tradie-kite-app/src/screens/jobs/JobPhotos.tsx) dùng 8 cho Photos. Edit là nút chữ ngắn căn giữa vùng bấm, còn [Add photo](../../tradie-kite-app/src/screens/jobs/JobPhotoActions.tsx) có nhãn rộng hơn. Mép chữ chưa trùng nhau trong ảnh.

Giữ [phạm vi ra mắt](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [lề Today](complete/2026-12-27-today-active-job-alignment.md), [Option B](2026-12-30-mobile-option-b-app-wide.md), [danh sách gọn](2026-12-30-mobile-compact-lists.md), [thao tác tại công trình](2026-12-30-mobile-field-ux.md) và [Appearance](2027-01-01-mobile-appearance-accent-only-themes.md).

## 2. Proposed Options & Trade-offs

### A · Căn cục bộ ở hai màn (đề xuất)

Áp dụng cách căn hàng sẵn có cho riêng phần xem trước của Today. Giữ độ rộng cột giờ hiện tại. Ở Job, giảm khoảng trên Notes 4 pt/dp và căn nội dung bên trong nút Edit về cuối hàng. Dùng khoảng cách sẵn có. Không sửa kiểu chung của Button, các mục khác dùng chung kiểu với Notes, danh sách Jobs hay lịch Schedule.

Lợi ích dự kiến là các mốc đọc nhất quán hơn. Hàng có tên dài sẽ để thêm khoảng trắng dưới giờ. Khi chữ lớn, ưu tiên xếp dọc, không ép hai cột. Fieldora chỉ gợi ý cách căn hàng. Không lấy hình, thẻ, màu, bóng hay bố cục từ mẫu. Không thu nhỏ bản đồ, di chuyển mục, thêm bước, đổi dữ liệu hoặc sửa luồng.

### B · Giữ nguyên hiện trạng

Giữ cách căn giữa tiết kiệm công kiểm thử. Khi một hàng nhiều dòng hơn hàng bên cạnh, khoảng từ đầu hàng tới giờ vẫn phụ thuộc vào chiều cao của nội dung.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Giữ thứ tự đọc và nhóm thông tin từng việc, nhãn giờ, số thứ tự, tiêu đề Notes và Photos, vai trò nút, nhãn và trạng thái đang lưu. Kiểm tra VoiceOver và TalkBack không đọc lặp số hoặc chuyển nhầm hàng.

### 3.2. Keyboard & Navigation

Giữ thứ tự tiêu điểm, viền báo tiêu điểm, thao tác mở việc, sửa ghi chú và trả tiêu điểm khi đóng bảng chọn ảnh. Kiểm tra bàn phím ngoài, nút quay lại và bàn phím ảo. Không thêm lớp phủ hay phím tắt.

### 3.3. Visual, Cognitive & Motor

Giữ tương phản AA từ 4,5:1 cho chữ thường và 3:1 cho chữ lớn, thành phần điều khiển. Giữ nhãn trạng thái bằng chữ. Không hạ vùng chạm hiện tại, tối thiểu 44 × 44 pt trên iOS và 48 × 48 dp trên Android. Cho phép xuống dòng ở 200%. Giữ Reduce Motion, không thêm chuyển động.

## 4. Verification Plan

- [x] Đối chiếu ảnh đã lưu và mã nguồn. Phân biệt sơ đồ đề xuất với ảnh chụp ứng dụng.
- [ ] Sau duyệt, chụp trước và sau trên cùng dữ liệu iOS và Android. Kiểm tra màn 320, 360 và 390 pt/dp, tên dài, tiếng Anh và Trung giản thể, chữ mặc định và 200%, sáng và tối. Xác nhận chủ đề đã lưu và các bảng màu không đổi.
- [ ] Kiểm tra số và giờ thẳng hàng khi đủ chỗ, không cắt chữ khi xếp dọc. Đối chiếu hai tiêu đề với đường kẻ và mép chữ của hai nút. Thử đang lưu, xung đột ghi chú, ảnh đầy và mất mạng. Xác nhận không đổi lề Jobs, Schedule, bản đồ, dock và thanh vuốt.
- [ ] Thử đọc màn hình, bàn phím và vùng chạm như mục 3. Chạy `npm run type-check`, `npm run lint` và `npm test -- --runInBand` trong app. Ghi rõ phần chưa thử trên thiết bị thật.

## 5. Human Sign-off

- **Decision** `REJECTED`
- **Approver** Được thay bằng [ADR-0185](2027-01-02-mobile-screen-grouping.md) theo xác nhận của chủ sản phẩm ngày 02/01/2027
- **Date approved** Không áp dụng
- **Notes / Attached conditions** Giới hạn ở căn hàng và khoảng cách. Không thay đổi nội dung, màu hoặc theme.
