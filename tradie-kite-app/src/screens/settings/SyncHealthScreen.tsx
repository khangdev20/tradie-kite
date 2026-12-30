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
  const canSync = queue.some(item => !item.noteConflict)
  const connection = isConnected == null ? t('sync.check') : isConnected ? t('settings.connected') : t('read.offline')
  const pending = queue.length === 0 ? t('sync.empty')
    : canSync ? t('sync.pending', { count: queue.length }) : t('noteConflict.title')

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
            size={22}
            color={isConnected === false ? colors.warnText : colors.accentText}
          />
        </View>
        <View style={styles.summary}>
          <AppText variant="headline" weight="600">{pending}</AppText>
          <AppText variant="bodySm" tone="muted">
            {isSyncing ? `${connection} · ${t('sync.uploading')}` : connection}
          </AppText>
        </View>
      </View>

      {queue.length > 0 ? (
        <View style={styles.queueSection}>
          <AppText variant="headline" weight="600" accessibilityRole="header">{t('queue.saved')}</AppText>
          <ListGroup>
            {rows.map(({ item, label, invoice, jobId }, index) => {
              const info = formatQueueAction(item.action, t)
              const paused = (item.retryCount ?? 0) >= MAX_RETRIES
              const state = t(item.noteConflict ? 'noteConflict.review' : paused ? 'fieldDay.paused' : 'fieldDay.pending')
              const time = new Date(item.timestamp).toLocaleString(language, {
                day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
              })
              const open = profile && (invoice || jobId) ? () => {
                if (!inScope()) return
                if (invoice) navigation.navigate('Invoices', { screen: 'InvoiceDetail', initial: false, params: { invoice } })
                else navigation.navigate('JobDetail', { jobId })
              } : undefined
              return (
                <ListRow
                  key={item.id}
                  leading={<StatusDot tone="warning" />}
                  title={[info.title, label].join(' · ')}
                  subtitle={[time, state].join(' · ')}
                  subtitleTone={paused || item.noteConflict ? 'danger' : 'muted'}
                  onPress={open}
                  chevron={!!open}
                  accessibilityHint={open ? t(invoice ? 'fieldDay.viewInvoice' : 'fieldDay.viewJob') : undefined}
                  divider={index < queue.length - 1}
                />
              )
            })}
          </ListGroup>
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    paddingVertical: t.space.sm,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
  },
  summary: { flex: 1, gap: t.space.xs },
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
