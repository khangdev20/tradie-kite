# Kiểm tra hiện trạng ngày 30/12/2026

[Quay lại báo cáo](README.md) · [So sánh từng tình huống](index.html)

Các ca này dùng để tái hiện hành vi đã quan sát. **Kết quả đạt nghĩa là hành vi hiện tại đã được tái hiện**, kể cả khi hành vi đó gây bất tiện. Sau khi sửa, hãy dùng tiêu chí nghiệm thu trong báo cáo để viết kiểm thử cho hành vi mong muốn. Không đưa các kỳ vọng bên dưới vào CI.

## Cách chạy

Từ thư mục gốc dự án đã cài phụ thuộc, chạy đoạn sau trên macOS hoặc Linux. Mỗi nhóm dùng lại các hàm dựng màn hình và dữ liệu mô phỏng từ đầu tệp kiểm thử gốc, cho đến khối `describe` đầu tiên. Mã tạo bộ thử tạm, chạy tuần tự rồi xóa thư mục tạm. Không cần mở Metro, kết nối máy thật hay khởi chạy API.

Phạm vi kiểm tra từng mục nằm trong phần Kết quả thử ở [bản so sánh](index.html). Ví dụ, mục 02 chỉ kiểm tra dữ liệu gửi tới API giả. Quy tắc ưu tiên ID được xác minh riêng bằng cách đọc dịch vụ phía máy chủ. Mục 05 không kích hoạt SMS. Mục 06 thử vòng đời của phần lưu ghi chú. Mục 08 mô phỏng kết quả hủy trên iOS. Mục 12 giữ màn hình tạo hóa đơn sau khi chuyển tới màn ký. Không đo thời gian người dùng hoặc tỷ lệ lỗi thực tế.

```sh
node <<'NODE'
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawnSync } = require('node:child_process')
const app = path.resolve('tradie-kite-app')
const notes = fs.readFileSync('docs/design/2026-12-30-mobile-field-audit/checks.md', 'utf8')
const groups = [...notes.matchAll(/^### ([\w-]+)\n\n```tsx\n([\s\S]*?)\n```/gm)]
if (groups.length !== 7) throw Error('Expected seven fixture groups')
const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'tradiekite-readonly-'))
try {
  fs.symlinkSync(path.join(app, 'node_modules'), path.join(dir, 'node_modules'), 'dir')
  const paths = groups.map(([, name, cases]) => {
    const file = path.join(app, '__tests__/screens', name + '.test.tsx')
    const text = fs.readFileSync(file, 'utf8')
    const end = text.indexOf('\ndescribe(')
    if (end < 0) throw Error('Fixture structure changed in ' + name)
    const source = (text.slice(0, end) + '\n' + cases)
      .replaceAll('../../src/', path.join(app, 'src') + '/')
    const test = path.join(dir, name + '.audit.test.tsx')
    fs.writeFileSync(test, source)
    return test
  })
  const config = path.join(dir, 'audit.cjs')
  fs.writeFileSync(config, [
    'const app = process.cwd()',
    "module.exports = { ...require(app + '/jest.config.js'), rootDir: app,",
    "  roots: [app, __dirname], setupFiles: [app + '/jest.setup.js'] }",
  ].join('\n'))
  const jest = require.resolve('jest/bin/jest', { paths: [app] })
  const result = spawnSync(process.execPath, [
    jest, '--config', config, '--watchman=false', '--runInBand', '--verbose', '--runTestsByPath', ...paths,
  ], { cwd: app, env: { ...process.env, TZ: 'Australia/Brisbane' }, stdio: 'inherit' })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
} finally {
  fs.rmSync(dir, { recursive: true, force: true })
}
NODE
```

## Các tình huống

### invoiceAndCustomerUpgrade

