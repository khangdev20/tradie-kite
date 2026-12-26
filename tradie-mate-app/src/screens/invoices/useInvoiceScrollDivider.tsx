import React, { useCallback, useRef } from 'react'
import { Animated, useAnimatedValue, type ScrollViewProps } from 'react-native'
import { makeStyles } from '@tradiemate/ui-native'

/** Only the hairline changes on scroll. Keep invoice rows and header height stable. */
export function useInvoiceScrollDivider() {
  const styles = useStyles()
  const opacity = useAnimatedValue(0)
  const visible = useRef(false)
  const onScroll = useCallback<NonNullable<ScrollViewProps['onScroll']>>(
    ({ nativeEvent }) => {
      const next = nativeEvent.contentOffset.y > 4
      if (next === visible.current) return
      visible.current = next
      opacity.setValue(next ? 1 : 0)
    },
    [opacity],
  )

  return {
    onScroll,
    divider: <Animated.View pointerEvents="none" style={[styles.divider, { opacity }]} />,
  }
}

const useStyles = makeStyles(t => ({
  divider: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: t.colors.hairline,
  },
}))
