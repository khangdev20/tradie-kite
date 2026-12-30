import React from 'react'
import { Alert, FlatList } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { format, subDays } from 'date-fns'
import { Button, ScreenFooter, ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { GroupHeading } from '../../src/components/shared/ActivityFilters'
import { MoneyPair } from '../../src/components/shared/MoneyTotal'
import { i18n } from '../../src/i18n'
import { ExpensesScreen } from '../../src/screens/expenses/ExpensesScreen'
import { AddExpenseScreen } from '../../src/screens/expenses/AddExpenseScreen'
import { replayExpense } from '../../src/offline/replayExpense'
import * as snapshots from '../../src/offline/snapshots'
import * as scanning from '../../src/services/imageScanning'
import * as receipts from '../../src/screens/expenses/receipts'
import { HomeIndicatorSpace } from '../../src/components/shared/HomeIndicatorSpace'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), delete: jest.fn() },
}))
let mockOnline = true
const mockQueue = jest.fn()
let mockPending: unknown[] = []
const mockResolve = jest.fn((id: string) => id)
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: mockPending, addToQueue: mockQueue, resolveId: mockResolve }),
}))
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: mockOnline ? 'online' : 'offline', isConnected: mockOnline }),
}))
let mockRole: 'owner' | 'manager' | 'tradie' = 'owner'
let mockProfileId = 'p1'
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) =>
    select({ profileContext: { activeProfile: { id: mockProfileId, orgId: 'o1', orgName: 'Dave Plumbing', role: mockRole } } }),
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock; delete: jest.Mock }
const body = (data: unknown) => Promise.resolve({ success: true, data })

const expense = (over: Record<string, unknown> = {}) => ({
  id: 'e1',
  supplier: 'Bunnings',
  spentOn: '2026-12-08',
  amountCents: 4500,
  gstCents: 409,
  currency: 'AUD',
  jobId: null,
  createdAt: '2026-12-08T01:00:00.000Z',
  updatedAt: '2026-12-08T01:00:00.000Z',
  ...over,
})

const navigation = { navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => jest.fn()) }
const live: Renderer[] = []