```tsx
it('01 · Extra part omitted after typing and pressing Create', async () => {
  mockApi.get.mockResolvedValueOnce({ data: { gstRegistered: false, hasAbn: true } })
  const navigation = { navigate: jest.fn(), goBack: jest.fn() }
  const r = await render(
    <InvoiceScreen navigation={navigation} route={{ params: { jobId: 'job1' } }} />,
  )
  await press(r, 'Add Labour 1hr, $95')
  await press(r, 'Add item')
  for (const [label, value] of [
    ['Description', 'Copper elbows'],
    ['Price ($)', '15.50'],
  ]) {
    await act(async () =>
      r.root.find((n) => n.type === TextField && n.props.label === label).props.onChangeText(value),
    )
  }
  expect(byLabel(r, 'Create invoice').props.disabled).toBeFalsy()
  mockApi.post.mockResolvedValueOnce({
    success: true,
    data: { id: 'inv1', totalCents: 9500, gstCents: 0 },
  })
  await press(r, 'Create invoice')
  expect(mockApi.post.mock.calls[0][1].items).toEqual([
    { description: 'Labour 1hr', quantity: 1, unitPriceCents: 9500 },
  ])
  expect(navigation.navigate.mock.calls[0][0]).toBe('Signature')
  expect(byLabel(r, 'Create invoice').props.disabled).toBeTruthy()
})
it('08 · iOS share cancel after issue leaves Sent and a reminder', async () => {
  const { Share } = require('react-native')
  const sentAt = '2026-12-25T12:00:00Z'
  const inv = {
    status: 'DRAFT',
    id: 'i1',
    invoiceNumber: 'INV-001',
    totalCents: 9500,
    gstCents: 0,
    subtotalCents: 9500,
    createdAt: sentAt,
  }
  const issued = { ...inv, status: 'SENT', sentAt, dueAt: '2027-01-01T12:00:00Z' }
  let current = inv
  mockApi.get.mockImplementation(async () => ({ success: true, data: current }))
  mockApi.patch.mockImplementation(async () => {
    current = issued
    return { success: true, data: current }
  })
  mockApi.post.mockResolvedValue({
    success: true,
    data: { url: 'https://example.test/invoice#' + 'x'.repeat(43) },
  })
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.dismissedAction })
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  try {
    const r = await render(
      <InvoiceDetailScreen
        navigation={{ goBack: jest.fn(), navigate: jest.fn() }}
        route={{ params: { invoice: inv } }}
      />,
    )
    await press(r, 'Send invoice')
    expect(mockApi.patch).toHaveBeenCalledWith('/invoices/i1/send')
    expect(share).toHaveBeenCalled()
    expect(alert.mock.calls[0][0]).toBe('Sharing cancelled')
    expect(hasText(r, 'Sent')).toBe(true)
    await press(r, 'More invoice actions')
    expect(
      r.root.findAll(
        (n) =>
          n.props.visible && n.props.options?.some?.((o) => o?.label === 'Share payment reminder'),
      ).length,
    ).toBeGreaterThan(0)
  } finally {
    share.mockRestore()
    alert.mockRestore()
  }
})
it('12 · Saved builder opens Signature and lets the displayed total change while Create stays disabled', async () => {
  mockApi.get.mockResolvedValueOnce({ data: { gstRegistered: false, hasAbn: true } })
  const navigation = { navigate: jest.fn(), goBack: jest.fn() }
  const r = await render(
    <InvoiceScreen navigation={navigation} route={{ params: { jobId: 'job1' } }} />,
  )
  await press(r, 'Add Labour 1hr, $95')
  mockApi.post.mockResolvedValueOnce({
    success: true,
    data: { id: 'inv1', totalCents: 9500, gstCents: 0 },
  })
  await press(r, 'Create invoice')
  expect(navigation.navigate).toHaveBeenCalledWith(
    'Signature',
    expect.objectContaining({ invoiceId: 'inv1', amountCents: 9500 }),
  )
  await press(r, 'Increase quantity for Labour 1hr')
  expect(hasText(r, 'Create invoice · $190.00')).toBe(true)
  expect(byLabel(r, 'Create invoice').props.disabled).toBe(true)
  expect(mockApi.post).toHaveBeenCalledTimes(1)
})
```

