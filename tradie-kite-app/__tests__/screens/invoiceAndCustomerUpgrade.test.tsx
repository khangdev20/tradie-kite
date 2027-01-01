import React from 'react'
import { Alert, Linking, Share, TextInput } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Banner, NavHeader, SearchField, SkeletonCard, SkeletonList, TextField, ThemeProvider } from '@tradiemate/ui-native'
import { ActivityFilters } from '../../src/components/shared/ActivityFilters'
import api from '../../src/services/apiService'
import { TokenStorage } from '../../src/services/tokenStorage'
import { InvoiceListScreen } from '../../src/screens/invoices/InvoiceListScreen'
import { InvoiceDetailScreen } from '../../src/screens/invoices/InvoiceDetailScreen'
import { InvoiceScreen } from '../../src/screens/invoices/InvoiceScreen'
import { CustomersScreen } from '../../src/screens/customers/CustomersScreen'
import { CustomerDetailScreen } from '../../src/screens/customers/CustomerDetailScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}))
jest.mock('@react-navigation/native', () => ({
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
}))
let mockOnline = true
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: mockOnline ? 'online' : 'offline', isConnected: mockOnline }),
}))
const mockEnqueue = jest.fn()
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: [], addToQueue: mockEnqueue }),
}))
const mockAuthState = {
  tradieId: 't1',
  token: 'test-token',
  profileContext: { activeProfile: { id: 'p1', orgId: 'o1', orgName: 'Dave Plumbing', role: 'owner' } },
}
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: Object.assign(
    (select?: (s: typeof mockAuthState) => unknown) => (select ? select(mockAuthState) : mockAuthState),
    { getState: () => ({ ...mockAuthState, profileContextCurrent: true, profileContext: {
      ...mockAuthState.profileContext, account: { id: mockAuthState.tradieId },
    } }) },
  ),
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock; patch: jest.Mock; delete: jest.Mock }
const live: Array<{ r: Renderer; client?: QueryClient }> = []

async function render(node: React.ReactElement, withQuery = false): Promise<Renderer> {
  const client = withQuery ? new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } } }) : undefined
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(
      client ? (
        <QueryClientProvider client={client}>
          <ThemeProvider scheme="light">{node}</ThemeProvider>
        </QueryClientProvider>
      ) : (
        <ThemeProvider scheme="light">{node}</ThemeProvider>
      ),
    )
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  live.push({ r: r!, client })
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
const byLabel = (r: Renderer, label: string) => {
  const matches = r.root.findAll(
    (n) =>
      typeof n.type !== 'string' &&
      (n.props.accessibilityLabel === label || n.props.label === label) &&
      typeof n.props.onPress === 'function',
  )
  if (!matches.length) throw new Error(`Could not find pressable with label "${label}"`)
  return matches[0]
}
const press = async (r: Renderer, label: string) => {
  await act(async () => {
    byLabel(r, label).props.onPress()
  })
}

beforeEach(() => {
  mockOnline = true
  jest.clearAllMocks()
  mockApi.get.mockReset()
  mockApi.post.mockReset()
  mockApi.patch.mockReset()
})

afterEach(async () => {
  await act(async () => {
    live.forEach(({ r, client }) => {
      r.unmount()
      client?.clear()
    })
  })
  live.length = 0
})

