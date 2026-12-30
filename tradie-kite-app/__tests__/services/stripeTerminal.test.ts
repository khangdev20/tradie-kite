import api, { ApiError } from '../../src/services/apiService'
import { tapToPayLock } from '../../src/offline/tapToPay'
import { collectTerminalPayment, readPaymentStatus } from '../../src/services/stripeTerminal'

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  ApiError: class extends Error {},
  default: { post: jest.fn() },
}))

const post = api.post as jest.Mock
const invoiceId = 'invoice-1'
const profileId = 'profile-1'
const options = { headers: { 'X-Expected-Profile-Id': profileId } }
const request = { invoiceId, paymentIntentId: 'pi_1' }
const session = { data: { ...request, clientSecret: 'fixture' } }
const paymentIntent = { id: request.paymentIntentId }
const canceled = { code: 'CANCELED', message: 'Cancelled' }
const lock = tapToPayLock(profileId, invoiceId)
const progress = jest.fn()

function reader() {
  return {
    initialize: jest.fn().mockResolvedValue({}),
    supportsReadersOfType: jest.fn().mockResolvedValue({ readerSupportResult: true }),
    getConnectionStatus: jest.fn().mockResolvedValue('notConnected'),
    clearCachedCredentials: jest.fn().mockResolvedValue({}),
    getLocations: jest.fn().mockResolvedValue({ locations: [{ id: 'tml_1' }] }),
    easyConnect: jest.fn().mockResolvedValue({}),
    retrievePaymentIntent: jest.fn().mockResolvedValue({ paymentIntent }),
    collectPaymentMethod: jest.fn().mockResolvedValue({ paymentIntent }),
    confirmPaymentIntent: jest.fn().mockResolvedValue({ paymentIntent }),
    disconnectReader: jest.fn().mockResolvedValue({}),
  }
}

function collect(terminal: ReturnType<typeof reader>) {
  return collectTerminalPayment(terminal as unknown as Parameters<typeof collectTerminalPayment>[0],
    invoiceId, profileId, 8000, progress)
}

beforeEach(() => {
  post.mockReset()
  progress.mockClear()
  lock.clear()
})

it('checks this device before opening a Stripe payment session', async () => {
  const terminal = reader()
  terminal.supportsReadersOfType.mockResolvedValue({ readerSupportResult: false })
  await expect(collect(terminal)).rejects.toThrow('unavailable on this device')
  expect(terminal.supportsReadersOfType).toHaveBeenCalledWith({
    deviceType: 'tapToPay', discoveryMethod: 'tapToPay', simulated: true,
  })
  expect(terminal.easyConnect).not.toHaveBeenCalled()
  expect(post).not.toHaveBeenCalled()
  expect(lock.pending()).toBe(false)
})

it.each(['INVOICE_BALANCE_CHANGED', 'INVOICE_NOT_PAYABLE'])('never presents a card on %s before reservation', async code => {
  const terminal = reader()
  post.mockRejectedValueOnce(Object.assign(new ApiError('Check invoice'), { code, status: 409 }))
  await expect(collect(terminal)).rejects.toMatchObject({ code })
  expect(lock.pending()).toBe(false)
  expect(terminal.collectPaymentMethod).not.toHaveBeenCalled()
  expect(post).toHaveBeenCalledTimes(1)
})

it.each(['returned', 'thrown'])('automatically requests cancellation for a %s CANCELED from collect only', async (mode) => {
  const terminal = reader()
  if (mode === 'returned') terminal.collectPaymentMethod.mockResolvedValue({ error: canceled })
  else terminal.collectPaymentMethod.mockRejectedValue(canceled)
  post.mockResolvedValueOnce(session).mockResolvedValueOnce({ data: { state: 'canceled' } })
  expect(await collect(terminal)).toBe('canceled')
  expect(post.mock.calls).toEqual([
    ['/payments/tap-to-pay', { invoiceId, expectedAmountCents: 8000 }, options],
    ['/payments/tap-to-pay/cancel', request, options],
  ])
  expect(terminal.confirmPaymentIntent).not.toHaveBeenCalled()
  expect(terminal.disconnectReader).toHaveBeenCalledTimes(1)
  expect(lock.pending()).toBe(false)
})