### dailyCoreUpgrade

```tsx
it('03 · Selected calendar day not handed over', async () => {
  mockApi.get.mockResolvedValue({ success: true, data: { jobs: [] } })
  const r = await render(<CalendarScreen navigation={navigation} />)
  const day = () => r.root.find((n) => !!n.props.dayComponent && !!n.props.current)
  await act(async () => day().props.onDayPress({ dateString: '2030-01-10' }))
  expect(day().props.current).toBe('2030-01-10')
  await press(r, 'Add job')
  expect(navigation.navigate).toHaveBeenCalledWith('Jobs', { screen: 'NewJob', initial: false })
})
it('09 · In 1 hr at 08:01 yields 09:30', () => {
  const { buildQuickSchedulePresets } = require('../../src/utils/when')
  const now = new Date(2026, 11, 30, 8, 1)
  const button = buildQuickSchedulePresets(now).find((s) => s.id === 'in1hr')
  expect(button.label).toBe('In 1 hr')
  expect(button.date.getTime() - now.getTime()).toBe(89 * 60000)
})
it('13 · Two different jobs have identical labels in Link job', async () => {
  const jobs = ['Milton', 'Toowong'].map((address, i) => ({
    id: String(i + 1),
    address,
    customerName: 'Mia',
    title: 'Job for Mia',
    status: 'UPCOMING',
  }))
  mockApi.get.mockResolvedValue({ data: { jobs }, success: true })
  const r = await render(<AddExpenseScreen navigation={navigation} route={{}} />)
  await press(r, 'Link job')
  const choices = r.root.findAll(
    (n) => n.props.title === 'Job for Mia' && typeof n.props.onToggle === 'function',
  )
  expect(choices.map((n) => [n.props.title, n.props.subtitle])).toEqual([
    ['Job for Mia', 'Mia'],
    ['Job for Mia', 'Mia'],
  ])
  expect(hasText(r, 'Milton')).toBeFalsy()
  expect(hasText(r, 'Toowong')).toBeFalsy()
  await act(async () => choices[1].props.onToggle())
  expect(byLabel(r, 'Job · Job for Mia')).toBeDefined()
})
it('11 · Late Brisbane job present on local calendar but excluded by the Today shortcut', async () => {
  const { isDashboardJob } = require('../../src/screens/jobs/JobListScreen')
  const day = '2026-12-30'
  const job = {
    id: 'night',
    scheduledAt: day + 'T23:30:00+10:00',
    status: 'UPCOMING',
    title: 'Emergency call',
  }
  const now = new Date(day + 'T08:00:00+10:00')
  expect(isDashboardJob(job, now)).toBe(false)
  mockApi.get.mockResolvedValue({ success: true, data: { jobs: [job] } })
  const r = await render(<CalendarScreen navigation={navigation} />)
  const calendar = () => r.root.find((n) => !!n.props.dayComponent && !!n.props.current)
  await act(async () => calendar().props.onDayPress({ dateString: day }))
  expect(hasText(r, 'Emergency call')).toBe(true)
})
```

### newJobUpgrade

```tsx
it('02 · ID A remains after editing name and phone to B', async () => {
  mockApi.post.mockImplementation(async (url) => ({
    success: true,
    data: url === '/maps/geocode' ? { confidence: 100 } : { id: 'j-new' },
  }))
  const r = await render(
    <NewJobScreen
      navigation={navigation}
      route={{
        params: {
          customer: {
            id: 'old',
            name: 'Customer A',
            phone: '0400000001',
            address: '14 Boundary Rd, Bardon',
          },
        },
      }}
    />,
  )
  const change = (v, newV) =>
    r.root
      .findAll((n) => n.props.value === v && typeof n.props.onChangeText === 'function')[0]
      .props.onChangeText(newV)
  await act(async () => {
    change('Customer A', 'Customer B')
    change('0400000001', '0400000002')
    r.root
      .findAll((n) => n.props.label === 'Job' && typeof n.props.onChangeText === 'function')[0]
      .props.onChangeText('Tap repair')
  })
  await press(r, 'Save job')
  expect(mockApi.post).toHaveBeenCalledWith(
    '/jobs',
    expect.objectContaining({
      customerId: 'old',
      customerName: 'Customer B',
      customerPhone: '0400000002',
    }),
  )
})
```