describe('ADR-0063: Invoice & Customer management upgrades', () => {
  describe('InvoiceListScreen', () => {
    it('shares a local due day across pages and restores the full row after search', async () => {
      const navigation = { navigate: jest.fn(), addListener: jest.fn(() => jest.fn()) }
      const base = { status: 'SENT', createdAt: '2026-12-01T12:00:00', totalCents: 12000, customerName: 'Mia' }
      const first = { ...base, id: '1', invoiceNumber: 'INV-1', dueAt: '2026-12-08T10:00:00' }
      const second = { ...base, id: '2', invoiceNumber: 'INV-2', dueAt: '2026-12-08T18:00:00' }
      mockApi.get.mockResolvedValueOnce({ success: true, data: { invoices: [second], meta: { nextCursor: '2' } } })
        .mockResolvedValueOnce({ success: true, data: { invoices: [first] } })
      const r = await render(<InvoiceListScreen navigation={navigation} />)
      const headers = () => r.root.findAllByProps({ accessibilityRole: 'header', accessibilityLabel: 'Due 8 Dec 2026, 2 invoices' })
      expect(headers().length).toBeGreaterThan(0)
      expect(texts(r).filter(text => text.includes('Due 8 Dec 2026'))).toHaveLength(1)
      expect(texts(r).indexOf('INV-1')).toBeLessThan(texts(r).indexOf('INV-2'))
      expect(texts(r)).toContain('INV-1')
      expect(hasText(r, 'Overdue')).toBe(false)
      await press(r, 'Search invoices')
      const search = r.root.findByType(SearchField)
      await act(async () => { search.props.onChangeText('INV-2') })
      expect(headers()).toHaveLength(0)
      expect(hasText(r, 'INV-2 · Due 8 Dec 2026')).toBe(true)
      expect(hasText(r, 'Awaiting payment')).toBe(true)
      expect(hasText(r, 'To collect')).toBe(false)
      await press(r, 'Mia, INV-2, $120.00, Awaiting payment, Due 8 Dec 2026')
      expect(navigation.navigate).toHaveBeenCalledWith('InvoiceDetail', { invoice: second })
    })

    it('scopes past due amounts to the date filter and limits Collect to unpaid rows', async () => {
      const navigation = { navigate: jest.fn(), addListener: jest.fn(() => jest.fn()) }
      const base = { createdAt: '2026-12-01T12:00:00', totalCents: 12000, status: 'OVERDUE' }
      const invoices = [
        { ...base, id: '1', invoiceNumber: 'INV-1', dueAt: '2026-12-08T12:00:00' },
        { ...base, id: '2', invoiceNumber: 'INV-2', dueAt: '2026-12-09T12:00:00' },
        { ...base, id: '3', invoiceNumber: 'INV-3', status: 'PAID', paidAt: '2026-12-10T12:00:00' },
        { ...base, id: '4', invoiceNumber: 'INV-4', status: 'DRAFT' },
      ]
      mockApi.get.mockResolvedValue({ success: true, data: { invoices } })
      const r = await render(<InvoiceListScreen navigation={navigation} />)
      const apply = async (value: string, day?: Date) => {
        await act(async () => {
          r.root.findByType(ActivityFilters).props.onApply({
            values: [value],
            period: day ? { kind: 'custom', from: day, to: day } : { kind: 'all' },
          })
        })
      }
      expect(hasText(r, '$240.00 past due')).toBe(true)
      await apply('unpaid', new Date(2026, 11, 8))
      expect(hasText(r, 'past due')).toBe(false)
      expect(texts(r).filter(text => text === '$120.00')).toHaveLength(1)
      expect(hasText(r, 'Due 8 Dec 2026')).toBe(true)
      expect(texts(r)).toContainEqual(expect.stringMatching(/^(?:\d+ days? )?overdue$/i))
      expect(hasText(r, 'Totals include all invoices')).toBe(true)
      expect(texts(r)).toContain('$240.00')
      await apply('paid')
      expect(hasText(r, 'Paid 10 Dec 2026')).toBe(true)
      expect(texts(r)).not.toContain('Collect')
      await apply('drafts')
      expect(hasText(r, 'Created 1 Dec 2026')).toBe(true)
      expect(texts(r)).toContain('Review')
      expect(texts(r)).not.toContain('Collect')
      await press(r, 'INV-4, $120.00, Draft, Created 1 Dec 2026')
      expect(navigation.navigate).toHaveBeenCalledWith('InvoiceDetail', { invoice: invoices[3] })
    })

    it('shows each singleton date inline, preserves overdue status and filters via SearchField', async () => {
      const navigation: any = {
        navigate: jest.fn(),
        goBack: jest.fn(),
        addListener: jest.fn(() => jest.fn()),
        getParent: jest.fn(() => ({ addListener: jest.fn(() => jest.fn()) })),
      }
      mockApi.get.mockResolvedValue({
        success: true,
        data: {
          invoices: [
            {
              id: 'inv-1',
              invoiceNumber: 'INV-0010',
              status: 'OVERDUE',
              subtotalCents: 30000,
              gstCents: 3000,
              totalCents: 33000,
              jobId: 'j1',
              customerId: 'c1',
              customerName: 'Tom Reilly',
              jobTitle: 'Hot water service',
              createdAt: '2026-12-01T00:00:00.000Z',
              dueAt: '2026-12-08T00:00:00.000Z',
              paidAt: null,
            },
            {
              id: 'inv-2',
              invoiceNumber: 'INV-0011',
              status: 'SENT',
              subtotalCents: 10000,
              gstCents: 1000,
              totalCents: 11000,
              jobId: 'j2',
              customerId: 'c2',
              customerName: 'Sarah Jenkins',
              jobTitle: 'Tap washer',
              createdAt: '2026-12-15T00:00:00.000Z',
              dueAt: '2026-12-22T00:00:00.000Z',
              paidAt: null,
            },
          ],
        },
      })

      const r = await render(<InvoiceListScreen navigation={navigation} />)
      expect(hasText(r, 'Tom Reilly')).toBe(true)
      expect(hasText(r, 'Hot water service')).toBe(true)
      expect(hasText(r, 'INV-0010')).toBe(true)
      expect(hasText(r, 'Sarah Jenkins')).toBe(true)
      expect(hasText(r, 'Tap washer')).toBe(true)

      expect(r.root.findAllByType(Banner)).toHaveLength(0)
      expect(hasText(r, 'past due')).toBe(false)
      expect(texts(r).filter(text => text === '$330.00')).toHaveLength(1)
      expect(hasText(r, 'INV-0010 · Due 8 Dec 2026')).toBe(true)
      expect(hasText(r, '2 invoices')).toBe(false)
      expect(texts(r).indexOf('Tom Reilly')).toBeLessThan(texts(r).indexOf('Sarah Jenkins'))
      expect(hasText(r, 'INV-0011 · Due 22 Dec 2026')).toBe(true)
      expect(byLabel(r, 'Sarah Jenkins, Tap washer, INV-0011, $110.00, Awaiting payment, Due 22 Dec 2026')).toBeDefined()
      const collectPill = byLabel(r, 'Collect payment for INV-0010, Tom Reilly, $330.00')
      await act(async () => {
        collectPill.props.onPress()
      })
      expect(navigation.navigate).toHaveBeenCalledTimes(1)
      expect(navigation.navigate).toHaveBeenCalledWith('Payment', {
        profileId: 'p1',
        customerName: 'Tom Reilly', invoiceNumber: 'INV-0010', jobId: 'j1', jobTitle: 'Hot water service', status: 'OVERDUE',
        invoiceId: 'inv-1',
        amountCents: 33000,
        gstCents: 3000,
      })

      // Open search and filter
      await press(r, 'Search invoices')
      const searchField = r.root.findByType(SearchField)
      await act(async () => {
        searchField.props.onChangeText('Sarah')
      })
      expect(hasText(r, 'Sarah Jenkins')).toBe(true)
      expect(hasText(r, 'Tom Reilly')).toBe(false)
      expect(hasText(r, 'past due')).toBe(false)
      expect(hasText(r, 'Awaiting payment')).toBe(true)
      expect(hasText(r, 'INV-0011 · Due 22 Dec 2026')).toBe(true)

      // No matches -> Clear search button resets search
      await act(async () => {
        searchField.props.onChangeText('NoSuchCustomer')
      })
      expect(hasText(r, 'No matching invoices')).toBe(true)
      await press(r, 'Clear all')
      expect(hasText(r, 'Tom Reilly')).toBe(true)
    })
  })

  describe('InvoiceDetailScreen', () => {
    it('loads GET /invoices/:id line items + customer/job cards, sends a DRAFT, and voids an unpaid invoice', async () => {
      const navigation: any = { navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => jest.fn()) }
      const draftInvoice = {
        id: '11111111-1111-4111-8111-111111111111',
        invoiceNumber: 'INV-0050',
        status: 'DRAFT' as const,
        subtotalCents: 20000,
        gstCents: 2000,
        totalCents: 22000,
        jobId: 'j-50',
        customerId: 'c-50',
        createdAt: '2026-12-21T00:00:00.000Z',
        dueAt: null,
        paidAt: null,
      }

      mockApi.get.mockImplementation((url: string) => {
        if (url === `/invoices/${draftInvoice.id}`) {
          return Promise.resolve({
            success: true,
            data: {
              ...draftInvoice,
              customer: { id: 'c-50', name: 'Tom Reilly', phone: '0412000111', email: 'tom@example.com' },
              job: { id: 'j-50', title: 'Bathroom tap replacement', status: 'COMPLETED' },
              items: [
                {
                  id: 'li-1',
                  description: 'Labour 2hrs',
                  qty: '2',
                  unitPriceCents: 10000,
                  lineTotalCents: 20000,
                },
              ],
            },
          })
        }
        return Promise.resolve({ success: true, data: { isConnected: false } })
      })

      mockApi.patch.mockImplementation((url: string) => {
        if (url.endsWith('/send')) {
          return Promise.resolve({
            success: true,
            data: {
              invoiceId: draftInvoice.id,
              status: 'SENT',
              sentAt: '2026-12-21T01:00:00.000Z',
              dueAt: '2026-12-28T01:00:00.000Z',
              alreadySent: false,
            },
          })
        }
        if (url.endsWith('/void')) {
          return Promise.resolve({
            success: true,
            data: { invoiceId: draftInvoice.id, status: 'VOID', alreadyVoid: false },
          })
        }
        return Promise.resolve({ success: true, data: {} })
      })

      const alertSpy = jest.spyOn(Alert, 'alert')
      const r = await render(
        <InvoiceDetailScreen navigation={navigation} route={{ params: { invoice: draftInvoice } }} />,
      )

      // Line items, customer card, and linked job card loaded from GET /invoices/:id
      expect(hasText(r, 'Labour 2hrs')).toBe(true)
      expect(hasText(r, 'Tom Reilly')).toBe(true)
      expect(hasText(r, 'Bathroom tap replacement')).toBe(true)
      const linkedJob = r.root.find(node => node.props.accessibilityHint === 'View job details' && !!node.props.onPress)
      await act(async () => { linkedJob.props.onPress() })
      expect(navigation.navigate).toHaveBeenCalledWith('JobDetail', { jobId: draftInvoice.jobId })

      // Send invoice CTA for DRAFT
      await press(r, 'Send invoice')
      expect(mockApi.patch).toHaveBeenCalledWith(`/invoices/${draftInvoice.id}/send`)

      // Open More ActionSheet and Void invoice
      await press(r, 'More invoice actions')
      await press(r, 'Void invoice')
      const lastCall = alertSpy.mock.calls[alertSpy.mock.calls.length - 1] as any
      expect(lastCall[0]).toBe('Void invoice?')
      await act(async () => {
        await lastCall[2].find((b: any) => b.text === 'Void invoice').onPress()
      })
      expect(mockApi.patch).toHaveBeenCalledWith(`/invoices/${draftInvoice.id}/void`)
      alertSpy.mockRestore()
    })
  })

  it.each(['cancel', 'link error', 'lost response'])('lets the tradie share an issued invoice again after %s', async scenario => {
    const draft = {
      status: 'DRAFT', id: 'i1', invoiceNumber: 'INV-001', totalCents: 9500, gstCents: 0,
      subtotalCents: 9500, createdAt: '2026-12-25T00:00:00Z',
    }
    const issued = { ...draft, status: 'SENT', sentAt: draft.createdAt, dueAt: '2027-01-01T00:00:00Z' }
    let current = draft
    mockApi.get.mockImplementation(async () => ({ success: true, data: current }))
    mockApi.patch.mockImplementation(async () => {
      current = issued
      if (scenario === 'lost response') throw new Error('Timeout')
      return { success: true, data: current }
    })
    if (scenario === 'link error') mockApi.post.mockRejectedValueOnce(new Error('No link'))
    mockApi.post.mockResolvedValue({ success: true, data: { url: 'https://example.test/invoice#' + 'x'.repeat(43) } })
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction })
    if (scenario === 'cancel') share.mockResolvedValueOnce({ action: Share.dismissedAction })
    try {
      const r = await render(
        <InvoiceDetailScreen navigation={{ goBack: jest.fn(), navigate: jest.fn() }} route={{ params: { invoice: draft } }} />,
      )
      await press(r, 'Send invoice')
      expect(hasText(r, 'Issued')).toBe(true)
      expect(hasText(r, scenario === 'cancel' ? 'Sharing cancelled' :
        scenario === 'link error' ? 'Couldn’t share the link' : 'Delivery unconfirmed')).toBe(true)
      expect(share).toHaveBeenCalledTimes(scenario === 'cancel' ? 1 : 0)
      await press(r, 'Share again')
      expect(hasText(r, 'Delivery unconfirmed')).toBe(true)
      expect(mockApi.post).toHaveBeenLastCalledWith('/payments/invoice-link', { invoiceId: 'i1' })
      expect(mockApi.patch).toHaveBeenCalledTimes(1)
      expect(mockApi.patch).toHaveBeenCalledWith('/invoices/i1/send')
      expect(share).toHaveBeenCalledTimes(scenario === 'cancel' ? 2 : 1)
    } finally {
      share.mockRestore()
    }
  })

  describe('InvoiceScreen (builder)', () => {
    const approved = {
      id: 'q1', createdAt: '2026-12-28T01:00:00Z', totalCents: 11000, gstCents: 1000,
      items: [
        { description: 'Mixer installation', kind: 'labour', quantity: 1.5, unitPriceCents: 5000, lineTotalCents: 7500 },
        { description: 'Valve', kind: 'material', quantity: 2, unitPriceCents: 1250, lineTotalCents: 2500 },
      ],
    }

    beforeEach(() => {
      mockApi.get.mockResolvedValue({ success: true, data: { gstRegistered: true, hasAbn: true } })
    })

    it('keeps accepted lines fixed and adds fractional work without changing the quoted price', async () => {
      mockApi.get.mockResolvedValueOnce({ data: { gstRegistered: true, hasAbn: true, acceptedQuotes: [approved] } })
      const navigation = { navigate: jest.fn(), goBack: jest.fn() }
      const r = await render(<InvoiceScreen navigation={navigation} route={{ params: { jobId: 'job1' } }} />)
      expect(mockApi.get).toHaveBeenCalledWith('/invoices/settings', {
        params: { jobId: 'job1' }, headers: { 'X-Expected-Profile-Id': 'p1' },
      })
      expect(hasText(r, 'Accepted quote')).toBe(true)
      expect(hasText(r, '1.5 × $50.00')).toBe(true)
      expect(hasText(r, 'Create invoice · $110.00')).toBe(true)
      expect(r.root.findAllByProps({ accessibilityLabel: 'Remove Valve' })).toHaveLength(0)
      await press(r, 'Add Labour 1hr, $95')
      const quantity = r.root.findByType(TextInput)
      for (const value of ['', '0', '-1', '1.0001', '1,2.3']) {
        await act(async () => quantity.props.onChangeText(value))
        expect(byLabel(r, 'Create invoice').props.disabled).toBe(true)
      }
      await act(async () => quantity.props.onChangeText('0,5'))
      expect(hasText(r, 'Create invoice · $162.25')).toBe(true)
      await press(r, 'Increase quantity for Labour 1hr')
      await press(r, 'Decrease quantity for Labour 1hr')
      mockApi.post.mockResolvedValueOnce({ success: true, data: { id: 'i1', totalCents: 16225, gstCents: 1475 } })
      await press(r, 'Create invoice')
      expect(mockApi.post.mock.calls[0][1]).toEqual({
        jobId: 'job1', expectedGstRegistered: true, quoteId: 'q1',
        items: [
          { description: 'Mixer installation', quantity: 1.5, unitPriceCents: 5000 },
          { description: 'Valve', quantity: 2, unitPriceCents: 1250 },
          { description: 'Labour 1hr', quantity: 0.5, unitPriceCents: 9500 },
        ],
      })
      expect(navigation.navigate).toHaveBeenCalledWith('Signature', {
        jobId: 'job1', profileId: 'p1',
        invoiceId: 'i1', amountCents: 16225, gstCents: 1475,
        items: [
          { description: 'Mixer installation', quantity: 1.5, amountCents: 7500 },
          { description: 'Valve', quantity: 2, amountCents: 2500 },
          { description: 'Labour 1hr', quantity: 0.5, amountCents: 4750 },
        ],
      })
    })

    it('does not send a different amount to the signature pad', async () => {
      mockApi.get.mockResolvedValueOnce({ data: { gstRegistered: true, hasAbn: true, acceptedQuotes: [approved] } })
      mockApi.post.mockResolvedValueOnce({ success: true, data: { id: 'i1', totalCents: 11001, gstCents: 1000 } })
      const navigation = { navigate: jest.fn() }
      const alert = jest.spyOn(Alert, 'alert')
      const r = await render(<InvoiceScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
      await press(r, 'Create invoice')
      expect(alert).toHaveBeenCalledWith('Check invoice total', expect.any(String))
      expect(navigation.navigate).not.toHaveBeenCalled()
      alert.mockRestore()
    })

    it('requires a single choice for multiple approvals and calls out changed tax before issue', async () => {
      mockApi.get.mockResolvedValueOnce({ data: {
        gstRegistered: false, hasAbn: true, acceptedQuotes: [approved, { ...approved, id: 'q2' }],
      } })
      const r = await render(<InvoiceScreen navigation={{}} route={{ params: { jobId: 'job2' } }} />)
      expect(hasText(r, 'Choose an accepted quote')).toBe(true)
      expect(byLabel(r, 'Create invoice').props.disabled).toBe(true)
      const options = r.root.findAll(n => n.props.accessibilityRole === 'radio' && !!n.props.onPress && typeof n.type !== 'string')
      await act(async () => options[options.length - 1].props.onPress())
      expect(hasText(r, 'GST has changed')).toBe(true)
      expect(hasText(r, 'Create invoice · $100.00')).toBe(true)
      await press(r, 'Create invoice')
      expect(mockApi.post.mock.calls[0][1].quoteId).toBe('q2')
      expect(mockApi.post.mock.calls[0][1].items).toHaveLength(2)
    })

    it('keeps GST at zero for a non-registered business and reuses the request key after a lost response', async () => {
      mockApi.get.mockResolvedValueOnce({ success: true, data: { gstRegistered: false, hasAbn: true } })
      const navigation = { navigate: jest.fn(), goBack: jest.fn() }
      const r = await render(<InvoiceScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
      await press(r, 'Add Labour 1hr, $95')
      expect(hasText(r, 'Create invoice · $95.00')).toBe(true)
      expect(hasText(r, 'No GST')).toBe(true)
      expect(hasText(r, 'GST (10%)')).toBe(false)
      mockApi.post.mockRejectedValueOnce(new Error('Lost response'))
        .mockResolvedValueOnce({ success: true, data: { id: 'inv-5', totalCents: 9500, gstCents: 0 } })
      await press(r, 'Create invoice')
      await press(r, 'Create invoice')
      expect(mockApi.post.mock.calls[0][1].expectedGstRegistered).toBe(false)
      expect(mockApi.post).toHaveBeenCalledTimes(2)
      const firstKey = mockApi.post.mock.calls[0][2].headers['Idempotency-Key']
      expect(firstKey).toMatch(/^invoice:j1:.+/)
      expect(mockApi.post.mock.calls[1][2].headers['Idempotency-Key']).toBe(firstKey)
      expect(mockApi.post.mock.calls[0][2]).toEqual(mockApi.post.mock.calls[1][2])
      expect(navigation.navigate).toHaveBeenCalledWith('Signature', {
        jobId: 'j1', profileId: 'p1',
        invoiceId: 'inv-5', amountCents: 9500, gstCents: 0,
        items: [{ description: 'Labour 1hr', quantity: 1, amountCents: 9500 }],
      })
    })

    it('requires the business ABN and retries without dropping line items', async () => {
      mockApi.get.mockResolvedValueOnce({ success: true, data: { gstRegistered: false, hasAbn: false } })
      const navigation = { navigate: jest.fn(), goBack: jest.fn() }
      const r = await render(<InvoiceScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
      await press(r, 'Add Labour 1hr, $95')
      expect(hasText(r, 'Verify your business ABN before creating an invoice.')).toBe(true)
      expect(byLabel(r, 'Create invoice').props.disabled).toBe(true)
      expect(mockApi.post).not.toHaveBeenCalled()
      await press(r, 'Try again')
      expect(hasText(r, 'Create invoice · $104.50')).toBe(true)
    })

    it('shows empty guidance card, validates custom items inline, and updates CTA with running total', async () => {
      const navigation: any = { navigate: jest.fn(), goBack: jest.fn() }
      const r = await render(<InvoiceScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)

      expect(hasText(r, 'No line items yet')).toBe(true)

      // Open custom item form and submit empty -> inline errors
      await press(r, 'Add item')
      await press(r, 'Add item')
      expect(hasText(r, 'Enter a description for this item.')).toBe(true)
      expect(hasText(r, 'Enter a price greater than $0.')).toBe(true)

      await press(r, 'Cancel item')
      await press(r, 'Add Labour 1hr, $95')
      expect(hasText(r, 'Create invoice · $104.50')).toBe(true)
      expect(byLabel(r, 'Create invoice')).toBeTruthy()
    })

    it.each([true, false])('resolves the typed item before creating (add = %s)', async add => {
      mockApi.get.mockResolvedValueOnce({ data: { gstRegistered: false, hasAbn: true } })
      const navigation = { navigate: jest.fn(), goBack: jest.fn() }
      const r = await render(<InvoiceScreen navigation={navigation} route={{ params: { jobId: 'job1' } }} />)
      await press(r, 'Add Labour 1hr, $95')
      await press(r, 'Add item')
      const [desc, price] = r.root.findAllByType(TextField)
      await act(async () => {
        desc.props.onChangeText('Copper elbows')
        price.props.onChangeText('15.50')
      })
      expect(hasText(r, 'Total after adding · $110.50')).toBe(true)
      expect(r.root.findAllByProps({ accessibilityLabel: 'Create invoice' })).toHaveLength(0)
      expect(mockApi.post).not.toHaveBeenCalled()
      expect(mockEnqueue).not.toHaveBeenCalled()
      expect(navigation.navigate).not.toHaveBeenCalled()
      await press(r, add ? 'Add item' : 'Cancel item')
      const totalCents = add ? 11050 : 9500
      mockApi.post.mockResolvedValueOnce({ success: true, data: { id: 'inv1', totalCents, gstCents: 0 } })
      await press(r, 'Create invoice')
      expect(mockApi.post.mock.calls[0][1].items).toHaveLength(add ? 2 : 1)
      expect(navigation.navigate).toHaveBeenCalledWith('Signature', expect.objectContaining({ amountCents: totalCents }))
    })

    it.each(['Invoice', 'InvoiceBuilder'])('returns from Signature to the saved document in %s', async name => {
      mockApi.get.mockResolvedValueOnce({ data: { gstRegistered: false, hasAbn: true } })
      mockApi.post.mockResolvedValueOnce({ success: true, data: {
        id: 'inv1', invoiceNumber: 'INV-0009', totalCents: 9500, gstCents: 0, createdAt: '2026-12-30T00:00:00Z',
      } })
      const navigation = { navigate: jest.fn(), goBack: jest.fn() }
      const r = await render(<InvoiceScreen navigation={navigation} route={{ name, params: { jobId: 'job1' } }} />)
      await press(r, 'Add Labour 1hr, $95')
      await press(r, 'Create invoice')
      expect(hasText(r, 'INV-0009')).toBe(true)
      expect(hasText(r, '$95.00')).toBe(true)
      expect(hasText(r, 'Labour 1hr')).toBe(true)
      expect(r.root.findAllByProps({ accessibilityLabel: 'Increase quantity for Labour 1hr' })).toHaveLength(0)
      expect(r.root.findAllByProps({ accessibilityLabel: 'Create invoice' })).toHaveLength(0)
      await press(r, 'Get signature')
      expect(navigation.navigate).toHaveBeenLastCalledWith('Signature', expect.objectContaining({
        amountCents: 9500, invoiceId: 'inv1', invoiceNumber: 'INV-0009',
      }))
      expect(mockApi.post).toHaveBeenCalledTimes(1)
      expect(mockApi.patch).not.toHaveBeenCalled()
    })

    it('uses preset prices, updates GST and submits once even when pressed twice', async () => {
      const navigation = { navigate: jest.fn(), goBack: jest.fn() }
      const r = await render(<InvoiceScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
      await press(r, 'Add Labour 1hr, $95')
      await press(r, 'Add Labour 1hr, $95')
      await press(r, 'Decrease quantity for Labour 1hr')
      expect(byLabel(r, 'Decrease quantity for Labour 1hr').props.disabled).toBe(true)
      await press(r, 'Increase quantity for Labour 1hr')
      await press(r, 'Add Tap washer, $8')
      await press(r, 'Remove Tap washer')
      await press(r, 'Add Call-out Fee, $65')
      expect(hasText(r, '$255.00')).toBe(true)
      expect(hasText(r, '$25.50')).toBe(true)
      expect(hasText(r, 'Create invoice · $280.50')).toBe(true)
      mockApi.post.mockResolvedValue({ success: true, data: { id: 'inv-4', totalCents: 28050, gstCents: 2550 } })
      const create = byLabel(r, 'Create invoice').props.onPress
      await act(async () => { await Promise.all([create(), create()]) })
      expect(mockApi.post).toHaveBeenCalledTimes(1)
      expect(mockApi.post).toHaveBeenCalledWith('/invoices', {
        jobId: 'j1',
        expectedGstRegistered: true,
        items: [
          { description: 'Labour 1hr', quantity: 2, unitPriceCents: 9500 },
          { description: 'Call-out Fee', quantity: 1, unitPriceCents: 6500 },
        ],
      }, { headers: { 'Idempotency-Key': expect.stringMatching(/^invoice:j1:.+/), 'X-Expected-Profile-Id': 'p1' } })
      expect(navigation.navigate).toHaveBeenCalledWith('Signature', {
        jobId: 'j1', profileId: 'p1',
        invoiceId: 'inv-4', amountCents: 28050, gstCents: 2550,
        items: [
          { description: 'Labour 1hr', quantity: 2, amountCents: 19000 },
          { description: 'Call-out Fee', quantity: 1, amountCents: 6500 },
        ],
      })
    })

    it.each(['15.50.2', '12abc', '1.999'])('keeps an invalid unit price %s editable instead of adding a partial amount', async (value) => {
      const navigation = { navigate: jest.fn(), goBack: jest.fn() }
      const r = await render(<InvoiceScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
      await press(r, 'Add item')
      const [desc, price] = r.root.findAllByType(TextField)
      await act(async () => {
        desc.props.onChangeText('Pipe fitting')
        price.props.onChangeText(value)
      })
      await press(r, 'Add item')
      expect(hasText(r, 'Use a price like 15.50')).toBe(true)
      expect(r.root.findAllByType(TextField).map(field => field.props.value)).toEqual(['Pipe fitting', value])
      expect(mockApi.post).not.toHaveBeenCalled()
    })

    it('adds a custom line priced in cents and keeps the draft after a failed create', async () => {
      const navigation = { navigate: jest.fn(), goBack: jest.fn() }
      const r = await render(<InvoiceScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
      await press(r, 'Add item')
      const [desc, price] = r.root.findAllByType(TextField)
      await act(async () => {
        desc.props.onChangeText('Copper elbow')
        price.props.onChangeText('15,50')
      })
      await press(r, 'Add item')
      mockApi.post.mockRejectedValueOnce(new Error('Try again'))
      const alert = jest.spyOn(Alert, 'alert')
      await press(r, 'Create invoice')
      expect(alert).toHaveBeenCalledWith('Creation Failed', 'Try again')
      alert.mockRestore()
      expect(hasText(r, 'Copper elbow')).toBe(true)
      expect(hasText(r, 'Create invoice · $17.05')).toBe(true)
      expect(navigation.navigate).not.toHaveBeenCalled()
    })

    it('keeps a preset at its listed price even if a custom line has the same name', async () => {
      const navigation = { navigate: jest.fn(), goBack: jest.fn() }
      const r = await render(<InvoiceScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
      await press(r, 'Add item')
      const [desc, price] = r.root.findAllByType(TextField)
      await act(async () => {
        desc.props.onChangeText('Labour 1hr')
        price.props.onChangeText('80')
      })
      await press(r, 'Add item')
      await press(r, 'Add Labour 1hr, $95')
      expect(hasText(r, 'Create invoice · $192.50')).toBe(true)
    })

    it('restores a quote offline only for the matching job, role and business', async () => {
      const navigation = { navigate: jest.fn(), goBack: jest.fn() }
      const open = (jobId: string) => render(<InvoiceScreen navigation={navigation} route={{ params: { jobId } }} />)
      const original = mockAuthState.profileContext.activeProfile
      const switchTo = (id: string, role: 'owner' | 'tradie') => {
        const profile = { ...original, id, role, orgId: `org-${id}` }
        mockAuthState.profileContext.activeProfile = profile
        TokenStorage.setProfileContext({
          account: { id: 't1', firstName: 'Dave', lastName: 'Test' }, profiles: [profile], activeProfile: profile,
        })
      }
      TokenStorage.activateSession({ tradieId: 't1', token: 'test-token' })
      try {
        switchTo('p1', 'owner')
        mockApi.get.mockResolvedValueOnce({ data: { gstRegistered: true, hasAbn: true, acceptedQuotes: [approved] } })
        await open('job1')
        mockOnline = false
        const r = await open('job1')
        expect(hasText(r, 'Create invoice · $110.00')).toBe(true)
        await press(r, 'Add item')
        const [desc, price] = r.root.findAllByType(TextField)
        await act(async () => {
          desc.props.onChangeText('Extra fitting')
          price.props.onChangeText('15.50')
        })
        expect(hasText(r, 'Total after adding · $127.05')).toBe(true)
        expect(r.root.findAllByProps({ accessibilityLabel: 'Create invoice' })).toHaveLength(0)
        expect(mockEnqueue).not.toHaveBeenCalled()
        await press(r, 'Cancel item')
        mockEnqueue.mockReturnValueOnce(true)
        const create = byLabel(r, 'Create invoice').props.onPress
        await act(async () => { await Promise.all([create(), create()]) })
        expect(mockEnqueue).toHaveBeenCalledTimes(1)
        expect(mockEnqueue).toHaveBeenCalledWith('CREATE_INVOICE', expect.objectContaining({
          jobId: 'job1', quoteId: 'q1', items: [expect.objectContaining({ quantity: 1.5 }), expect.anything()],
        }))
        expect(navigation.navigate).toHaveBeenCalledWith('Signature', expect.objectContaining({ amountCents: 11000, gstCents: 1000 }))
        const otherJob = await open('job2')
        expect(hasText(otherJob, 'No saved quote')).toBe(true)
        expect(hasText(otherJob, 'Mixer installation')).toBe(false)
        switchTo('p1', 'tradie')
        expect(hasText(await open('job1'), 'Mixer installation')).toBe(false)
        switchTo('p2', 'owner')
        expect(hasText(await open('job1'), 'Mixer installation')).toBe(false)
        expect(mockApi.get).toHaveBeenCalledTimes(1)
        expect(mockApi.post).not.toHaveBeenCalled()
      } finally {
        mockAuthState.profileContext.activeProfile = original
        await TokenStorage.clearSession()
      }
    })

    it('retains the items and blocks submission when offline without cached settings', async () => {
      mockOnline = false
      const navigation = { navigate: jest.fn(), goBack: jest.fn() }
      const r = await render(<InvoiceScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
      await press(r, 'Add Pipe fitting, $22')
      const alert = jest.spyOn(Alert, 'alert')
      await press(r, 'Create invoice')
      expect(alert).toHaveBeenCalledWith('No internet connection', expect.stringContaining('Nothing was saved'))
      alert.mockRestore()
      expect(mockApi.post).not.toHaveBeenCalled()
      expect(hasText(r, 'Pipe fitting')).toBe(true)
      expect(hasText(r, 'Connect to the internet to check your invoice total.')).toBe(true)
    })
  })

  describe('CustomersScreen & CustomerDetailScreen', () => {
    it('CustomersScreen pairs lifetime spend with jobs and clears empty filtered search', async () => {
      const navigation: any = { navigate: jest.fn(), goBack: jest.fn() }
      const route: any = { key: 'Customers', name: 'Customers' }
      mockApi.get.mockResolvedValue({
        success: true,
        data: {
          customers: [
            {
              id: 'c1',
              name: 'Tom Reilly',
              phone: '0412000111',
              suburb: 'Bardon',
              totalJobs: 3,
              totalSpentCents: 125000,
              source: 'BOOKING',
            },
          ],
        },
      })

      const r = await render(<CustomersScreen navigation={navigation} route={route} />, true)
      expect(texts(r)).toEqual(expect.arrayContaining(['0412000111', 'Bardon']))
      expect(texts(r)).toEqual(expect.arrayContaining(['3 jobs', '$1,250.00 spent', 'Other sources']))

      // Empty filtered state offers Clear filters
      mockApi.get.mockImplementation((_url: string, opts?: { params?: { search?: string } }) =>
        opts?.params?.search
          ? Promise.resolve({ success: true, data: { customers: [] } })
          : Promise.resolve({
              success: true,
              data: {
                customers: [
                  {
                    id: 'c1',
                    name: 'Tom Reilly',
                    phone: '0412000111',
                    suburb: 'Bardon',
                    totalJobs: 3,
                    totalSpentCents: 125000,
                    source: 'BOOKING',
                  },
                ],
              },
            }),
      )
      const searchField = r.root.findByType(SearchField)
      await act(async () => {
        searchField.props.onChangeText('Nonexistent')
      })
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 350))
      })
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      expect(hasText(r, 'No matching customers')).toBe(true)
      expect(hasText(r, 'Clear filters')).toBe(true)
    })

    it('CustomerDetailScreen shows skeleton while pending, then hero, quick actions, invoices, jobs, and New Job navigation', async () => {
      const navigation: any = { navigate: jest.fn(), goBack: jest.fn() }
      const route: any = { key: 'CustomerDetail', name: 'CustomerDetail', params: { customerId: 'c1' } }

      let resolveDetail!: (value: unknown) => void
      mockApi.get.mockReturnValue(
        new Promise((resolve) => {
          resolveDetail = resolve
        }),
      )

      const r = await render(<CustomerDetailScreen navigation={navigation} route={route} />, true)
      expect(r.root.findAllByType(SkeletonCard).length).toBeGreaterThan(0)
      expect(r.root.findAllByType(SkeletonList).length).toBeGreaterThan(0)

      await act(async () => {
        resolveDetail({
          success: true,
          data: {
            id: 'c1',
            name: 'Tom Reilly',
            phone: '0412000111',
            email: 'tom@example.com',
            address: '14 Boundary Rd',
            suburb: 'Bardon',
            state: 'QLD',
            postcode: '4065',
            notes: 'Gate code 4821',
            totalJobs: 2,
            totalSpentCents: 44000,
            outstandingCents: 22000,
            lastJobAt: '2026-12-20T00:00:00.000Z',
            source: 'BOOKING',
            jobs: [
              { id: 'j1', title: 'Hot water service', status: 'COMPLETED', scheduledAt: '2026-12-20T00:00:00.000Z' },
            ],
            invoices: [
              {
                id: 'inv-1',
                invoiceNumber: 'INV-0010',
                status: 'SENT',
                subtotalCents: 20000,
                gstCents: 2000,
                totalCents: 22000,
                jobId: 'j1',
                createdAt: '2026-12-20T00:00:00.000Z',
                dueAt: '2026-12-27T12:00:00',
                paidAt: null,
              },
              {
                id: 'inv-2',
                invoiceNumber: 'INV-0009',
                status: 'PAID',
                totalCents: 44000,
                createdAt: '2026-12-01T12:00:00',
                paidAt: null,
              },
            ],
          },
        })
        await new Promise((resolve) => setTimeout(resolve, 20))
      })
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })

      expect(hasText(r, 'Tom Reilly')).toBe(true)
      expect(hasText(r, '$440.00')).toBe(true)
      expect(hasText(r, '$220.00')).toBe(true)
      expect(texts(r)).toContain('2 invoices')
      expect(hasText(r, 'Totals include all invoices')).toBe(false)
      expect(hasText(r, 'INV-0010')).toBe(true)
      expect(hasText(r, 'Hot water service')).toBe(true)

      // Quick Call triggers tel: link
      const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any)
      await press(r, 'Call Tom Reilly')
      expect(openUrlSpy).toHaveBeenCalledWith('tel:0412000111')
      await press(r, 'Message Tom Reilly')
      expect(openUrlSpy).toHaveBeenCalledWith('sms:0412000111')
      await press(r, 'Navigate to Tom Reilly')
      expect(openUrlSpy).toHaveBeenCalledWith(expect.stringContaining('14%20Boundary%20Rd'))
      openUrlSpy.mockRestore()

      // Pinned CTA navigates to Jobs -> NewJob with customer pre-fill
      await press(r, 'New job for customer')
      expect(navigation.navigate).toHaveBeenCalledWith('Jobs', {
        screen: 'NewJob',
        initial: false,
        params: {
          customer: {
            id: 'c1',
            name: 'Tom Reilly',
            phone: '0412000111',
            address: '14 Boundary Rd, Bardon QLD 4065',
          },
        },
      })

      // Tapping an invoice navigates to Invoices -> InvoiceDetail
      expect(hasText(r, 'Payment date unavailable')).toBe(true)
      expect(hasText(r, 'Due 27 Dec 2026')).toBe(true)
      await press(r, 'INV-0010, $220.00, Awaiting payment, Due 27 Dec 2026')
      expect(navigation.navigate).toHaveBeenCalledWith(
        'Invoices',
        expect.objectContaining({
          screen: 'InvoiceDetail',
          initial: false,
          params: expect.objectContaining({
            invoice: expect.objectContaining({ id: 'inv-1', customerName: 'Tom Reilly' }),
          }),
        }),
      )

      // The job belongs on top of this customer’s history.
      expect(texts(r).filter(text => text === 'Done')).toHaveLength(1)
      await press(r, 'Hot water service, 20 Dec 2026, Done')
      expect(navigation.navigate).toHaveBeenCalledWith('JobDetail', { jobId: 'j1' })
    })

    it('F13 labels the latest 50 invoices and keeps totals from the full customer history', async () => {
      const invoices = Array.from({ length: 50 }, (_, i) => ({
        id: 'i' + i, invoiceNumber: 'INV-' + (51 - i), status: 'SENT', totalCents: 1100,
        createdAt: '2026-12-20T00:00:00.000Z',
      }))
      mockApi.get.mockResolvedValue({ data: {
        id: 'c51', name: 'Sample Cafe', phone: '0400000000', jobs: [], invoices, outstandingCents: 56100,
      } })
      const route: any = { params: { customerId: 'c51' } }
      const navigation: any = { navigate: jest.fn(), goBack: jest.fn() }
      const r = await render(<CustomerDetailScreen navigation={navigation} route={route} />, true)
      expect(texts(r)).toEqual(expect.arrayContaining([
        'Latest 50 invoices', 'Totals include all invoices', '$561.00', 'INV-51', 'INV-2',
      ]))
      expect(texts(r)).not.toContain('50 invoices')
    })

    it('cancels edits without changing the saved customer and keeps a failed draft for retry', async () => {
      const navigation: any = { navigate: jest.fn(), goBack: jest.fn() }
      const route: any = { key: 'CustomerDetail', name: 'CustomerDetail', params: { customerId: 'c1' } }
      mockApi.get.mockResolvedValue({ data: { id: 'c1', name: 'Ava Lee', phone: '0412345678', jobs: [] } })
      const r = await render(<CustomerDetailScreen navigation={navigation} route={route} />, true)
      const name = () => r.root.findAllByType(TextField).find(f => f.props.label === 'Name (required)')!
      expect(r.root.findByType(NavHeader).props.leading).toBe('back')
      await press(r, 'Edit')
      expect(r.root.findByType(NavHeader).props.leading).toBe('close')
      await press(r, 'Cancel editing')
      expect(navigation.goBack).not.toHaveBeenCalled()
      expect(r.root.findByType(NavHeader).props.leading).toBe('back')
      await press(r, 'Edit')
      await act(async () => { name().props.onChangeText('') })
      await press(r, 'Save customer')
      expect(hasText(r, 'Enter the customer’s name.')).toBe(true)
      await press(r, 'Cancel')
      expect(hasText(r, 'Ava Lee')).toBe(true)
      expect(mockApi.patch).not.toHaveBeenCalled()

      await press(r, 'Edit')
      await act(async () => { name().props.onChangeText('Ava Lee Jones') })
      mockApi.patch.mockRejectedValueOnce(new Error('Connection failed'))
      const submit = byLabel(r, 'Save customer').props.onPress
      await act(async () => {
        submit()
        submit()
        await new Promise(resolve => setTimeout(resolve, 20))
      })
      expect(mockApi.patch).toHaveBeenCalledTimes(1)
      expect(mockApi.patch).toHaveBeenCalledWith('/customers/c1', { name: 'Ava Lee Jones' })
      expect(name().props.value).toBe('Ava Lee Jones')
      expect(hasText(r, 'Connection failed')).toBe(true)
    })

    it('replays a lost customer save after restart but gives a new identical customer its own key', async () => {
      const navigation: any = { replace: jest.fn(), goBack: jest.fn() }
      const route: any = { key: 'CustomerDetail', name: 'CustomerDetail', params: {} }
      const open = () => render(<CustomerDetailScreen navigation={navigation} route={route} />, true)
      const fill = async (r: Renderer) => {
        const fields = r.root.findAllByType(TextField)
        await act(async () => {
          fields.find(f => f.props.label === 'Name (required)')!.props.onChangeText('Ava')
          fields.find(f => f.props.label === 'Phone (required)')!.props.onChangeText('0400000001')
        })
        await press(r, 'Save customer')
      }
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
      const profile = { ...mockAuthState.profileContext.activeProfile, role: 'owner' as const }
      TokenStorage.activateSession({ tradieId: 't1', token: 'test-token' })
      TokenStorage.setProfileContext({
        account: { id: 't1', firstName: 'Test', lastName: 'Owner' }, profiles: [profile], activeProfile: profile,
      })
      try {
        mockApi.post.mockRejectedValueOnce(new Error('Lost response'))
          .mockResolvedValueOnce({ data: { id: 'c1' } })
          .mockResolvedValueOnce({ data: { id: 'c2' } })
        const first = await open()
        await fill(first)
        await act(async () => first.unmount())
        const next = await open()
        await press(next, 'Review previous save')
        const [title, summary, options] = alert.mock.calls[0]
        expect(title).toBe('Save not confirmed')
        expect(summary).toContain('Ava')
        expect(mockApi.post).toHaveBeenCalledTimes(1)
        await act(async () => options?.find(o => o.text === 'Retry save')?.onPress?.())
        expect(mockApi.post.mock.calls[1]).toEqual(mockApi.post.mock.calls[0])
        expect(navigation.replace).toHaveBeenCalledWith('CustomerDetail', { customerId: 'c1' })
        await fill(await open())
        const key = mockApi.post.mock.calls[0][2].headers['Idempotency-Key']
        expect(key).toEqual(expect.any(String))
        expect(mockApi.post.mock.calls[2][2].headers['Idempotency-Key']).not.toBe(key)
        expect(navigation.replace).toHaveBeenCalledWith('CustomerDetail', { customerId: 'c2' })
      } finally {
        alert.mockRestore()
        await TokenStorage.clearSession()
      }
    })

    it('CustomerDetailScreen create form validates invalid phone and email inline', async () => {
      const navigation: any = { navigate: jest.fn(), goBack: jest.fn() }
      const route: any = { key: 'CustomerDetail', name: 'CustomerDetail', params: {} }

      const r = await render(<CustomerDetailScreen navigation={navigation} route={route} />, true)
      const fields = r.root.findAllByType(TextField)
      const nameField = fields.find((f) => f.props.label === 'Name (required)')!
      const phoneField = fields.find((f) => f.props.label === 'Phone (required)')!
      const emailField = fields.find((f) => f.props.label === 'Email')!

      await act(async () => {
        nameField.props.onChangeText('Alex Smith')
        phoneField.props.onChangeText('123')
        emailField.props.onChangeText('not-an-email')
      })

      await press(r, 'Save customer')
      expect(hasText(r, 'Enter a valid phone number.')).toBe(true)
      expect(hasText(r, 'Enter a valid email address.')).toBe(true)
      expect(mockApi.post).not.toHaveBeenCalled()
    })
  })
})
