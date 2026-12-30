import React from 'react'
import { AccessibilityInfo, Alert, Share, StyleSheet } from 'react-native'
import qrcode from 'qrcode-generator'
import ReactTestRenderer, { act, type ReactTestRenderer as Renderer } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import { PaymentScreen } from '../../src/screens/invoices/PaymentScreen'
import { tapToPayLock } from '../../src/offline/tapToPay'
import api from '../../src/services/apiService'

jest.mock('../../src/services/apiService', () => ({ __esModule: true, default: { post: jest.fn(), get: jest.fn() } }))
jest.mock('qrcode-generator', () => jest.fn(jest.requireActual<typeof qrcode>('qrcode-generator')))

const mockQueue = jest.fn()
const mockCollect = jest.fn()
const mockReadStatus = jest.fn()
let mockOnline = true
let mockProfile = 'profile-1'
let mockEntitled = true
let mockAlias = ''
let mockItems: { action: string; payload: Record<string, string> }[] = []

jest.mock('../../src/hooks/useOfflineQueue', () => ({ useOfflineQueue: () => ({ addToQueue: mockQueue, queue: mockItems, resolveId: (id: string) => mockAlias || id }) }))
jest.mock('../../src/hooks/useNetworkState', () => ({ useNetworkState: () => ({ isConnected: mockOnline }) }))
jest.mock('../../src/hooks/useEntitlements', () => ({ useEntitlements: () => ({ hasEntitlement: () => mockEntitled }) }))
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: (selector: (state: any) => unknown) =>
    selector({ profileContext: { activeProfile: { id: mockProfile } } }),
}))
jest.mock('../../src/services/stripeTerminal', () => ({
  terminalSdk: {
    StripeTerminalProvider: ({ children }: { children: React.ReactNode }) => children,
    useStripeTerminal: () => ({}),
  },
  getConnectionToken: jest.fn(),
  collectTerminalPayment: (...args: unknown[]) => mockCollect(...args),
  readPaymentStatus: (...args: unknown[]) => mockReadStatus(...args),
}))

const route = { params: { customerName: 'Mia Carter', invoiceNumber: 'INV-0042', invoiceId: 'invoice-1', amountCents: 1100 } }
const navigation = { navigate: jest.fn(), goBack: jest.fn(), popToTop: jest.fn() }
let renderer: Renderer

function button(label: string) {
  return renderer.root.findAllByProps({ accessibilityRole: 'button', accessibilityLabel: label })[0]
}

async function mount() {
  await act(async () => {
    renderer = ReactTestRenderer.create(
      <ThemeProvider scheme="light">
        <PaymentScreen route={route} navigation={navigation} />
      </ThemeProvider>,
    )
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  tapToPayLock('profile-1', 'invoice-1').clear()
  mockOnline = true
  mockProfile = 'profile-1'
  mockAlias = ''
  mockItems = []
  mockEntitled = true
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {})
})

afterEach(async () => {
  await act(async () => renderer?.unmount())
  jest.restoreAllMocks()
})

it('announces pending confirmation and offers an accessible status check', async () => {
  mockCollect.mockResolvedValueOnce('pending')
  mockReadStatus.mockResolvedValueOnce('paid')
  await mount()
  const tapToPay = button('Start Tap to Pay')
  expect(tapToPay.props.accessibilityState.disabled).toBe(false)
  const style = tapToPay.props.style
  expect(
    StyleSheet.flatten(typeof style === 'function' ? style({ pressed: false }) : style).minHeight,
  ).toBeGreaterThanOrEqual(48)
  await act(async () => tapToPay.props.onPress())
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith('Payment confirmation pending')
  expect(button('Resume Tap to Pay')).toBeUndefined()
  expect(button('Payment link or QR')).toBeUndefined()

  await act(async () => button('Check payment status').props.onPress())
  expect(mockReadStatus).toHaveBeenCalledWith('invoice-1', 'profile-1')
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith('Invoice paid')
  expect(button('Done')).toBeDefined()
})

