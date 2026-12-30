# Cây trợ năng sau khi áp dụng ADR-0133

Trích các vùng liên quan từ Playwright `ariaSnapshot()` trên bản production cục bộ. Hồ sơ thợ và lỗi 503 được mô phỏng. [Xem báo cáo](README.md).

## Find khi trang tiếp theo lỗi, Chromium 390 px

```yaml
  - region "Matching tradies list":
    - heading "Plumbing pros near Paddington" [level=2]
    - status: 4 tradies · Pay directly with 0% platform fees
    - article:
      - heading "Creek Plumbing" [level=3]:
        - link "Creek Plumbing":
          - /url: /p/profile-0
      - text: Plumbing No reviews yet
      - paragraph: Paddington, Red Hill, Milton
      - text: Available now Licence verified
      - paragraph: $120.00/hr
      - paragraph: $65.00 call-out
      - link "View profile for Creek Plumbing":
        - /url: /p/profile-0
        - text: View profile
    - article:
      - heading "Fern Plumbing" [level=3]:
        - link "Fern Plumbing":
          - /url: /p/profile-1
      - text: Plumbing No reviews yet
      - paragraph: Paddington, Red Hill, Milton
      - text: Available now Licence verified
      - paragraph: $120.00/hr
      - paragraph: $65.00 call-out
      - link "View profile for Fern Plumbing":
        - /url: /p/profile-1
        - text: View profile
    - alert: Couldn’t load more tradies. Your current results are still here.
    - button "Retry loading more"
    - status
```

## Find sau khi tải lại trang hai, WebKit 390 px

```yaml
  - region "Matching tradies list":
    - heading "Plumbing pros near Paddington" [level=2]
    - status: 4 tradies · Pay directly with 0% platform fees
    - article:
      - heading "Creek Plumbing" [level=3]:
        - link "Creek Plumbing":
          - /url: /p/profile-0
      - text: Plumbing No reviews yet
      - paragraph: Paddington, Red Hill, Milton
      - text: Available now Licence verified
      - paragraph: $120.00/hr
      - paragraph: $65.00 call-out
      - link "View profile for Creek Plumbing":
        - /url: /p/profile-0
        - text: View profile
    - article:
      - heading "Fern Plumbing" [level=3]:
        - link "Fern Plumbing":
          - /url: /p/profile-1
      - text: Plumbing No reviews yet
      - paragraph: Paddington, Red Hill, Milton
      - text: Available now Licence verified
      - paragraph: $120.00/hr
      - paragraph: $65.00 call-out
      - link "View profile for Fern Plumbing":
        - /url: /p/profile-1
        - text: View profile
    - article:
      - heading "West End Plumbing" [level=3]:
        - link "West End Plumbing":
          - /url: /p/profile-2
      - text: Plumbing No reviews yet
      - paragraph: Paddington, Red Hill, Milton
      - text: Available now Licence verified
      - paragraph: $120.00/hr
      - paragraph: $65.00 call-out
      - link "View profile for West End Plumbing":
        - /url: /p/profile-2
        - text: View profile
    - article:
      - heading "Hill Plumbing" [level=3]:
        - link "Hill Plumbing":
          - /url: /p/profile-3
      - text: Plumbing No reviews yet
      - paragraph: Paddington, Red Hill, Milton
      - text: Available now Licence verified
      - paragraph: $120.00/hr
      - paragraph: $65.00 call-out
      - link "View profile for Hill Plumbing":
        - /url: /p/profile-3
        - text: View profile
    - status: 2 more tradies loaded.
```

## Giữ thợ được chọn trên bản đồ, WebKit 320 px

```yaml
  - region "Nearby tradies bottom sheet":
    - heading "4 tradies" [level=2]
    - status: Fern Plumbing
    - group "Bottom sheet height":
      - button "min"
      - button "half" [pressed]
      - button "full"
    - article:
      - heading "Creek Plumbing" [level=3]:
        - link "Creek Plumbing":
          - /url: /p/profile-0
      - text: Plumbing No reviews yet
      - paragraph: Paddington, Red Hill, Milton
      - text: Available now Licence verified
      - paragraph: $120.00/hr
      - paragraph: $65.00 call-out
      - button "Focus Creek Plumbing on map"
      - link "View profile for Creek Plumbing":
        - /url: /p/profile-0
        - text: View profile
    - article:
      - heading "Fern Plumbing" [level=3]:
        - link "Fern Plumbing":
          - /url: /p/profile-1
      - text: Plumbing No reviews yet
      - paragraph: Paddington, Red Hill, Milton
      - text: Available now Licence verified
      - paragraph: $120.00/hr
      - paragraph: $65.00 call-out
      - button "Focus Fern Plumbing on map" [pressed]
      - link "View profile for Fern Plumbing":
        - /url: /p/profile-1
        - text: View profile
    - alert: Couldn’t load more tradies. Your current results are still here.
    - button "Retry loading more"
    - status
  - region "Map showing 2 tradies"
  - button "Select Creek Plumbing in Paddington, Red Hill, Milton, $120.00/hr": $120.00/hr
  - button "Select Fern Plumbing in Paddington, Red Hill, Milton, $120.00/hr" [pressed]: $120.00/hr
  - button "Zoom in"
  - button "Zoom out"
  - button "Toggle attribution"
  - link "Mapbox homepage":
    - /url: https://www.mapbox.com/
```

