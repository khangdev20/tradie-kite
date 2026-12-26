import { listenForJobRequests, setupFCMHandlers } from '../../src/services/notifications'
import notifee from '@notifee/react-native'

const mockOnMessage = jest.fn()
const mockOpened = jest.fn()
const mockInitial = jest.fn()
const mockForeground = jest.fn()
const mockStop = jest.fn()
jest.mock('@react-native-firebase/messaging', () => () => ({
  onMessage: mockOnMessage,
  onNotificationOpenedApp: mockOpened,
  getInitialNotification: mockInitial,
}))
jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    onForegroundEvent: (callback: unknown) => mockForeground(callback),
    getInitialNotification: () => Promise.resolve(null),
    displayNotification: jest.fn(),
  },
  EventType: { PRESS: 1, ACTION_PRESS: 2 },
}))
jest.mock('../../src/services/apiService', () => ({}))

it('opens the selected request from cold, background and foreground notifications and cleans up', async () => {
  const open = jest.fn()
  const data = { kind: 'PUBLIC_REQUEST', jobId: 'job-1', orgId: 'personal' }
  mockInitial.mockResolvedValue({ data })
  mockOpened.mockReturnValue(mockStop)
  mockForeground.mockReturnValue(mockStop)
  const stop = listenForJobRequests(open)
  await new Promise<void>(resolve => setImmediate(resolve))
  expect(open).toHaveBeenCalledWith('job-1', 'personal')
  mockOpened.mock.calls[0][0]({ data: { ...data, jobId: 'job-2' } })
  expect(open).toHaveBeenLastCalledWith('job-2', 'personal')
  setupFCMHandlers()
  await mockOnMessage.mock.calls[0][0]({ data: { ...data, jobId: 'job-3' } })
  const notification = (notifee.displayNotification as jest.Mock).mock.calls[0][0]
  mockForeground.mock.calls[0][0]({ type: 1, detail: { notification } })
  expect(open).toHaveBeenLastCalledWith('job-3', 'personal')
  mockOpened.mock.calls[0][0]({ data: { ...data, kind: 'OTHER' } })
  stop()
  expect(mockStop).toHaveBeenCalledTimes(2)
  expect(open).toHaveBeenCalledTimes(3)
})