it('shares a private QR and waits for Core before offering a receipt', async () => {
  const url = 'https://example.test/invoice#' + 'q'.repeat(43)
  const qr = jest.requireActual<typeof qrcode>('qrcode-generator')(0, 'M')
  const addData = jest.spyOn(qr, 'addData')
  jest.mocked(qrcode).mockReturnValueOnce(qr)
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction })
  ;(api.post as jest.Mock).mockResolvedValueOnce({ data: { url } })
  mockReadStatus.mockResolvedValueOnce('pending').mockResolvedValueOnce('paid')
  await mount()
  await act(async () => { await button('Payment link or QR').props.onPress() })
  expect(api.post).toHaveBeenCalledWith('/payments/invoice-link', { invoiceId: 'invoice-1' })
  expect(addData).toHaveBeenCalledTimes(1)
  expect(addData).toHaveBeenCalledWith(url)
  expect(button('Share invoice link')).toBeDefined()
  expect(share).not.toHaveBeenCalled()
  await act(async () => { await button('Share invoice link').props.onPress() })
  expect(share).toHaveBeenCalledWith({ message: expect.stringContaining(url) })
  expect(button('Record cash payment')).toBeUndefined()
  await act(async () => button('Check payment status').props.onPress())
  expect(button('Share receipt')).toBeUndefined()
  await act(async () => button('Check payment status').props.onPress())
  expect(button('Share receipt')).toBeDefined()
  expect(button('Share invoice link')).toBeUndefined()
})

it('does not encode or offer to share a malformed invoice link', async () => {
  ;(api.post as jest.Mock).mockResolvedValueOnce({ data: { url: 'https://example.test/invoice#short' } })
  await mount()
  await act(async () => { await button('Payment link or QR').props.onPress() })
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(expect.stringContaining('Couldn’t prepare'))
  expect(qrcode).not.toHaveBeenCalled()
  expect(button('Share invoice link')).toBeUndefined()
})

it('offers offline cash without claiming it was posted', async () => {
  mockOnline = false
  mockQueue.mockReturnValue(true)
  await mount()
  expect(button('Start Tap to Pay')).toBeUndefined()
  expect(button('Payment link or QR')).toBeUndefined()
  await act(async () => button('Record cash payment').props.onPress())
  expect(mockQueue).not.toHaveBeenCalled()
  await act(async () => (Alert.alert as jest.Mock).mock.calls.at(-1)[2][1].onPress())
  expect(mockQueue).toHaveBeenCalledWith('RECORD_CASH_PAYMENT', { invoiceId: 'invoice-1', expectedAmountCents: 1100 })
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith('Cash payment queued for sync')
  expect(mockCollect).not.toHaveBeenCalled()
})

it('queues cash behind the signature if connectivity returns before upload', async () => {
  mockItems = [{ action: 'SAVE_SIGNATURE', payload: { invoiceId: 'local-invoice-a' } }]
  mockAlias = 'invoice-1'
  mockQueue.mockReturnValueOnce(true)
  await mount()
  expect(button('Start Tap to Pay')).toBeUndefined()
  expect(button('Payment link or QR')).toBeUndefined()
  await act(async () => button('Record cash payment').props.onPress())
  await act(async () => answer(1))
  expect(mockQueue).toHaveBeenCalledWith('RECORD_CASH_PAYMENT', { invoiceId: 'invoice-1', expectedAmountCents: 1100 })
  expect(api.post).not.toHaveBeenCalled()
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith('Cash payment queued for sync')
})

it('locks both methods immediately and keeps cash hidden when resuming a pending payment fails', async () => {
  let resolve!: (value: string) => void
  mockCollect
    .mockReturnValueOnce(
      new Promise<string>((done) => {
        resolve = done
      }),
    )
    .mockRejectedValueOnce(new Error('Reader unavailable'))
  await mount()
  const start = button('Start Tap to Pay')
  const cash = button('Record cash payment')
  await act(async () => {
    start.props.onPress()
    start.props.onPress()
    cash.props.onPress()
  })
  expect(mockCollect).toHaveBeenCalledTimes(1)
  expect(button('Preparing Tap to Pay').props.accessibilityState.busy).toBe(true)
  expect(button('Record cash payment')).toBeUndefined()
  await act(async () => resolve('pending'))
  expect(button('Resume Tap to Pay')).toBeUndefined()
  mockReadStatus.mockResolvedValueOnce('resumable')
  await act(async () => button('Check payment status').props.onPress())
  await act(async () => button('Resume Tap to Pay').props.onPress())
  expect(button('Record cash payment')).toBeUndefined()
  expect(button('Check payment status')).toBeDefined()
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith('Reader unavailable')
})

