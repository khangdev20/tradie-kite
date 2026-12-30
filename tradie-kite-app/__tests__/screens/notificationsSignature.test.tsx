import React from 'react'
import { Alert, FlatList } from 'react-native'
import { format, isSameYear, startOfDay, subMinutes } from 'date-fns'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { NotificationsScreen } from '../../src/screens/notifications/NotificationsScreen'
import { SignatureScreen } from '../../src/screens/invoices/SignatureScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

let mockConnected = true
let mockProfile = { id: 'p1', orgId: 'org-1' }
jest.mock('../../src/store/auth.store',()=>({
  useAuthStore: Object.assign((select: any) => select({tradieId: 't1', profileContext: {activeProfile: mockProfile}}), {
    getState: () => ({tradieId: 't1', profileContextCurrent: true, profileContext: {activeProfile: mockProfile}}),
  }),
}))
const mockAddToQueue = jest.fn(() => true)

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
}))
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: mockConnected ? 'online' : 'offline', isConnected: mockConnected }),
}))
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: [], addToQueue: mockAddToQueue }),
}))

const mockApi = api as unknown as { get: jest.Mock; patch: jest.Mock }
const navigation = { navigate: jest.fn(), goBack: jest.fn() }
const live: Renderer[] = []

async function render(node: React.ReactElement, scheme: 'light' | 'dark' = 'light'): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(<ThemeProvider scheme={scheme}>{node}</ThemeProvider>)
  })
  live.push(r!)
  return r!
}

const collectText = (children: any): string => {
  if (children == null) return ''
  if (typeof children === 'string' || typeof children === 'number') return String(children)
  if (Array.isArray(children)) return children.map(collectText).join('')
  if (children.props) return collectText(children.props.children)
  return ''
}
const texts = (r: Renderer) =>
  r.root.findAll((n) => String(n.type) === 'Text').map((n) => collectText(n.props.children))
const hasText = (r: Renderer, text: string) => texts(r).some((t) => t.includes(text))

const pressable = (r: Renderer, name: string) =>
  r.root.findAll(
    (n) =>
      typeof n.props.onPress === 'function' &&
      (n.props.accessibilityLabel === name || n.props.label === name || n.props.title === name),
  )[0]

