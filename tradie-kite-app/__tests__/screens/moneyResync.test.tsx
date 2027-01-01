// ADR-0057 — design re-sync: Invoices, Invoice, Account, Documents, Earnings.
import React from 'react'
import { FlatList, Linking, StyleSheet, Text, useWindowDimensions } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { I18nextProvider } from 'react-i18next'
import { format, subDays } from 'date-fns'
import { Button, Screen, ScreenFooter, THEME_PRESETS, ThemeProvider } from '@tradiemate/ui-native'
import { createI18nInstance } from '../../src/i18n'
import * as snapshots from '../../src/offline/snapshots'
import api from '../../src/services/apiService'
import { InvoiceListScreen } from '../../src/screens/invoices/InvoiceListScreen'
import { InvoiceDetailScreen, invoiceStatusDisplay } from '../../src/screens/invoices/InvoiceDetailScreen'
import { InvoiceShortcuts } from '../../src/screens/invoices/InvoiceShortcuts'
import { MoneyPair } from '../../src/components/shared/MoneyTotal'
import { ActivityFilters } from '../../src/components/shared/ActivityFilters'
import { InvoiceDraftEntry } from '../../src/screens/invoices/debug/InvoiceDraftEntry'
import { InvoiceScreen } from '../../src/screens/invoices/InvoiceScreen'
import { AccountScreen } from '../../src/screens/profile/AccountScreen'
import { DocumentsScreen } from '../../src/screens/documents/DocumentsScreen'
import { EarningsScreen } from '../../src/screens/earnings/EarningsScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ default: jest.fn() }))
jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
}))
const mockAuthState: Record<string, any> = {
  tradieId: 't1',
  firstName: 'Mia',
  profileContext: {
    account: { id: 't1', firstName: 'Mia', lastName: 'Carter' },
    activeProfile: { id: 'p1', orgId: 'o1', orgName: 'Carter Plumbing & Gas', role: 'owner' },
    profiles: [{ id: 'p1', orgId: 'o1', orgName: 'Carter Plumbing & Gas', role: 'owner' }],
  },
  logout: jest.fn(),
  refreshProfileContext: jest.fn(),
}
jest.mock('../../src/store/auth.store', () => {
  const hook: any = (selector?: (s: any) => any) => (selector ? selector(mockAuthState) : mockAuthState)
  hook.getState = () => mockAuthState
  return { useAuthStore: hook }
})
const mockQueue: { action: string; payload: { invoiceId: string } }[] = []
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: mockQueue, addToQueue: jest.fn(), syncQueue: jest.fn(), clearAccountQueue: jest.fn() }),
}))
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: 'online', isConnected: true }),
}))
jest.mock('../../src/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ subscription: null, isLimitReached: () => false }),
}))

const mockApi = api as unknown as { get: jest.Mock }
const body = (data: unknown) => Promise.resolve({ success: true, data })

function serve(routes: Record<string, unknown>) {
  mockApi.get.mockImplementation((url: string) => {
    const key = url.split('?')[0]
    return body(key in routes ? routes[key] : {})
  })
}

const navigation = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  addListener: jest.fn(() => () => {}),
}
const i18n = createI18nInstance()
const live: Renderer[] = []

async function render(node: React.ReactElement, scheme: 'light' | 'dark' = 'light'): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider scheme={scheme}>{node}</ThemeProvider>
      </I18nextProvider>,
    )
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
  mockQueue.length = 0
  jest.clearAllMocks()
  jest.mocked(useWindowDimensions).mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 })
  serve({})
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
  jest.restoreAllMocks()
})

const now = new Date()
const invoice = (over: Record<string, unknown> = {}) => ({
  id: 'i1',
  invoiceNumber: 'INV-0042',
  status: 'SENT',
  subtotalCents: 26000,
  gstCents: 2600,
  totalCents: 28600,
  jobId: null,
  createdAt: subDays(now, 10).toISOString(),
  dueAt: null,
  paidAt: null,
  signedAt: null,
  ...over,
})

describe('invoice status words (Invoices.dc.html)', () => {
  it('uses the board copy', () => {
    const today = new Date('2026-12-14T03:00:00.000Z')
    expect(invoiceStatusDisplay({ status: 'OVERDUE', dueAt: '2026-12-11T03:00:00.000Z' }, today)).toEqual({ label: 'Overdue 3 days', tone: 'danger' })
    expect(invoiceStatusDisplay({ status: 'OVERDUE', dueAt: '2026-12-13T03:00:00.000Z' }, today).label).toBe('Overdue 1 day')
    expect(invoiceStatusDisplay({ status: 'OVERDUE', dueAt: null }, today).label).toBe('Overdue')
    expect(invoiceStatusDisplay({ status: 'SENT', dueAt: null }, today)).toEqual({ label: 'Awaiting payment', tone: 'warning' })
    expect(invoiceStatusDisplay({ status: 'PAID', dueAt: null }, today)).toEqual({ label: 'Paid', tone: 'positive' })
    expect(invoiceStatusDisplay({ status: 'DRAFT', dueAt: null }, today)).toEqual({ label: 'Draft', tone: 'neutral' })
  })
})