it('offers payment methods without a second prompt only when Core has confirmed cancellation', async () => {
  mockCollect.mockResolvedValueOnce('canceled')
  await mount()
  await act(async () => button('Start Tap to Pay').props.onPress())
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith(expect.stringContaining('Card payment cancelled'))
  expect(button('Start Tap to Pay')).toBeDefined()
  expect(button('Payment link or QR')).toBeDefined()
  expect(button('Record cash payment')).toBeDefined()
  expect(button('Share receipt')).toBeUndefined()
  expect(api.post).not.toHaveBeenCalled()
  expect(mockQueue).not.toHaveBeenCalled()
})

it('keeps cash and QR locked after reopening until the cancellation is verified', async () => {
  tapToPayLock('profile-1', 'invoice-1').lock()
  mockReadStatus.mockRejectedValueOnce(new Error('Network unavailable')).mockResolvedValueOnce('canceled')
  await mount()
  expect(button('Record cash payment')).toBeUndefined()
  expect(button('Payment link or QR')).toBeUndefined()
  await act(async () => button('Check payment status').props.onPress())
  expect(button('Record cash payment')).toBeUndefined()
  expect(button('Resume Tap to Pay')).toBeUndefined()
  await act(async () => button('Check payment status').props.onPress())
  expect(button('Record cash payment')).toBeDefined()
  expect(mockCollect).not.toHaveBeenCalled()
})

it('does not queue offline cash while a contactless payment is unresolved', async () => {
  mockOnline = false
  tapToPayLock('profile-1', 'invoice-1').lock()
  await mount()
  expect(button('Check payment status').props.accessibilityState.disabled).toBe(true)
  expect(button('Record cash payment')).toBeUndefined()
  expect(button('Payment link or QR')).toBeUndefined()
  expect(mockQueue).not.toHaveBeenCalled()
})

it('does not enqueue a second cash payment even on an immediate double tap', async () => {
  mockOnline = false
  mockQueue.mockReturnValue(true)
  await mount()
  const cash = button('Record cash payment')
  await act(async () => {
    cash.props.onPress()
    cash.props.onPress()
  })
  expect(Alert.alert).toHaveBeenCalledTimes(1)
  const confirm = (Alert.alert as jest.Mock).mock.calls[0][2][1]
  await act(async () => { await Promise.all([confirm.onPress(), confirm.onPress()]) })
  expect(mockQueue).toHaveBeenCalledTimes(1)
  expect(button('Done')).toBeDefined()
  expect(button('Record cash payment')).toBeUndefined()
})

const liveInvoice = { id: 'invoice-1', status: 'SENT', invoiceNumber: 'INV-0042', customerName: 'Mia Carter', totalCents: 1100 }
const answer = (index: number) => (Alert.alert as jest.Mock).mock.calls.at(-1)[2][index].onPress()

it('identifies cash, does nothing on cancel, and commits once after a fresh check', async () => {
  await mount()
  await act(async () => button('Record cash payment').props.onPress())
  const message = (Alert.alert as jest.Mock).mock.calls.at(-1)[1]
  for (const text of ['Mia Carter', 'INV-0042', '$11.00 AUD', 'cash']) expect(message).toContain(text)
  answer(0)
  expect(api.get).not.toHaveBeenCalled()
  expect(api.post).not.toHaveBeenCalled()
  expect(mockQueue).not.toHaveBeenCalled()
  ;(api.get as jest.Mock).mockResolvedValueOnce({ success: true, data: liveInvoice })
  ;(api.post as jest.Mock).mockResolvedValueOnce({ success: true, data: { invoiceId: 'invoice-1', status: 'PAID' } })
  await act(async () => button('Record cash payment').props.onPress())
  await act(async () => { await Promise.all([answer(1), answer(1)]) })
  expect(api.post).toHaveBeenCalledTimes(1)
  expect(button('Share receipt')).toBeDefined()
})

