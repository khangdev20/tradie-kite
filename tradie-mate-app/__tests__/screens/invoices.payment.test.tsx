import React from 'react'
import { AccessibilityInfo, StyleSheet } from 'react-native'
import ReactTestRenderer, { act, type ReactTestRenderer as Renderer } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import { PaymentScreen } from '../../src/screens/invoices/PaymentScreen'
import api from '../../src/services/apiService'

jest.mock('../../src/services/apiService', () => ({ __esModule: true, default: { post: jest.fn() } }))

const mockQueue = jest.fn()
const mockCollect = jest.fn()
const mockReadStatus = jest.fn()
let mockOnline = true

jest.mock('../../src/hooks/useOfflineQueue', () => ({ useOfflineQueue: () => ({ addToQueue: mockQueue }) }))
jest.mock('../../src/hooks/useNetworkState', () => ({ useNetworkState: () => ({ isConnected: mockOnline }) }))
jest.mock('../../src/hooks/useEntitlements', () => ({ useEntitlements: () => ({ hasEntitlement: () => true }) }))
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: (selector: (state: any) => unknown) =>
    selector({ profileContext: { activeProfile: { id: 'profile-1' } } }),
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

const route = { params: { invoiceId: 'invoice-1', amountCents: 1100 } }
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
  mockOnline = true
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {})
})

afterEach(async () => {
  await act(async () => renderer?.unmount())
  jest.restoreAllMocks()
})

it('announces pending confirmation and offers an accessible status check', async () => {
  mockCollect.mockResolvedValueOnce('pending')
  mockReadStatus.mockResolvedValueOnce('PAID')
  await mount()
  const tapToPay = button('Start Tap to Pay')
  expect(tapToPay.props.accessibilityState.disabled).toBe(false)
  const style = tapToPay.props.style
  expect(
    StyleSheet.flatten(typeof style === 'function' ? style({ pressed: false }) : style).minHeight,
  ).toBeGreaterThanOrEqual(48)
  await act(async () => tapToPay.props.onPress())
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith('Payment confirmation pending')

  await act(async () => button('Check payment status').props.onPress())
  expect(mockReadStatus).toHaveBeenCalledWith('invoice-1', 'profile-1')
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith('Invoice paid')
  expect(button('Done')).toBeDefined()
})

it('shares a private QR and waits for Core before offering a receipt', async () => {
  const url = 'https://example.test/invoice#' + 'q'.repeat(43)
  ;(api.post as jest.Mock).mockResolvedValueOnce({ data: { url } })
  mockReadStatus.mockResolvedValueOnce('SENT').mockResolvedValueOnce('PAID')
  await mount()
  await act(async () => { await button('Payment link or QR').props.onPress() })
  expect(api.post).toHaveBeenCalledWith('/payments/invoice-link', { invoiceId: 'invoice-1' })
  expect(button('Share invoice link')).toBeDefined()
  expect(button('Record cash payment')).toBeUndefined()
  await act(async () => button('Check payment status').props.onPress())
  expect(button('Share receipt')).toBeUndefined()
  await act(async () => button('Check payment status').props.onPress())
  expect(button('Share receipt')).toBeDefined()
  expect(button('Share invoice link')).toBeUndefined()
})

it('offers offline cash without claiming it was posted', async () => {
  mockOnline = false
  mockQueue.mockReturnValue(true)
  await mount()
  expect(button('Start Tap to Pay').props.accessibilityState.disabled).toBe(true)
  await act(async () => button('Record cash payment').props.onPress())
  expect(mockQueue).toHaveBeenCalledWith('RECORD_CASH_PAYMENT', { invoiceId: 'invoice-1' })
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith('Cash payment queued for sync')
  expect(mockCollect).not.toHaveBeenCalled()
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
  await act(async () => button('Resume Tap to Pay').props.onPress())
  expect(button('Record cash payment')).toBeUndefined()
  expect(button('Check payment status')).toBeDefined()
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith('Reader unavailable')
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
  expect(mockQueue).toHaveBeenCalledTimes(1)
  expect(button('Done')).toBeDefined()
  expect(button('Record cash payment')).toBeUndefined()
})