async function render(node: React.ReactElement): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(<ThemeProvider scheme="light">{node}</ThemeProvider>)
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
const byLabel = (r: Renderer, label: string) =>
  r.root.find((n) => typeof n.type !== 'string' && n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')
const press = async (r: Renderer, label: string) => {
  await act(async () => {
    byLabel(r, label).props.onPress()
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  mockOnline = true
  mockRole = 'owner'
  mockProfileId = 'p1'
  mockPending = []
  mockResolve.mockImplementation((id: string) => id)
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('ExpensesScreen', () => {
  it('uses the profile snapshot offline without presenting cached amounts as live totals', async () => {
    mockOnline = false
    const cached = jest.spyOn(snapshots, 'snapshot').mockReturnValue({ canWrite: true, expenses: [expense()] })
    try {
      const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
      expect(cached).toHaveBeenCalledWith('expenses')
      expect(mockApi.get).not.toHaveBeenCalled()
      expect(hasText(r, 'Offline')).toBe(true)
      expect(hasText(r, 'Bunnings')).toBe(true)
      expect(hasText(r, 'so far')).toBe(false)
      expect(r.root.findAllByProps({ accessibilityLabel: 'Delete expense from Bunnings, $45.00, 8 Dec 2026' })).toHaveLength(0)
    } finally {
      cached.mockRestore()
    }
  })

  it('retains receipt access on a downgraded plan and links the owner to Solo', async () => {
    mockApi.get.mockImplementation(() => body({ expenses: [expense({ hasReceipt: true, category: 'TOOLS',
      jobTitle: 'Valve repair' })], nextCursor: null, canWrite: false }))
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(r, 'Valve repair')).toBe(true)
    expect(hasText(r, 'Tools & equipment')).toBe(true)
    expect(byLabel(r, 'View receipt for Bunnings, $45.00, 8 Dec 2026')).toBeDefined()
    expect(hasText(r, 'Add expense')).toBe(false)
    await press(r, 'View Solo plan')
    expect(navigation.navigate).toHaveBeenCalledWith('BillingPlan')
  })
  it('lists the expenses the API returns, with GST when there is some', async () => {
    mockApi.get.mockImplementation(() => body({ expenses: [expense()], nextCursor: null }))
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(mockApi.get).toHaveBeenCalledWith('/earnings/expenses?limit=25')
    expect(hasText(r, 'Bunnings')).toBe(true)
    expect(hasText(r, '$45.00')).toBe(true)
    expect(hasText(r, 'GST $4.09')).toBe(true)
    expect(hasText(r, 'coming soon')).toBe(false)
  })

  it('keeps the only Add expense action in the footer on an empty list', async () => {
    mockApi.get.mockImplementation(() => body({ expenses: [], nextCursor: null }))
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(r, 'No expenses yet')).toBe(true)
    expect(r.root.findAllByType(Button).filter(button => button.props.label === 'Add expense')).toHaveLength(1)
    expect(r.root.findByType(ScreenFooter).findByType(Button).props.label).toBe('Add expense')
    await press(r, 'Add expense')
    expect(navigation.navigate).toHaveBeenCalledWith('AddExpense')
  })

  it('shows an error with Try again when loading fails', async () => {
    mockApi.get.mockRejectedValueOnce(new Error('Network Error')).mockImplementation(() => body({ expenses: [expense()], nextCursor: null }))
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(r, 'Couldn’t load expenses')).toBe(true)
    await press(r, 'Try again')
    expect(hasText(r, 'Bunnings')).toBe(true)
  })

  it('merges a spend day split across pages into a single heading', async () => {
    mockApi.get.mockImplementation((url: string) =>
      url.includes('cursor=c1')
        ? body({ expenses: [expense({ id: 'e2', supplier: 'Reece' })], nextCursor: null })
        : body({ expenses: [expense()], nextCursor: 'c1' }),
    )
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(r.root.findAllByType(GroupHeading)).toHaveLength(0)
    expect(hasText(r, 'Other · 8 Dec 2026')).toBe(true)
    await press(r, 'Load more expenses')
    expect(r.root.findByType(GroupHeading).props.item.count).toBe(2)
    expect(r.root.findByType(GroupHeading).props.countLabel).toBe('2 expenses')
    expect(hasText(r, 'Other · 8 Dec 2026')).toBe(false)
    expect(r.root.findAllByProps({ accessibilityLabel: 'Bunnings, $45.00, 8 Dec 2026, Other, GST $4.09' }).length).toBeGreaterThan(0)
    expect(hasText(r, 'Bunnings')).toBe(true)
    expect(mockApi.get).toHaveBeenLastCalledWith('/earnings/expenses?limit=25&cursor=c1')
    expect(hasText(r, 'Reece')).toBe(true)
  })

  it('retains the 25th row when the next page inserts a shared day heading above it', async () => {
    mockRole = 'manager'
    const first = Array.from({ length: 24 }, (_, i) => expense({ id: String(i + 1) }))
    const last = expense({ id: '25', spentOn: '2026-12-07' })
    mockApi.get
      .mockResolvedValueOnce({ data: { expenses: [...first, last], nextCursor: 'next' } })
      .mockResolvedValueOnce({ data: { expenses: [expense({ id: '26', spentOn: last.spentOn })], nextCursor: null } })
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    const list = () => r.root.findByType(FlatList).props
    expect(list().data.slice(-2)).toEqual([first[23], last])
    await act(async () => { list().onScroll({ nativeEvent: { contentOffset: { y: 60 } } }) })
    await press(r, 'Load more expenses')
    expect(list().data.slice(-3)).toEqual([
      expect.objectContaining({ heading: last.spentOn, count: 2 }),
      last,
      expect.objectContaining({ id: '26' }),
    ])
    expect(list().data[26]).toBe(last)
    expect(list().keyExtractor(last)).toBe('25')
    expect(list().maintainVisibleContentPosition).toEqual({ minIndexForVisible: 0 })
  })

  it('opens the selected receipt separately from delete and preserves the record on cancel', async () => {
    mockRole = 'manager'
    const file = { name: 'test.png', uri: 'file:///fixture.png' }
    const choose = jest.spyOn(receipts, 'chooseReceipt').mockResolvedValue(file)
    const attach = jest.spyOn(receipts, 'attachReceipt').mockResolvedValue()
    const view = jest.spyOn(receipts, 'openPrivateFile').mockResolvedValue()
    const alert = jest.spyOn(Alert, 'alert')
    mockApi.get
      .mockResolvedValueOnce({ data: { expenses: [expense()], nextCursor: null } })
      .mockResolvedValueOnce({ data: { url: 'example-receipt' } })
    try {
      const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
      await press(r, 'Attach receipt for Bunnings, $45.00, 8 Dec 2026')
      expect(attach).toHaveBeenCalledWith('e1', file, { 'X-Expected-Profile-Id': 'p1' })
      await press(r, 'View receipt for Bunnings, $45.00, 8 Dec 2026')
      expect(mockApi.get).toHaveBeenLastCalledWith('/earnings/expenses/e1/receipt')
      expect(view).toHaveBeenCalledWith('example-receipt')
      expect(alert).not.toHaveBeenCalled()
      await press(r, 'Delete expense from Bunnings, $45.00, 8 Dec 2026')
      const cancel = alert.mock.calls[0][2]?.find(button => button.style === 'cancel')
      expect(cancel).toBeDefined()
      expect(alert.mock.calls[0][3]?.cancelable).toBe(true)
      await act(async () => { await cancel?.onPress?.() })
      expect(mockApi.delete).not.toHaveBeenCalled()
      expect(hasText(r, 'Bunnings')).toBe(true)
    } finally {
      choose.mockRestore()
      attach.mockRestore()
      view.mockRestore()
      alert.mockRestore()
    }
  })

  it('clears rows and amounts from the previous profile before displaying the next profile', async () => {
    mockRole = 'manager'
    mockApi.get.mockResolvedValueOnce({ data: { expenses: [expense()], nextCursor: null } })
      .mockResolvedValueOnce({ data: { expenses: [], nextCursor: null } })
    const screen = () => <ExpensesScreen navigation={navigation as any} route={{} as any} />
    const r = await render(screen())
    expect(hasText(r, 'Bunnings')).toBe(true)
    mockProfileId = 'p2'
    await act(async () => { r.update(<ThemeProvider scheme="light">{screen()}</ThemeProvider>) })
    expect(hasText(r, 'Bunnings')).toBe(false)
    expect(hasText(r, 'so far')).toBe(false)
    expect(hasText(r, 'No expenses yet')).toBe(true)
  })

  it('keeps one large day virtualized and its data stable across header scroll thresholds', async () => {
    const expenses = Array.from({ length: 125 }, (_, i) => expense({ id: String(i), supplier: 'Supplier ' + i }))
    mockApi.get.mockImplementation(() => body({ expenses, nextCursor: null }))
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    const list = () => r.root.findByType(FlatList).props
    const rows = list().data
    expect(rows).toHaveLength(126)
    expect(rows[0].count).toBe(125)
    expect(hasText(r, 'Supplier 0')).toBe(true)
    expect(hasText(r, 'Supplier 124')).toBe(false)
    expect(list().maintainVisibleContentPosition).toBeUndefined()
    await act(async () => { list().onScroll({ nativeEvent: { contentOffset: { y: 60 } } }) })
    expect(list().data).toBe(rows)
    expect(list().maintainVisibleContentPosition).toEqual({ minIndexForVisible: 0 })
    await act(async () => { list().onScroll({ nativeEvent: { contentOffset: { y: 0 } } }) })
    expect(list().maintainVisibleContentPosition).toBeUndefined()
  })

  it('ignores a stale page that arrives after a refresh and uses the new cursor', async () => {
    mockRole = 'manager'
    let finish!: (value: unknown) => void
    mockApi.get
      .mockResolvedValueOnce({ data: { expenses: [expense()], nextCursor: 'old' } })
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
      .mockResolvedValueOnce({ data: { expenses: [expense({ supplier: 'Fresh' })], nextCursor: 'new|2' } })
      .mockResolvedValueOnce({ data: { expenses: [expense({ id: 'e3', supplier: 'Last' })], nextCursor: null } })
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    await press(r, 'Load more expenses')
    await act(async () => { r.root.findByType(FlatList).props.refreshControl.props.onRefresh() })
    await act(async () => {
      finish({ data: { expenses: [expense({ id: 'e2', supplier: 'Stale' })], nextCursor: null } })
    })
    expect(hasText(r, 'Fresh')).toBe(true)
    expect(hasText(r, 'Stale')).toBe(false)
    expect(hasText(r, 'so far')).toBe(false)
    await press(r, 'Load more expenses')
    expect(mockApi.get).toHaveBeenLastCalledWith('/earnings/expenses?limit=25&cursor=new%7C2')
    expect(hasText(r, 'Last')).toBe(true)
    expect(hasText(r, 'so far')).toBe(true)
  })

  it('keeps Load more reachable after deleting the last loaded expense', async () => {
    mockRole = 'manager'
    mockApi.get
      .mockResolvedValueOnce({ data: { expenses: [expense()], nextCursor: 'next' } })
      .mockResolvedValueOnce({ data: { expenses: [expense({ id: 'e2', supplier: 'Reece' })], nextCursor: null } })
    mockApi.delete.mockResolvedValueOnce({})
    const alert = jest.spyOn(Alert, 'alert')
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    await press(r, 'Delete expense from Bunnings, $45.00, 8 Dec 2026')
    const confirm = alert.mock.calls[0][2]?.find(button => button.style === 'destructive')
    await act(async () => { await confirm?.onPress?.() })
    alert.mockRestore()
    expect(hasText(r, 'No expenses yet')).toBe(false)
    expect(hasText(r, 'Bunnings')).toBe(false)
    await press(r, 'Load more expenses')
    expect(hasText(r, 'Reece')).toBe(true)
  })

  it('keeps loaded rows and the same cursor when retrying a failed page', async () => {
    mockRole = 'manager'
    mockApi.get
      .mockResolvedValueOnce({ data: { expenses: [expense()], nextCursor: 'c2' } })
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce({ data: { expenses: [expense({ id: 'e2', supplier: 'Last' })], nextCursor: null } })
    const alert = jest.spyOn(Alert, 'alert')
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    await press(r, 'Load more expenses')
    expect(alert).toHaveBeenCalledWith('Couldn’t load more expenses', expect.any(String))
    alert.mockRestore()
    expect(hasText(r, 'Bunnings')).toBe(true)
    expect(hasText(r, 'so far')).toBe(false)
    await press(r, 'Load more expenses')
    expect(mockApi.get.mock.calls[2]).toEqual(mockApi.get.mock.calls[1])
    expect(hasText(r, 'Last')).toBe(true)
    expect(r.root.findByType(GroupHeading).props.item.count).toBe(2)
  })

  it('a tradie is told who can record expenses and nothing is fetched', async () => {
    mockRole = 'tradie'
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(mockApi.get).not.toHaveBeenCalled()
    expect(hasText(r, 'Only the business owner or a manager can record expenses.')).toBe(true)
    expect(r.root.findAllByType(HomeIndicatorSpace)).toHaveLength(1)
  })

  it('shows the Tax report entry to the owner only', async () => {
    mockApi.get.mockImplementation(() => body({ expenses: [], nextCursor: null }))
    const owner = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(owner.root.findAllByType(HomeIndicatorSpace)).toHaveLength(0)
    expect(owner.root.findAllByType(ScreenFooter)).toHaveLength(1)
    await press(owner, 'Tax report, GST collected and GST on expenses')
    expect(navigation.navigate).toHaveBeenCalledWith('TaxReport')

    mockRole = 'manager'
    const manager = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(manager.root.findAll((n) => String(n.props.accessibilityLabel).startsWith('Tax report')).length).toBe(0)
  })

  it('deletes only after the named confirmation, then removes the row', async () => {
    mockApi.get.mockImplementation(() => body({ expenses: [expense()], nextCursor: null }))
    mockApi.delete.mockImplementation(() => body({ id: 'e1' }))
    const alert = jest.spyOn(Alert, 'alert')
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)

    await press(r, 'Delete expense from Bunnings, $45.00, 8 Dec 2026')
    expect(mockApi.delete).not.toHaveBeenCalled()
    const [title, message, buttons] = alert.mock.calls[0] as any
    expect(title).toBe('Delete expense?')
    expect(message).toContain('Bunnings, $45.00, 8 Dec 2026')
    await act(async () => {
      await buttons.find((b: any) => b.text === 'Delete').onPress()
    })
    expect(mockApi.delete).toHaveBeenCalledWith('/earnings/expenses/e1')
    expect(hasText(r, 'Bunnings')).toBe(false)
  })
})

