# ADR-0102 — Phiếu thu gọn trên Today

**Status:** `STATUS: APPROVED`

## Decisions for review

- [x] Thay hai cột tiền của ADR-0099 trên Today bằng một khối hai hàng. Căn nhãn trái và tiền phải, dùng một đường đứt mảnh giữa hai hàng theo phong cách biên lai của Invoice Detail.
- [x] Nhấn Outstanding bằng số lớn hơn. Mỗi hàng có một chevron nhỏ và toàn hàng mở đúng màn hiện có. Giữ Jobs today bên ngoài khối tiền.

## Serious impacts

- [x] Thợ có thể hiểu hai con số là hai phần của cùng một tổng. Giữ nguyên nhãn tiếng Anh, không cộng trừ, tính tỉ lệ hay tô đỏ toàn bộ dư nợ. Outstanding gồm các hóa đơn SENT và OVERDUE ở mọi ngày của doanh nghiệp hiện tại. Collected today chỉ tính tiền đã thu trong ngày.
- [x] Tăng chiều cao có thể đẩy lịch ra khỏi vùng nhìn. Giới hạn chiều cao thông thường khoảng 108 pt cho cả hai hàng, cho phép tăng khi chữ lớn. Giữ việc đang làm hoặc kế tiếp ở vị trí nổi bật nhất.

## Metadata

- **Date created** 2026-12-27
- **Scope** Chỉ phần tiền trong DashboardScreen của app. Giữ API, cách tính, định dạng AUD, luồng điều hướng, Jobs today và Invoices.
- **Related** [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0098](2026-12-27-invoice-detail-receipt.md), [ADR-0099](complete/2026-12-27-today-work-and-money.md), [ADR-0101](2026-12-27-invoices-ledger.md), [Mobile](../specs/2026-12-25-mobile-construction-style.md).

## 1. Context & Problem to Solve

Hai số trên Today có kích thước gần bằng nhau. Nhãn nhỏ, hai số không cùng trục, thiếu dấu hiệu có thể chạm. Người dùng cần đọc nhanh số còn phải thu và phân biệt với tiền đã nhận trong ngày.

## 2. Proposed Options & Trade-offs

Phóng to cả hai cột sẽ thiếu chỗ cho số dài. Dùng hai hàng trên một nền nhẹ theo theme sáng và tối, cách thẻ việc phía trên 16 pt. Không thêm tiêu đề, bóng đổ hoặc hình trang trí. Dùng chữ số cùng độ rộng, căn thẳng hàng theo cạnh phải. Nhãn 15–16 pt, tiền Outstanding 22 pt đậm vừa, tiền Collected today 17 pt. Cả hai nhãn đủ tương phản khi số tiền bằng 0.

```text
Outstanding                  $535.98  ›
- - - - - - - - - - - - - - - - - - - -
Collected today                   $0  ›
```

Outstanding mở Invoices. Collected today mở Earnings trong Profile. Khi thiếu dữ liệu, giữ dấu gạch và đọc Unavailable theo ADR-0099. Nếu số tiền không vừa, cho số xuống dưới nhãn, giữ nguyên độ chính xác.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

Hai nút riêng. Đọc nhãn, số tiền AUD hoặc Unavailable, sau đó gợi ý đích đến. Ẩn chevron và đường đứt khỏi cây trợ năng.

### 3.2. Keyboard & Navigation

Focus đi từ việc chính tới Outstanding, Collected today rồi Jobs today. Giữ viền focus, phản hồi nhấn và khả năng kích hoạt bằng bàn phím. Không thêm lớp phủ.

### 3.3. Visual, Cognitive & Motor

Vùng chạm toàn hàng tối thiểu 48 pt hoặc dp. Tương phản chữ thường tối thiểu 4,5:1, chữ lớn và biểu tượng 3:1. Hỗ trợ Dynamic Type, giữ nhãn chữ và không thêm chuyển động khi bật Reduce Motion.

## 4. Verification Plan

- [ ] Kiểm tra sáng, tối, chiều rộng 320–430 pt, chữ lớn, số 0, số dài, dữ liệu thiếu và vị trí lịch.
- [ ] Kiểm tra hai đích đến, thứ tự focus, VoiceOver và TalkBack.
- [x] Chạy type-check, lint và Jest --runInBand trong app.

## 5. Human Sign-off

- **Decision** APPROVED
- **Approver** Người dùng — “duyệt nhé, triển khai giúp tôi nhé”
- **Date approved** 2026-12-27

## 6. Verification

- Đã kiểm tra Today độc lập trên iPhone 14 simulator với dữ liệu mẫu ở chế độ [sáng](../design/assets/adr-0102/light.png), [tối](../design/assets/adr-0102/dark.png), [chữ lớn](../design/assets/adr-0102/large.png), [thiếu số liệu](../design/assets/adr-0102/missing.png) và khung 320 pt. Khi thiếu chỗ, khoản tiền chuyển xuống dưới nhãn rồi giảm cỡ chữ nếu cần để giữ cả phần xu trên cùng dòng.
- Type-check đạt, lint 0 lỗi và 18 cảnh báo. 510/510 test đạt, gồm kiểm tra hai đích điều hướng, tiền dài, số 0 và trạng thái Unavailable.
- Chưa thử máy thật, Android, chiều rộng 430 pt, bàn phím ngoài, VoiceOver và TalkBack.
