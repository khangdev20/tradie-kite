// src/services/notifications.ts
import notifee, { AndroidImportance, EventType } from '@notifee/react-native'
import messaging from '@react-native-firebase/messaging'
import { AppState, Platform } from 'react-native'
import api from './apiService'
import { TokenStorage } from './tokenStorage'

export async function setupNotificationChannels() {
  await notifee.createChannel({
    id: 'jobs',
    name: 'Jobs',
    importance: AndroidImportance.HIGH,
    sound: 'default',
  })

  await notifee.createChannel({
    id: 'payments',
    name: 'Payments',
    importance: AndroidImportance.DEFAULT,
    sound: 'default',
  })
}

export function setupFCMHandlers() {
  try {
    return messaging().onMessage(async remoteMessage => {
      const title = remoteMessage.notification?.title ?? 'TradieKite'
      const body = remoteMessage.notification?.body ?? 'You have a new update.'
      const channelId = remoteMessage.data?.type === 'PAYMENT_RECEIVED' || remoteMessage.data?.category === 'payments' ? 'payments' : 'jobs'

      await notifee.displayNotification({
        title,
        body,
        data: remoteMessage.data?.kind === 'PUBLIC_REQUEST' ? remoteMessage.data : undefined,
        android: {
          channelId,
          pressAction: { id: 'default' },
          actions: [
            { title: 'View Details', pressAction: { id: 'view-details' } },
          ],
        },
      })
    })
  } catch {
    if (__DEV__) console.info('Remote notifications unavailable in this build.')
    return () => {}
  }
}

/** Only the session that requested permission may publish the resulting token. */
export function watchPushRegistration() {
  const session = TokenStorage.getAccessToken()
  if (!session) return () => {}
  const stop: Array<() => void> = []
  let active = true
  const headers = { Authorization: `Bearer ${session}` }
  const registered = new Set<string>()
  let writes = Promise.resolve()
  let version = 0
  const current = () => active && TokenStorage.getAccessToken() === session
  try {
    const firebase = messaging()
    // Recheck after a trip to Settings or a failed initial registration. A refresh
    // supersedes an earlier getToken() that may still be waiting for APNs.
    const sync = async (prompt: boolean, refreshed?: string) => {
      const attempt = ++version
      try {
        const settings = await (prompt ? notifee.requestPermission() : notifee.getNotificationSettings())
        if (!current() || attempt !== version) return
        let token: string | undefined
        if (settings.authorizationStatus >= 1) {
          if (Platform.OS === 'ios' && !firebase.isDeviceRegisteredForRemoteMessages) {
            await firebase.registerDeviceForRemoteMessages()
          }
          token = refreshed ?? await firebase.getToken()
          if (!token) return
        }
        // Rotation or revocation can arrive during a POST. Finish the write
        // before replacing it and keep failed removals for the next resume.
        writes = writes.catch(() => {}).then(async () => {
          if (!current() || attempt !== version) return
          if (token && !registered.has(token)) {
            await api.post('/devices/fcm-token', { token, platform: Platform.OS }, { headers })
            registered.add(token)
          }
          for (const old of registered) {
            if (old === token) continue
            await api.delete('/devices/fcm-token', { headers, data: { token: old } })
            registered.delete(old)
          }
        })
        await writes
      } catch {
        if (__DEV__ && current()) console.info('Push registration unavailable. Will retry on resume.')
      }
    }
    stop.push(firebase.onTokenRefresh(token => sync(false, token)))
    const resume = AppState.addEventListener('change', state => {
      if (state === 'active') sync(false)
    })
    stop.push(() => resume.remove())
    sync(true)
  } catch {
    // No native Firebase configuration. The stored notifications still work.
  }
  return () => {
    active = false
    stop.forEach(unsubscribe => unsubscribe())
  }
}

/** Stop pushes to this device for the signed-out tradie. Never throws: logout must not be blocked. */
export async function unregisterDeviceForPushNotifications() {
  const session = TokenStorage.getAccessToken()
  if (!session) return
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    // APNs can still be waiting for a token when the user taps Sign out.
    const token = await Promise.race([
      messaging().getToken(),
      new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), 3000) }),
    ])
    if (!token || session !== TokenStorage.getAccessToken()) return
    await api.delete('/devices/fcm-token', {
      headers: { Authorization: `Bearer ${session}` }, data: { token }, timeout: 3000,
    })
  } catch {
    if (__DEV__) console.info('Could not remove the device push token on logout.')
  } finally {
    if (timer) clearTimeout(timer)
  }
}


/** Subscribe only while the signed-in app stack is mounted. */
export function listenForJobRequests(open: (jobId: string, orgId: string) => void) {
  let active = true
  const handle = (data?: Record<string, unknown>) => {
    if (!active || data?.kind !== 'PUBLIC_REQUEST') return
    if (typeof data.jobId === 'string' && typeof data.orgId === 'string') open(data.jobId, data.orgId)
  }
  const unsubscribe: Array<() => void> = []
  try {
    const firebase = messaging()
    unsubscribe.push(firebase.onNotificationOpenedApp(message => handle(message.data)))
    unsubscribe.push(notifee.onForegroundEvent(({ type, detail }) => {
      if (type === EventType.PRESS || type === EventType.ACTION_PRESS) handle(detail.notification?.data)
    }))
    Promise.all([firebase.getInitialNotification().catch(() => null), notifee.getInitialNotification().catch(() => null)])
      .then(([remote, local]) => handle(remote?.data ?? local?.notification.data))
      .catch(() => console.warn('Could not open the initial job notification.'))
  } catch {
    if (__DEV__) console.info('Job notification handling is unavailable on this device.')
  }
  return () => {
    active = false
    unsubscribe.forEach(stop => stop())
  }
}
