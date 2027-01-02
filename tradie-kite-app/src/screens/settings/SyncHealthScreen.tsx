import { Group } from '../../components/shared/Group'
import { useAppTranslation } from '../../i18n'
import React from 'react'
import { View, Alert, useWindowDimensions } from 'react-native'
import {
  AppText,
  Button,
  Icon,
  ListGroup,
  ListRow,
  makeStyles,
  NavHeader,
  Screen,
  StatusDot,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { queueContext } from '../../offline/queueContext'
import { MAX_RETRIES } from '../../offline/retryLimit'
import { useAuthStore } from '../../store/auth.store'
import { formatQueueAction } from '../../utils/queueLabels'
import api from '../../services/apiService'
import type { InvoiceSummary } from '../invoices/InvoiceDetailScreen'

export function SyncHealthScreen({ navigation }: any) {
  const { queue, syncQueue, clearQueue, syncing, resolveId } = useOfflineQueue()
  const { tradieId, profileContext } = useAuthStore()
  const profile = profileContext?.activeProfile
  const rows = React.useMemo(() => queue.length ? queueContext(queue, resolveId) : [], [queue, resolveId])
  const inScope = () => {
    const state = useAuthStore.getState()
    const current = state.profileContext?.activeProfile
    return state.tradieId === tradieId && current?.id === profile?.id && current?.orgId === profile?.orgId
  }
  const { isConnected, status: networkStatus } = useNetworkState()
  const { colors } = useTheme()
  const { fontScale } = useWindowDimensions()
  const { t, language } = useAppTranslation()
  const styles = useStyles()
  const [sending, setSending] = React.useState(false)
  const isSyncing = sending || syncing || networkStatus === 'syncing'
  const canSync = queue.some(item => !item.noteConflict && !item.cashTimeReview && !item.statusConflict)
  const connection = isConnected == null ? t('sync.check') : isConnected ? t('settings.connected') : t('read.offline')
  const pending = queue.length === 0 ? t('sync.empty')
    : queue.every(item => item.noteConflict) ? t('noteConflict.title')
    : queue.every(item => item.cashTimeReview) ? t('cashTime.title') : t('sync.pending', { count: queue.length })

  // A newly synced local draft may not yet be in either invoice cache.
  const openCashInvoice = async (invoiceId: string) => {
    if (!profile || !inScope()) return
    try {
      const result = await api.get<unknown, { success: boolean; data: InvoiceSummary }>('/invoices/' + invoiceId, {
        headers: { 'X-Expected-Profile-Id': profile.id },
      })
      if (!result?.success || result.data?.id !== invoiceId) throw new Error('Invoice unavailable')
      if (inScope() && navigation.isFocused()) {
        navigation.navigate('Invoices', { screen: 'InvoiceDetail', initial: false, params: { invoice: result.data } })
      }
    } catch {
      if (inScope()) Alert.alert(t('cashTime.title'), t('cashTime.retry'))
    }
  }

  const handleSyncNow = async () => {
    if (isSyncing || !queue.length) return
    if (!isConnected) {
      Alert.alert(t('today.offline'), t('sync.connect'))
      return
    }
    setSending(true)
    try {
      const result = await syncQueue(true)
      if (!inScope()) return
      if (!result.success) {
        Alert.alert(t('sync.failed'), t('sync.failure'))
      } else if (result.syncedCount) {
        const count = result.syncedCount
        Alert.alert(t('sync.done'), t('sync.sent', { count }))
      } else {
        Alert.alert(t('sync.none'), t('sync.noChanges'))
      }
    } catch {
      if (inScope()) Alert.alert(t('sync.failed'), t('sync.failure'))
    } finally {
      setSending(false)
    }
  }

  const handleClear = () => {
    Alert.alert(
      t('sync.discardTitle'),
      t('sync.discardMessage', { count: queue.length }),
      [
        { text: t('auth.cancel'), style: 'cancel' },
        { text: t('sync.discard'), style: 'destructive', onPress: () => { if (inScope()) clearQueue() } },
      ],
    )
  }

  const scrollHeader = useScrollHeader()

  return (
    <Screen
      key={fontScale}
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={styles.content}
      header={
        <NavHeader
          title={t('profile.sync')}
          leadingLabel={t('auth.back')}
          divider="onScroll"
          scrolled={scrollHeader.scrolled}
          onLeadingPress={() => navigation.goBack()}
        />
      }
    >
      <View accessible accessibilityLiveRegion="polite" style={styles.status}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon
            name={isConnected === false ? 'wifiOff' : 'sync'}
            size={30}
            color={isConnected === false ? colors.warnText : colors.accentText}
          />
        </View>
        <View style={styles.summary}>
          <AppText variant="headline" align="center" weight="600">{pending}</AppText>
          <AppText variant="bodySm" tone="muted">
            {isSyncing ? `${connection} · ${t('sync.uploading')}` : connection}
          </AppText>
        </View>
      </View>

      {queue.length > 0 ? (
        <View style={styles.queueSection}>
          <AppText variant="headline" weight="600" accessibilityRole="header">{t('queue.saved')}</AppText>
          <Group>
            <ListGroup>
              {rows.map(({ item, label, invoice, jobId }, index) => {
                const info = formatQueueAction(item.action, t)
                const paused = (item.retryCount ?? 0) >= MAX_RETRIES
                const state = t(item.statusConflict ? 'statusReview.title' : item.requiresCompletion ? 'statusReview.blocked' :
                  item.cashTimeReview ? 'cashTime.review' : item.noteConflict ? 'noteConflict.review' :
                  paused ? 'fieldDay.paused' : 'fieldDay.pending')
                const time = item.cashTimeReview ? undefined : new Date(item.timestamp).toLocaleString(language, {
                  day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
                })
                const open = profile && (invoice || item.cashTimeReview || jobId) ? () => {
                  if (!inScope()) return
                  if (item.requiresCompletion && jobId) navigation.navigate('JobDetail', { jobId })
                  else if (invoice) navigation.navigate('Invoices', { screen: 'InvoiceDetail', initial: false, params: { invoice } })
                  else if (item.cashTimeReview) openCashInvoice(item.payload.invoiceId)
                  else navigation.navigate('JobDetail', { jobId })
                } : undefined
                return (
                  <ListRow
                    key={item.id}
                    leading={<StatusDot tone="warning" />}
                    title={[info.title, label].join(' · ')}
                    subtitle={[time, state].filter(Boolean).join(' · ')}
                    subtitleTone={paused || item.statusConflict || item.requiresCompletion || item.noteConflict || item.cashTimeReview ? 'danger' : 'muted'}
                    onPress={open}
                    chevron={!!open}
                    accessibilityHint={open ? t(invoice || item.cashTimeReview ? 'fieldDay.viewInvoice' : 'fieldDay.viewJob') : undefined}
                    divider={index < queue.length - 1}
                  />
                )
              })}
            </ListGroup>
          </Group>
          {canSync ? (
            <View style={styles.actions}>
              <Button label={isSyncing ? t('today.syncing') : t('auth.syncFirst')} onPress={handleSyncNow} disabled={isSyncing} />
            </View>
          ) : null}
          <View style={styles.discard}>
            <Button label={t('sync.discardAll')} variant="text" onPress={handleClear} wrapLabel disabled={isSyncing} />
          </View>
        </View>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: {
    paddingTop: t.space.m,
    paddingBottom: t.space.xl,
    gap: t.space.m,
  },
  status: {
    alignItems: 'center', gap: t.space.sm, padding: t.space.ml,
    borderRadius: t.radius.card, backgroundColor: t.colors.ctaTint,
  },
  summary: { alignItems: 'center', gap: t.space.xs },
  queueSection: {
    gap: t.space.sm,
  },
  discard: {
    marginTop: t.space.l,
    paddingTop: t.space.sm,
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
  },
  actions: {
    marginTop: t.space.sm,
    gap: t.space.sm,
  },
}))