describe('Invoice scrolling', () => {
  it.each(['list', 'detail'])('keeps %s content stable across the divider and compact thresholds', async kind => {
    serve({ '/invoices': { invoices: [invoice()] }, '/invoices/i1': invoice() })
    const r = await render(kind === 'list'
      ? <InvoiceListScreen navigation={navigation} />
      : <InvoiceDetailScreen navigation={navigation} route={{ params: { invoice: invoice() } }} />)
    const scroll = () => kind === 'list' ? r.root.findByType(FlatList) : r.root.findByType(Screen)
    const content = () => kind === 'list' ? scroll().props.data : scroll().props.children
    const initial = content()
    for (const y of [5, 45, 100, 12, 0, -20]) {
      await act(async () => { scroll().props.onScroll({ nativeEvent: { contentOffset: { y } } }) })
      expect(content() === initial).toBe(true)
    }
  })
})

describe('Invoices list', () => {
  it('uses the last synced overdue count and the issuer’s calendar for labels and filtering', async () => {
    const item = invoice({
      status: 'OVERDUE', overdueDays: 13, timeZone: 'Australia/Sydney',
      dueAt: '2026-01-08T13:30:00Z', customerName: 'Mia Carter',
    })
    serve({ '/invoices': { invoices: [item] } })
    const r = await render(<InvoiceListScreen navigation={navigation} />)
    const filter = (day: number) => act(async () => {
      const date = new Date(2026, 0, day)
      r.root.findByType(ActivityFilters).props.onApply({
        values: ['unpaid'], period: { kind: 'custom', from: date, to: date },
      })
    })
    await filter(8)
    expect(hasText(r, 'INV-0042')).toBe(false)
    await filter(9)
    expect(pressable(r, 'Mia Carter, 13 days overdue, INV-0042, $286.00, Due 9 Jan 2026')).toBeDefined()
  })

  it('groups issued invoices under the same local due day across UTC midnight', async () => {
    const timeZone = 'Australia/Perth'
    const invoices = [
      invoice({ id: 'a', timeZone, dueAt: '2026-06-30T16:01:00Z' }),
      invoice({ id: 'b', timeZone, dueAt: '2026-07-01T15:59:00Z' }),
    ]
    serve({ '/invoices': { invoices } })
    const r = await render(<InvoiceListScreen navigation={navigation} />)
    expect(r.root.findByProps({ accessibilityLabel: 'Due 1 Jul 2026, 2 invoices' })).toBeDefined()
  })

  it.each([
    [1, '1 day overdue'],
    [17, '17 days overdue'],
    [null, 'Overdue'],
  ] as const)('shows the overdue notice once after the dated reference for %s days', async (days, notice) => {
    const due = days ? subDays(now, days) : null
    const item = invoice({
      status: 'OVERDUE', customerName: 'Mia Carter', jobTitle: 'Tap repair',
      dueAt: due?.toISOString() ?? null, createdAt: '2026-12-01T12:00:00',
    })
    serve({ '/invoices': { invoices: [item] } })
    const r = await render(<InvoiceListScreen navigation={navigation} />)
    const date = due ? `Due ${format(due, 'd MMM yyyy')}` : 'No due date, Created 1 Dec 2026'
    const details = pressable(r, `Mia Carter, ${notice}, Tap repair, INV-0042, $286.00, ${date}`)
    const lines = details.findAllByType(Text).map(n => collectText(n.props.children))
    expect(lines).toEqual(['Mia Carter', 'Tap repair', `INV-0042 · ${date.replace(', ', ' · ')}`, notice])
    expect(pressable(r, 'Collect payment for INV-0042, Mia Carter, $286.00')).toBeDefined()
  })

  it.each([[390, 1], [320, 2]])('keeps the reference inside the details target and Collect separate at %i pt and scale %i', async (width, fontScale) => {
    jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 844, scale: 3, fontScale })
    const item = invoice({ customerName: 'Mia Carter', jobTitle: 'Tap repair', dueAt: '2026-12-13T12:00:00' })
    serve({ '/invoices': { invoices: [item] } })
    const r = await render(<InvoiceListScreen navigation={navigation} />)
    const details = pressable(r, 'Mia Carter, Tap repair, INV-0042, $286.00, Awaiting payment, Due 13 Dec 2026')
    const collect = pressable(r, 'Collect payment for INV-0042, Mia Carter, $286.00')
    const lines = details.findAllByType(Text).map(n => collectText(n.props.children))
    expect(lines).toContain('INV-0042 · Due 13 Dec 2026')
    expect(lines).not.toContain('Collect')
    await act(async () => { details.props.onPress() })
    expect(navigation.navigate).toHaveBeenCalledWith('InvoiceDetail', { invoice: item })
    await act(async () => { collect.props.onPress() })
    expect(navigation.navigate).toHaveBeenCalledTimes(2)
    expect(navigation.navigate).toHaveBeenLastCalledWith('Payment', expect.objectContaining({ invoiceId: item.id }))
  })

  it.each([
    [390, 1, true],
    [320, 1, false],
    [390, 2, false],
  ] as const)('keeps one Debug entry at %i pt and scale %f, outside the scrollable chips', async (width, fontScale, inline) => {
    jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 844, scale: 2, fontScale })
    serve({ '/invoices': { invoices: [invoice()] } })
    const r = await render(<InvoiceListScreen navigation={navigation} />)
    const filters = () => r.root.findByType(ActivityFilters)
    expect(r.root.findAllByType(InvoiceDraftEntry)).toHaveLength(1)
    expect(!!filters().props.trailing).toBe(inline)
    expect(r.root.findByType(MoneyPair).props.plain).toBe(true)
    await act(async () => {
      filters().props.onApply({ values: ['unpaid'], period: { kind: 'week' } })
    })
    expect(filters().props.trailing).toBeNull()
    expect(r.root.findAllByType(InvoiceDraftEntry)).toHaveLength(1)
    await act(async () => { r.root.findByProps({ accessibilityLabel: 'Search invoices' }).props.onPress() })
    expect(r.root.findAllByType(InvoiceDraftEntry)).toHaveLength(0)
    expect(r.root.findAllByType(MoneyPair)).toHaveLength(0)
  })

  it.each(THEME_PRESETS)('uses the selected $id surface and matching foreground in both schemes', async ({ id, palettes }) => {
    for (const scheme of ['light', 'dark'] as const) {
      const r = await render(
        <ThemeProvider scheme={scheme} themeId={id}>
          <MoneyPair first={{ label: 'To collect', amount: '$485.00' }} second={{ label: 'Paid', amount: '$0.00' }} />
        </ThemeProvider>,
      )
      const pair = r.root.findByType(MoneyPair).children[0] as ReactTestRenderer.ReactTestInstance
      expect(StyleSheet.flatten(pair.props.style).backgroundColor).toBe(palettes[scheme].ctaTint)
      const values = pair.findAllByType(Text)
      expect(values).toHaveLength(4)
      for (const value of values) expect(StyleSheet.flatten(value.props.style).color).toBe(palettes[scheme].ctaTintText)
    }
  })

  it.each([
    [390, 1, '$1,057.00', 'row'],
    [390, 2, '$1,057.00', 'column'],
    [320, 1, '$1,234,567.89', 'column'],
  ] as const)('keeps both labelled amounts legible at %i pt, scale %f and %s', async (width, fontScale, amount, layout) => {
    jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 844, scale: 2, fontScale })
    const r = await render(<MoneyPair first={{ label: 'To collect', amount }} second={{ label: 'Paid', amount: '$8.99' }} />)
    const group = r.root.findByType(MoneyPair).children[0] as ReactTestRenderer.ReactTestInstance
    expect(StyleSheet.flatten(group.props.style).flexDirection ?? 'column').toEqual(layout)
    expect(group.findByProps({ accessibilityLabel: `To collect, ${amount}` })).toBeDefined()
    expect(group.findByProps({ accessibilityLabel: 'Paid, $8.99' })).toBeDefined()
  })

  it('keeps the status and creation date when no due date is available', async () => {
    serve({ '/invoices': { invoices: [invoice({ createdAt: '2026-12-14T03:00:00Z' })] } })
    const r = await render(<InvoiceListScreen navigation={navigation} />)
    expect(texts(r).filter(text => text === 'Awaiting payment')).toHaveLength(1)
    expect(hasText(r, 'No due date')).toBe(true)
    expect(texts(r).filter(text => text === 'INV-0042')).toHaveLength(1)
    expect(hasText(r, 'Created 14 Dec 2026')).toBe(true)
  })

  it('collects sent + overdue only and shows money paid since Monday', async () => {
    serve({
      '/invoices': {
        invoices: [
          invoice({ id: 'a', status: 'SENT', totalCents: 10000 }),
          invoice({ id: 'b', status: 'OVERDUE', totalCents: 20000, dueAt: subDays(now, 3).toISOString() }),
          invoice({ id: 'c', status: 'DRAFT', totalCents: 400000 }),
          invoice({ id: 'd', status: 'PAID', totalCents: 5000, paidAt: now.toISOString() }),
          invoice({ id: 'e', status: 'PAID', totalCents: 700000, paidAt: subDays(now, 8).toISOString() }),
        ],
      },
    })
    const r = await render(<InvoiceListScreen navigation={navigation} />)
    expect(mockApi.get).toHaveBeenCalledWith('/invoices?limit=100')
    expect(texts(r)).toEqual(expect.arrayContaining(['To collect', '$300.00', 'Paid this week', '$50.00']))
    expect(r.root.findByProps({ accessibilityLabel: 'To collect, $300.00' })).toBeDefined()
    expect(r.root.findByProps({ accessibilityLabel: 'Paid this week, $50.00' })).toBeDefined()
    expect(hasText(r, '100 invoices loaded')).toBe(false)
    expect(hasText(r, 'Awaiting payment')).toBe(true)
    expect(hasText(r, '3 days overdue')).toBe(true)
  })

  it.each([
    ['2026-03-29T13:00:00Z', '2026-04-05T14:00:00Z'], // Sydney's 169-hour week
    ['2026-09-27T14:00:00Z', '2026-10-04T13:00:00Z'], // Sydney's 167-hour week
  ])('F12 counts each payment once as the Sydney week starting %s rolls over', async (start, nextStart) => {
    const monday = Date.parse(start)
    const nextMonday = Date.parse(nextStart)
    jest.useFakeTimers({ now: nextMonday - 100 })
    try {
      const paid = (at: number, totalCents: number) => invoice({
        id: String(at), status: 'PAID', paidAt: new Date(at).toISOString(), totalCents, timeZone: 'Australia/Perth',
      })
      serve({ '/invoices': { invoices: [
        paid(monday - 1, 50000), paid(monday, 10000), paid(nextMonday - 1, 1000), paid(nextMonday, 22000),
      ] } })
      const r = await render(<InvoiceListScreen navigation={navigation} />)
      expect(r.root.findByProps({ accessibilityLabel: 'Paid this week, $110.00' })).toBeDefined()
      await act(async () => { jest.advanceTimersByTime(200) })
      expect(r.root.findByProps({ accessibilityLabel: 'Paid this week, $220.00' })).toBeDefined()
    } finally {
      jest.useRealTimers()
    }
  })

  it('uses the remaining balance for totals and the Collect button at 200% text', async () => {
    jest.mocked(useWindowDimensions).mockReturnValue({ width: 320, height: 844, scale: 3, fontScale: 2 })
    const item = invoice({ customerName: 'Mia Carter', status: 'OVERDUE', totalCents: 11000, paidCents: 3000 })
    serve({ '/invoices': { invoices: [item] } })
    const r = await render(<InvoiceListScreen navigation={navigation} />)
    expect(r.root.findByProps({ accessibilityLabel: 'To collect, $80.00' })).toBeDefined()
    expect(hasText(r, '$110.00')).toBe(false)
    await act(async () => pressable(r, 'Collect payment for INV-0042, Mia Carter, $80.00').props.onPress())
    expect(navigation.navigate).toHaveBeenLastCalledWith('Payment', expect.objectContaining({ amountCents: 8000 }))
  })

  it('includes every cursor page in invoice totals', async () => {
    mockApi.get.mockResolvedValueOnce({success:true,data:{invoices:[invoice({id:'a'})],meta:{nextCursor:'x/y'}}})
      .mockResolvedValueOnce({success:true,data:{invoices:[invoice({id:'b'})],meta:{nextCursor:null}}})
    const r = await render(<InvoiceListScreen navigation={navigation} />)
    expect(mockApi.get).toHaveBeenCalledWith('/invoices?limit=100&cursor=x%2Fy')
    expect(hasText(r, '$572.00')).toBe(true)
  })
})