it('blocks collection after Tap to Pay reports a changed balance, then confirms only the new amount', async () => {
  mockCollect.mockRejectedValueOnce(Object.assign(new Error('Changed'), { code: 'INVOICE_BALANCE_CHANGED' }))
  await mount()
  await act(async () => button('Start Tap to Pay').props.onPress())
  expect(mockCollect).toHaveBeenCalledWith(expect.anything(), 'invoice-1', 'profile-1', 1100, expect.any(Function))
  expect(button('Record cash payment')).toBeUndefined()
  const row = { ...liveInvoice, totalCents: 11000, paidCents: 3000, gstCents: 1000 }
  ;(api.get as jest.Mock).mockResolvedValueOnce({ success: true, data: row }).mockResolvedValueOnce({ success: true, data: row })
  await act(async () => button('Check payment status').props.onPress())
  await act(async () => button('Record cash payment').props.onPress())
  expect((Alert.alert as jest.Mock).mock.calls.at(-1)[1]).toContain('$80.00 AUD')
  ;(api.post as jest.Mock).mockResolvedValueOnce({ success: true, data: { invoiceId: 'invoice-1', status: 'PAID' } })
  await act(async () => answer(1))
  expect(api.post).toHaveBeenCalledWith('/payments/record-cash',
    { invoiceId: 'invoice-1', expectedAmountCents: 8000 }, expect.anything())
  expect(button('Share receipt')).toBeDefined()
  expect(JSON.stringify(renderer.toJSON())).not.toContain('GST included')
})

it.each([{ status: 'PAID' }, { status: 'VOID' }, { totalCents: 1101 }, { paidCents: 100 }, { customerName: 'Other' }])(
  'blocks a changed invoice at confirmation %j', async change => {
    await mount()
    ;(api.get as jest.Mock).mockResolvedValueOnce({ success: true, data: { ...liveInvoice, ...change } })
    await act(async () => button('Record cash payment').props.onPress())
    await act(async () => answer(1))
    expect(api.post).not.toHaveBeenCalled()
    expect(mockQueue).not.toHaveBeenCalled()
    expect(button('Check payment status')).toBeDefined()
  },
)

it('requires a status check after a lost cash response even after reopening', async () => {
  await mount()
  ;(api.get as jest.Mock).mockResolvedValueOnce({ success: true, data: liveInvoice })
  ;(api.post as jest.Mock).mockRejectedValueOnce(new Error('Timeout'))
  await act(async () => button('Record cash payment').props.onPress())
  await act(async () => answer(1))
  await act(async () => renderer.unmount())
  await mount()
  expect(button('Record cash payment')).toBeUndefined()
  expect(button('Share receipt')).toBeUndefined()
  ;(api.get as jest.Mock).mockResolvedValueOnce({ success: true, data: { ...liveInvoice, status: 'PAID' } })
  await act(async () => button('Check payment status').props.onPress())
  expect(button('Done')).toBeDefined()
  expect(api.post).toHaveBeenCalledTimes(1)
})

it('invalidates a cash prompt on reconnect or when a terminal lock appears', async () => {
  mockOnline = false
  await mount()
  await act(async () => button('Record cash payment').props.onPress())
  mockOnline = true
  await act(async () => renderer.update(
    <ThemeProvider scheme="light"><PaymentScreen route={route} navigation={navigation} /></ThemeProvider>,
  ))
  await act(async () => answer(1))
  expect(mockQueue).not.toHaveBeenCalled()
  expect(api.post).not.toHaveBeenCalled()
  await act(async () => renderer.unmount())
  await mount()
  await act(async () => button('Record cash payment').props.onPress())
  tapToPayLock('profile-1', 'invoice-1').lock()
  await act(async () => answer(1))
  expect(api.post).not.toHaveBeenCalled()
})

