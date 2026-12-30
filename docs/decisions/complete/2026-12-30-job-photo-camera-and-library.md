# ADR-0150 · Chụp ảnh hoặc chọn từ thư viện khi thêm ảnh vào công việc

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Trong **Job detail → Photos**, bấm **Add photo** mở bảng có **Take photo**, **Choose from library** và **Cancel** trên iOS và Android. Chỉ thêm một ảnh mỗi lần.
- [x] Dùng bộ chọn ảnh và camera của hệ điều hành qua `react-native-image-picker`. Chỉ xin quyền camera sau khi người dùng chọn chụp. Không tự lưu thêm bản sao vào thư viện.
- [x] Nén, kiểm tra ảnh trên thiết bị và dùng lại hàng đợi hiện có. Giữ nguyên hợp đồng API, quyền truy cập, giới hạn 12 ảnh mỗi việc và 3 MiB mỗi ảnh.

## Serious impacts

- [x] Ảnh công trình có thể chứa thông tin của khách. Chỉ lấy ảnh người dùng xác nhận, không xin đọc toàn bộ thư viện, không ghi nội dung ảnh vào log hoặc gửi ảnh sang dịch vụ mới.
- [x] Nếu người dùng đổi tổ chức hoặc rời công việc trong lúc mở camera, ảnh có thể vào sai hồ sơ. Ghi nhận chủ thể và việc ngay khi bắt đầu, kiểm tra lại trước khi xếp hàng, bỏ kết quả đã hết hiệu lực.
- [x] Khi mất mạng, tệp tạm của camera có thể biến mất. Lưu dữ liệu ảnh vào bộ nhớ ngoại tuyến hiện có trước khi báo đang chờ đồng bộ. Hủy hoặc từ chối quyền không tạo bản ghi.

## Metadata

