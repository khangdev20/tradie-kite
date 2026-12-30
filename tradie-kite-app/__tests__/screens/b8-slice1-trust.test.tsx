import React from 'react'
import { Alert, Share, Text } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { QuoteScreen } from '../../src/screens/invoices/QuoteScreen'
import { i18n } from '../../src/i18n'

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
}))
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ isConnected: true }),
}))
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: () => ({ tradieId: 'owner', profileContext: { activeProfile: { id: 'profile' } } }),
}))

const navigation = {
  goBack: jest.fn(), push: jest.fn(), replace: jest.fn(), isFocused: () => true,
  navigate: jest.fn(), addListener: jest.fn(),
}
const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock; patch: jest.Mock }
const quote = {
  id: 'q', customerId: 'c', customerName: 'Sam', jobId: null, status: 'draft', gstRegistered: true,
  updatedAt: '2026-12-01T01:00:00.000Z', createdAt: '2026-12-01T00:00:00.000Z',
  totalCents: 16500, gstCents: 1500,
  items: [{ description: 'Sink', quantity: 1.5, unitPriceCents: 10000, kind: 'labour', lineTotalCents: 15000 }],
}
const success = (data: unknown) => ({ success: true, data })
let renderer: ReactTestRenderer.ReactTestRenderer

function serveQuotePages(nextCursor: string, first: unknown[], second: unknown[], gstRegistered: boolean) {
  mockApi.get.mockImplementation(async (url: string, options: { params?: { cursor?: string } }) => {
    if (url !== '/invoices/quotes') throw new Error('Unexpected quotes endpoint')
    const cursor = options?.params?.cursor
    if (cursor === undefined) return success({ gstRegistered, quotes: first, nextCursor })
    if (cursor === nextCursor) return success({ gstRegistered, quotes: second })
    throw new Error('Unexpected quotes cursor')
  })
}

async function render(params?: unknown) {
  await act(async () => {
    renderer = ReactTestRenderer.create(
      <ThemeProvider scheme="light">
        <QuoteScreen navigation={navigation as any} route={{ key: 'q', name: 'Quote', params } as any} />
      </ThemeProvider>,
    )
  })
}
function control(label: string) {
  return renderer.root.findAll(n => n.props.label === label || n.props.accessibilityLabel === label)[0]
}
async function press(label: string) {
  await act(async () => { await control(label).props.onPress() })
}
afterEach(async () => {
  await act(async () => { renderer?.unmount() })
  await i18n.changeLanguage('en-AU')
  jest.restoreAllMocks()
  jest.resetAllMocks()
})

describe('ADR-0148 compact quote list', () => {
  const sent = {
    ...quote, id: 'sent', status: 'sent', validUntil: '2027-01-06', createdAt: '2026-12-22T02:00:00Z',
  }
  const date = (iso: string) => new Date(iso).toLocaleDateString('en-AU', {
    day: 'numeric', month: 'short', year: 'numeric',
  })
  const valid = `Valid until ${date('2027-01-06T12:00:00')}`
  const created = `Created ${date(sent.createdAt)}`
  const visibleText = () => renderer.root.findAllByType(Text).map(node => node.props.children)

  it('prioritises the expiry but reads both dates, and keeps each status and destination', async () => {
    mockApi.get.mockResolvedValueOnce(success({
      gstRegistered: true,
      quotes: [
        sent,
        { ...quote, status: 'sent', id: 'undated', validUntil: null },
        ...['accepted', 'declined', 'expired', 'draft'].map(status => ({ ...quote, status, id: status, validUntil: sent.validUntil })),
      ],
    }))
    await render()
    expect(visibleText().filter(text => text === valid)).toHaveLength(1)
    expect(visibleText()).not.toContain(created)
    const createdOnly = `Created ${date(quote.createdAt)}`
    expect(visibleText().filter(text => text === createdOnly)).toHaveLength(5)
    for (const status of ['Awaiting reply', 'Accepted', 'Declined', 'Expired', 'Draft']) {
      expect(control(`Sam, $165.00, ${status}, ${createdOnly}`)).toBeDefined()
    }
    await press(`Sam, $165.00, Awaiting reply, ${valid}, ${created}`)
    expect(navigation.push).toHaveBeenCalledWith('Quote', { quoteId: 'sent' })
    await press('New quote')
    expect(navigation.push).toHaveBeenCalledWith('Quote', { create: true, gstRegistered: true })
    expect(mockApi.post).not.toHaveBeenCalled()
  })

  it('shows both dates when a later page introduces a different creation day for the same name, amount and expiry', async () => {
    const other = { ...sent, id: 'other', customerId: 'other-customer', createdAt: '2026-12-23T02:00:00Z' }
    serveQuotePages('next', [sent], [other], false)
    await render()
    expect(mockApi.get).toHaveBeenNthCalledWith(2, '/invoices/quotes', { params: { cursor: 'next' } })
    const second = `Created ${date(other.createdAt)}`
    expect(visibleText()).toEqual(expect.arrayContaining([created, second]))
    await press(`Sam, $165.00, Awaiting reply, ${valid}, ${second}`)
    expect(navigation.push).toHaveBeenCalledWith('Quote', { quoteId: 'other' })
  })

  it('keeps a single labelled date if the extra date cannot distinguish rows, including after a language switch', async () => {
    mockApi.get.mockResolvedValueOnce(success({
      gstRegistered: true,
      quotes: [sent, { ...sent, id: 'same', createdAt: '2026-12-22T02:01:00Z' }, { ...sent, id: 'different', totalCents: 12000 }],
    }))
    await render()
    expect(visibleText()).not.toContain(created)
    await act(async () => { await i18n.changeLanguage('zh-Hans') })
    expect(visibleText().filter(text => typeof text === 'string' && text.startsWith('有效期至'))).toHaveLength(3)
    expect(renderer.root.findAll(node => node.props.accessibilityLabel?.includes('创建于')).length).toBeGreaterThan(0)
  })
})

