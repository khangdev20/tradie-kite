import { AppState, Platform } from 'react-native'
import { unregisterDeviceForPushNotifications, watchPushRegistration } from '../../src/services/notifications'

let mockSession = 'first'
const mockApi = { post: jest.fn(), delete: jest.fn() }
const mockMessaging = { getToken: jest.fn(), onTokenRefresh: jest.fn(), registerDeviceForRemoteMessages: jest.fn() }
const mockPermissions = { requestPermission: jest.fn(), getNotificationSettings: jest.fn() }
jest.mock('../../src/services/tokenStorage', () => ({ TokenStorage: { getAccessToken: () => mockSession } }))
jest.mock('../../src/services/apiService', () => ({ __esModule: true, get default() { return mockApi } }))
jest.mock('@react-native-firebase/messaging', () => () => mockMessaging)
jest.mock('@notifee/react-native', () => ({ __esModule: true, get default() { return mockPermissions } }))

const tick = () => new Promise<void>(resolve => setImmediate(resolve))
const remove = jest.fn()
const unsubscribe = jest.fn()
const resume = () => (AppState.addEventListener as jest.Mock).mock.calls[0][1]('active')
const refresh = (token: string) => mockMessaging.onTokenRefresh.mock.calls[0][0](token)

beforeEach(() => {
  jest.resetAllMocks()
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove })
  mockSession = 'first'
  mockPermissions.requestPermission.mockResolvedValue({ authorizationStatus: 1 })
  mockPermissions.getNotificationSettings.mockResolvedValue({ authorizationStatus: 1 })
  mockMessaging.onTokenRefresh.mockReturnValue(unsubscribe)
  mockMessaging.getToken.mockResolvedValue('original')
})

afterEach(() => jest.restoreAllMocks())

it('registers new tokens once, removes the previous token and stops on logout', async () => {
  const stop = watchPushRegistration()
  await tick()
  expect(mockApi.post).toHaveBeenCalledWith('/devices/fcm-token', { token: 'original', platform: Platform.OS },
    { headers: { Authorization: 'Bearer first' } })
  await refresh('replacement')
  expect(mockApi.delete).toHaveBeenCalledWith('/devices/fcm-token', expect.objectContaining({ data: { token: 'original' } }))
  await refresh('replacement')
  stop()
  await refresh('late')
  expect(mockApi.post).toHaveBeenCalledTimes(2)
  expect(remove).toHaveBeenCalledTimes(1)
  expect(unsubscribe).toHaveBeenCalledTimes(1)
})

it('keeps a late permission result out of another account', async () => {
  const stop = watchPushRegistration()
  mockSession = 'next'
  await tick()
  await refresh('late')
  expect(mockApi.post).not.toHaveBeenCalled()
  stop()
})

it('checks permission on resume without re-prompting, retries failed saves and honors revocation', async () => {
  mockPermissions.requestPermission.mockResolvedValueOnce({ authorizationStatus: 0 })
  const stop = watchPushRegistration()
  await tick()
  expect(mockMessaging.getToken).not.toHaveBeenCalled()
  mockApi.post.mockRejectedValueOnce(new Error('Offline'))
  resume()
  await tick()
  resume()
  await tick()
  expect(mockApi.post).toHaveBeenCalledTimes(2)
  mockPermissions.getNotificationSettings.mockResolvedValueOnce({ authorizationStatus: 0 })
  resume()
  await tick()
  expect(mockApi.delete).toHaveBeenCalledWith('/devices/fcm-token', {
    headers: { Authorization: 'Bearer first' }, data: { token: 'original' },
  })
  expect(mockPermissions.requestPermission).toHaveBeenCalledTimes(1)
  stop()
})

it('retires a token still being saved at rotation and retries failed cleanup', async () => {
  let saved!: () => void
  mockApi.post.mockReturnValueOnce(new Promise<void>(resolve => { saved = resolve }))
  mockApi.delete.mockRejectedValueOnce(new Error('offline'))
  const stop = watchPushRegistration()
  await tick()
  const rotated = refresh('latest')
  await tick()
  expect(mockApi.post).toHaveBeenCalledTimes(1)
  saved()
  await rotated
  mockMessaging.getToken.mockResolvedValue('latest')
  resume()
  await tick()
  expect(mockApi.post.mock.calls.map(([, body]) => body.token)).toEqual(['original', 'latest'])
  expect(mockApi.delete.mock.calls.map(([, options]) => options.data.token)).toEqual(['original', 'original'])
  stop()
})

it('lets logout finish when the native token never arrives', async () => {
  jest.useFakeTimers()
  try {
    mockMessaging.getToken.mockReturnValue(new Promise(() => {}))
    const logout = unregisterDeviceForPushNotifications()
    jest.advanceTimersByTime(3000)
    await logout
    expect(mockApi.delete).not.toHaveBeenCalled()
  } finally {
    jest.useRealTimers()
  }
})
