import { SectionIcon } from '../../components/shared/Group'
import { useAppTranslation } from '../../i18n'
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Linking, RefreshControl, View } from 'react-native'
import {
  AppText,
  Banner,
  Button,
  NavHeader,
  Screen,
  SkeletonCard,
  StatusText,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import { useEntitlements } from '../../hooks/useEntitlements'
import api from '../../services/apiService'
import { trackEvent } from '../../services/analytics'

interface XeroStatus {
  isConnected?: boolean
  tenantName?: string
  lastSyncAt?: string
  pending?: number
  syncError?: string
}

export function IntegrationsScreen({ navigation }: any) {
  const { getEntitlement } = useEntitlements()
  const { colors } = useTheme()
  const { t, language } = useAppTranslation()
  const styles = useStyles()
  const scrollHeader = useScrollHeader()

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [status, setStatus] = useState<XeroStatus | null>(null)

  const xeroEnabled = getEntitlement('xeroSyncEnabled')

  const loadStatus = useCallback(async () => {
    try {
      const res = (await api.get('/integrations/xero/status')) as any
      if (typeof res?.data?.isConnected !== 'boolean') {
        setLoadError(true)
        setStatus(null)
        return
      }
      setStatus(res.data)
      setLoadError(false)
    } catch {
      setStatus(null)
      setLoadError(true)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadStatus()
    const listener = Linking.addEventListener('url', ({ url }) => {
      if (!url.startsWith('tradiemate://integrations/xero?')) return
      if (url.includes('error=')) Alert.alert(t('xero.error'), t('xero.linkFailed'))
      loadStatus()
    })
    return () => listener.remove()
  }, [loadStatus, t])

  const retrySync = async () => {
    if (retrying) return
    setRetrying(true)
    try {
      await api.post('/integrations/xero/retry')
      await loadStatus()
    } catch {
      Alert.alert(t('xero.error'), t('xero.retryFailed'))
    } finally {
      setRetrying(false)
    }
  }

  const onRefresh = useCallback(() => {
    if (refreshing) return
    setRefreshing(true)
    return loadStatus()
  }, [loadStatus, refreshing])

  const connectXero = async () => {
    if (!xeroEnabled) {
      Alert.alert(t('xero.upgrade'), t('xero.upgradeHint'))
      return
    }
    setConnecting(true)
    try {
      const res = (await api.get('/integrations/xero/connect')) as any
      const url = res?.data?.authUrl
      if (url) {
        trackEvent('xero_connect_started')
        await Linking.openURL(url)
      }
    } catch (err: any) {
      Alert.alert(t('xero.error'), err?.message || t('xero.startFailed'))
    } finally {
      setConnecting(false)
    }
  }

  const performDisconnect = async () => {
    setDisconnecting(true)
    try {
      await api.delete('/integrations/xero')
      await loadStatus()
      trackEvent('xero_disconnected')
    } catch (err: any) {
      Alert.alert(t('xero.error'), err?.message || t('xero.disconnectFailed'))
    } finally {
      setDisconnecting(false)
    }
  }

  const disconnectXero = () => {
    Alert.alert(
      t('xero.confirm'),
      t('xero.confirmHint'),
      [
        { text: t('auth.cancel'), style: 'cancel' },
        {
          text: t('xero.disconnect'),
          style: 'destructive',
          onPress: () => {
            performDisconnect()
          },
        },
      ],
    )
  }

  const header = (
    <NavHeader
      title={t('profile.integrations')}
      leadingLabel={t('auth.back')}
      divider="onScroll"
      scrolled={scrollHeader.scrolled}
      onLeadingPress={() => navigation?.goBack?.()}
    />
  )

  if (loading) {
    return (
      <Screen scroll={false} header={header}>
        <View style={styles.skeletonWrap}>
          <SkeletonCard variant="detail" accessibilityLabel={t('xero.loading')} />
        </View>
      </Screen>
    )
  }

  const isConnected = Boolean(status?.isConnected)

  return (
    <Screen
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={styles.content}
      header={header}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
      }
    >
      <View style={styles.section}>
        <AppText variant="headline" weight="600" accessibilityRole="header">{t('xero.accounting')}</AppText>
        <View style={styles.panel}>
          <View style={styles.identity}>
            <SectionIcon name="link">
              <AppText variant="bodyStrong" accessibilityRole="header">{t('xero.name')}</AppText>
            </SectionIcon>
            {!loadError ? (
              <StatusText
                label={isConnected ? t('settings.connected') : t('settings.disconnected')}
                tone={isConnected ? 'positive' : 'neutral'}
                emphasis="quiet"
              />
            ) : null}
          </View>

          {loadError ? (
            <Banner
              tone="warning"
              title={t('xero.checkFailed')}
              message={refreshing ? t('sync.check') : t('xero.retry')}
              onPress={refreshing ? undefined : onRefresh}
            />
          ) : isConnected ? (
            <>
              {status?.tenantName ? (
                <View style={styles.detail}>
                  <AppText variant="caption" tone="muted">{t('xero.org')}</AppText>
                  <AppText variant="bodyStrong">{status.tenantName}</AppText>
                </View>
              ) : null}
              {status?.lastSyncAt ? (
                <View style={styles.detail}>
                  <AppText variant="caption" tone="muted">{t('xero.last')}</AppText>
                  <AppText variant="bodySm">{new Date(status.lastSyncAt).toLocaleString(language)}</AppText>
                </View>
              ) : null}
              {status?.pending ? (
                <AppText accessibilityLiveRegion="polite" variant="bodySm">{t('xero.pending', { count: status.pending })}</AppText>
              ) : null}
              {status?.syncError ? (
                <>
                  <AppText tone="warning" variant="bodySm" accessibilityRole="alert">
                    {t(!xeroEnabled ? 'xero.upgradeHint' : status.syncError === 'XERO_ACCOUNT_MAPPING'
                      ? 'xero.mapping' : status.syncError === 'XERO_REAUTH' ? 'xero.signIn' : 'xero.syncFailed')}
                  </AppText>
                  {xeroEnabled && status.syncError === 'XERO_REAUTH'
                    ? <Button wrapLabel label={t('xero.connect')} onPress={connectXero} loading={connecting} />
                    : xeroEnabled ? <Button wrapLabel label={t('xero.retrySync')} onPress={retrySync} loading={retrying} /> : null}
                </>
              ) : null}
            </>
          ) : (
            <>
              <AppText variant="bodySm" tone="muted">
                {t('xero.detail')}
              </AppText>
              {!xeroEnabled ? (
                <AppText variant="label" tone="warning">{t('xero.plans')}</AppText>
              ) : null}
              <Button wrapLabel label={t('xero.connect')} onPress={connectXero} loading={connecting} />
            </>
          )}
        </View>
      </View>

      {isConnected ? (
        <Button
          label={t('xero.remove')}
          wrapLabel
          variant="secondary"
          onPress={disconnectXero}
          loading={disconnecting}
        />
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  skeletonWrap: { paddingTop: t.space.m },
  content: { paddingTop: t.space.m, paddingBottom: t.space.xxl, gap: t.space.l },
  section: { gap: t.space.s },
  panel: {
    borderRadius: t.radius.card, padding: t.space.m,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    gap: t.space.m,
  },
  identity: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: t.space.s },
  detail: {
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
    paddingTop: t.space.sm,
    gap: t.space.xs,
  },
}))