### moneyResync

```tsx
it('04 · Queued cash hides Collect on detail, but not in Unpaid', async () => {
  mockQueue.push({ action: 'RECORD_CASH_PAYMENT', payload: { invoiceId: 'i1' } })
  const item = invoice({ status: 'SENT', customerName: 'Ada' })
  serve({ '/invoices': { invoices: [item] }, '/invoices/i1': item })
  const list = await render(<InvoiceListScreen navigation={navigation} />)
  expect(pressable(list, 'Collect payment for INV-0042, Ada, $286.00')).toBeDefined()
  const detail = await render(
    <InvoiceDetailScreen navigation={navigation} route={{ params: { invoice: item } }} />,
  )
  expect(pressable(detail, 'Collect payment')).toBeUndefined()
  await act(async () => pressable(detail, 'More invoice actions').props.onPress())
  expect(
    detail.root.findAll(
      (n) =>
        n.props.visible && n.props.options?.some?.((o) => o?.label === 'Share payment reminder'),
    ).length,
  ).toBeGreaterThan(0)
})
it('14 · Two notes with distinct jobs and retries have identical visible labels', async () => {
  const { SyncHealthScreen } = require('../../src/screens/settings/SyncHealthScreen')
  const { ListRow } = require('@tradiemate/ui-native')
  mockQueue.push(
    ...[1, 5].map((retryCount) => ({
      action: 'UPDATE_NOTES',
      retryCount,
      id: 'x' + retryCount,
      timestamp: new Date().toISOString(),
      payload: { jobId: 'j' + retryCount },
    })),
  )
  const r = await render(<SyncHealthScreen navigation={navigation} />)
  expect(
    r.root.findAllByType(ListRow).map((n) => [n.props.title, n.props.subtitle, !!n.props.onPress]),
  ).toEqual([
    ['Job notes', 'Not synced · Try again', false],
    ['Job notes', 'Not synced · Try again', false],
  ])
})
it('06 · Failed online edits are absent after unmount and reload', async () => {
  const { useJobNotes, hasUnsavedNotes } = require('../../src/screens/jobs/useJobNotes')
  let result
  const Note = () => {
    result = useJobNotes('demo', true, jest.fn())
    return null
  }
  const r = await render(<Note />)
  await act(async () => {
    result.loadNotes('Existing')
    result.handleNotesChange('Extra material')
  })
  mockApi.patch.mockRejectedValueOnce(new Error('timeout'))
  await act(async () => {
    await result.saveNotes()
  })
  expect(result.saveFailed).toBe(true)
  expect(hasUnsavedNotes('demo')).toBe(true)
  await act(async () => r.unmount())
  expect(hasUnsavedNotes('demo')).toBe(false)
  await render(<Note />)
  await act(async () => result.loadNotes('Existing'))
  expect(result.notes).toBe('Existing')
})
```

### b8-slice1-trust