## Smart Match trước khi bắt đầu, WebKit 390 px

```yaml
- main:
  - paragraph: Smart Match · Free for homeowners
  - heading "Find the right local tradie." [level=1]
  - paragraph: Compare rates and reviews from tradies who work in your suburb. You choose who to contact.
  - paragraph: Pay your tradie directly with 0% platform fees.
  - text: What needs doing?
  - textbox "What needs doing?":
    - /placeholder: e.g. Leaking kitchen tap
  - button "Start Smart Match"
  - paragraph: Four steps · No account needed
  - link "Browse local tradies":
    - /url: /find
```

## Mục thanh toán mở trên điện thoại, Chromium 390 px

```yaml
  - region "One job. From start to paid.":
    - heading "One job. From start to paid." [level=2]
    - paragraph: Follow a sample plumbing job from the first call to a paid invoice.
    - heading "Check the request" [level=3]:
      - button "Check the request"
    - heading "Share a quote" [level=3]:
      - button "Share a quote"
    - heading "Complete the work" [level=3]:
      - button "Complete the work"
    - heading "Create an invoice" [level=3]:
      - button "Create an invoice"
    - heading "Get paid" [level=3]:
      - button "Get paid" [expanded]
    - paragraph: Sarah pays by card online. Once the payment is confirmed, she can save a receipt from the same link.
    - text: 21/12/2026 Paddington, QLD
    - paragraph: Step 5 · Paid in full
    - heading "Kitchen tap replacement" [level=3]
    - text: Customer 0412 348 910
    - paragraph: Sarah Mitchell
    - paragraph: 42 Latrobe Terrace, Paddington
    - text: Payment received Card payment confirmed
    - paragraph: "Invoice #INV-0148 is paid. With Xero connected on Solo, the invoice and payment sync in the background."
    - paragraph: Amount paid
    - paragraph: GST included (AUD)
    - paragraph: $485.00
    - button "Restart walkthrough"
```

## Tab thanh toán được chọn trên desktop, Chromium 1.440 px

```yaml
  - region "One job. From start to paid.":
    - heading "One job. From start to paid." [level=2]
    - paragraph: Follow a sample plumbing job from the first call to a paid invoice.
    - tablist "Job workflow steps":
      - tab "01 Check the request Sarah needs a new mixer tap in Paddington. Call to agree on the address, timing and finish.":
        - text: 01 Check the request
        - paragraph: Sarah needs a new mixer tap in Paddington. Call to agree on the address, timing and finish.
      - tab "02 Share a quote Share a private quote link from your phone. Sarah can review the price and accept or decline online.":
        - text: 02 Share a quote
        - paragraph: Share a private quote link from your phone. Sarah can review the price and accept or decline online.
      - tab "03 Complete the work Once Sarah accepts, open the job. Save site notes and photos offline, then check sync when reception returns.":
        - text: 03 Complete the work
        - paragraph: Once Sarah accepts, open the job. Save site notes and photos offline, then check sync when reception returns.
      - tab "04 Create an invoice Create an invoice for the work done. Check the items and GST before you issue it.":
        - text: 04 Create an invoice
        - paragraph: Create an invoice for the work done. Check the items and GST before you issue it.
      - tab "05 Get paid Sarah pays by card online. Once the payment is confirmed, she can save a receipt from the same link." [selected]:
        - text: 05 Get paid
        - paragraph: Sarah pays by card online. Once the payment is confirmed, she can save a receipt from the same link.
    - tabpanel "05 Get paid Sarah pays by card online. Once the payment is confirmed, she can save a receipt from the same link.":
      - text: 21/12/2026 Paddington, QLD
      - paragraph: Step 5 · Paid in full
      - heading "Kitchen tap replacement" [level=3]
      - text: Customer 0412 348 910
      - paragraph: Sarah Mitchell
      - paragraph: 42 Latrobe Terrace, Paddington
      - text: Payment received Card payment confirmed
      - paragraph: "Invoice #INV-0148 is paid. With Xero connected on Solo, the invoice and payment sync in the background."
      - paragraph: Amount paid
      - paragraph: GST included (AUD)
      - paragraph: $485.00
      - button "Restart walkthrough"
```
