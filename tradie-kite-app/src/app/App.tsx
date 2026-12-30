import { stopTracking } from '../services/location'
import React from 'react'
import { AppState, StatusBar, Linking, ScrollView, useWindowDimensions } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { I18nextProvider, useTranslation } from 'react-i18next'
import * as Sentry from '@sentry/react-native'
import { i18n } from '../i18n'
import { useLanguageStore } from '../store/language.store'
import { RootNavigator } from './navigation/RootNavigator'
import { initializeStripe } from '../services/stripe'
import { watchBillingReturns } from '../services/billingReturn'
import {
  watchPushRegistration,
  setupFCMHandlers,
  setupNotificationChannels,
} from '../services/notifications'
import { useAuthStore } from '../store/auth.store'
import { useThemeStore } from '../store/theme.store'
import { useAutoSync } from '../hooks/useAutoSync'
import { useOfflineQueueStore } from '../hooks/useOfflineQueue'
import { trackEvent } from '../services/analytics'
import { TokenStorage } from '../services/tokenStorage'
import { reconcileOpenPayments } from '../services/stripeTerminal'
import { AppConfig } from '../constants/config'
import { makeStyles, ThemeProvider, useTheme } from '@tradiemate/ui-native'
import { AuthMessage } from '../screens/auth/AuthMessage'
import { Button } from '@tradiemate/ui-native'
// WatermelonDB is disabled for login testing due to RN 0.85 incompatibility. Re-enable after upgrading.
// import '../offline/database'

const queryClient = new QueryClient()

import Mapbox from '@rnmapbox/maps'

if (AppConfig.mapboxAccessToken) Mapbox.setAccessToken(AppConfig.mapboxAccessToken)

if (AppConfig.sentryDsn) {
  Sentry.init({
    dsn: AppConfig.sentryDsn,
    environment: AppConfig.environment,
    tracesSampleRate: 0.2,
  })
}

function AppContent() {
  useAutoSync()
  const { scheme } = useTheme()
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const accountId = useAuthStore((state) => state.tradieId)
  const activeProfileId = useAuthStore((state) => state.profileContext?.activeProfile.id)
  const previousProfile = React.useRef(activeProfileId)

  React.useEffect(() => {
    if (isAuthenticated && accountId && activeProfileId) {
      return watchBillingReturns(queryClient, accountId, activeProfileId)
    }
  }, [isAuthenticated, accountId, activeProfileId])

  React.useEffect(() => {
    if (previousProfile.current === activeProfileId) return
    previousProfile.current = activeProfileId
    queryClient.cancelQueries().then(() => {
      if (activeProfileId) return queryClient.invalidateQueries()
      else queryClient.removeQueries()
    })
  }, [activeProfileId])

  React.useEffect(() => {
    initializeStripe().catch((error) => {
      console.warn('Stripe initialization failed:', error)
    })
  }, [])

  React.useEffect(() => {
    setupNotificationChannels().catch((error) => {
      console.warn('Notification channel setup failed:', error)
    })

    const unsubscribe = setupFCMHandlers()
    return () => unsubscribe()
  }, [])

  React.useEffect(() => {
    if (isAuthenticated && accountId) return watchPushRegistration()
  }, [isAuthenticated, accountId])

  React.useEffect(() => {
    if (!isAuthenticated) {
      stopTracking(false).catch(() => {})
      return
    }

    trackEvent('app_opened')

    const token = TokenStorage.getAccessToken()
    const state = useAuthStore.getState()
    state.refreshProfileContext().then(() => {
      if (token && TokenStorage.getAccessToken() === token && useAuthStore.getState().profileContextCurrent) {
        return reconcileOpenPayments()
      }
    })
  }, [isAuthenticated])

  React.useEffect(() => {
    const sub = Linking.addEventListener('url', ({ url }) => {
      if (url.includes('integrations/xero')) {
        trackEvent('xero_connect_started', { deepLink: true })
      }
    })
    return () => sub.remove()
  }, [])

  return (
    <>
      <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <ProfileStatus />
      {/* Measure the remaining screen so the notice and navigator never count the top inset twice. */}
      <SafeAreaProvider>
        <RootNavigator />
      </SafeAreaProvider>
    </>
  )
}

function ProfileStatus() {
  const { t } = useTranslation('common')
  const { fontScale } = useWindowDimensions()
  const styles = useProfileStyles()
  const { tradieId, profileContext, profileContextCurrent, profileNotice, clearProfileNotice, refreshProfileContext } = useAuthStore()
  const hasQueuedWork = useOfflineQueueStore((state) => !!tradieId && state.queue.some((item) => item.tradieId === tradieId))
  const [retrying, setRetrying] = React.useState(false)
  if (!profileNotice) return null

  const org = profileContext?.activeProfile.orgName
  const message = profileContextCurrent && org
    ? t(profileNotice === 'writePaused' ? 'auth.profileWritePaused' : 'auth.profileChanged', { org })
    : t('auth.profileRefreshNeeded')
  const action = profileNotice === 'writePaused' && hasQueuedWork ? 'auth.profileResumeSync' : 'auth.profileNoticeDone'
  return (
    <SafeAreaView key={fontScale} edges={['top', 'left', 'right']} style={styles.notice}>
      <ScrollView style={styles.message} alwaysBounceVertical={false} scrollsToTop={false}>
        <AuthMessage message={message} tone={profileNotice === 'writePaused' ? 'danger' : 'muted'} />
      </ScrollView>
      <Button
        label={profileContextCurrent ? t(action) : t('auth.retry')}
        wrapLabel
        loading={retrying}
        onPress={async () => {
          if (profileContextCurrent) clearProfileNotice()
          else {
            setRetrying(true)
            await refreshProfileContext()
            setRetrying(false)
          }
        }}
      />
    </SafeAreaView>
  )
}

const useProfileStyles = makeStyles((t) => ({
  notice: { maxHeight: '75%', padding: t.space.m, gap: t.space.s, backgroundColor: t.colors.bg },
  message: { flexGrow: 0 },
}))

function App() {
  React.useEffect(() => {
    const { syncDeviceLanguage } = useLanguageStore.getState()
    syncDeviceLanguage()
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') syncDeviceLanguage()
    })
    return () => subscription.remove()
  }, [])

  const themeId = useThemeStore((s) => s.themeId)
  const scheme = useThemeStore((s) => s.scheme)

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <I18nextProvider i18n={i18n}>
            <ThemeProvider themeId={themeId} scheme={scheme}>
              <AppContent />
            </ThemeProvider>
          </I18nextProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}

export default Sentry.wrap(App)