it('ignores confirmation callbacks after switching profile', async () => {
  mockOnline = false
  await mount()
  await act(async () => button('Record cash payment').props.onPress())
  mockProfile = 'profile-2'
  await act(async () => renderer.update(
    <ThemeProvider scheme="light"><PaymentScreen route={route} navigation={navigation} /></ThemeProvider>,
  ))
  await act(async () => answer(1))
  expect(mockQueue).not.toHaveBeenCalled()
  expect(api.post).not.toHaveBeenCalled()
  expect(navigation.goBack).toHaveBeenCalled()
})

it('rechecks an invoice when its local ID resolves during confirmation', async () => {
  mockOnline = false
  mockItems = [{ action: 'CREATE_INVOICE', payload: { invoiceId: 'local-invoice-test', jobId: 'job' } }]
  const local = { params: {
    invoiceId: 'local-invoice-test', jobId: 'job', jobTitle: 'Repair', customerName: 'Jo', amountCents: 1100,
  } }
  const screen = () => <ThemeProvider scheme="light"><PaymentScreen route={local} navigation={navigation} /></ThemeProvider>
  await act(async () => { renderer = ReactTestRenderer.create(screen()) })
  await act(async () => button('Record cash payment').props.onPress())
  expect((Alert.alert as jest.Mock).mock.calls.at(-1)[1]).toContain('Waiting for an invoice number')
  mockItems = []
  mockAlias = 'invoice-1'
  await act(async () => renderer.update(screen()))
  await act(async () => answer(1))
  expect(mockQueue).not.toHaveBeenCalled()
  expect(api.post).not.toHaveBeenCalled()
  expect(button('Record cash payment')).toBeUndefined()
})

it('does not offer another method for a queued payment when reconnected', async () => {
  mockItems = [{ action: 'RECORD_CASH_PAYMENT', payload: { invoiceId: 'invoice-1' } }]
  await mount()
  expect(button('Done')).toBeDefined()
  for (const name of ['Start Tap to Pay', 'Record cash payment', 'Payment link or QR', 'Share receipt']) {
    expect(button(name)).toBeUndefined()
  }
})

it('promotes link on Free and asks before issuing a draft', async () => {
  mockEntitled = false
  await mount()
  expect(button('Start Tap to Pay')).toBeUndefined()
  expect(button('Record cash payment')).toBeDefined()
  expect(api.post).not.toHaveBeenCalled()
  ;(api.post as jest.Mock).mockRejectedValueOnce({ code: 'INVOICE_NOT_ISSUED' })
  await act(async () => button('Payment link or QR').props.onPress())
  expect((Alert.alert as jest.Mock).mock.calls.at(-1)[0]).toBe('Issue this invoice?')
  expect(api.post).toHaveBeenCalledTimes(1)
  expect(mockCollect).not.toHaveBeenCalled()
})

it('promotes link after the SDK reports an unsupported reader', async () => {
  mockCollect.mockRejectedValueOnce(Object.assign(new Error('Unavailable'), { code: 'UNSUPPORTED_READER' }))
  await mount()
  await act(async () => button('Start Tap to Pay').props.onPress())
  expect(button('Start Tap to Pay')).toBeUndefined()
  expect(button('Payment link or QR')).toBeDefined()
  expect(button('Record cash payment')).toBeDefined()
  expect(api.post).not.toHaveBeenCalled()
})

it('blocks collection through a mapped cash entry until a fresh read confirms payment', async () => {
  mockAlias = 'invoice-1'
  mockItems = [{ action: 'RECORD_CASH_PAYMENT', payload: { invoiceId: 'local-invoice-a' } }]
  await mount()
  expect(button('Start Tap to Pay')).toBeUndefined()
  expect(button('Record cash payment')).toBeUndefined()
  expect(button('View sync status')).toBeDefined()
  mockItems = []
  ;(api.get as jest.Mock).mockResolvedValueOnce({ success: true, data: {
    id: 'invoice-1', status: 'PAID', totalCents: 1100, invoiceNumber: 'INV-0042', customerName: 'Mia Carter',
  } })
  await act(async () => renderer.update(
    <ThemeProvider scheme="light">
      <PaymentScreen route={route} navigation={navigation} />
    </ThemeProvider>,
  ))
  expect(button('Share receipt')).toBeDefined()
  expect(mockCollect).not.toHaveBeenCalled()
  expect(mockQueue).not.toHaveBeenCalled()
})