describe('AddExpenseScreen', () => {
  const fill = async (r: Renderer, supplier: string, amount: string) => {
    await act(async () => {
      r.root.find((n) => n.props.label === 'Supplier' && typeof n.props.onChangeText === 'function').props.onChangeText(supplier)
      r.root.find((n) => n.props.accessibilityLabel === 'Amount including GST' && typeof n.props.onChangeText === 'function').props.onChangeText(amount)
    })
  }

  it('will not save until GST is chosen, then posts the exact body with an idempotency key', async () => {
    mockApi.post.mockImplementation(() => body({ expense: expense() }))
    const r = await render(<AddExpenseScreen navigation={navigation as any} route={{} as any} />)
    await fill(r, 'Bunnings', '45.00')

    await press(r, 'Save expense')
    expect(mockApi.post).not.toHaveBeenCalled()
    expect(hasText(r, 'Choose whether GST can be claimed.')).toBe(true)

    await press(r, 'GST can be claimed')
    expect(hasText(r, 'Estimated GST (guide only): $4.09')).toBe(true)
    await press(r, 'Save expense')

    const [url, sent, config] = mockApi.post.mock.calls[0]
    expect(url).toBe('/earnings/expenses')
    expect(sent).toEqual({ supplier: 'Bunnings', spentOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), amountCents: 4500,
      category: 'OTHER', gstClaimable: true })
    expect(config.headers['Idempotency-Key']).toEqual(expect.any(String))
    expect(navigation.goBack).toHaveBeenCalled()
  })

  it('reuses the same idempotency key when retrying a failed save', async () => {
    mockApi.post.mockRejectedValueOnce(new Error('Network Error')).mockImplementation(() => body({ expense: expense() }))
    const r = await render(<AddExpenseScreen navigation={navigation as any} route={{} as any} />)
    await fill(r, 'Bunnings', '45')
    await press(r, 'No GST to claim')
    await press(r, 'Save expense')
    expect(hasText(r, 'Couldn’t save this expense')).toBe(true)
    await press(r, 'Save expense')

    expect(mockApi.post).toHaveBeenCalledTimes(2)
    expect(mockApi.post.mock.calls[1][1].gstClaimable).toBe(false)
    expect(mockApi.post.mock.calls[0][2].headers['Idempotency-Key']).toBe(mockApi.post.mock.calls[1][2].headers['Idempotency-Key'])
  })

  it('queues only the expense offline and replays the same key into the original profile', async () => {
    mockOnline = false
    mockQueue.mockReturnValue(true)
    const r = await render(<AddExpenseScreen navigation={navigation as any} route={{} as any} />)
    await fill(r, 'Bunnings', '45')
    await press(r, 'Category · Other')
    await press(r, 'Materials')
    await press(r, 'No GST to claim')
    await press(r, 'Save expense')
    expect(mockApi.post).not.toHaveBeenCalled()
    expect(mockQueue).toHaveBeenCalledWith('CREATE_EXPENSE', expect.objectContaining({
      supplier: 'Bunnings', category: 'MATERIALS', amountCents: 4500, gstClaimable: false,
    }))
    const payload = mockQueue.mock.calls[0][1]
    mockApi.post.mockResolvedValueOnce({ data: { expense: { id: 'e1' } } })
    await replayExpense(payload, { 'X-Expected-Profile-Id': 'p1', 'Idempotency-Key': 'queue' })
    expect(mockApi.post.mock.calls[0][1]).not.toHaveProperty('submissionKey')
    expect(mockApi.post.mock.calls[0][2].headers).toEqual({
      'X-Expected-Profile-Id': 'p1', 'Idempotency-Key': payload.submissionKey,
    })
  })

  it('links a selected job to an expense', async () => {
    mockApi.get.mockResolvedValueOnce({ data: { jobs: [{ id: 'j1', title: 'Pump repair' }] } })
    mockApi.post.mockResolvedValueOnce({ data: { expense: expense() } })
    const r = await render(<AddExpenseScreen navigation={navigation as any} route={{} as any} />)
    await fill(r, 'Reece', '15')
    await press(r, 'Link job')
    await press(r, 'Pump repair, Ref j1')
    await press(r, 'No GST to claim')
    await press(r, 'Save expense')
    expect(mockApi.post.mock.calls[0][1].jobId).toBe('j1')
  })

  it('ADR-0149 distinguishes duplicate jobs across pages, search, selection and submission', async () => {
    const mia = { title: 'Job for Mia', scheduledAt: '2026-12-30T10:00:00', customerName: 'Mia' }
    mockApi.get.mockImplementation(async (url: string) => {
      if (url === '/jobs?limit=8') return body({
        jobs: [{ ...mia, id: 'j1', address: '1 King St', suburb: 'Milton' }], meta: { nextCursor: 'next/page' },
      })
      if (url === '/jobs?limit=8&cursor=next%2Fpage') return body({
        jobs: [{ ...mia, id: 'j2', address: '8 Park St, Toowong' }],
      })
      throw new Error('Unexpected jobs page')
    })
    mockApi.post.mockResolvedValueOnce({ data: { expense: expense() } })
    const r = await render(<AddExpenseScreen navigation={navigation as any} route={{} as any} />)
    await fill(r, 'Reece', '15')
    await press(r, 'Link job')
    expect(mockApi.get).toHaveBeenCalledTimes(1)
    await press(r, 'Load more jobs')
    expect(mockApi.get).toHaveBeenNthCalledWith(2, '/jobs?limit=8&cursor=next%2Fpage')
    const site = (name: string) => r.root.findAll(n => n.props.accessibilityRole === 'radio' &&
      n.props.accessibilityLabel?.includes(name) && typeof n.props.onPress === 'function')[0]
    expect(site('Milton').props.accessibilityLabel).toContain('1 King St')
    const second = site('Toowong').props.accessibilityLabel
    expect(second).toMatch(/Job for Mia, .*30 Dec 2026.*8 Park St/)
    await act(async () => {
      r.root.findAll(n => n.props.accessibilityLabel === 'Search loaded jobs' && n.props.onChangeText)[0]
        .props.onChangeText('Toowong')
    })
    expect(site('Milton')).toBeUndefined()
    await press(r, second)
    expect(hasText(r, '8 Park St, Toowong')).toBe(true)
    await press(r, 'No GST to claim')
    await press(r, 'Save expense')
    expect(mockApi.post.mock.calls[0][1].jobId).toBe('j2')
  })

  it('ADR-0149 preserves a pending job through its alias change and keeps No job', async () => {
    mockOnline = false
    mockPending = [{ action: 'CREATE_JOB', payload: { id: 'local-job-12', title: 'Tap', address: 'Milton' } }]
    const r = await render(<AddExpenseScreen navigation={navigation as any} route={{} as any} />)
    await fill(r, 'Test', '15')
    await press(r, 'Link job')
    expect(byLabel(r, 'No job')).toBeDefined()
    await press(r, 'Tap, Milton · Ref 12')
    mockResolve.mockImplementation(id => id === 'local-job-12' ? 'real-id' : id)
    mockOnline = true
    mockApi.post.mockResolvedValueOnce({ data: { expense: expense() } })
    await press(r, 'No GST to claim')
    await press(r, 'Save expense')
    expect(mockApi.post.mock.calls[0][1].jobId).toBe('real-id')
  })

  it('ignores stale OCR flags and attaches the receipt only after manual expense entry', async () => {
    const receipt = { uri: 'file:///fixture.png', name: 'fixture.png', mime: 'image/png' }
    const choose = jest.spyOn(receipts, 'chooseReceipt').mockResolvedValue(receipt)
    const attach = jest.spyOn(receipts, 'attachReceipt').mockResolvedValue()
    mockApi.get.mockImplementation(() => body({ canScan: true }))
    mockApi.post.mockResolvedValueOnce({ data: { expense: expense() } })
    try {
      const r = await render(<AddExpenseScreen navigation={navigation as any} route={{} as any} />)
      await fill(r, 'Manual entry', '60.00')
      await press(r, 'Attach receipt')
      expect(hasText(r, 'OpenAI')).toBe(false)
      expect(mockApi.get).not.toHaveBeenCalled()
      expect(mockApi.post).not.toHaveBeenCalled()
      expect(attach).not.toHaveBeenCalled()
      await press(r, 'No GST to claim')
      await press(r, 'Save expense')
      expect(mockApi.post).toHaveBeenCalledTimes(1)
      expect(mockApi.post.mock.calls[0][1]).toMatchObject({ supplier: 'Manual entry', amountCents: 6000 })
      expect(attach).toHaveBeenCalledWith('e1', receipt, { 'X-Expected-Profile-Id': 'p1' })
    } finally {
      choose.mockRestore()
      attach.mockRestore()
    }
  })

  it('only fills reviewed fields with simulated OCR and never chooses GST or saves automatically', async () => {
    const simulated = jest.spyOn(scanning, 'imageScanningAvailable').mockReturnValue(true)
    const receipt = { uri: 'file:///fixture.png', name: 'fixture.png', mime: 'image/png' }
    const choose = jest.spyOn(receipts, 'chooseReceipt').mockResolvedValue(receipt)
    const image = jest.spyOn(receipts, 'receiptBlob').mockResolvedValue({ size: 24 } as Blob)
    const attach = jest.spyOn(receipts, 'attachReceipt').mockResolvedValue()
    mockApi.get.mockImplementation(() => body({ canScan: true }))
    mockApi.post.mockResolvedValueOnce({ data: { amountCents: 11000, printedGstCents: 1000, supplier: 'Suggested',
      possibleDuplicate: true, spentOn: '2026-12-14' } }).mockResolvedValueOnce({ data: { expense: expense() } })
    try {
      const r = await render(<AddExpenseScreen navigation={navigation as any} route={{} as any} />)
      await fill(r, 'Original', '60.00')
      await press(r, 'Attach receipt')
      expect(image).not.toHaveBeenCalled()
      expect(mockApi.post).not.toHaveBeenCalled()
      act(() => { r.root.findAllByProps({ accessibilityLabel: 'Selected receipt preview' })[0].props.onLoad() })
      await press(r, 'Send receipt to OpenAI')
      const [url, , config] = mockApi.post.mock.calls[0]
      expect(url).toBe('/earnings/expenses/receipt-scan')
      expect(config.headers['X-OCR-Consent']).toBe('openai')
      expect(hasText(r, 'Possible duplicate')).toBe(true)
      expect(hasText(r, 'Printed GST $10.00')).toBe(true)
      await press(r, 'Total $110.00')
      await press(r, 'Date 14 Dec 2026')
      await press(r, 'Use selected values')
      await press(r, 'Save expense')
      expect(hasText(r, 'Choose whether GST can be claimed.')).toBe(true)
      expect(mockApi.post).toHaveBeenCalledTimes(1)
      await press(r, 'GST can be claimed')
      await press(r, 'Save expense')
      expect(mockApi.post.mock.calls[1][1]).toEqual({ supplier: 'Original', amountCents: 11000,
        category: 'OTHER', spentOn: '2026-12-14', gstClaimable: true })
      expect(attach).toHaveBeenCalledTimes(1)
    } finally {
      choose.mockRestore()
      simulated.mockRestore()
      image.mockRestore()
      attach.mockRestore()
    }
  })

  it('does not post a second expense when the receipt upload fails', async () => {
    const selected = { name: 'receipt.png', uri: 'file:///local/receipt.png' }
    const choose = jest.spyOn(receipts, 'chooseReceipt').mockResolvedValue(selected)
    const upload = jest.spyOn(receipts, 'attachReceipt').mockRejectedValue(new Error('No connection'))
    const alert = jest.spyOn(Alert, 'alert')
    mockApi.post.mockResolvedValueOnce({ data: { expense: expense() } })
    try {
      const r = await render(<AddExpenseScreen navigation={navigation as any} route={{} as any} />)
      await fill(r, 'Reece', '45')
      await press(r, 'Attach receipt')
      await press(r, 'No GST to claim')
      await press(r, 'Save expense')
      expect(upload).toHaveBeenCalledWith('e1', selected, { 'X-Expected-Profile-Id': 'p1' })
      expect(mockApi.post).toHaveBeenCalledTimes(1)
      expect(alert).toHaveBeenCalledWith('Expense saved without receipt', expect.any(String))
      expect(navigation.goBack).toHaveBeenCalled()
    } finally {
      choose.mockRestore()
      upload.mockRestore()
      alert.mockRestore()
    }
  })

  it('rejects an empty supplier or a zero amount', async () => {
    const r = await render(<AddExpenseScreen navigation={navigation as any} route={{} as any} />)
    await fill(r, '  ', '0')
    await press(r, 'No GST to claim')
    await press(r, 'Save expense')
    expect(mockApi.post).not.toHaveBeenCalled()
    expect(hasText(r, 'Enter the supplier.')).toBe(true)
    expect(hasText(r, 'Enter an amount above $0.')).toBe(true)
  })
})

