# Cây trợ năng trên Chromium

Playwright `ariaSnapshot()` ở 390 × 844 px. Các đoạn dưới dừng trước chân trang. Dữ liệu doanh nghiệp, chuyến đi và kết quả tìm kiếm đều là dữ liệu thử.

## Menu đang mở

```yaml
- link "Skip to main content":
  - /url: "#main"
- banner:
  - link "TradieKite home":
    - /url: /
  - link "Start free":
    - /url: /join
  - button "Open navigation menu" [expanded]
- dialog "Mobile navigation":
  - link "TradieKite home":
    - /url: /
  - button "Close navigation menu"
  - navigation "Mobile menu":
    - link "Home":
      - /url: /
    - link "Find a Tradie":
      - /url: /find
    - link "Smart Match":
      - /url: /match
    - link "For Tradies":
      - /url: /for-tradies
    - link "Request a booking":
      - /url: /book
    - link "Live tracking demo":
      - /url: /track/demo-tk-4821
    - link "Pricing":
      - /url: /#pricing
    - link "FAQs":
      - /url: /#faq
  - link "Sign in":
    - /url: /sign-in
  - link "Start free":
    - /url: /join
```

## Nghề chưa được hỗ trợ

```yaml
- link "Skip to main content":
  - /url: "#main"
- banner:
  - link "TradieKite home":
    - /url: /
  - link "Start free":
    - /url: /join
  - button "Open navigation menu"
- main:
  - heading "Find a Tradie" [level=1]
  - region "Search and filter tradies":
    - text: Trade category
    - combobox "Trade category":
      - option "Choose trade" [disabled] [selected]
      - option "All trades"
      - option "Plumbing"
      - option "Electrical"
      - option "Carpentry"
      - option "Air conditioning"
      - option "Painting"
      - option "Tiling"
      - option "Roofing"
      - option "General trade"
    - text: Suburb or name
    - textbox "Suburb or name"
    - button "Filters"
    - button "Clear"
    - link "Smart Match":
      - /url: /match
  - region "Matching tradies list":
    - heading "Choose a trade" [level=2]
    - alert:
      - text: This trade isn’t in the directory. Choose another category or browse all trades.
      - button "Show all trades"
- alert
```

## Quay lại Smart Match với ba lựa chọn

```yaml
- link "Skip to main content":
  - /url: "#main"
- alert: Find me a Tradie — Smart Matching | TradieKite
- banner:
  - link "TradieKite home":
    - /url: /
  - link "Start free":
    - /url: /join
  - button "Open navigation menu"
- main:
  - button "Edit job preferences"
  - paragraph: Plumbing · Paddington · Today
  - heading "Your local matches" [level=1]
  - status: 3 matches · Highest rated
  - paragraph: A possible match means a gap of at least one hour in a personal schedule. Travel time and other work may affect availability.
  - paragraph: We match by suburb name. Confirm your area and preferred time with the tradie. A request does not reserve a time.
  - region "Recommended tradies":
    - heading "Recommended tradies" [level=2]
    - paragraph: Choose 2 or 3 to compare.
    - article:
      - heading "Creek Plumbing" [level=3]
      - paragraph: No reviews yet
      - list "Why this match":
        - listitem: Plumbing
        - listitem: Lists this suburb
        - listitem: Marked available now
        - listitem: Licence verified
      - text: Possible schedule match
      - term: Call-out fee
      - definition: $65.00
      - term: Hourly rate
      - definition: $120.00/hr
      - checkbox "Add to comparison Creek Plumbing" [checked]
      - text: Add to comparison Creek Plumbing
      - link "View profile for Creek Plumbing":
        - /url: /p/creek-plumbing?profile=00000000-0000-4000-a000-000000000001
        - text: View profile
      - link "Request a job with Creek Plumbing":
        - /url: /book?tradie=creek-plumbing&profile=00000000-0000-4000-a000-000000000001
        - text: Request a job
    - article:
      - heading "Northside Plumbing & Gas" [level=3]
      - paragraph: No reviews yet
      - list "Why this match":
        - listitem: Plumbing
        - listitem: Lists this suburb
        - listitem: Licence verified
      - text: Check timing with tradie
      - term: Call-out fee
      - definition: $0.00
      - term: Hourly rate
      - definition: Quote on request
      - checkbox "Add to comparison Northside Plumbing & Gas" [checked]
      - text: Add to comparison Northside Plumbing & Gas
      - link "View profile for Northside Plumbing & Gas":
        - /url: /p/northside?profile=00000000-0000-4000-a000-000000000002
        - text: View profile
      - link "Request a job with Northside Plumbing & Gas":
        - /url: /book?tradie=northside&profile=00000000-0000-4000-a000-000000000002
        - text: Request a job
    - article:
      - heading "Fern Plumbing" [level=3]
      - paragraph: No reviews yet
      - list "Why this match":
        - listitem: Plumbing
        - listitem: Lists this suburb
        - listitem: Licence verified
      - text: Check timing with tradie
      - term: Call-out fee
      - definition: Ask for fee
      - term: Hourly rate
      - definition: $145.00/hr
      - checkbox "Add to comparison Fern Plumbing" [checked]
      - text: Add to comparison Fern Plumbing
      - link "View profile for Fern Plumbing":
        - /url: /p/fern?profile=00000000-0000-4000-a000-000000000003
        - text: View profile
      - link "Request a job with Fern Plumbing":
        - /url: /book?tradie=fern&profile=00000000-0000-4000-a000-000000000003
        - text: Request a job
    - status: 3 selected. Remove one to change your selection.
    - button "Compare (3)"
```

## Ví dụ chia sẻ báo giá