describe('ADR-0120 quotes', () => {
  it('shows separate reply and acceptance totals across pages without counting draft or expired amounts', async () => {
    serveQuotePages('page2', [quote, { ...quote, id: 'sent', status: 'sent', totalCents: 25600 }], [
      { ...quote, id: 'old', status: 'expired' },
      { ...quote, id: 'no', status: 'declined' },
      { ...quote, id: 'yes', status: 'accepted', totalCents: 48500 },
      { ...quote, id: 'waiting', status: 'sent', totalCents: 56900 },
    ], true)
    await render()
    expect(mockApi.get).toHaveBeenNthCalledWith(2, '/invoices/quotes', { params: { cursor: 'page2' } })
    expect(control('Awaiting reply, $825.00')).toBeDefined()
    expect(control('Accepted, $485.00')).toBeDefined()
    expect(mockApi.get).toHaveBeenCalledTimes(2)
  })

  it('offers retry instead of fabricating an empty list on failure', async () => {
    mockApi.get.mockRejectedValueOnce(new Error('offline'))
    await render()
    expect(control('Try again')).toBeDefined()
    expect(control('New quote')).toBeUndefined()
  })

  it('offers the linked job as the next action on an accepted quote', async () => {
    mockApi.get.mockResolvedValueOnce(success({ ...quote, status: 'accepted', jobId: 'job-2' }))
    await render({ quoteId: 'q' })
    expect(control('Share quote')).toBeUndefined()
    await press('Open job')
    expect(navigation.navigate).toHaveBeenCalledWith('JobDetail', { jobId: 'job-2' })
    expect(mockApi.post).not.toHaveBeenCalled()
  })

  it('opens a saved draft from the server and only issues a link after explicit confirmation', async () => {
    mockApi.get.mockResolvedValueOnce(success({ quotes: [quote], gstRegistered: true }))
    await render()
    expect(control('New quote')).toBeDefined()
    await act(async () => { renderer.unmount() })

    const confirm = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.dismissedAction })
    const url = 'https://example.org/quote#private'
    mockApi.get.mockResolvedValueOnce(success(quote)).mockResolvedValueOnce(success({ ...quote, status: 'sent' }))
    mockApi.post.mockResolvedValue(success({ url }))
    await render({ quoteId: 'q' })
    await press('Share quote')
    expect(mockApi.post).not.toHaveBeenCalled()
    await act(async () => { await confirm.mock.calls[0][2]?.[1].onPress?.() })
    expect(mockApi.post).toHaveBeenCalledWith('/invoices/quotes/q/share', { updatedAt: quote.updatedAt })
    expect(share).toHaveBeenCalledWith({ message: expect.stringContaining(url) })
    expect(control('Share link again')).toBeDefined()
    expect(control('Share quote')).toBeUndefined()
  })

  it('retains the draft and its operation key when retrying a failed save', async () => {
    mockApi.get.mockResolvedValueOnce(success({ customers: [{ id: 'c', name: 'Sam' }] }))
      .mockResolvedValueOnce(success({ jobs: [] }))
    mockApi.post.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(success(quote))
    await render({ create: true, gstRegistered: true })
    await press('Sam')
    await act(async () => {
      control('Description').props.onChangeText('Sink')
      control('Unit price ($)').props.onChangeText('100')
      control('Quantity').props.onChangeText('1.5')
    })
    await press('Save draft')
    expect(navigation.replace).not.toHaveBeenCalled()
    await press('Save draft')
    expect(mockApi.post.mock.calls[0]).toEqual(mockApi.post.mock.calls[1])
    expect(mockApi.post.mock.calls[0][1]).toEqual({
      customerId: 'c', jobId: null,
      items: [{ description: 'Sink', kind: 'labour', quantity: 1.5, unitPriceCents: 10000 }],
    })
    expect(navigation.replace).toHaveBeenCalledWith('Quote', { quoteId: 'q' })
  })
})

