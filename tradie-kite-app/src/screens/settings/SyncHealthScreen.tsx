import { useAppTranslation } from '../../i18n'
import React from 'react'
import { View, Alert } from 'react-native'
import {
  AppText,
  Button,
  Icon,
  ListGroup,
  ListRow,
  makeStyles,
  NavHeader,
  Screen,
  SectionLabel,
  StatusDot,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { formatQueueAction } from '../../utils/queueLabels'

export function SyncHealthScreen({ navigation }: any) {
  const { queue, syncQueue, clearQueue, syncing } = useOfflineQueue()
  const { isConnected, status: networkStatus } = useNetworkState()
  const { colors } = useTheme()
  const { t, language } = useAppTranslation()
  const styles = useStyles()
  const [sending, setSending] = React.useState(false)
  const isSyncing = sending || syncing || networkStatus === 'syncing'
  const connection = isConnected == null ? t('sync.check') : isConnected ? t('settings.connected') : t('read.offline')
  const pending = queue.length === 0
    ? t('sync.empty')
    : t('sync.pending', { count: queue.length })

  const handleSyncNow = async () => {
    if (isSyncing || !queue.length) return
    if (!isConnected) {
      Alert.alert(t('today.offline'), t('sync.connect'))
      return
    }
    setSending(true)
    try {
      const result = await syncQueue(true)
      if (!result.success) {
        Alert.alert(t('sync.failed'), t('sync.failure'))
      } else if (result.syncedCount) {
        const count = result.syncedCount
        Alert.alert(t('sync.done'), t('sync.sent', { count }))
      } else {
        Alert.alert(t('sync.none'), t('sync.noChanges'))
      }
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
        { text: t('sync.discard'), style: 'destructive', onPress: clearQueue },
      ],
    )
  }

  const scrollHeader = useScrollHeader()

  return (
    <Screen
      scroll
      padded={false}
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
          <AppText variant="subtitle">{pending}</AppText>
          <AppText variant="bodySm" tone="muted">
            {isSyncing ? `${connection} · ${t('sync.uploading')}` : connection}
          </AppText>
        </View>
      </View>

      {queue.length > 0 ? (
        <View style={styles.queueSection}>
          <SectionLabel label={t('queue.saved')} />
          <ListGroup>
            {queue.map((item, index) => {
              const info = formatQueueAction(item.action, t)
              return (
                <ListRow
                  key={item.id}
                  leading={<StatusDot tone="warning" />}
                  title={info.title}
                  subtitle={item.retryCount ? t('queue.retry') : new Date(item.timestamp).toLocaleString(language, {
                    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
                  })}
                  divider={index < queue.length - 1}
                />
              )
            })}
          </ListGroup>
          <View style={styles.actions}>
            <Button label={isSyncing ? t('today.syncing') : t('auth.syncFirst')} onPress={handleSyncNow} disabled={isSyncing} />
            <Button label={t('sync.discardAll')} variant="text" onPress={handleClear} wrapLabel disabled={isSyncing} />
          </View>
        </View>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: {
    padding: t.space.l,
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
    gap: t.space.xs,
  },
  actions: {
    marginTop: t.space.sm,
    gap: t.space.sm,
  },
}))
