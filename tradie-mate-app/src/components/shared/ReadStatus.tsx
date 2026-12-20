import React, { useEffect, useRef } from 'react'
import { AccessibilityInfo, type Text, View } from 'react-native'
import { AppText, Button, makeStyles } from '@tradiemate/ui-native'
import { useNetworkState } from '../../hooks/useNetworkState'

interface Props {
  label: string
  read: { headingRef: React.RefObject<Text | null>; failed: boolean; pending: boolean; retry: () => void }
  saved?: boolean
}

export function ReadStatus({ label, read, saved }: Props) {
  const styles = useStyles()
  const { isConnected } = useNetworkState()
  const retried = useRef(false)
  const failedBefore = useRef(false)
  const message = isConnected === false ? `You're offline. Reconnect to load ${label}.` : `Couldn’t load ${label}.`
  const detail = saved ? ` Showing saved ${label}. They may be out of date.` : ''

  useEffect(() => {
    if (read.failed !== failedBefore.current) {
      AccessibilityInfo.announceForAccessibility(read.failed ? message + detail : `${label} updated.`)
      if (!read.failed && retried.current && read.headingRef.current) {
        AccessibilityInfo.sendAccessibilityEvent(read.headingRef.current, 'focus')
      }
      retried.current = false
      failedBefore.current = read.failed
    }
  }, [read.failed, read.headingRef, message, detail, label])

  if (read.failed) {
    return (
      <View style={styles.notice}>
        <AppText>
          {message}
          {detail}
        </AppText>
        <Button
          label="Try again"
          accessibilityLabel={`Retry loading ${label}`}
          variant="secondary"
          wrapLabel
          size="md"
          loading={read.pending}
          onPress={() => {
            retried.current = true
            read.retry()
          }}
        />
      </View>
    )
  }
  if (read.pending && !saved) {
    return (
      <AppText accessibilityState={{ busy: true }} style={styles.notice}>
        Loading {label}…
      </AppText>
    )
  }
  return null
}

const useStyles = makeStyles((t) => ({
  notice: { paddingHorizontal: t.space.l, paddingVertical: t.space.m, gap: t.space.s },
}))
