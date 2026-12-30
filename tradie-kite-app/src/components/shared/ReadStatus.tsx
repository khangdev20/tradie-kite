import { useAppTranslation } from '../../i18n'
import React, { useEffect, useRef } from 'react'
import { AccessibilityInfo, type StyleProp, type Text, View, type ViewStyle } from 'react-native'
import {
  AppText,
  Banner,
  Button,
  Card,
  Icon,
  SkeletonList,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import { useNetworkState } from '../../hooks/useNetworkState'

export interface ScreenReadHandle {
  headingRef: React.RefObject<Text | null>
  failed: boolean
  pending: boolean
  retry: () => void
}

interface ReadStatusProps {
  /** Human-readable name of the section, e.g. "jobs", "invoices", "today's summary". */
  label: string
  read: ScreenReadHandle
  saved?: boolean
  /** Layout-matched skeleton shown while `read.pending && !saved`. */
  skeleton?: React.ReactNode
  /** Add standard horizontal screen padding when not already inside a padded container. */
  padded?: boolean
  /** A parent banner already explains the failure and recovery. */
  retryOnly?: boolean
  style?: StyleProp<ViewStyle>
}

export function ReadStatus({
  label,
  read,
  saved = false,
  skeleton,
  padded = false,
  retryOnly = false,
  style,
}: ReadStatusProps) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const { colors } = useTheme()
  const { isConnected } = useNetworkState()
  const retried = useRef(false)
  const failedBefore = useRef(false)
  const offline = isConnected === false

  const title = offline ? t('read.offline') : t('read.failed', { label })
  const body = saved
    ? t('read.saved', { label })
    : offline
      ? t('read.reconnect', { label })
      : t('read.retryMessage')

  useEffect(() => {
    if (read.failed !== failedBefore.current) {
      AccessibilityInfo.announceForAccessibility(read.failed ? `${title}. ${body}` : t('read.updated', { label }))
      if (!read.failed && retried.current && read.headingRef.current) {
        AccessibilityInfo.sendAccessibilityEvent(read.headingRef.current, 'focus')
      }
      retried.current = false
      failedBefore.current = read.failed
    }
  }, [read.failed, read.headingRef, title, body, label, t])

  const handleRetry = () => {
    retried.current = true
    read.retry()
  }

  if (read.failed && retryOnly) {
    return (
      <Button label={t('read.retry')} accessibilityLabel={t('read.retryLabel', { label })}
        variant="secondary" wrapLabel size="md" loading={read.pending} onPress={handleRetry} />
    )
  }

  if (read.failed && saved) {
    return (
      <View style={[padded && styles.padded, styles.wrap, style]}>
        <Banner
          tone="warning"
          dot
          title={t('read.showing', { label })}
          message={offline ? t('read.offlineMessage') : t('read.stale')}
        />
        <Button
          label={t('read.retry')}
          accessibilityLabel={t('read.retryLabel', { label })}
          variant="secondary"
          wrapLabel
          size="sm"
          fullWidth={false}
          loading={read.pending}
          onPress={handleRetry}
          style={styles.staleRetry}
        />
      </View>
    )
  }

  if (read.failed) {
    return (
      <View style={[padded && styles.padded, styles.wrap, style]}>
        <Card tone="fill" padding="lg" style={styles.errorCard}>
          <View style={styles.iconCircle} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Icon
              name={offline ? 'wifiOff' : 'alert'}
              size={22}
              color={offline ? colors.warnText : colors.textMuted}
            />
          </View>
          <AppText variant="bodyStrong" align="center">
            {title}
          </AppText>
          <AppText variant="label" tone="muted" align="center" style={styles.errorBody}>
            {body}
          </AppText>
          <Button
            label={t('read.retry')}
            accessibilityLabel={t('read.retryLabel', { label })}
            variant="secondary"
            wrapLabel
            size="md"
            fullWidth={false}
            loading={read.pending}
            onPress={handleRetry}
            style={styles.errorRetry}
          />
        </Card>
      </View>
    )
  }

  if (read.pending && !saved) {
    return (
      <View style={[padded && styles.padded, styles.wrap, style]}>
        {skeleton ?? <SkeletonList rows={3} accessibilityLabel={t('read.loading', { label })} />}
      </View>
    )
  }

  return null
}

const useStyles = makeStyles((t) => ({
  padded: {
    paddingHorizontal: t.size.screenPadding,
  },
  wrap: {
    marginTop: t.space.m,
    gap: t.space.s,
  },
  staleRetry: {
    alignSelf: 'flex-start',
  },
  errorCard: {
    alignItems: 'center',
    gap: t.space.xs,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: t.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space.xs,
  },
  errorBody: {
    maxWidth: 280,
  },
  errorRetry: {
    marginTop: t.space.sm,
    minWidth: 132,
  },
}))