it.each(['retrieve', 'collect', 'integration', 'confirm', 'confirmThrow', 'differentIntent', 'empty'])(
  'locks the invoice without sending cancellation for %s', async (stage) => {
    const terminal = reader()
    if (stage === 'retrieve') terminal.retrievePaymentIntent.mockResolvedValue({ error: canceled })
    if (stage === 'collect') terminal.collectPaymentMethod.mockRejectedValue(new Error('Disconnected'))
    if (stage === 'integration') terminal.collectPaymentMethod.mockResolvedValue({
      error: { code: 'CANCELED_DUE_TO_INTEGRATION_ERROR' },
    })
    if (stage === 'confirm') terminal.confirmPaymentIntent.mockResolvedValue({ error: canceled })
    if (stage === 'confirmThrow') terminal.confirmPaymentIntent.mockRejectedValue(canceled)
    if (stage === 'differentIntent') terminal.collectPaymentMethod.mockResolvedValue({ paymentIntent: { id: 'pi_2' } })
    if (stage === 'empty') terminal.collectPaymentMethod.mockResolvedValue(undefined)
    post.mockResolvedValueOnce(session)
    expect(await collect(terminal)).toBe('pending')
    expect(post).toHaveBeenCalledTimes(1)
    expect(terminal.disconnectReader).toHaveBeenCalledTimes(1)
    expect(lock.pending()).toBe(true)
    expect(tapToPayLock('other', invoiceId).pending()).toBe(false)
    expect(tapToPayLock(profileId, 'other').pending()).toBe(false)
  },
)

it('honours a successful payment that raced the cancellation request', async () => {
  const terminal = reader()
  terminal.collectPaymentMethod.mockResolvedValue({ error: canceled })
  post.mockResolvedValueOnce(session).mockResolvedValueOnce({ data: { state: 'paid' } })
  expect(await collect(terminal)).toBe('paid')
  expect(terminal.confirmPaymentIntent).not.toHaveBeenCalled()
  expect(lock.pending()).toBe(false)
})

it('rechecks a lost cancel response without canceling again or trusting a different invoice', async () => {
  const terminal = reader()
  terminal.collectPaymentMethod.mockResolvedValue({ error: canceled })
  post.mockResolvedValueOnce(session).mockRejectedValueOnce(new Error('Connection lost'))
  expect(await collect(terminal)).toBe('pending')
  expect(lock.pending()).toBe(true)
  post.mockResolvedValueOnce({ data: { results: [{ invoiceId: 'other', status: 'PAID' }] } })
  expect(await readPaymentStatus(invoiceId, profileId)).toBe('pending')
  expect(lock.pending()).toBe(true)
  post.mockResolvedValueOnce({ data: { results: [{ invoiceId, status: 'SENT', tapToPay: 'canceled' }] } })
  expect(await readPaymentStatus(invoiceId, profileId)).toBe('canceled')
  expect(post).toHaveBeenLastCalledWith('/payments/reconcile', { invoiceIds: [invoiceId] }, options)
  expect(post.mock.calls.filter(([path]) => path.endsWith('/cancel'))).toHaveLength(1)
  expect(lock.pending()).toBe(false)
})

it('does not unlock cash when a lost start response can be resumed', async () => {
  post.mockRejectedValueOnce(new Error('Timeout')).mockResolvedValueOnce({
    data: { results: [{ invoiceId, status: 'SENT', tapToPay: 'resumable' }] },
  })
  expect(await collect(reader())).toBe('resumable')
  expect(lock.pending()).toBe(true)
})

it('keeps a lost confirmation locked until Core verifies the money', async () => {
  post.mockResolvedValueOnce(session).mockRejectedValueOnce(new Error('Timeout'))
  expect(await collect(reader())).toBe('pending')
  expect(post).toHaveBeenLastCalledWith('/payments/confirm', request, options)
  expect(lock.pending()).toBe(true)
  post.mockResolvedValueOnce({ data: { results: [{ invoiceId, status: 'PAID' }] } })
  expect(await readPaymentStatus(invoiceId, profileId)).toBe('paid')
  expect(lock.pending()).toBe(false)
})