```yaml
- main:
  - region "One job. From start to paid.":
    - heading "One job. From start to paid." [level=2]
    - paragraph: Follow a sample plumbing job from the first call to a paid invoice.
    - heading "Check the request" [level=3]:
      - button "Check the request"
    - heading "Share a quote" [level=3]:
      - button "Share a quote" [expanded]
    - paragraph: Share a private quote link from your phone. Sarah can review the price and accept or decline online.
    - text: 21/12/2026 Paddington, QLD
    - paragraph: Step 2 · Quote shared
    - heading "Kitchen tap replacement" [level=3]
    - text: Customer 0412 348 910
    - paragraph: Sarah Mitchell
    - paragraph: 42 Latrobe Terrace, Paddington
    - text: "Quote #QT-0148 Awaiting a decision"
    - paragraph: Tap $220.00 · Labour $220.91 · GST $44.09
    - paragraph: Estimated total
    - paragraph: GST included (AUD)
    - paragraph: $485.00
    - button "Next · Complete the work"
    - heading "Complete the work" [level=3]:
      - button "Complete the work"
    - heading "Create an invoice" [level=3]:
      - button "Create an invoice"
    - heading "Get paid" [level=3]:
      - button "Get paid"
```

## Đang di chuyển

```yaml
- link "Skip to main content":
  - /url: "#main"
- banner:
  - link "TradieKite home":
    - /url: /
  - link "Start free":
    - /url: /join
  - button "Open navigation menu"
- main:
  - status: Waiting for Alex's location.
  - region "Alex is on the way":
    - text: Waiting for location
    - heading "Alex is on the way" [level=1]
    - paragraph: Kitchen tap replacement
    - paragraph: Estimated arrival
    - paragraph: ~12 min
    - list "Visit progress":
      - listitem: On the way
      - listitem: Arrived
      - listitem: Working
      - listitem: Complete
    - term: Tradie & Vehicle
    - definition: Service van
    - term: Distance away
    - definition: 2.4 km
    - button "Refresh status"
    - paragraph: Alex has started the trip. Their location will show here in a moment.
```

## Liên kết hết hạn

```yaml
- link "Skip to main content":
  - /url: "#main"
- banner:
  - link "TradieKite home":
    - /url: /
  - link "Start free":
    - /url: /join
  - button "Open navigation menu"
- main:
  - heading "Live job tracking" [level=1]
  - img
  - text: Tracking link expired or invalid Ask your tradie to share a fresh tracking link.
```

## Hồ sơ không tồn tại

```yaml
- link "Skip to main content":
  - /url: "#main"
- banner:
  - link "TradieKite home":
    - /url: /
  - link "Start free":
    - /url: /join
  - button "Open navigation menu"
- main:
  - heading "Profile not found" [level=1]
  - paragraph: This tradie profile may have been removed or the link is incorrect.
  - link "Back to Find a Tradie":
    - /url: /find
```

## Khôi phục mật khẩu

```yaml
- link "Skip to main content":
  - /url: "#main"
- main:
  - link "TradieKite home":
    - /url: /
  - heading "This link has run out" [level=1]
  - paragraph: Reset links last 30 minutes and work once. Ask for a fresh one.
  - link "Send a new link":
    - /url: /forgot-password
  - link "Back to sign in":
    - /url: /sign-in
- alert
```

## Danh sách và ghim bản đồ

```yaml
- link "Skip to main content":
  - /url: "#main"
- banner:
  - link "TradieKite home":
    - /url: /
  - link "Start free":
    - /url: /join
  - button "Open navigation menu"
- main:
  - heading "Find a Tradie" [level=1]
  - region "Search and filter tradies":
    - text: Trade category
    - combobox "Trade category":
      - option "All trades"
      - option "Plumbing" [selected]
      - option "Electrical"
      - option "Carpentry"
      - option "Air conditioning"
      - option "Painting"
      - option "Tiling"
      - option "Roofing"
      - option "General trade"
    - text: Suburb or name
    - textbox "Suburb or name": Paddington
    - button "Filters (1)"
    - button "Clear"
    - link "Smart Match":
      - /url: /match
  - region "Nearby tradies bottom sheet":
    - heading "2 tradies" [level=2]
    - status: Creek Plumbing
    - group "Bottom sheet height":
      - button "min"
      - button "half" [pressed]
      - button "full"
    - article:
      - heading "Creek Plumbing" [level=3]:
        - link "Creek Plumbing":
          - /url: /p/creek-plumbing
      - text: Plumbing No reviews yet
      - paragraph: Paddington, Red Hill, Milton
      - text: Available now Licence verified
      - paragraph: $120.00/hr
      - paragraph: $65.00 call-out
      - button "Focus Creek Plumbing on map" [pressed]
      - link "View profile for Creek Plumbing":
        - /url: /p/creek-plumbing
        - text: View profile
    - article:
      - heading "Fern Plumbing" [level=3]:
        - link "Fern Plumbing":
          - /url: /p/fern
      - text: Plumbing No reviews yet
      - paragraph: Paddington, Red Hill, Milton
      - text: Available now Licence verified
      - paragraph: $120.00/hr
      - paragraph: $65.00 call-out
      - button "Focus Fern Plumbing on map"
      - link "View profile for Fern Plumbing":
        - /url: /p/fern
        - text: View profile
  - region "Map showing 2 tradies"
  - button "Select Creek Plumbing in Paddington, Red Hill, Milton, $120.00/hr" [pressed]: $120.00/hr
  - button "Select Fern Plumbing in Paddington, Red Hill, Milton, $120.00/hr": $120.00/hr
  - button "Zoom in"
  - button "Zoom out"
  - button "Toggle attribution"
  - link "Mapbox homepage":
    - /url: https://www.mapbox.com/
- alert
```
