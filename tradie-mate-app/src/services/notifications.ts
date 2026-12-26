// src/services/notifications.ts
import notifee, { AndroidImportance, EventType } from '@notifee/react-native'
import messaging from '@react-native-firebase/messaging'
import api from './apiService'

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
      const channelId = remoteMessage.data?.category === 'payments' ? 'payments' : 'jobs'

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
  } catch (error) {
    console.warn('Firebase Messaging setup skipped (Firebase not initialized natively):', error)
    return () => {}
  }
}

export async function registerDeviceForPushNotifications() {
  try {
    const settings = await notifee.requestPermission()
    if (settings.authorizationStatus < 1) {
      return { registered: false, reason: 'permission_denied' as const }
    }

    await messaging().registerDeviceForRemoteMessages()
    const token = await messaging().getToken()
    await api.post('/devices/fcm-token', { token })

    return { registered: true as const }
  } catch (error) {
    console.warn('Push notification registration failed (Firebase not initialized natively):', error)
    return { registered: false, reason: 'registration_failed' as const }
  }
}

/** Stop pushes to this device for the signed-out tradie. Never throws: logout must not be blocked. */
export async function unregisterDeviceForPushNotifications() {
  try {
    const token = await messaging().getToken()
    if (token) await api.delete('/devices/fcm-token', { data: { token } })
  } catch (error) {
    console.warn('Could not remove this device push token on logout:', error)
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
    console.warn('Job notification handling is unavailable on this device.')
  }
  return () => {
    active = false
    unsubscribe.forEach(stop => stop())
  }
}