// ADR-0057: board re-sync (month summary, Tax report card, date order, footer).
describe('ExpensesScreen board re-sync', () => {
  const day = (daysAgo: number) => format(subDays(new Date(), daysAgo), 'yyyy-MM-dd')
  const serve = (expenses: unknown[], taxReport: unknown = { from: '2025-07-01', empty: false, bas: { basGstToPayCents: 335900 } }, nextCursor: string | null = null) =>
    mockApi.get.mockImplementation((url: string) =>
      url.startsWith('/earnings/tax-report') ? body(taxReport) : body({ expenses, nextCursor }),
    )

  it('sorts singletons by spend date, newest first, with inline dates', async () => {
    serve([
      expense({ id: 'a', supplier: 'Older', spentOn: day(3), createdAt: '2026-12-09T00:00:00.000Z' }),
      expense({ id: 'b', supplier: 'Newer', spentOn: day(0), createdAt: '2026-12-01T00:00:00.000Z' }),
    ])
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    const all = texts(r)
    expect(all.indexOf('Newer')).toBeLessThan(all.indexOf('Older'))
    expect(hasText(r, `Other · ${format(new Date(), 'd MMM yyyy')}`)).toBe(true)
    expect(r.root.findAllByType(GroupHeading)).toHaveLength(0)
  })

  it('shows this month so far from the loaded expenses, with the GST you can claim', async () => {
    const lastMonth = format(subDays(new Date(new Date().getFullYear(), new Date().getMonth(), 1), 1), 'yyyy-MM-dd')
    serve([
      expense({ id: 'a', spentOn: format(new Date(), 'yyyy-MM-01'), amountCents: 12850, gstCents: 1168 }),
      expense({ id: 'b', spentOn: format(new Date(), 'yyyy-MM-01'), amountCents: 7500, gstCents: 682 }),
      expense({ id: 'c', spentOn: lastMonth, amountCents: 99900, gstCents: 9082 }),
    ])
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(r, `${format(new Date(), 'MMMM')} so far`)).toBe(true)
    expect(hasText(r, '$203.50')).toBe(true)
    expect(r.root.findByType(MoneyPair).props.plain).toBe(true)
    expect(r.root.findByType(MoneyPair).props.second).toEqual({ label: 'GST you can claim', amount: '$18.50' })
    expect(hasText(r, '3 expenses')).toBe(false)
    expect(r.root.findByType(FlatList).props.accessibilityLabel).toBe('3 expenses')
  })

  it('omits the GST column for a month with no GST and localizes the date and actions', async () => {
    serve([expense({ spentOn: day(0), gstCents: 0 })])
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(r, 'so far')).toBe(true)
    expect(hasText(r, 'GST you can claim')).toBe(false)
    expect(r.root.findAllByType(MoneyPair)).toHaveLength(0)
    try {
      await act(async () => { await i18n.changeLanguage('zh-Hans') })
      const date = format(new Date(), 'yyyy年M月d日')
      expect(hasText(r, `其他 · ${date}`)).toBe(true)
      expect(byLabel(r, `添加收据，Bunnings, $45.00, ${date}`)).toBeDefined()
      expect(byLabel(r, `删除费用，Bunnings, $45.00, ${date}`)).toBeDefined()
    } finally {
      await act(async () => { await i18n.changeLanguage('en-AU') })
    }
  })

  it('keeps totals and the final count hidden until queued records are synced', async () => {
    mockPending = [{ action: 'CREATE_EXPENSE', id: 'pending-1', payload: { supplier: 'In queue', amountCents: 3500 } }]
    serve([expense({ spentOn: day(0) })])
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(r, '1 expense saved on this phone')).toBe(true)
    expect(hasText(r, 'In queue · $35.00 · Waiting to sync')).toBe(true)
    expect(hasText(r, 'Recent')).toBe(true)
    expect(hasText(r, 'so far')).toBe(false)
    expect(r.root.findByType(FlatList).props.accessibilityLabel).toBeUndefined()
  })

  it('hides the month summary while another page is still to load', async () => {
    serve([expense({ spentOn: day(0) })], undefined, 'c1')
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(r, 'so far')).toBe(false)
    expect(hasText(r, 'Recent')).toBe(true)
  })

  it('gives the Tax report card a live financial-year subtitle', async () => {
    serve([expense()])
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(mockApi.get).toHaveBeenCalledWith('/earnings/tax-report?period=year')
    expect(hasText(r, 'FY 2025-26 · GST to pay $3,359.00')).toBe(true)
    await press(r, 'Tax report, FY 2025-26 · GST to pay $3,359.00')
    expect(navigation.navigate).toHaveBeenCalledWith('TaxReport')
  })

  it('says refund, not a negative amount, and falls back when there is no BAS', async () => {
    serve([expense()], { from: '2025-07-01', empty: false, bas: { basGstToPayCents: -8910 } })
    const refund = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(refund, 'FY 2025-26 · GST refund $89.10')).toBe(true)
    expect(hasText(refund, '-$')).toBe(false)

    serve([expense()], { from: '2025-07-01', empty: true, bas: null })
    const none = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(none, 'GST collected and GST on expenses')).toBe(true)
  })

  it('a manager makes no tax report request', async () => {
    mockRole = 'manager'
    serve([expense()])
    await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(mockApi.get.mock.calls.some(([url]) => String(url).startsWith('/earnings/tax-report'))).toBe(false)
  })

  it('keeps Add expense inside the footer, clear of the GST note', async () => {
    serve([expense()])
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    const footer = r.root.findByType(ScreenFooter)
    expect(footer.props.divider).toBe(true)
    expect(footer.findAllByType(Button).some((b) => b.props.label === 'Add expense')).toBe(true)
  })
})
