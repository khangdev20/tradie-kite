import React from 'react'
import { Alert, Share } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { QuoteScreen } from '../../src/screens/invoices/QuoteScreen'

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
  jest.restoreAllMocks()
  jest.resetAllMocks()
})

describe('ADR-0120 quotes', () => {
  it('offers retry instead of fabricating an empty list on failure', async () => {
    mockApi.get.mockRejectedValueOnce(new Error('offline'))
    await render()
    expect(control('Try again')).toBeDefined()
    expect(control('New quote')).toBeUndefined()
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
