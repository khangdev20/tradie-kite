import React from 'react'
import { Alert } from 'react-native'
import Renderer, { act } from 'react-test-renderer'
import { Button, ThemeProvider } from '@tradiemate/ui-native'
import { DateTimeField } from '../../src/components/shared/DateTimeField'
import { useOfflineQueueStore, type QueueItem } from '../../src/hooks/useOfflineQueue'
import { CashTimeReview } from '../../src/screens/invoices/CashTimeReview'
import { pendingCashIds } from '../../src/screens/invoices/cashPayment'
import api from '../../src/services/apiService'
import { TokenStorage } from '../../src/services/tokenStorage'
import { useAuthStore } from '../../src/store/auth.store'

const profile = { id: 'profile', orgId: 'org', orgName: 'Demo', role: 'owner' as const }
const context = { account: { id: 'account', firstName: 'Sample', lastName: 'Name' }, profiles: [profile], activeProfile: profile }
const invoice = { invoiceId: 'inv', invoiceNumber: 'INV-1', customerName: 'Sample', amountCents: 8000, status: 'SENT' as const }
const live = { success: true, data: { ...invoice, id: 'inv', totalCents: 11000, paidCents: 3000 } }
const queue = () => useOfflineQueueStore.getState().queue
const refresh = jest.fn()
let view: Renderer.ReactTestRenderer
let get: jest.SpyInstance
let post: jest.SpyInstance

async function show(timestamp = '2025-06-30T13:59:00.000Z') {
  const item: QueueItem = {
    id: 'held', idempotencyKey: 'original', tradieId: 'account', orgId: 'org', profileId: 'profile',
    action: 'PAY_INVOICE', payload: { invoiceId: 'inv', expectedAmountCents: 8000, paymentMethod: 'CASH' },
    timestamp, cashTimeReview: true,
  }
  useOfflineQueueStore.setState({ queue: [item] })
  await act(async () => {
    view = Renderer.create(<ThemeProvider scheme="light">
      <CashTimeReview item={item} invoice={invoice} offline={false} onRefresh={refresh} />
    </ThemeProvider>)
  })
}

function prompt() {
  view.root.findByType(Button).props.onPress()
  return jest.mocked(Alert.alert).mock.calls.at(-1)![2]!
}

beforeEach(() => {
  TokenStorage.activateSession({ token: 'session', tradieId: 'account' })
  TokenStorage.setProfileContext(context)
  useAuthStore.setState({ tradieId: 'account', profileContext: context, profileContextCurrent: true, profileNotice: null })
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  get = jest.spyOn(api, 'get').mockResolvedValue(live)
  post = jest.spyOn(api, 'post').mockResolvedValue({ success: true, data: { results: [{ status: 'SUCCESS' }] } })
})

afterEach(async () => {
  await act(async () => view.unmount())
  jest.restoreAllMocks()
  useOfflineQueueStore.getState().clearQueue()
  await TokenStorage.clearSession()
})

it('keeps the lock on cancel and replays the same confirmed receipt after a lost response', async () => {
  await show()
  const timestamp = queue()[0].timestamp
  expect(prompt()[0].style).toBe('cancel')
  expect(get).not.toHaveBeenCalled()
  expect(pendingCashIds(queue()).has('inv')).toBe(true)
  post.mockRejectedValueOnce(new Error('Lost response'))
  await act(async () => { await prompt()[1].onPress?.() })
  expect(post.mock.calls[0][1]).toMatchObject({ queue: [{
    idempotencyKey: 'original', payload: { timestampConfirmed: true, timestamp, expectedAmountCents: 8000 },
  }] })
  expect(pendingCashIds(queue()).has('inv')).toBe(true)
  await act(async () => { await useOfflineQueueStore.getState().syncQueue() })
  expect(post.mock.calls[1][1]).toEqual(post.mock.calls[0][1])
  expect(queue()).toEqual([])
})

it.each(['invalid', '2026-01-01T00:00:00', '2099-01-01T00:00:00.000Z'])('requires a correction for %s', async original => {
  await show(original)
  expect(view.root.findByType(Button).props.disabled).toBe(true)
  const timestamp = '2025-07-01T03:00:00.000Z'
  await act(async () => view.root.findByType(DateTimeField).props.onChange(new Date(timestamp)))
  expect(view.root.findByType(Button).props.disabled).toBe(false)
  await act(async () => { await prompt()[1].onPress?.() })
  expect(post.mock.calls[0][1].queue[0].payload).toMatchObject({ timestamp, timestampConfirmed: true })
})

it('does not release the payment if the balance or active profile changed', async () => {
  await show()
  get.mockResolvedValueOnce({ ...live, data: { ...live.data, paidCents: 5000 } })
  await act(async () => { await prompt()[1].onPress?.() })
  expect(refresh).toHaveBeenCalled()
  const actions = prompt()
  await act(async () => {
    useAuthStore.setState({ profileContext: { ...context, activeProfile: { ...profile, id: 'other' } } })
    await actions[1].onPress?.()
  })
  expect(get).toHaveBeenCalledTimes(1)
  expect(post).not.toHaveBeenCalled()
  expect(queue()[0].cashTimeReview).toBe(true)
})