```tsx
it('07 · Back in the change-customer picker exits an edited quote', async () => {
  mockApi.get
    .mockResolvedValueOnce(success({ customers: [{ id: 'c', name: 'Sam' }] }))
    .mockResolvedValueOnce(success({ jobs: [] }))
    .mockResolvedValueOnce(success({ customers: [{ id: 'c', name: 'Sam' }] }))
  await render({ create: true, gstRegistered: true })
  await press('Sam')
  await act(async () => {
    control('Description').props.onChangeText('Sink')
    control('Unit price ($)').props.onChangeText('100')
  })
  await press('Change')
  const header = renderer.root.findAll((n) => typeof n.props.onLeadingPress === 'function')[0]
  await act(async () => header.props.onLeadingPress())
  expect(navigation.goBack).toHaveBeenCalledTimes(1)
  expect(mockApi.post).not.toHaveBeenCalled()
})
```

### designResyncJobs

```tsx
const showJob = async (canTrack = true) => {
  serve({
    '/jobs/j1': {
      id: 'j1',
      title: 'Tap repair',
      customerName: 'Mia',
      customerPhone: '0400000012',
      address: '1 King St',
      scheduledAt: new Date(Date.now() + 86400000).toISOString(),
      canTrack,
      status: 'UPCOMING',
      source: 'MANUAL',
    },
  })
  return render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
}
it('05 · Commute actions do not explain the tracking SMS beforehand', async () => {
  const r = await showJob()
  expect(r.root.findByType(SlideAction).props.label).toBe('Slide to start commute')
  expect(pressable(r, 'Start without tracking')).toBeDefined()
  expect(texts(r).join(' ')).not.toMatch(/tracking link|sms/i)
  expect(mockApi.post).not.toHaveBeenCalled()
})
it('10 · Confirmed manual job does not expose a reschedule action', async () => {
  const r = await showJob(false)
  expect(hasText(r, 'Confirmed')).toBe(true)
  expect(r.root.findByType(SlideAction).props.label).toBe('Slide to start job')
  expect([
    ...new Set(
      r.root
        .findAll((n) => typeof n.props.onPress === 'function')
        .map((n) => n.props.label || n.props.accessibilityLabel)
        .filter(Boolean),
    ),
  ]).toEqual(['Back', 'Call', 'Message', 'Navigate', 'Edit', 'Edit job notes', 'Add photo'])
})
it('15 · Notification marks payment read without opening the supplied invoice ID', async () => {
  const notif = {
    id: 'paid1',
    type: 'PAYMENT_RECEIVED',
    title: 'Payment received',
    body: '$95.00 paid for INV-003',
    isRead: false,
    createdAt: new Date().toISOString(),
    data: { invoiceId: 'i1', invoiceNumber: 'INV-003' },
  }
  serve({ '/notifications': { notifications: [notif] } })
  mockApi.patch.mockImplementation(() => body({}))
  const r = await render(<NotificationsScreen navigation={navigation} />)
  const row = r.root.findAll(
    (n) =>
      typeof n.props.onPress === 'function' &&
      n.props.accessibilityLabel?.includes('Payment received'),
  )[0]
  expect(notificationTarget(notif)).toBeNull()
  await act(async () => row.props.onPress())
  expect(mockApi.patch).toHaveBeenCalledWith('/notifications/paid1/read')
  expect(navigation.navigate).not.toHaveBeenCalled()
})
```

### todayDashboardUpgrade

```tsx
it('16 · Review invoices opens the tab with no filter or destination', async () => {
  const nowIso = new Date().toISOString()
  mockApi.get.mockImplementation((u) =>
    u.startsWith('/tradies/dashboard')
      ? body({
          jobs_today: 1,
          completed_today: 1,
          pending_invoices: 1,
          outstanding_cents: 0,
          estimated_revenue_today_cents: 0,
          next_job: null,
        })
      : u.startsWith('/jobs')
      ? body({
          jobs: [
            {
              id: 'closed',
              status: 'COMPLETED',
              scheduledAt: nowIso,
              title: 'Tap install',
              address: '2 St',
            },
          ],
        })
      : body({ notifications: [] }),
  )
  const view = await render(<DashboardScreen navigation={navigation} />)
  await press(view, 'Review invoices')
  expect(navigation.navigate).toHaveBeenCalledWith('Invoices')
})
```
