// Static mockups. Each link contains the target image and a rectangle on the 390 × 844 artboard.
const boards = [
  {
    "id": "day",
    "ico": "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M208,32H184V24a8,8,0,0,0-16,0v8H88V24a8,8,0,0,0-16,0v8H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM72,48v8a8,8,0,0,0,16,0V48h80v8a8,8,0,0,0,16,0V48h24V80H48V48ZM208,208H48V96H208V208Z\"/></svg>",
    "label": "Lịch làm việc",
    "note": "Ba mốc trên bản đồ giữ nguyên số thứ tự trong Jobs và Schedule.",
    "items": [
      {
        "name": "today",
        "title": "Today",
        "tip": "Mở công việc số 1 hoặc chạm vào bản đồ để xem lịch.",
        "links": [
          [
            "calendar",
            234,
            69,
            23,
            23
          ],
          [
            "newjob",
            328,
            59,
            44,
            44
          ],
          [
            "calendar",
            0,
            120,
            390,
            245
          ],
          [
            "job",
            18,
            370,
            354,
            71
          ],
          [
            "job",
            18,
            453,
            189,
            48
          ],
          [
            "jobs",
            18,
            511,
            354,
            134
          ],
          [
            "before",
            16,
            665,
            179,
            50
          ],
          [
            "morning",
            195,
            665,
            179,
            50
          ],
          [
            "jobs",
            103,
            770,
            93,
            44
          ],
          [
            "before",
            195,
            770,
            93,
            44
          ],
          [
            "profile",
            288,
            770,
            93,
            44
          ]
        ],
        "body": "9:41 · Wed, 30 Dec · Online · Today · 1 · In progress · Until 10:00 am · Kitchen tap replacement · Paddington · Sarah Mitchell · Open job · 11:00 · am · Hot water service · New Farm · James Green · 3:30 · pm · Burst pipe repair · Windsor · Alex Jones · Outstanding · $572.00 · Collected today · $286.00 · Today · Jobs · Invoices · Profile"
      },
      {
        "name": "jobs",
        "title": "Jobs",
        "tip": "Ca đang làm có nút Open job. Hai ca sau thu gọn để dễ nhìn giờ.",
        "links": [
          [
            "calendar",
            274,
            62,
            44,
            44
          ],
          [
            "newjob",
            328,
            62,
            44,
            44
          ],
          [
            "today",
            282,
            193,
            88,
            20
          ],
          [
            "job",
            20,
            235,
            350,
            162
          ],
          [
            "job",
            20,
            335,
            185,
            48
          ],
          [
            "today",
            10,
            770,
            93,
            44
          ],
          [
            "before",
            195,
            770,
            93,
            44
          ],
          [
            "profile",
            288,
            770,
            93,
            44
          ]
        ],
        "body": "9:41 · Jobs · Upcoming · Done · All · Today, 30 Dec · View map · 1 · Kitchen tap replacement · 8:30 am · Paddington · Sarah Mitchell · In progressUntil 10:00 am · Open job · 2 · Hot water service · 11:00 am · New Farm · James Green · Confirmed · 3 · Burst pipe repair · 3:30 pm · Windsor · Alex Jones · Confirmed · Needs response · 1 request · Leaking laundry tap · Red Hill · Jo Chen · Today · Jobs · Invoices · Profile"
      },
      {
        "name": "calendar",
        "title": "Schedule",
        "tip": "Ngày 30 có ba ca. Chọn View today’s stops để xem vị trí.",
        "links": [
          [
            "today",
            8,
            53,
            44,
            44
          ],
          [
            "newjob",
            334,
            55,
            40,
            40
          ],
          [
            "job",
            20,
            478,
            350,
            98
          ],
          [
            "today",
            20,
            736,
            350,
            48
          ]
        ],
        "body": "9:41 · Schedule · December 2026 · S · M · T · W · T · F · S · 29 · 30 · 1 · 2 · 3 · 4 · 5 · 6 · 7 · 8 · 9 · 10 · 11 · 12 · 13 · 14 · 15 · 16 · 17 · 18 · 19 · 20 · 21 · 22 · 23 · 24 · 25 · 26 · 27 · 28 · 29 · 30 · 31 · 1 · 2 · Today, 30 Dec · 3 jobs · 1 · Kitchen tap replacement · 8:30 am · Paddington · Sarah Mitchell · In progress · 2 · Hot water service · 11:00 am · New Farm · James Green · 3 · Burst pipe repair · 3:30 pm · Windsor · Alex Jones · View today’s stops"
      }
    ]
  },
  {
    "id": "clients",
    "ico": "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M117.25,157.92a60,60,0,1,0-66.5,0A95.83,95.83,0,0,0,3.53,195.63a8,8,0,1,0,13.4,8.74,80,80,0,0,1,134.14,0,8,8,0,0,0,13.4-8.74A95.83,95.83,0,0,0,117.25,157.92ZM40,108a44,44,0,1,1,44,44A44.05,44.05,0,0,1,40,108Zm210.14,98.7a8,8,0,0,1-11.07-2.33A79.83,79.83,0,0,0,172,168a8,8,0,0,1,0-16,44,44,0,1,0-16.34-84.87,8,8,0,1,1-5.94-14.85,60,60,0,0,1,55.53,105.64,95.83,95.83,0,0,1,47.22,37.71A8,8,0,0,1,250.14,206.7Z\"/></svg>",
    "label": "Khách hàng",
    "note": "Mở hồ sơ Sarah để đối chiếu lịch sử công việc, rồi xem mẫu tạo việc mới.",
    "items": [
      {
        "name": "customers",
        "title": "Customers",
        "tip": "Chọn Sarah Mitchell để xem các việc đã làm ở Paddington.",
        "links": [
          [
            "profile",
            8,
            53,
            44,
            44
          ],
          [
            "customer",
            20,
            230,
            350,
            90
          ]
        ],
        "body": "9:41 · Customers · Search name or suburb · All sources · 6 customers · SM · Sarah Mitchell · Paddington · 3 jobs · $638.00 · Spent · AC · Alex Chen · Milton · 2 jobs · $165.00 · Spent · AJ · Alex Jones · Windsor · 1 job · Invite · JG · James Green · New Farm · 2 jobs · $330.00 · Spent · JC · Jo Chen · Red Hill · 1 request · MC · Mia Carter · Newstead · 1 job"
      },
      {
        "name": "customer",
        "title": "Customer details",
        "tip": "Chọn New job để xem biểu mẫu hoặc mở báo giá Q0148.",
        "links": [
          [
            "customers",
            8,
            53,
            44,
            44
          ],
          [
            "newjob",
            295,
            383,
            75,
            20
          ],
          [
            "job",
            20,
            423,
            350,
            79
          ],
          [
            "quote",
            20,
            561,
            350,
            79
          ]
        ],
        "body": "9:41 · Customer · Edit · SM · Sarah Mitchell · Paddington, QLD 4064 · Call · Text · Email · Jobs · 3 · Total spent · $638.00 · To collect · $0.00 · Current job · New job · Kitchen tap replacement · 30 Dec 2026 · In progress · History · Quote Q0148 · 29 Dec 2026 · Accepted · $485.00 · Blocked drain · 11 Nov 2026 · Paid · $352.00 · Shower leak repair · 8 Jul 2026 · Paid · $286.00"
      },
      {
        "name": "newjob",
        "title": "New job",
        "tip": "Mẫu đặt lịch trước ngày làm. Chạm vào ngày để xem Schedule.",
        "links": [
          [
            "jobs",
            8,
            53,
            44,
            44
          ],
          [
            "customers",
            20,
            148,
            350,
            48
          ],
          [
            "calendar",
            20,
            424,
            189,
            48
          ],
          [
            "jobs",
            20,
            754,
            350,
            54
          ]
        ],
        "body": "4:28 · New job · Customer · Sarah Mitchell · Job address · Paddington, QLD 4064 · Job title · Kitchen tap replacement · Date · 30 Dec 2026 · Start time · 8:30 am · Duration · 30 min · 1 hr · 1h 30m · 2 hr · Finishes at 10:00 am · Job notes · Replace the leaking kitchen mixer. Sarah prefers a brushed brass finish. · Save job"
      }
    ]
  },
  {
    "id": "quotes",
    "ico": "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216Zm-32-80a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h64A8,8,0,0,1,168,136Zm0,32a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h64A8,8,0,0,1,168,168Z\"/></svg>",
    "label": "Báo giá",
    "note": "Báo giá Q0148 đã được duyệt. Mở việc để xem địa điểm và yêu cầu của khách.",
    "items": [
      {
        "name": "quotes",
        "title": "Quotes",
        "tip": "Chọn Sarah Mitchell để xem báo giá đã duyệt.",
        "links": [
          [
            "before",
            8,
            53,
            44,
            44
          ],
          [
            "quote",
            192,
            135,
            162,
            61
          ],
          [
            "quote",
            20,
            496,
            350,
            103
          ]
        ],
        "body": "9:41 · Quotes · Awaiting reply · $825.00 · Accepted · $485.00 · All statuses · Newest first · Jo Chen · $198.00 · Leaking laundry tap · Draft · Q0150 · 30 Dec · Mia Carter · $825.00 · Hot water installation · Awaiting reply · Q0149 · 29 Dec · Sarah Mitchell · $485.00 · Kitchen tap replacement · Accepted · Q0148 · 29 Dec · Liam Park · $374.00 · Replace two basin taps · Expired · Q0147 · 18 Dec · New quote"
      },
      {
        "name": "quote",
        "title": "Quote Q0148",
        "tip": "Hai hạng mục cộng GST thành 485 AUD. Chọn Open job.",
        "links": [
          [
            "quotes",
            8,
            53,
            44,
            44
          ],
          [
            "customer",
            20,
            216,
            350,
            82
          ],
          [
            "job",
            20,
            632,
            350,
            69
          ],
          [
            "job",
            20,
            754,
            350,
            54
          ]
        ],
        "body": "9:41 · Quote Q0148 · Quoted incl. GST · Accepted · $485.00 · SM · Sarah Mitchell · Paddington, QLD 4064 · Kitchen tap replacement · Brushed brass mixer tap · 1 × $220.00 · $220.00 · Remove old tap and fit mixer · 1 × $220.91 · $220.91 · Subtotal · $440.91 · GST (10%) · $44.09 · Total incl. GST · $485.00 · Sarah accepted on 29 Dec. The job is booked for 30 Dec at 8:30 am. · Open job"
      },
      {
        "name": "job",
        "title": "Job details",
        "tip": "Chạm thanh Slide to finish job để xem trạng thái hoàn tất.",
        "links": [
          [
            "jobs",
            8,
            53,
            44,
            44
          ],
          [
            "today",
            20,
            222,
            350,
            165
          ],
          [
            "customer",
            20,
            405,
            197,
            47
          ],
          [
            "quote",
            20,
            591,
            350,
            98
          ],
          [
            "complete",
            18,
            744,
            354,
            62
          ]
        ],
        "body": "9:41 · Job details · In progress · Wed, 30 Dec · Kitchen tap replacement · 8:30 – 10:00 am · Sarah Mitchell · Paddington, QLD 4064 · Job notes · Replace the leaking kitchen mixer. Sarah prefers a brushed brass finish. · Quote Q0148 · Accepted · Total incl. GST · $485.00 · Slide to finish job"
      }
    ]
  },
  {
    "id": "billing",
    "ico": "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M28,128a8,8,0,0,1,0-16H56a8,8,0,0,0,0-16H40a24,24,0,0,1,0-48,8,8,0,0,1,16,0h8a8,8,0,0,1,0,16H40a8,8,0,0,0,0,16H56a24,24,0,0,1,0,48,8,8,0,0,1-16,0ZM232,56V192a16,16,0,0,1-16,16H40a16,16,0,0,1-16-16V152a8,8,0,0,1,16,0v40H160V160H80a8,8,0,0,1,0-16h80V112H104a8,8,0,0,1,0-16H216V64H96a8,8,0,0,1,0-16H224A8,8,0,0,1,232,56Zm-56,88h40V112H176Zm40,48V160H176v32Z\"/></svg>",
    "label": "Lập hóa đơn",
    "note": "Sau khi hoàn tất công việc, hai hạng mục của báo giá đi vào hóa đơn nháp.",
    "items": [
      {
        "name": "complete",
        "title": "Completed job",
        "tip": "Chọn Generate invoice để xem lại các hạng mục đã duyệt.",
        "links": [
          [
            "jobs",
            8,
            53,
            44,
            44
          ],
          [
            "customer",
            20,
            309,
            197,
            47
          ],
          [
            "quote",
            20,
            495,
            350,
            234
          ],
          [
            "builder",
            20,
            754,
            350,
            54
          ]
        ],
        "body": "10:00 · Job details · Completed · Wed, 30 Dec · Kitchen tap replacement · 8:30 – 10:00 am · Job finished at 10:00 am. Use the accepted quote to start the invoice. · Sarah Mitchell · Paddington, QLD 4064 · Job notes · Replace the leaking kitchen mixer. Sarah prefers a brushed brass finish. · Quote Q0148 · Accepted · Brushed brass mixer tap · 1 × $220.00 · $220.00 · Remove old tap and fit mixer · 1 × $220.91 · $220.91 · Total incl. GST · $485.00 · Generate invoice"
      },
      {
        "name": "builder",
        "title": "New invoice",
        "tip": "Đối chiếu số tiền rồi chọn Create invoice để mở bản nháp.",
        "links": [
          [
            "complete",
            8,
            53,
            44,
            44
          ],
          [
            "customer",
            20,
            104,
            350,
            82
          ],
          [
            "quote",
            297,
            202,
            73,
            20
          ],
          [
            "quote",
            20,
            238,
            350,
            35
          ],
          [
            "draft",
            20,
            754,
            350,
            54
          ]
        ],
        "body": "10:01 · New invoice · SM · Sarah Mitchell · Kitchen tap replacement · Line items · View quote · From accepted quote Q0148 · Brushed brass mixer tap · 1 × $220.00 · $220.00 · Remove old tap and fit mixer · 1 × $220.91 · $220.91 · Add line item · Subtotal · $440.91 · GST (10%) · $44.09 · Invoice total · $485.00 · Invoice date · 30 Dec 2026 · Due date · 13 Jan 2027 · Create invoice · $485.00"
      },
      {
        "name": "draft",
        "title": "Invoice draft",
        "tip": "Chọn Send invoice để xem bản đã gửi. Demo không gửi thư.",
        "links": [
          [
            "invoices",
            8,
            53,
            44,
            44
          ],
          [
            "customer",
            20,
            208,
            350,
            77
          ],
          [
            "cash",
            200,
            629,
            170,
            48
          ],
          [
            "payment",
            20,
            677,
            350,
            49
          ],
          [
            "invoice",
            20,
            754,
            350,
            54
          ]
        ],
        "body": "10:02 · INV-0043 · Invoice total · Draft · $485.00 · SM · Sarah Mitchell · Kitchen tap replacement · Line items · View PDF · Brushed brass mixer tap · 1 × $220.00 · $220.00 · Remove old tap and fit mixer · 1 × $220.91 · $220.91 · Subtotal · $440.91 · GST (10%) · $44.09 · Total incl. GST · $485.00 · Due 13 Jan 2027 · Get signature · Mark as paid · Collect payment · Send invoice"
      }
    ]
  },
  {
    "id": "ledger",
    "ico": "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M216,64H56a8,8,0,0,1,0-16H192a8,8,0,0,0,0-16H56A24,24,0,0,0,32,56V184a24,24,0,0,0,24,24H216a16,16,0,0,0,16-16V80A16,16,0,0,0,216,64Zm0,128H56a8,8,0,0,1-8-8V78.63A23.84,23.84,0,0,0,56,80H216Zm-48-60a12,12,0,1,1,12,12A12,12,0,0,1,168,132Z\"/></svg>",
    "label": "Công nợ",
    "note": "Sau khi gửi hóa đơn 485 AUD, số tiền cần thu tăng từ 572 lên 1.057 AUD.",
    "items": [
      {
        "name": "before",
        "title": "Invoices · 9:41",
        "tip": "Hai hóa đơn còn nợ trước khi thợ hoàn tất việc ở Paddington.",
        "links": [
          [
            "quotes",
            263,
            62,
            52,
            44
          ],
          [
            "morning",
            192,
            139,
            162,
            61
          ],
          [
            "job",
            20,
            623,
            350,
            69
          ],
          [
            "today",
            10,
            770,
            93,
            44
          ],
          [
            "jobs",
            103,
            770,
            93,
            44
          ],
          [
            "profile",
            288,
            770,
            93,
            44
          ]
        ],
        "body": "9:41 · Invoices · Quotes · To collect · $572.00 · Paid this week · $1,419.00 · Unpaid · Due date · Alex Chen · $286.00 · Hot water service · INV-0041 · 4 days late · Due 26 Dec · Collect · Mia Carter · $286.00 · Kitchen tap repair · INV-0042 · Due 1 Jan · Collect · Finish the Paddington job to create Sarah’s invoice. · Today · Jobs · Invoices · Profile"
      },
      {
        "name": "invoices",
        "title": "Invoices · 10:04",
        "tip": "Mở hóa đơn của Sarah hoặc chọn Collect bên cạnh tên khách.",
        "links": [
          [
            "quotes",
            263,
            62,
            52,
            44
          ],
          [
            "earnings",
            192,
            139,
            162,
            59
          ],
          [
            "invoice",
            20,
            593,
            350,
            28
          ],
          [
            "invoice",
            20,
            622,
            168,
            46
          ],
          [
            "payment",
            279,
            672,
            91,
            44
          ],
          [
            "today",
            10,
            770,
            93,
            44
          ],
          [
            "jobs",
            103,
            770,
            93,
            44
          ],
          [
            "profile",
            288,
            770,
            93,
            44
          ]
        ],
        "body": "10:04 · Invoices · Quotes · To collect · $1,057.00 · Paid this week · $1,419.00 · Unpaid · Due date · Alex Chen · $286.00 · Hot water service · INV-0041 · 4 days late · Due 26 Dec · Collect · Mia Carter · $286.00 · Kitchen tap repair · INV-0042 · Due 1 Jan · Collect · Sarah Mitchell · $485.00 · Kitchen tap replacement · INV-0043 · Due 13 Jan · Collect · Today · Jobs · Invoices · Profile"
      },
      {
        "name": "invoice",
        "title": "Invoice INV-0043",
        "tip": "Chọn Collect payment để xem các cách thu tiền.",
        "links": [
          [
            "invoices",
            8,
            53,
            44,
            44
          ],
          [
            "customer",
            20,
            216,
            350,
            82
          ],
          [
            "cash",
            200,
            670,
            170,
            48
          ],
          [
            "payment",
            20,
            754,
            350,
            54
          ]
        ],
        "body": "10:04 · INV-0043 · Amount due · Unpaid · $485.00 · SM · Sarah Mitchell · Kitchen tap replacement · Line items · View PDF · Brushed brass mixer tap · 1 × $220.00 · $220.00 · Remove old tap and fit mixer · 1 × $220.91 · $220.91 · Subtotal · $440.91 · GST (10%) · $44.09 · Total incl. GST · $485.00 · Due 13 Jan 2027 · Sent 30 Dec · Get signature · Mark as paid · Collect payment"
      }
    ]
  },
  {
    "id": "pay",
    "ico": "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M128,88a40,40,0,1,0,40,40A40,40,0,0,0,128,88Zm0,64a24,24,0,1,1,24-24A24,24,0,0,1,128,152ZM240,56H16a8,8,0,0,0-8,8V192a8,8,0,0,0,8,8H240a8,8,0,0,0,8-8V64A8,8,0,0,0,240,56ZM193.65,184H62.35A56.78,56.78,0,0,0,24,145.65v-35.3A56.78,56.78,0,0,0,62.35,72h131.3A56.78,56.78,0,0,0,232,110.35v35.3A56.78,56.78,0,0,0,193.65,184ZM232,93.37A40.81,40.81,0,0,1,210.63,72H232ZM45.37,72A40.81,40.81,0,0,1,24,93.37V72ZM24,162.63A40.81,40.81,0,0,1,45.37,184H24ZM210.63,184A40.81,40.81,0,0,1,232,162.63V184Z\"/></svg>",
    "label": "Thu tiền",
    "note": "Thử nhánh tiền mặt. Xác nhận chỉ chuyển sang ảnh biên nhận mẫu.",
    "items": [
      {
        "name": "payment",
        "title": "Collect payment",
        "tip": "Chọn Record cash payment để xem bước xác nhận tiền mặt.",
        "links": [
          [
            "invoice",
            8,
            53,
            44,
            44
          ],
          [
            "customer",
            20,
            248,
            350,
            82
          ],
          [
            "cash",
            20,
            556,
            350,
            82
          ]
        ],
        "body": "10:05 · Collect payment · Amount due · AUD · $485.00 · INV-0043 · GST included · SM · Sarah Mitchell · Kitchen tap replacement · Payment method · Tap to Pay · Card or digital wallet · Payment link or QR · Let Sarah pay on her device · Record cash payment · Use only after receiving cash · Demo only. No payments will be taken. · Start Tap to Pay"
      },
      {
        "name": "cash",
        "title": "Cash confirmation",
        "tip": "Đối chiếu khách, mã và số tiền. Chọn Confirm cash payment hoặc Cancel.",
        "links": [
          [
            "payment",
            323,
            292,
            44,
            44
          ],
          [
            "receipt",
            23,
            710,
            344,
            52
          ],
          [
            "payment",
            23,
            762,
            344,
            54
          ]
        ],
        "body": "10:05 · Collect payment · Amount due · AUD · $485.00 · INV-0043 · GST included · SM · Sarah Mitchell · Kitchen tap replacement · Payment method · Tap to Pay · Card or digital wallet · Payment link or QR · Let Sarah pay on her device · Record cash payment · Use only after receiving cash · Demo only. No payments will be taken. · Start Tap to Pay · Mark as paid? · Only confirm if you received the full amount in cash from Sarah Mitchell. · Invoice · INV-0043 · Customer · Sarah Mitchell · Payment method · Cash · Cash received · $485.00 · Sample invoice · No payment will be recorded · Confirm cash payment · Cancel"
      },
      {
        "name": "receipt",
        "title": "Sample receipt",
        "tip": "Chọn Done để xem thu nhập trong tuần sau khi nhận 485 AUD.",
        "links": [
          [
            "paid",
            8,
            53,
            44,
            44
          ],
          [
            "customer",
            20,
            366,
            350,
            82
          ],
          [
            "paid",
            20,
            460,
            350,
            38
          ],
          [
            "earnings",
            20,
            754,
            350,
            54
          ]
        ],
        "body": "10:06 · Payment · Total paid · AUD · $485.00 · Cash · 30 Dec 2026, 10:06 am · Sample receipt · SM · Sarah Mitchell · Kitchen tap replacement · Invoice · INV-0043 · GST included · $44.09 · Card fee · $0.00 · Amount received · $485.00 · Share receipt · Done"
      }
    ]
  },
  {
    "id": "income",
    "ico": "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M232,208a8,8,0,0,1-8,8H32a8,8,0,0,1-8-8V48a8,8,0,0,1,16,0V156.69l50.34-50.35a8,8,0,0,1,11.32,0L128,132.69,180.69,80H160a8,8,0,0,1,0-16h40a8,8,0,0,1,8,8v40a8,8,0,0,1-16,0V91.31l-58.34,58.35a8,8,0,0,1-11.32,0L96,123.31l-56,56V200H224A8,8,0,0,1,232,208Z\"/></svg>",
    "label": "Thu nhập",
    "note": "Sau khi thu 485 AUD, tổng thu trong ngày tăng từ 286 lên 771 AUD.",
    "items": [
      {
        "name": "morning",
        "title": "Earnings · 9:41",
        "tip": "Trước ca Paddington, thợ đã thu 286 AUD trong ngày.",
        "links": [
          [
            "profile",
            8,
            53,
            44,
            44
          ]
        ],
        "body": "9:41 · Earnings · Week · Month · Year · 28 Dec 2026 – 3 Jan 2027 · $1,419.00 · Gross income · $649 · 28 · Mon · 29 · Tue · 30 · Wed · 31 · Thu · 1 · Fri · 2 · Sat · 3 · Sun · Wed, 30 Dec · $286.00 · GST this week · $129.00 · Recent payments · Sophie Evans · Card · Today, 8:16 am · $286.00 · James Wilson · Cash · Yesterday, 3:15 pm · $484.00"
      },
      {
        "name": "paid",
        "title": "Paid invoice",
        "tip": "Mở dòng Cash payment received để xem biên nhận mẫu.",
        "links": [
          [
            "earnings",
            8,
            53,
            44,
            44
          ],
          [
            "customer",
            20,
            216,
            350,
            82
          ],
          [
            "receipt",
            20,
            633,
            350,
            69
          ]
        ],
        "body": "10:07 · INV-0043 · Total paid · Paid · $485.00 · SM · Sarah Mitchell · Kitchen tap replacement · Line items · Brushed brass mixer tap · 1 × $220.00 · $220.00 · Remove old tap and fit mixer · 1 × $220.91 · $220.91 · Subtotal · $440.91 · GST (10%) · $44.09 · Total incl. GST · $485.00 · Cash payment received · 30 Dec 2026 · View sample receipt · View PDF"
      },
      {
        "name": "earnings",
        "title": "Earnings · 10:08",
        "tip": "Mở khoản thu của Sarah trong danh sách Recent payments.",
        "links": [
          [
            "profile",
            8,
            53,
            44,
            44
          ],
          [
            "receipt",
            20,
            648,
            350,
            80
          ]
        ],
        "body": "10:08 · Earnings · Week · Month · Year · 28 Dec 2026 – 3 Jan 2027 · $1,904.00 · Gross income · $771 · 28 · Mon · 29 · Tue · 30 · Wed · 31 · Thu · 1 · Fri · 2 · Sat · 3 · Sun · Wed, 30 Dec · $771.00 · GST this week · $173.09 · Recent payments · Sarah Mitchell · Cash · Today, 10:06 am · $485.00 · Sophie Evans · Card · Today, 8:16 am · $286.00"
      }
    ]
  },
  {
    "id": "account",
    "ico": "<svg aria-hidden=\"true\" width=\"20\" height=\"20\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" fill=\"currentColor\"><path d=\"M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24ZM74.08,197.5a64,64,0,0,1,107.84,0,87.83,87.83,0,0,1-107.84,0ZM96,120a32,32,0,1,1,32,32A32,32,0,0,1,96,120Zm97.76,66.41a79.66,79.66,0,0,0-36.06-28.75,48,48,0,1,0-59.4,0,79.66,79.66,0,0,0-36.06,28.75,88,88,0,1,1,131.52,0Z\"/></svg>",
    "label": "Tài khoản",
    "note": "Profile dẫn đến công cụ quản lý. Appearance minh họa cách đổi màu trong app.",
    "items": [
      {
        "name": "profile",
        "title": "Profile",
        "tip": "Mở Customers, Quotes, Earnings hoặc Settings.",
        "links": [
          [
            "settings",
            326,
            69,
            44,
            44
          ],
          [
            "customers",
            20,
            279,
            350,
            57
          ],
          [
            "quotes",
            20,
            336,
            350,
            57
          ],
          [
            "morning",
            20,
            393,
            350,
            57
          ],
          [
            "settings",
            20,
            678,
            350,
            57
          ],
          [
            "today",
            10,
            770,
            93,
            44
          ],
          [
            "jobs",
            103,
            770,
            93,
            44
          ],
          [
            "before",
            195,
            770,
            93,
            44
          ]
        ],
        "body": "9:41 · AW · Alex Wilson · Plumber · Harbour Plumbing · Job readiness · 3 of 3 checks complete · Business & clients · Customers · 6 · Quotes · Earnings · Expenses · Documents · Account · Account & plan · Free · Settings · Today · Jobs · Invoices · Profile"
      },
      {
        "name": "settings",
        "title": "Settings",
        "tip": "Chọn Appearance để xem các lựa chọn giao diện.",
        "links": [
          [
            "profile",
            8,
            53,
            44,
            44
          ],
          [
            "appearance",
            20,
            161,
            350,
            56
          ]
        ],
        "body": "9:41 · Settings · Preferences · Appearance · Light · Language · English (AU) · Notifications · Calendar sync · Business · Business details · Invoice settings · Payment settings · Device · Offline & sync · Up to date · Privacy & security"
      },
      {
        "name": "appearance",
        "title": "Appearance",
        "tip": "Màu trên bản mẫu chỉ minh họa. Không thay đổi cài đặt trên máy.",
        "links": [
          [
            "settings",
            8,
            53,
            44,
            44
          ]
        ],
        "body": "9:41 · Appearance · Display mode · System · Light · Dark · Preview · Kitchen tap replacement · 8:30 am · Paddington · Sarah Mitchell · Open job · Colour theme · TradieKite Forest · Hi-Vis Site · Tokyo Night · Nord · Dracula · Solarized"
      }
    ]
  }
];