- **Date created** 2026-12-30
- **Tracking** TRAD-161
- **Scope of impact** `tradie-kite-app` trên iOS và Android, gồm cấu hình native, chuỗi en-AU và zh-Hans, bộ chọn nguồn ảnh và kiểm thử. Giữ nguyên Documents, onboarding, hóa đơn chi phí và New job.
- **Related spec** [Ảnh công việc và ngoại tuyến](../../TradieMate%20%E2%80%94%20Feature%20Guide%20and%20Product%20Specification.md#group-b-jobs-and-scheduling), [màn chi tiết việc](../../specs/2026-12-25-mobile-construction-style.md), [UI native](../../specs/2026-12-02-ui-native-package.md), [mẫu Job detail](../../design/JobDetail.dc.html).
- **Related decisions** [0015 · Phạm vi](../2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [0054 · Ảnh riêng tư](../2026-12-11-r2-private-media-and-short-lived-invoice-pdf.md), [0114 · Tương tác](2026-12-28-mobile-interaction-polish.md), [0127 · Ngoại tuyến](2026-12-29-offline-subscription-and-review.md), [0145 · Bố cục mobile](../2026-12-30-mobile-option-b-app-wide.md), [0147 · Bằng chứng hoàn tất](2026-12-30-job-completion-proof-api.md).

## 1. Context & Problem to Solve

[JobPhotos](../../../tradie-kite-app/src/screens/jobs/JobPhotos.tsx) đang gọi bộ chọn tài liệu với bộ lọc ảnh. Vì vậy iPhone mở Files và không có lựa chọn chụp tại công trình. [Bài kiểm thử hiện tại](../../../tradie-kite-app/__tests__/screens/designParity.test.tsx) yêu cầu gọi đúng bộ chọn này. App đã có camera quét giấy tờ, nhưng chức năng đó không mở thư viện ảnh.

Ảnh đã chọn cần tiếp tục xem được ngay và đồng bộ sau khi có mạng. [Core](../../../tradie-kite-api/src/routes/jobs/photos.ts) kiểm tra dữ liệu JPEG/PNG, dung lượng và số ảnh. Thay đổi chỉ áp dụng cho cách lấy ảnh của công việc. Không mở rộng luồng nghiệm thu, xuất bản ảnh hay sửa API.

## 2. Proposed Options & Trade-offs

### Option A · Dùng bảng lựa chọn của app và bộ chọn ảnh hệ thống (đã duyệt)

1. Mở [ActionSheet](../../../tradie-kite-app/src/components/shared/ActionSheet.tsx) hiện có. Đóng bảng xong mới gọi camera hoặc thư viện, tránh hai hộp thoại tranh nhau trên iOS. Chặn nhấn lặp khi đang xử lý. Hủy ở bất kỳ bước nào đều trở về đúng việc.
2. **Take photo** mở camera chụp ảnh tĩnh. Android đã khai báo `CAMERA`, nên kiểm tra và xin quyền khi chọn chụp. Nếu bị từ chối hoặc thiết bị thiếu camera, giải thích ngắn gọn và cho phép chọn từ thư viện. Chỉ hướng đến Settings khi cần cấp lại quyền.
3. **Choose from library** mở giao diện chọn một ảnh. Không yêu cầu quyền camera cho nhánh này. Kiểm tra hỗ trợ [Android Photo Picker](https://developer.android.com/training/data-storage/shared/photopicker) trên Android cũ và bật bản tương thích khi cần. Một số máy thiếu Photo Picker có thể chuyển sang Files. Ưu tiên trình chọn ảnh của máy, nếu không có thì báo rõ và giữ lựa chọn chụp. Sửa lời giải thích quyền iOS đang nói app lưu ảnh vào thư viện.
4. Dùng tùy chọn nén, thu nhỏ và định dạng tương thích của [react-native-image-picker](https://github.com/react-native-image-picker/react-native-image-picker#options). Ưu tiên chuyển HEIC/HEIF sang JPEG trên máy. Kiểm tra định dạng bằng dữ liệu thật và dung lượng sau xử lý. Nếu ảnh không đọc được, không chuyển được hoặc vẫn quá lớn, giải thích cách chọn lại. Không đổi đuôi tệp để giả lập chuyển đổi.
5. Tính cả ảnh chờ đồng bộ khi kiểm tra giới hạn. Giữ `snapshotOwner()`, `ADD_JOB_PHOTO`, [bộ nhớ ảnh ngoại tuyến](../../../tradie-kite-app/src/offline/jobPhotos.ts), trạng thái chờ, xem trước và thử lại. Không vô hiệu hóa chọn ảnh cục bộ khi mất mạng.

Thợ có thể dùng ảnh sẵn có hoặc chụp tại chỗ từ cùng một nút. Đổi lại, thao tác có thêm một bước chọn nguồn. Thư viện native cần cập nhật dependency, CocoaPods và build lại hai nền tảng. Không thêm nhà cung cấp dịch vụ, bảng dữ liệu hay chi phí xử lý ảnh từ xa.

### Option B · Tự viết cầu nối thư viện ảnh và dùng lại camera quét tài liệu

Giảm một dependency nhưng phải duy trì mã chọn ảnh, quản lý vòng đời, chuẩn hóa định dạng và xử lý quyền riêng cho hai nền tảng. Camera quét giấy tờ còn gắn với quy trình onboarding. Chi phí bảo trì cao hơn cho một luồng chọn một ảnh.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Giữ tiêu đề Photos và nút Add photo. Gợi ý đọc rõ cả hai nguồn ảnh. Mỗi lựa chọn có vai trò nút, tên riêng, trạng thái bận hoặc vô hiệu hóa khi cần. Dùng chuỗi theo ngôn ngữ ứng dụng.
- Đặt tiêu đề cho bảng chọn, cô lập nội dung phía sau cho VoiceOver và TalkBack. Đọc lỗi, trạng thái chờ đồng bộ và nhãn ảnh theo thứ tự. Không báo lỗi khi người dùng hủy.

### 3.2. Keyboard & Navigation

- Thứ tự tập trung đi từ tiêu đề tới chụp, thư viện và hủy. Hỗ trợ bàn phím ngoài, Enter/Space, Escape, Back trên Android, cử chỉ thoát và nút Cancel. Giữ chỉ báo tiêu điểm và không thêm phím tắt.
- Trả tiêu điểm về Add photo khi hủy hoặc hoàn tất. Nếu vừa thêm ảnh thứ 12 làm nút biến mất, chuyển tiêu điểm về ảnh vừa thêm hoặc tiêu đề Photos. Không để tiêu điểm rơi xuống nội dung nền trong lúc chuyển sang hộp thoại hệ thống.

### 3.3. Visual, Cognitive & Motor

- Dùng token giao diện sáng/tối, tương phản WCAG AA tối thiểu 4,5:1 cho chữ thường và 3:1 cho chữ lớn cùng thành phần tương tác. Vùng bấm tối thiểu 44 × 44 pt, ưu tiên 48 × 48 pt/dp khi làm việc tại công trình.
- Tôn trọng vùng an toàn, chữ lớn, xuống dòng và cuộn khi chật. Có nút hủy rõ ràng, không bắt buộc kéo. Báo lỗi bằng chữ, không chỉ dùng màu. Tôn trọng Reduce Motion của hệ điều hành.

## 4. Verification Plan

- [x] [Test phần ảnh](../../../tradie-kite-app/__tests__/screens/jobPhotos.test.tsx) và [test màn công việc](../../../tradie-kite-app/__tests__/screens/designParity.test.tsx) kiểm tra cả hai nguồn, hủy, từ chối quyền, thiếu camera, nhấn lặp, đổi tổ chức, rời việc và kết quả trả về trễ. Bộ test Documents vẫn chọn được PDF.
- [x] Đã thử JPEG xoay 90°, PNG, HEIC và GIF trên trình mô phỏng. Test tự động kiểm tra tệp hỏng và mốc 3 MiB. Đã mở lại app khi ngoại tuyến và xem ảnh chờ. Trên Android, 6 ảnh đã tải và 6 ảnh chờ làm ẩn nút thêm. API mô phỏng nhận đúng 12 lượt tải sau khi kết nối lại.
- [x] Build Debug iOS Simulator và Android arm64 thành công. Đã tạo bundle production cho cả hai nền tảng. Trong app, `npm run type-check` đạt, `npm run lint` có 0 lỗi và 11 cảnh báo có sẵn, `npm test -- --runInBand` đạt 855/855 test trong 76 bộ.
- [x] Đã mở Photos trên iPhone 13 Pro Max và kiểm tra bảng chọn trên iPhone SE ở cỡ chữ lớn nhất. Đã thử Android Photo Picker, camera ảo, từ chối quyền, Settings, màn 320 dp, chữ 200%, giao diện tối, TalkBack, Tab, Enter, Escape và Back. Đã kiểm tra cây trợ năng iOS và test Reduce Motion. Ảnh kiểm chứng lưu ở TRAD-161.

Khi kiểm thử, lần tải công việc lúc có mạng lại có thể trả danh sách cũ sau khi tải ảnh xong. Màn chi tiết giữ phần ảnh trong lúc làm mới cùng công việc và chỉ dùng kết quả lần tải mới nhất. Trên Android, kiểm tra năm lần khởi động lạnh cho thấy nút Cancel luôn nằm trên thanh điều hướng.

**Giới hạn kiểm chứng** Chưa thử camera và VoiceOver trên iPhone thật, hoặc thiết bị Android đời cũ dùng bản Photo Picker tương thích. Bài thử đồng bộ dùng dữ liệu mẫu và API mô phỏng cục bộ.

## 5. Human Sign-off

- **Decision** `APPROVED`
- **Approver** Người dùng trong phiên làm việc này
- **Date approved** 2026-12-30
- **Notes / Attached conditions** Người dùng xác nhận “Duyệt A, triển khai cả camera và thư viện ảnh”.