describe('Invoice detail', () => {
  const open = (over: Record<string, unknown> = {}) =>
    render(<InvoiceDetailScreen navigation={navigation} route={{ params: { invoice: invoice(over) } }} />)

  it('hides the stale due date on a draft and uses the issuer’s calendar once issued', async () => {
    const dates = { timeZone: 'Australia/Sydney', dueAt: '2026-01-08T13:30:00Z' }
    expect(hasText(await open({ ...dates, status: 'DRAFT' }), 'Due')).toBe(false)
    const issued = await open({ ...dates, status: 'OVERDUE', overdueDays: 2, sentAt: '2026-01-01T13:30:00Z' })
    expect(hasText(issued, 'Overdue 2 days')).toBe(true)
    expect(hasText(issued, '2 Jan 2026')).toBe(true)
    expect(hasText(issued, '9 Jan 2026')).toBe(true)
    const paid = await open({ ...dates, status: 'PAID', paidAt: '2026-01-09T13:30:00Z' })
    expect(hasText(paid, '10 Jan 2026')).toBe(true)
  })

  it('keeps the reference and repeats the same invoice total at large text sizes', async () => {
    jest.mocked(useWindowDimensions).mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 1.6 })
    const r = await open({ totalCents: 123456789 })
    expect(texts(r)).toContain('INV-0042')
    for (const prefix of ['Total', 'Invoice total']) {
      expect(r.root.findByProps({ accessibilityLabel: `${prefix}, $1,234,567.89` })).toBeDefined()
    }
  })

  it.each([
    ['DRAFT', 'Send invoice', ['Get signature', 'Mark as paid']],
    ['SENT', 'Collect payment', ['Get signature', 'Mark as paid']],
    ['OVERDUE', 'Collect payment', ['Get signature', 'Mark as paid']],
    ['PAID', 'View PDF', []],
    ['VOID', 'View PDF', []],
  ] as const)('pins only the primary action for %s', async (status, primary, secondary) => {
    const r = await open({ status })
    const footer = r.root.findByType(ScreenFooter)
    const button = footer.findByType(Button)
    expect(button.props.label).toBe(primary)
    expect(button.props.wrapLabel).toBe(true)
    expect(StyleSheet.flatten(button.props.style).minHeight).toBe(48)
    expect(footer.findAllByType(InvoiceShortcuts)).toHaveLength(0)
    const actions = r.root.findAllByType(InvoiceShortcuts).flatMap((n) => n.props.actions)
    expect(actions.map((a) => a.label)).toEqual(secondary)
    const buttons = r.root.findAllByType(Button).map(n => n.props.label)
    expect(buttons.filter(label => label === 'View PDF')).toHaveLength(1)
    expect(buttons.filter(label => label === 'Collect payment')).toHaveLength(secondary.length ? 1 : 0)
  })

  it('keeps collection available without the direct mark-paid shortcut while a signature is pending', async () => {
    mockQueue.push({ action: 'SAVE_SIGNATURE', payload: { invoiceId: 'i1' } })
    const r = await open({ status: 'SENT' })
    expect(pressable(r, 'Collect payment')).toBeDefined()
    expect(pressable(r, 'Get signature')).toBeUndefined()
    expect(pressable(r, 'Mark INV-0042 as paid')).toBeUndefined()
  })

  it('keeps only the PDF action when a draft has a queued cash payment', async () => {
    mockQueue.push({ action: 'RECORD_CASH_PAYMENT', payload: { invoiceId: 'i1' } })
    const r = await open({ status: 'DRAFT' })
    expect(r.root.findByType(ScreenFooter).findByType(Button).props.label).toBe('View PDF')
    expect(r.root.findAllByType(InvoiceShortcuts)).toHaveLength(0)
    expect(pressable(r, 'Collect payment')).toBeUndefined()
    expect(pressable(r, 'Send invoice')).toBeUndefined()
  })

  it.each(['SENT', 'PAID'])('opens the current PDF for a %s invoice', async status => {
    const pdfUrl = 'https://example.test/invoices/i1.pdf'
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    try {
      serve({ '/invoices/i1/pdf': { pdfUrl } })
      const r = await open({ status })
      await act(async () => { await pressable(r, 'View PDF').props.onPress() })
      expect(openURL).toHaveBeenCalledWith(pdfUrl)
    } finally {
      openURL.mockRestore()
    }
  })

  it.each([
    [390, 1, true],
    [320, 1, false],
    [390, 2, false],
  ] as const)('fits labelled shortcuts at width %i and font scale %f', async (width, fontScale, fitsPair) => {
    jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 640, scale: 2, fontScale })
    const r = await open({ status: 'DRAFT' })
    for (const label of ['Get signature', 'Mark INV-0042 as paid']) {
      const button = pressable(r, label)
      const style = StyleSheet.flatten(button.props.style({ pressed: false }))
      expect(style.flexBasis * 2 + 12 <= width - 48).toBe(fitsPair)
      expect(style.flexGrow).toBe(1)
      expect(style.minHeight).toBeGreaterThanOrEqual(48)
      expect(button.props.accessibilityLabel).toBeTruthy()
    }
    for (const label of ['Collect payment', 'View PDF']) {
      expect(StyleSheet.flatten(pressable(r, label).props.style).minHeight).toBeGreaterThanOrEqual(48)
    }
  })

  it('keeps a new payment button inactive until the send refresh completes', async () => {
    const r = await open({ status: 'DRAFT' })
    jest.mocked(api.patch).mockResolvedValueOnce({ data: { status: 'SENT' } } as any)
    let release!: () => void
    mockApi.get.mockReturnValueOnce(new Promise((resolve) => {
      release = () => resolve({ success: true, data: invoice() })
    }))
    await act(async () => { pressable(r, 'Send invoice').props.onPress() })
    expect(pressable(r, 'Collect payment').props.disabled).toBe(true)
    await act(async () => release())
    expect(pressable(r, 'Collect payment').props.disabled).toBe(false)
  })

  it('labels GST (10%) and offers Get signature next to Collect payment when unsigned', async () => {
    const r = await open()
    expect(hasText(r, 'GST (10%)')).toBe(true)
    expect(pressable(r, 'Take payment')).toBeUndefined()
    await act(async () => {
      pressable(r, 'Get signature').props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('Signature', { profileId: 'p1', status: 'SENT', invoiceNumber: 'INV-0042', invoiceId: 'i1', amountCents: 28600, gstCents: 2600 })
    await act(async () => {
      pressable(r, 'Collect payment').props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('Payment', { profileId: 'p1', status: 'SENT', invoiceNumber: 'INV-0042', invoiceId: 'i1', amountCents: 28600, gstCents: 2600 })
    expect(pressable(r, 'View PDF')).toBeDefined()
    expect(pressable(r, 'Mark INV-0042 as paid')).toBeDefined()
  })

  it('drops Get signature once signed, and both for a paid invoice', async () => {
    const signed = await open({ signedAt: now.toISOString() })
    expect(pressable(signed, 'Get signature')).toBeUndefined()
    expect(pressable(signed, 'Collect payment')).toBeDefined()
    const paid = await open({ status: 'PAID', paidAt: now.toISOString() })
    expect(pressable(paid, 'Get signature')).toBeUndefined()
    expect(pressable(paid, 'Collect payment')).toBeUndefined()
  })

  it('says it syncs to Xero only when Xero is connected', async () => {
    const off = await open()
    expect(mockApi.get).toHaveBeenCalledWith('/integrations/xero/status')
    expect(hasText(off, 'Syncs to Xero when paid')).toBe(false)

    serve({ '/integrations/xero/status': { isConnected: true } })
    const on = await open()
    expect(hasText(on, 'Syncs to Xero when paid')).toBe(true)
  })
})

describe('Invoice builder', () => {
  it('is titled Invoice, shows a total incl. GST and one Create invoice action', async () => {
    serve({ '/invoices/settings': { gstRegistered: true, hasAbn: true } })
    const r = await render(<InvoiceScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
    expect(hasText(r, 'Invoice Builder')).toBe(false)
    expect(texts(r)).toContain('Invoice')
    expect(hasText(r, 'TOTAL')).toBe(false)
    expect(texts(r)).toContain('Total')
    expect(hasText(r, 'incl. GST')).toBe(true)
    expect(hasText(r, 'GST (10%)')).toBe(true)
    expect(pressable(r, 'Create invoice')).toBeDefined()
    expect(pressable(r, 'Add item')).toBeDefined()
  })
})

describe('Account', () => {
  beforeEach(() => {
    serve({
      '/onboarding/status': { tradie: { first_name: 'Mia', last_name: 'Carter', trade_type: 'PLUMBER', abn_verified: true }, required_documents: ['TRADE_LICENCE'] },
      '/documents': { documents: [] },
      '/customers': { customers: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }] },
    })
  })

  it('shows the outstanding check and the route to the full checklist in the progress card', async () => {
    const r = await render(<AccountScreen navigation={navigation as any} route={{ key: 'p', name: 'ProfileMain' } as any} />)
    const header = r.root.findAll((n) => n.props.accessibilityRole === 'header' && collectText(n.props.children) === 'Mia Carter')
    expect(header.length).toBeGreaterThan(0)
    const readiness = r.root.findAll(
      (n) => n.props.accessibilityRole === 'button' && /ready for jobs/i.test(String(n.props.accessibilityLabel ?? '')),
    )[0]
    expect(readiness).toBeDefined()
    expect(readiness.findAll((n) => n.props.name === 'arrowRight')).toHaveLength(1)
    expect(readiness.props.accessibilityLabel).toContain('Trade licence')
    await act(async () => {
      readiness.props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('Readiness')
  })

  it('shows Contact, ABN and the on-app count from dev samples (jest runs as __DEV__)', async () => {
    const r = await render(<AccountScreen navigation={navigation as any} route={{ key: 'p', name: 'ProfileMain' } as any} />, 'dark')
    expect(hasText(r, '3 of 3 on app')).toBe(true)
    expect(hasText(r, 'Contact')).toBe(true)
    expect(hasText(r, '+61 412 345 678')).toBe(true)
    expect(hasText(r, 'Carter Plumbing & Gas')).toBe(true)
    expect(hasText(r, 'ABN 12 345 678 901')).toBe(true)
    // ADR-0051 rows stay under grouped ADR-0060 sections
    for (const section of ['Business & clients', 'Money & billing', 'Tools & app']) {
      expect(hasText(r, section)).toBe(true)
    }
    for (const row of ['Get paid', 'Plan & billing', 'Your website', 'Reviews', 'Integrations', 'Offline & sync']) {
      expect(hasText(r, row)).toBe(true)
    }
  })
})

describe('Account in a release build', () => {
  it('hides the sample-only parts', async () => {
    const g = global as any
    const wasDev = g.__DEV__
    g.__DEV__ = false
    try {
      jest.isolateModules(() => {
        const sample = require('../../src/sample/money')
        expect(sample.accountContactSample).toBeUndefined()
        expect(sample.accountAbnSample).toBeUndefined()
        expect(sample.customersOnAppSample).toBeUndefined()
      })
    } finally {
      g.__DEV__ = wasDev
    }
  })
})

describe('Documents', () => {
  it('shows issuer and coverage date, and the footer has no divider', async () => {
    serve({
      '/documents': {
        documents: [
          { id: 'd1', docType: 'TRADE_LICENCE', status: 'VERIFIED', issuingAuthority: 'QBCC', expiresAt: '2027-08-14T00:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z' },
          { id: 'd2', docType: 'WHITE_CARD', status: 'EXPIRING_SOON', issuingAuthority: null, expiresAt: '2026-12-30T00:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z' },
        ],
      },
    })
    const r = await render(<DocumentsScreen navigation={navigation} />)
    expect(hasText(r, 'QBCC · to 14 Aug 2027')).toBe(true)
    expect(hasText(r, 'to 30 Dec 2026')).toBe(true)
    expect(hasText(r, 'Expiring soon')).toBe(true)
    expect(r.root.findByType(ScreenFooter).props.divider).toBeFalsy()
  })
})

describe('Earnings', () => {
  const STATS = { period: 'month', totalEarned: 30800, jobsCount: 1, avgJobValue: 30800, pendingPayout: 28600, chartData: [{ label: '1', amount: 30800 }] }

  it('lists recent paid and awaiting invoices under a baseline chart', async () => {
    serve({
      '/earnings/stats': STATS,
      '/earnings/payouts': { payouts: [] },
      '/invoices': {
        invoices: [
          invoice({ id: 'p', invoiceNumber: 'INV-0040', status: 'PAID', totalCents: 30800, paidAt: now.toISOString() }),
          invoice({ id: 's', invoiceNumber: 'INV-0041', status: 'SENT', totalCents: 11000, paidCents: 3000 }),
          invoice({ id: 'd', invoiceNumber: 'INV-0043', status: 'DRAFT', totalCents: 9900 }),
        ],
      },
    })
    const r = await render(<EarningsScreen navigation={navigation} />)
    expect(r.root.findAll((n) => n.props.testID === 'earnings-chart-baseline').length).toBeGreaterThan(0)
    expect(hasText(r, 'Recent')).toBe(true)
    expect(hasText(r, 'INV-0040')).toBe(true)
    expect(hasText(r, 'INV-0041')).toBe(true)
    expect(hasText(r, '$80.00')).toBe(true)
    expect(hasText(r, '$110.00')).toBe(false)
    expect(hasText(r, 'Awaiting payment')).toBe(true)
    expect(hasText(r, 'INV-0043')).toBe(false)
    // ADR-0051: Pending stat and payouts stay, no invented delta
    expect(hasText(r, 'Pending')).toBe(true)
    expect(hasText(r, 'Payouts')).toBe(true)
  })

  it('hides Recent when there are no invoices', async () => {
    serve({ '/earnings/stats': STATS, '/earnings/payouts': { payouts: [] }, '/invoices': { invoices: [] } })
    const r = await render(<EarningsScreen navigation={navigation} />)
    expect(hasText(r, 'Recent')).toBe(false)
  })
})

async function openReminderMenu(detail: Renderer) {
  await act(async () => pressable(detail, 'More invoice actions').props.onPress())
  expect(pressable(detail, 'Cancel')).toBeDefined()
  // The sheet appends a description to the accessible name.
  return detail.root.findAll(n => n.props.accessibilityRole === 'button' &&
    /^Share payment reminder\b/.test(n.props.accessibilityLabel) && typeof n.props.onPress === 'function')[0]
}

it('keeps queued cash out of Collect and payment reminders across invoice views', async () => {
  const item = invoice({ status: 'SENT', customerName: 'Ada' })
  serve({ '/invoices': { invoices: [item] }, '/invoices/i1': item })
  jest.spyOn(snapshots, 'snapshot').mockImplementation(key => key === 'share-outcome:i1' ? 'unconfirmed' : undefined)
  const open = () => render(<InvoiceDetailScreen navigation={navigation} route={{ params: { invoice: item } }} />)
  const before = await open()
  expect(pressable(before, 'Share again')).toBeDefined()
  expect(await openReminderMenu(before)).toBeDefined()

  mockQueue.push({ action: 'RECORD_CASH_PAYMENT', payload: { invoiceId: 'i1' } })
  const list = await render(<InvoiceListScreen navigation={navigation} />)
  expect(pressable(list, 'Collect payment for INV-0042, Ada, $286.00')).toBeUndefined()
  await act(async () => pressable(list, 'Cash · Waiting to sync, INV-0042, Ada, $286.00').props.onPress())
  expect(navigation.navigate).toHaveBeenCalledWith('Profile', { screen: 'SyncHealth', initial: false })
  const detail = await open()
  expect(pressable(detail, 'Collect payment')).toBeUndefined()
  expect(pressable(detail, 'View sync status')).toBeDefined()
  expect(pressable(detail, 'Share again')).toBeUndefined()
  expect(await openReminderMenu(detail)).toBeUndefined()
})

it.each([true, false])('keeps cash locked on the open invoice until a fresh post-sync read (online %s)', async online => {
  const item = invoice({ status: 'SENT', customerName: 'Ada' })
  mockQueue.push({ action: 'RECORD_CASH_PAYMENT', payload: { invoiceId: 'i1' } })
  serve({ '/invoices/i1': item })
  const screen = () => <InvoiceDetailScreen navigation={navigation} route={{ params: { invoice: item } }} />
  const detail = await render(screen())
  expect(pressable(detail, 'View sync status')).toBeDefined()
  if (online) serve({ '/invoices/i1': { ...item, status: 'PAID', paidAt: now.toISOString() } })
  else mockApi.get.mockRejectedValue(new Error('offline'))
  mockQueue.length = 0
  await act(async () => {
    detail.update(<I18nextProvider i18n={i18n}><ThemeProvider scheme="light">{screen()}</ThemeProvider></I18nextProvider>)
  })
  expect(pressable(detail, 'Collect payment')).toBeUndefined()
  if (online) expect(hasText(detail, 'Paid')).toBe(true)
  else expect(pressable(detail, 'Check payment status')).toBeDefined()
})

it('retains cash reconciliation across row navigation when the post-sync refresh fails', async () => {
  mockQueue.push({ action: 'RECORD_CASH_PAYMENT', payload: { invoiceId: 'i1' } })
  const item = invoice({ customerName: 'Ada', dueAt: '2026-12-13T12:00:00' })
  serve({ '/invoices': { invoices: [item] } })
  const list = await render(<InvoiceListScreen navigation={navigation} />)
  mockApi.get.mockRejectedValue(new Error('offline'))
  mockQueue.length = 0
  await act(async () => {
    list.update(<I18nextProvider i18n={i18n}><ThemeProvider scheme="light">
      <InvoiceListScreen navigation={navigation} />
    </ThemeProvider></I18nextProvider>)
  })
  await act(async () => pressable(list, 'Ada, INV-0042, $286.00, Due 13 Dec 2026').props.onPress())
  const params = navigation.navigate.mock.calls.at(-1)[1]
  expect(params).toEqual({ invoice: item, checkCash: true })
  const detail = await render(<InvoiceDetailScreen navigation={navigation} route={{ params }} />)
  expect(pressable(detail, 'Collect payment')).toBeUndefined()
  expect(pressable(detail, 'Mark INV-0042 as paid')).toBeUndefined()
  expect(await openReminderMenu(detail)).toBeUndefined()
  serve({ '/invoices/i1': { ...item, status: 'PAID', paidAt: now.toISOString() } })
  await act(async () => { await pressable(detail, 'Check payment status').props.onPress() })
  expect(hasText(detail, 'Paid')).toBe(true)
  expect(pressable(detail, 'Collect payment')).toBeUndefined()
})