describe('ADR-0149 · keep the quote while switching customer', () => {
  const jobs = [{ id: 'j1', title: 'Kitchen', status: 'UPCOMING' }]
  const customers = [{ id: 'c', name: 'Sam' }, { id: 'b', name: 'Alex' }]
  const headerBack = () => renderer.root.findAll(n => typeof n.props.onLeadingPress === 'function')[0].props.onLeadingPress()
  const guard = () => (require('@react-navigation/native').usePreventRemove as jest.Mock).mock.calls.at(-1)

  it('returns to the same new quote on picker Back and prompts before leaving the editor', async () => {
    mockApi.get.mockResolvedValueOnce(success({ customers })).mockResolvedValueOnce(success({ jobs }))
      .mockResolvedValueOnce(success({ customers })).mockResolvedValueOnce(success({ jobs }))
    await render({ create: true, gstRegistered: true })
    await press('Sam')
    await press('Kitchen')
    await act(async () => {
      control('Description').props.onChangeText('Sink')
      control('Unit price ($)').props.onChangeText('100')
      control('Quantity').props.onChangeText('1.5')
    })
    await press('Change')
    await act(async () => { headerBack() })
    expect(navigation.goBack).not.toHaveBeenCalled()
    expect(control('Description').props.value).toBe('Sink')
    expect(control('Unit price ($)').props.value).toBe('100')
    expect(control('Quantity').props.value).toBe('1.5')
    expect(control('Kitchen').props.accessibilityState.checked).toBe(true)
    const confirm = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    expect(guard()[0]).toBe(true)
    await act(async () => { guard()[1]({ data: { action: { type: 'POP' } } }) })
    expect(confirm.mock.calls[0][1]).toContain('quote')
    expect(mockApi.post).not.toHaveBeenCalled()
  })

  it('finishes a late save exactly once after returning to the editor', async () => {
    mockApi.get.mockResolvedValueOnce(success({ customers })).mockResolvedValueOnce(success({ jobs }))
    mockApi.post.mockResolvedValueOnce(success(quote))
    await render({ create: true, gstRegistered: true })
    await press('Sam')
    await act(async () => {
      control('Description').props.onChangeText('Sink')
      control('Unit price ($)').props.onChangeText('100')
    })
    const focused = jest.spyOn(navigation, 'isFocused').mockReturnValue(false)
    await press('Save draft')
    expect(navigation.replace).not.toHaveBeenCalled()
    expect(control('Save draft').props.disabled).toBe(true)
    const restore = navigation.addListener.mock.calls.at(-1)?.[1]
    focused.mockReturnValue(true)
    await act(async () => { restore(); restore() })
    expect(navigation.replace).toHaveBeenCalledTimes(1)
    expect(navigation.replace).toHaveBeenCalledWith('Quote', { quoteId: 'q' })
  })

  it('intercepts native Back in the picker and requires a fresh job choice on a real change', async () => {
    mockApi.get.mockResolvedValueOnce(success({ ...quote, jobId: 'j1' })).mockResolvedValueOnce(success({ jobs }))
      .mockResolvedValueOnce(success({ customers })).mockResolvedValueOnce(success({ jobs }))
      .mockResolvedValueOnce(success({ customers })).mockResolvedValueOnce(success({ jobs: [] }))
    await render({ quoteId: 'q', edit: true })
    expect(guard()[0]).toBe(false)
    await press('Change')
    expect(guard()[0]).toBe(true)
    await act(async () => { guard()[1]({ data: { action: { type: 'GO_BACK' } } }) })
    expect(control('Kitchen').props.accessibilityState.checked).toBe(true)
    expect(guard()[0]).toBe(false)
    await press('Change')
    await press('Alex')
    expect(control('Kitchen')).toBeUndefined()
    await press('Save draft')
    expect(mockApi.patch).not.toHaveBeenCalled()
    await press('Create a new job')
    mockApi.patch.mockResolvedValueOnce(success(quote))
    await press('Save draft')
    expect(mockApi.patch.mock.calls[0][1].draft).toMatchObject({
      customerId: 'b', jobId: null, items: [{ description: 'Sink', quantity: 1.5, unitPriceCents: 10000 }],
    })
    expect(navigation.goBack).toHaveBeenCalledTimes(1)
  })
})
