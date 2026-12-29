import { AppState, Linking } from 'react-native'
import { QueryClient } from '@tanstack/react-query'
import { watchBillingReturns } from '../../src/services/billingReturn'

afterEach(() => {
  jest.clearAllMocks()
  jest.restoreAllMocks()
  jest.useRealTimers()
})

function watch(initialURL: string | null = null) {
  jest.useFakeTimers()
  const client = new QueryClient()
  const invalidate = jest.spyOn(client, 'invalidateQueries')
  const remove = jest.fn()
  const links = jest.spyOn(Linking, 'addEventListener').mockReturnValue(
    { remove } as unknown as ReturnType<typeof Linking.addEventListener>,
  )
  const state = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove })
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(initialURL)
  const stop = watchBillingReturns(client, 'owner', 'personal')
  const open = (url: string) => links.mock.calls[0][1]({ url })
  const resume = () => (state.mock.calls[0][1] as (next: string) => void)('active')
  return { stop, invalidate, remove, client, open, resume }
}

it('rechecks only the active profile after checkout and never grants access from a link', async () => {
  const { invalidate, client, stop, open, resume, remove } = watch()
  await Promise.resolve()
  open('tradiemate://billing/success/unknown')
  open('https://external.test/tradiemate://billing/success')
  expect(invalidate).not.toHaveBeenCalled()
  open('tradiemate://billing/success')
  expect(invalidate).toHaveBeenCalledWith(
    { queryKey: ['subscription', 'owner', 'personal'], exact: true }, { cancelRefetch: false },
  )
  jest.advanceTimersByTime(6000)
  expect(invalidate).toHaveBeenCalledTimes(3)
  expect(client.getQueryData(['subscription', 'owner', 'personal'])).toBeUndefined()
  resume()
  open('tradiemate://billing/portal')
  stop()
  jest.advanceTimersByTime(6000)
  expect(invalidate).toHaveBeenCalledTimes(5)
  expect(remove).toHaveBeenCalledTimes(2)
})

it('handles a cold launch and stops waiting for a webhook on cancel', async () => {
  const { invalidate, stop, open } = watch('tradiemate://billing/portal')
  await Promise.resolve()
  expect(invalidate).toHaveBeenCalledTimes(1)
  open('tradiemate://billing/cancel')
  jest.advanceTimersByTime(6000)
  expect(invalidate).toHaveBeenCalledTimes(2)
  stop()
})

it('ignores an initial link that resolves after a profile switch', async () => {
  const { invalidate, stop } = watch('tradiemate://billing/success')
  stop()
  await Promise.resolve()
  expect(invalidate).not.toHaveBeenCalled()
})
