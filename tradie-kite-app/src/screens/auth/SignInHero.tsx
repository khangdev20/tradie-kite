import React, { useEffect, useState } from 'react'
import { Keyboard, Platform, StatusBar, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import Svg, { Path } from 'react-native-svg'
import { AppText, makeStyles } from '@tradiemate/ui-native'
import { useAuthGutter } from './useAuthGutter'

// TradieKite Brand Pack 01A (Lift) — ADR-0075. The branded header stays Forest in both schemes.
const GREEN = '#104B38'
const IVORY = '#FFFDF2'
const GOLD = '#FFCB4B'

export function SignInHero({ navigation }: { navigation: any }) {
  const styles = useStyles()
  const gutter = useAuthGutter()
  const insets = useSafeAreaInsets()
  const { t } = useTranslation('common')
  const [compact, setCompact] = useState(false)

  useEffect(() => {
    const ios = Platform.OS === 'ios'
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setCompact(true))
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setCompact(false))
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])

  // White status bar text only while this screen is the one in front.
  useEffect(() => {
    const light = () => StatusBar.setBarStyle('light-content')
    const dark = () => StatusBar.setBarStyle('dark-content')
    light()
    const offFocus = navigation.addListener?.('focus', light)
    const offBlur = navigation.addListener?.('blur', dark)
    return () => {
      offFocus?.()
      offBlur?.()
      dark()
    }
  }, [navigation])

  return (
    <View style={[styles.hero, gutter, { paddingTop: insets.top + 16 }]}>
      <View style={styles.brand} accessible accessibilityRole="image" accessibilityLabel="TradieKite">
        <Svg
          width={32}
          height={32}
          viewBox="0 0 100 100"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <Path
            d="M42 69 C39 79 24 68 19 81"
            fill="none"
            stroke={IVORY}
            strokeWidth={6.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            fill={IVORY}
            d="M14 37 L84 13 L44 51 L35 42 L29 48 L45.5 64.5 L40 70 Z"
          />
          <Path fill={GOLD} d="M40 70 L77 32 L68 74 Z" />
        </Svg>
        <AppText variant="navTitle" style={styles.onGreen} importantForAccessibility="no" accessibilityElementsHidden>
          TradieKite
        </AppText>
      </View>

      {!compact && (
        <AppText variant="heading" accessibilityRole="header" style={styles.onGreen}>
          {t('auth.tagline')}
        </AppText>
      )}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  hero: { backgroundColor: GREEN, paddingBottom: t.space.ml, gap: t.space.sm },
  brand: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  onGreen: { flexShrink: 1, color: IVORY },
}))