beforeEach(() => {
  jest.clearAllMocks()
  mockConnected = true
  mockProfile = { id: 'p1', orgId: 'org-1' }
  mockAddToQueue.mockReturnValue(true)
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('NotificationsScreen (ADR-0051 Slice 3)', () => {
  const nowIso = new Date().toISOString()
  const threeDaysAgoIso = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString()

  it.each(['ACCEPTED', 'DECLINED'])('reloads the stored decision for a public job request: %s', async (decision) => {
    const notice = (state: string) => ({
      data: {
        notifications: [
          {
            id: 'notice-1',
            title: 'New job request',
            body: 'Fix tap',
            type: 'JOB_ASSIGNED',
            createdAt: nowIso,
            data: { kind: 'PUBLIC_REQUEST', orgId:'org-1', jobId: 'job-1', decision: state },
          },
        ],
      },
    })
    mockApi.get.mockResolvedValueOnce(notice('PENDING')).mockResolvedValueOnce(notice(decision))
    mockApi.patch.mockResolvedValueOnce({ data: { decision } })
    const screen = await render(<NotificationsScreen navigation={navigation} />)
    const label = decision === 'ACCEPTED' ? 'Accept' : 'Decline'
    await act(async () => pressable(screen, label).props.onPress())
    expect(mockApi.patch).toHaveBeenCalledWith('/jobs/job-1/request-decision', { decision })
    expect(hasText(screen, decision === 'ACCEPTED' ? 'Accepted' : 'Declined')).toBe(true)
    expect(pressable(screen, 'Accept')).toBeUndefined()
    expect(pressable(screen, 'Decline')).toBeUndefined()
  })

  it('renders Inbox header, day headings, and marks items read in Light and Dark', async () => {
    mockApi.get.mockResolvedValue({
      success: true,
      data: {
        notifications: [
          {
            id: 'n1',
            type: 'JOB_ASSIGNED',
            title: 'New job assigned',
            body: 'Hot water service, Milton',
            isRead: false,
            createdAt: nowIso,
          },
          {
            id: 'n2',
            type: 'NEW_REVIEW',
            title: 'New 5-star review',
            body: 'Jake M. · Hot water system',
            isRead: true,
            createdAt: threeDaysAgoIso,
          },
        ],
      },
    })
    mockApi.patch.mockResolvedValue({ success: true, data: {} })

    const r = await render(<NotificationsScreen navigation={navigation} />, 'light')
    expect(hasText(r, 'Notifications')).toBe(true)
    expect(hasText(r, 'Today')).toBe(true)
    const earlier = new Date(threeDaysAgoIso)
    expect(texts(r)).toContain(format(earlier, isSameYear(earlier, new Date()) ? 'EEE, d MMM' : 'EEE, d MMM yyyy'))
    expect(texts(r)).not.toContain('Earlier')
    expect(hasText(r, 'New job assigned')).toBe(true)
    expect(hasText(r, 'New 5-star review')).toBe(true)

    const markAll = pressable(r, 'Mark all read')
    expect(markAll).toBeDefined()
    await act(async () => {
      await markAll.props.onPress()
    })
    expect(mockApi.patch).toHaveBeenCalledWith('/notifications/read-all')

    const dark = await render(<NotificationsScreen navigation={navigation} />, 'dark')
    expect(hasText(dark, 'Notifications')).toBe(true)
    expect(hasText(dark, 'Today')).toBe(true)
  })

  it('groups by local day, preserves order within a day and updates the group count on read', async () => {
    const today = startOfDay(new Date())
    const yesterday = subMinutes(today, 1)
    const item = (title: string, createdAt: string) => ({
      id: title, title, createdAt, isRead: false, type: 'PAYMENT_RECEIVED', body: 'Payment',
    })
    mockApi.get.mockResolvedValueOnce({ data: { notifications: [
      item('Missing', 'invalid'),
      item('Old', new Date(2000, 0, 1, 12).toISOString()),
      item('Late', yesterday.toISOString()),
      item('First', today.toISOString()),
      item('Second', today.toISOString()),
    ] } })
    mockApi.patch.mockResolvedValueOnce({ success: true })
    const r = await render(<NotificationsScreen navigation={navigation} />)
    const titles = ['First', 'Second', 'Late', 'Old', 'Missing']
    const order = () => texts(r).filter(text => titles.includes(text))
    expect(order()).toEqual(titles)
    expect(texts(r)).toEqual(expect.arrayContaining([
      'Today', '2 unread', '12:00 AM', 'Yesterday', '11:59 PM', 'Sat, 1 Jan 2000', 'Earlier',
    ]))
    expect(texts(r)).not.toContain('Unread')
    const stamp = format(today, 'd MMM yyyy, h:mm a')
    await act(async () => {
      pressable(r, 'Unread. First. Payment. ' + stamp).props.onPress()
    })
    expect(order()).toEqual(titles)
    expect(texts(r)).not.toContain('2 unread')
    expect(r.root.findByProps({ accessibilityRole: 'header', accessibilityLabel: 'Today, 1 unread' })).toBeDefined()
    expect(r.root.findByProps({ accessibilityRole: 'text', accessibilityLabel: 'Read. First. Payment. ' + stamp })).toBeDefined()
  })

  it('virtualizes messages within a single day and counts unread messages outside the window', async () => {
    const notifications = Array.from({ length: 100 }, (_, i) => ({
      id: 'id-' + i, title: 'Update ' + i, body: 'Paid', type: 'PAYMENT_RECEIVED', isRead: false, createdAt: nowIso,
    }))
    mockApi.get.mockResolvedValueOnce({ data: { notifications } })
    mockApi.patch.mockResolvedValueOnce({ success: true })
    const r = await render(<NotificationsScreen navigation={navigation} />)
    const list = () => r.root.findByType(FlatList).props
    const rows = list().data
    expect(rows).toHaveLength(101)
    expect(hasText(r, '100 unread')).toBe(true)
    expect(hasText(r, 'Update 0')).toBe(true)
    expect(hasText(r, 'Update 99')).toBe(false)
    await act(async () => { list().onScroll({ nativeEvent: { contentOffset: { y: 60 } } }) })
    expect(list().data).toBe(rows)
    await act(async () => { await pressable(r, 'Mark all read').props.onPress() })
    expect(list().data[100].isRead).toBe(true)
    expect(pressable(r, 'Mark all read')).toBeUndefined()
  })

  it('keeps a pending request locked when its row unmounts and comes back', async () => {
    const request = {
      id: 'n1', title: 'Tap repair', body: 'Milton', type: 'JOB_ASSIGNED', isRead: false, createdAt: nowIso,
      data: { kind: 'PUBLIC_REQUEST', orgId: 'org-1', jobId: 'j1', decision: 'PENDING' },
    }
    const notice = { data: { notifications: [request] } }
    mockApi.get
      .mockResolvedValueOnce(notice)
      .mockResolvedValueOnce({ data: { notifications: [] } })
      .mockResolvedValueOnce(notice)
      .mockResolvedValueOnce({ data: { notifications: [{ ...request, data: { ...request.data, decision: 'ACCEPTED' } }] } })
    let finish!: (value: unknown) => void
    mockApi.patch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const r = await render(<NotificationsScreen navigation={navigation} />)
    const refresh = () => act(async () => { r.root.findByType(FlatList).props.refreshControl.props.onRefresh() })
    await act(async () => { pressable(r, 'Accept').props.onPress() })
    await refresh()
    expect(pressable(r, 'Accept')).toBeUndefined()
    await refresh()
    expect(pressable(r, 'Accept').props.loading).toBe(true)
    expect(pressable(r, 'Decline').props.disabled).toBe(true)
    await act(async () => { pressable(r, 'Decline').props.onPress() })
    expect(mockApi.patch).toHaveBeenCalledTimes(1)
    await act(async () => { finish({ data: { decision: 'ACCEPTED' } }) })
    expect(hasText(r, 'Accepted')).toBe(true)
  })

  it('drops late results from the previous profile when the inbox switches business', async () => {
    const notice = (title: string) => ({ data: { notifications: [{
      id: 'n1', title, body: 'Paid', type: 'PAYMENT_RECEIVED', isRead: false, createdAt: nowIso,
    }] } })
    let finish!: (value: unknown) => void
    mockApi.get
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
      .mockResolvedValueOnce(notice('Current profile'))
    const r = await render(<NotificationsScreen navigation={navigation} />)
    mockProfile = { id: 'p2', orgId: 'org-2' }
    await act(async () => {
      r.update(<ThemeProvider scheme="light"><NotificationsScreen navigation={navigation} /></ThemeProvider>)
    })
    await act(async () => { finish(notice('Previous profile')) })
    expect(hasText(r, 'Current profile')).toBe(true)
    expect(hasText(r, 'Previous profile')).toBe(false)
  })

  const payment = {
    id: 'pay', type: 'PAYMENT_RECEIVED', title: 'Payment received', body: '$95.00', createdAt: nowIso,
    data: { invoiceId: 'i1', invoiceNumber: 'untrusted' },
  }
  const receipt = { id: 'i1', status: 'PAID', invoiceNumber: 'INV-004', totalCents: 9500 }
  const viewInvoice = (r: Renderer) => r.root.findAll(n =>
    n.props.onPress && n.props.accessibilityLabel?.startsWith('View invoice, Payment received'),
  )[0].props.onPress()

  const recent = Array.from({ length: 60 }, (_, i) => ({
    ...payment, id: 'seen-' + i, title: 'Payment ' + i, isRead: true,
  }))

  it('F11 opens an unread invoice beyond 60 read messages and keeps its row on return', async () => {
    let focus!: () => Promise<void>
    let blur!: () => void
    const nav = { ...navigation, isFocused: () => true, addListener: (event: string, callback: typeof focus) => {
      if (event === 'focus') focus = callback
      if (event === 'blur') blur = callback
    } }
    mockApi.get
      .mockResolvedValueOnce({ data: { notifications: recent.slice(0, 30), unreadCount: 1 } })
      .mockResolvedValueOnce({ data: { notifications: recent.slice(30), unreadCount: 1 } })
      .mockResolvedValueOnce({ data: { notifications: [{ ...payment, isRead: false }], unreadCount: 1 } })
      .mockResolvedValueOnce({ success: true, data: receipt })
      .mockResolvedValueOnce({ data: { notifications: [...recent, { ...payment, isRead: true }], unreadCount: 0 } })
    mockApi.patch.mockResolvedValueOnce({ success: true })
    const r = await render(<NotificationsScreen navigation={nav} />)
    const list = () => r.root.findByType(FlatList).props
    await act(async () => { await focus() })
    expect(mockApi.get).toHaveBeenCalledTimes(1)
    expect(pressable(r, 'Mark all read')).toBeDefined()
    await act(async () => { await Promise.all([list().onEndReached(), list().onEndReached()]) })
    expect(mockApi.get).toHaveBeenCalledTimes(2)
    await act(async () => { await list().onEndReached() })
    expect(mockApi.get).toHaveBeenLastCalledWith('/notifications', { params: { limit: 30, offset: 60 } })
    expect(list().data[0].unread).toBe(1)
    const row = await render(list().renderItem({ item: list().data[61], index: 61 }))
    await act(async () => { await viewInvoice(row) })
    expect(mockApi.patch).toHaveBeenCalledWith('/notifications/pay/read')
    expect(navigation.navigate).toHaveBeenCalledWith('InvoiceDetail', { invoice: receipt })
    expect(pressable(r, 'Mark all read')).toBeUndefined()
    await act(async () => { blur(); await focus() })
    expect(mockApi.get).toHaveBeenLastCalledWith('/notifications', { params: { limit: 61, offset: 0 } })
    expect(list().data[61]).toMatchObject({ id: payment.id, isRead: true })
  })

  it('F11 retries the same offset, removes overlaps and hides other profiles on later pages', async () => {
    const page = recent.slice(0, 30)
    mockApi.get.mockResolvedValueOnce({ data: { notifications: page, unreadCount: 1 } })
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce({ data: { notifications: [
        page[29], { ...payment, isRead: false, data: { invoiceId: 'private', orgId: 'other' } },
      ], unreadCount: 1 } })
    const r = await render(<NotificationsScreen navigation={navigation} />)
    const list = () => r.root.findByType(FlatList).props
    await act(async () => { await list().onEndReached() })
    expect(list().data).toHaveLength(31)
    await act(async () => { await list().ListFooterComponent.props.onPress() })
    expect(mockApi.get).toHaveBeenLastCalledWith('/notifications', { params: { limit: 30, offset: 30 } })
    expect(list().data).toHaveLength(32)
    expect(list().data[31].data).toEqual({ orgId: 'other' })
    await act(async () => { await list().onEndReached() })
    expect(mockApi.get).toHaveBeenCalledTimes(3)
  })

  it('F11 keeps Mark all read effective when an older page was already in flight', async () => {
    let resolvePage!: (value: unknown) => void
    mockApi.get.mockResolvedValueOnce({ data: { notifications: recent.slice(0, 30), unreadCount: 1 } })
      .mockImplementationOnce(() => new Promise(resolve => { resolvePage = resolve }))
      .mockResolvedValueOnce({ data: { notifications: [{ ...payment, isRead: true }], unreadCount: 0 } })
    mockApi.patch.mockResolvedValueOnce({ success: true })
    const r = await render(<NotificationsScreen navigation={navigation} />)
    const list = () => r.root.findByType(FlatList).props
    await act(async () => {
      const pending = list().onEndReached()
      await pressable(r, 'Mark all read').props.onPress()
      resolvePage({ data: { notifications: [{ ...payment, isRead: false }], unreadCount: 1 } })
      await pending
    })
    expect(list().data[31].isRead).toBe(true)
    expect(pressable(r, 'Mark all read')).toBeUndefined()
  })

  it.each([true, false])('opens the invoice in the inbox stack independently of read status %s', async isRead => {
    mockApi.get.mockResolvedValueOnce({ success: true, data: { notifications: [{ ...payment, isRead }] } })
      .mockResolvedValueOnce({ success: true, data: receipt })
    mockApi.patch.mockRejectedValueOnce(new Error('read receipt unavailable'))
    const r = await render(<NotificationsScreen navigation={navigation} />)
    await act(async () => { await viewInvoice(r) })
    expect(mockApi.get).toHaveBeenCalledWith('/invoices/i1', { headers: { 'X-Expected-Profile-Id': 'p1' } })
    expect(navigation.navigate).toHaveBeenCalledWith('InvoiceDetail', { invoice: receipt })
    expect(mockApi.patch).toHaveBeenCalledTimes(isRead ? 0 : 1)
    mockApi.patch.mockReset()
  })

  it('ignores a payment read that finishes after a profile switch', async () => {
    mockApi.get.mockResolvedValueOnce({ success: true, data: { notifications: [{ ...payment, isRead: true }] } })
      .mockImplementationOnce(async () => {
        mockProfile = { id: 'p2', orgId: 'other' }
        return { success: true, data: receipt }
      })
    const r = await render(<NotificationsScreen navigation={navigation} />)
    await act(async () => { await viewInvoice(r) })
    expect(navigation.navigate).not.toHaveBeenCalled()
  })

  it.each(['offline', 'wrong id', 'forbidden'])('keeps the notification readable when %s', async failure => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    mockConnected = failure !== 'offline'
    mockApi.get.mockResolvedValueOnce({ success: true, data: { notifications: [{ ...payment, isRead: true }] } })
    if (failure === 'forbidden') mockApi.get.mockRejectedValueOnce({ status: 403 })
    if (failure === 'wrong id') mockApi.get.mockResolvedValueOnce({ success: true, data: { ...receipt, id: 'i2' } })
    const r = await render(<NotificationsScreen navigation={navigation} />)
    await act(async () => { await viewInvoice(r) })
    expect(navigation.navigate).not.toHaveBeenCalled()
    expect(alert).toHaveBeenCalledWith('Invoice unavailable', expect.any(String))
    expect(hasText(r, '$95.00')).toBe(true)
    alert.mockRestore()
  })

  it('marks a single unread notification read on press', async () => {
    mockApi.get.mockResolvedValue({
      success: true,
      data: {
        notifications: [
          {
            id: 'n1',
            type: 'PAYMENT_RECEIVED',
            title: 'Payment received',
            body: '$308.00',
            isRead: false,
            createdAt: nowIso,
          },
        ],
      },
    })
    mockApi.patch.mockResolvedValue({ success: true, data: {} })

    const r = await render(<NotificationsScreen navigation={navigation} />)
    const row = r.root.findAll(
      (n) =>
        typeof n.props.onPress === 'function' &&
        typeof n.props.accessibilityLabel === 'string' &&
        n.props.accessibilityLabel.includes('Payment received'),
    )[0]
    expect(row).toBeDefined()
    await act(async () => {
      await row.props.onPress()
    })
    expect(mockApi.patch).toHaveBeenCalledWith('/notifications/n1/read')
  })

  it('conceals a public request for another business and provides no job actions', async () => {
    mockApi.get.mockResolvedValueOnce({ data: { notifications: [{
      id: 'n7', type: 'JOB_ASSIGNED', title: 'New job request', body: 'Private address', isRead: false,
      createdAt: nowIso, data: { kind: 'PUBLIC_REQUEST', orgId: 'org-2', jobId: 'j7', decision: 'PENDING' },
    }] } })
    const r = await render(<NotificationsScreen navigation={navigation} />)
    expect(hasText(r, 'Switch to your personal profile')).toBe(true)
    expect(hasText(r, 'Private address')).toBe(false)
    for (const action of ['Accept', 'Decline', 'View details']) expect(pressable(r, action)).toBeUndefined()
    expect(hasText(r, '1 unread')).toBe(true)
  })

  it('keeps the unread label on failure and allows retrying a single update', async () => {
    mockApi.get.mockResolvedValueOnce({ data: { notifications: [{
      id: 'n8', type: 'PAYMENT_RECEIVED', title: 'Payment', body: 'Received', isRead: false, createdAt: nowIso,
    }] } })
    mockApi.patch.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({ success: true })
    const r = await render(<NotificationsScreen navigation={navigation} />)
    const mark = pressable(r, 'Mark all read').props.onPress
    await act(async () => { await Promise.all([mark(), mark()]) })
    expect(mockApi.patch).toHaveBeenCalledTimes(1)
    expect(hasText(r, 'Couldn’t mark as read')).toBe(true)
    expect(hasText(r, '1 unread')).toBe(true)
    await act(async () => { await mark() })
    expect(hasText(r, '1 unread')).toBe(false)
  })

  it('shows empty state and error banner gracefully', async () => {
    mockApi.get.mockResolvedValueOnce({ success: true, data: { notifications: [] } })
    const empty = await render(<NotificationsScreen navigation={navigation} />)
    expect(hasText(empty, "You're all caught up")).toBe(true)

    mockApi.get.mockRejectedValueOnce(new Error('Network down'))
    const errored = await render(<NotificationsScreen navigation={navigation} />)
    expect(hasText(errored, 'Network down')).toBe(true)
    expect(hasText(errored, "You're all caught up")).toBe(false)
  })
})

describe('SignatureScreen (ADR-0051 Slice 3)', () => {
  const validSig = 'data:image/png;base64,' + 'A'.repeat(240)

  it('renders amount summary, Clear and Done controls in Light and Dark', async () => {
    const r = await render(
      <SignatureScreen
        navigation={navigation}
        route={{
          params: {
            invoiceId: 'inv-1',
            amountCents: 28600,
            customerName: 'Sarah Kowalski',
            jobTitle: 'Blocked drain, Kitchen',
          },
        }}
      />,
      'light',
    )
    expect(hasText(r, 'Sarah Kowalski agrees to pay for')).toBe(true)
    expect(hasText(r, 'Blocked drain, Kitchen')).toBe(true)
    expect(hasText(r, '$286.00')).toBe(true)
    expect(hasText(r, 'Sign above the line')).toBe(true)
    expect(pressable(r, 'Clear signature')).toBeDefined()
    expect(pressable(r, 'Done')).toBeDefined()

    const dark = await render(
      <SignatureScreen navigation={navigation} route={{ params: { invoiceId: 'inv-1', amountCents: 28600 } }} />,
      'dark',
    )
    expect(hasText(dark, '$286.00')).toBe(true)
  })

  it('saves signature via PATCH /invoices/:id/signature when online and queues offline', async () => {
    mockApi.patch.mockResolvedValue({ success: true, data: {} })
    const r = await render(
      <SignatureScreen navigation={navigation} route={{ params: { invoiceId: 'inv-1', amountCents: 28600 } }} />,
    )

    const canvas = r.root.findAll((n) => typeof n.props.onOK === 'function' && typeof n.props.onEnd === 'function')[0]
    expect(canvas).toBeDefined()
    const pad = () => r.root.findByProps({ accessibilityLabel: 'Signature pad' })
    expect(pad().props.accessibilityValue.text).toBe('No signature yet')
    expect(canvas.props.webviewProps.importantForAccessibility).toBe('no-hide-descendants')

    await act(async () => {
      canvas.props.onEnd()
    })
    expect(pad().props.accessibilityValue.text).toBe('Signature added')
    await act(async () => {
      await canvas.props.onOK(validSig)
    })

    expect(mockApi.patch).toHaveBeenCalledWith(
      '/invoices/inv-1/signature',
      expect.objectContaining({ invoiceId: 'inv-1', signatureData: validSig }),
    )
    expect(navigation.navigate).toHaveBeenCalledWith('Payment', { invoiceId: 'inv-1', amountCents: 28600 })

    // Offline path
    mockConnected = false
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const offlineInvoice = { invoiceId: 'inv-2', invoiceNumber: 'INV-0042', customerName: 'Jo',
      jobTitle: 'Repair', jobId: 'job-2', profileId: 'profile-2', amountCents: 10000 }
    const rOff = await render(
      <SignatureScreen navigation={navigation} route={{ params: offlineInvoice }} />,
    )
    const canvasOff = rOff.root.findAll(
      (n) => typeof n.props.onOK === 'function' && typeof n.props.onEnd === 'function',
    )[0]
    await act(async () => {
      canvasOff.props.onEnd()
    })
    await act(async () => {
      await canvasOff.props.onOK(validSig)
    })
    expect(mockAddToQueue).toHaveBeenCalledTimes(1)
    expect(mockAddToQueue).toHaveBeenCalledWith(
      'SAVE_SIGNATURE',
      expect.objectContaining({ invoiceId: 'inv-2', signatureData: validSig }),
    )
    await act(async () => { alertSpy.mock.calls.at(-1)?.[2]?.[0].onPress?.() })
    expect(navigation.navigate).toHaveBeenLastCalledWith('Payment', offlineInvoice)
    alertSpy.mockRestore()
  })
})

it('rejects blank signatures and keeps the drawing available for retry after an offline save error', async () => {
  mockConnected = false
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  try {
    const r = await render(
      <SignatureScreen navigation={navigation} route={{ params: { invoiceId: 'inv-x', amountCents: 4100 } }} />,
    )
    const pad = r.root.findAll((n) => n.props.onOK && n.props.onEnd)[0]
    await act(async () => pad.props.onEnd())
    await act(async () => pad.props.onOK(''))
    expect(mockAddToQueue).not.toHaveBeenCalled()
    mockAddToQueue.mockImplementationOnce(() => { throw new Error('Storage full') })
    await act(async () => pad.props.onOK('ink'))
    expect(alert).toHaveBeenCalledWith('Save Failed', 'Storage full')
    expect(mockAddToQueue).toHaveBeenCalledTimes(1)
    expect(navigation.navigate).not.toHaveBeenCalled()
    await act(async () => pad.props.onOK('ink'))
    expect(mockAddToQueue).toHaveBeenCalledWith('SAVE_SIGNATURE', expect.objectContaining({ invoiceId: 'inv-x' }))
    const buttons = alert.mock.calls[alert.mock.calls.length - 1][2]
    buttons?.[0].onPress?.()
    expect(navigation.navigate).toHaveBeenCalledWith('Payment', { invoiceId: 'inv-x', amountCents: 4100 })
  } finally {
    alert.mockRestore()
  }
})

it('returns to review or sign later and protects ink on any back action', async () => {
  const { usePreventRemove } = require('@react-navigation/native')
  const dispatch = jest.fn()
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  try {
    const r = await render(
      <SignatureScreen navigation={{ ...navigation, dispatch }}
        route={{ params: { invoiceId: 'inv-9', amountCents: 9500, invoiceNumber: 'INV-9' } }} />,
    )
    await act(async () => pressable(r, 'Review invoice').props.onPress())
    await act(async () => pressable(r, 'Sign later').props.onPress())
    expect(navigation.goBack).toHaveBeenCalledTimes(2)
    expect(mockApi.patch).not.toHaveBeenCalled()
    expect(mockAddToQueue).not.toHaveBeenCalled()
    const canvas = r.root.findAll(n => n.props.onOK && n.props.onEnd)[0]
    await act(async () => canvas.props.onEnd())
    const [guarded, attempt] = usePreventRemove.mock.calls.at(-1)
    expect(guarded).toBe(true)
    const action = { type: 'GO_BACK' }
    attempt({ data: { action } })
    alert.mock.calls.at(-1)?.[2]?.[0].onPress?.()
    expect(dispatch).not.toHaveBeenCalled()
    attempt({ data: { action } })
    alert.mock.calls.at(-1)?.[2]?.[1].onPress?.()
    expect(dispatch).toHaveBeenCalledWith(action)
    expect(navigation.navigate).not.toHaveBeenCalled()
  } finally {
    alert.mockRestore()
  }
})
