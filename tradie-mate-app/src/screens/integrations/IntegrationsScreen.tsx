import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Linking, RefreshControl, View } from 'react-native'
import {
  AppText,
  Banner,
  Button,
  Card,
  Icon,
  KeyValue,
  NavHeader,
  Screen,
  SectionLabel,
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
}

export function IntegrationsScreen({ navigation }: any) {
  const { getEntitlement } = useEntitlements()
  const { colors } = useTheme()
  const styles = useStyles()
  const scrollHeader = useScrollHeader()

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [status, setStatus] = useState<XeroStatus | null>(null)

  const xeroEnabled = getEntitlement('xeroSyncEnabled')

  const loadStatus = useCallback(async () => {
    setLoadError(false)
    try {
      const res = (await api.get('/integrations/xero/status')) as any
      setStatus(res?.data ?? null)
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
  }, [loadStatus])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    loadStatus()
  }, [loadStatus])

  const connectXero = async () => {
    if (!xeroEnabled) {
      Alert.alert('Upgrade required', 'Xero sync is available on Pro and Team plans.')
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
      Alert.alert('Error', err?.message || 'Failed to start Xero connection')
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
      Alert.alert('Error', err?.message || 'Failed to disconnect Xero')
    } finally {
      setDisconnecting(false)
    }
  }

  const disconnectXero = () => {
    Alert.alert(
      'Disconnect Xero?',
      'New invoices and contacts will stop syncing to Xero until you reconnect.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disconnect',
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
      title="Integrations"
      divider="onScroll"
      scrolled={scrollHeader.scrolled}
      onLeadingPress={() => navigation?.goBack?.()}
    />
  )

  if (loading) {
    return (
      <Screen scroll={false} header={header}>
        <View style={styles.skeletonWrap}>
          <SkeletonCard variant="detail" accessibilityLabel="Loading integrations" />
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
      <AppText variant="bodySm" tone="muted">
        Connect your accounting software to keep invoices, customer details, and GST up to date automatically.
      </AppText>

      {loadError ? (
        <Banner
          tone="warning"
          title="Couldn’t check Xero status"
          message="Tap to try again or pull down to refresh."
          trailingText="Retry"
          onPress={loadStatus}
        />
      ) : null}

      {!xeroEnabled && !isConnected ? (
        <Banner
          tone="neutral"
          title="Available on Pro and Team plans"
          message="Upgrade your plan to automatically sync invoices and GST with Xero."
        />
      ) : null}

      <View style={styles.section}>
        <SectionLabel label="Accounting" />
        <Card tone="surface" padding="md" style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.titleRow}>
              <View style={styles.iconWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Icon name="link" size={20} color={colors.accentText} />
              </View>
              <View style={styles.titleBlock}>
                <AppText variant="bodyStrong">Xero Accounting</AppText>
                <AppText variant="caption" tone="muted">
                  Invoices, contacts & GST
                </AppText>
              </View>
            </View>
            <StatusText
              label={isConnected ? 'Connected' : 'Not connected'}
              tone={isConnected ? 'positive' : 'neutral'}
            />
          </View>

          {isConnected ? (
            <View style={styles.details}>
              {status?.tenantName ? (
                <KeyValue
                  label="Organisation"
                  value={status.tenantName}
                  divider={Boolean(status?.lastSyncAt)}
                />
              ) : null}
              {status?.lastSyncAt ? (
                <KeyValue
                  label="Last synced"
                  value={new Date(status.lastSyncAt).toLocaleString('en-AU')}
                  divider={false}
                />
              ) : null}
            </View>
          ) : (
            <AppText variant="bodySm" tone="muted">
              Push sent and paid invoices straight to Xero so your bookkeeper and BAS stay reconciled.
            </AppText>
          )}

          {isConnected ? (
            <Button
              label="Disconnect Xero"
              variant="secondary"
              onPress={disconnectXero}
              loading={disconnecting}
            />
          ) : (
            <Button
              label="Connect Xero"
              variant="primary"
              onPress={connectXero}
              loading={connecting}
            />
          )}
        </Card>
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  skeletonWrap: {
    paddingTop: t.space.m,
  },
  content: {
    paddingTop: t.space.m,
    paddingBottom: t.space.xxl,
    gap: t.space.m,
  },
  section: {
    gap: t.space.s,
  },
  card: {
    gap: t.space.m,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: t.space.s,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    flex: 1,
    minWidth: 0,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.ctaTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  details: {
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
    paddingTop: t.space.xs,
  },
}))
