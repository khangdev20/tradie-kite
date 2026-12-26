import React from 'react'
import { View, Alert } from 'react-native'
import {
  AppText,
  Button,
  Card,
  EmptyState,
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
  const { queue, syncQueue, clearQueue } = useOfflineQueue()
  const { isConnected, status: networkStatus } = useNetworkState()
  const { colors } = useTheme()
  const styles = useStyles()
  const isSyncing = networkStatus === 'syncing'

  const handleSyncNow = async () => {
    if (!isConnected) {
      Alert.alert('Offline', 'Connect to the internet to sync queued changes.')
      return
    }
    const result = await syncQueue(true)
    if (result.success) {
      Alert.alert('Sync complete', `${result.syncedCount} change(s) uploaded.`)
    } else {
      Alert.alert('Sync failed', 'Some changes could not be uploaded. Try again shortly.')
    }
  }

  const handleClear = () => {
    Alert.alert(
      'Discard unsent changes?',
      `This permanently removes ${queue.length} unsent change${queue.length === 1 ? '' : 's'} from this phone. Only do this if you are sure they are duplicates.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: clearQueue },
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
          title="Offline & sync"
          divider="onScroll"
          scrolled={scrollHeader.scrolled}
          onLeadingPress={() => navigation.goBack()}
        />
      }
    >
      <Card tone="fill" padding="lg" style={styles.statusCard}>
        <View style={styles.statusIconWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon
            name={isConnected ? 'sync' : 'wifiOff'}
            size={24}
            color={isConnected ? colors.accentText : colors.warnText}
          />
        </View>
        <AppText variant="subtitle" style={styles.statusTitle}>
          {isSyncing ? 'Uploading changes…' : isConnected ? 'Connected' : "You're offline"}
        </AppText>
        <AppText variant="bodySm" tone="muted" align="center">
          {queue.length === 0
            ? 'Everything on this phone is backed up.'
            : `${queue.length} change${queue.length === 1 ? '' : 's'} saved on this phone — will upload automatically when you’re back in range.`}
        </AppText>
      </Card>

      {queue.length === 0 ? (
        <EmptyState
          icon="sync"
          title="All caught up"
          message="No unsent changes waiting on this phone."
        />
      ) : (
        <View style={styles.queueSection}>
          <SectionLabel label="Waiting to upload" />
          <ListGroup>
            {queue.map((item, index) => {
              const info = formatQueueAction(item.action)
              return (
                <ListRow
                  key={item.id}
                  leading={<StatusDot tone="warning" />}
                  title={info.title}
                  subtitle={`${info.subtitle} · ${new Date(item.timestamp).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })}`}
                  divider={index < queue.length - 1}
                />
              )
            })}
          </ListGroup>
        </View>
      )}

      <View style={styles.actions}>
        <Button
          label={isSyncing ? 'Syncing…' : 'Sync now'}
          onPress={handleSyncNow}
          disabled={queue.length === 0 || isSyncing}
        />
        {queue.length > 0 && (
          <Button label="Discard unsent changes" variant="text" onPress={handleClear} />
        )}
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: {
    padding: t.space.l,
    gap: t.space.m,
  },
  statusCard: {
    alignItems: 'center',
    gap: t.space.xs,
  },
  statusIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: t.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space.xs,
  },
  statusTitle: {
    marginTop: t.space.xxs,
  },
  queueSection: {
    gap: t.space.xs,
  },
  actions: {
    marginTop: t.space.sm,
    gap: t.space.sm,
  },
}))
