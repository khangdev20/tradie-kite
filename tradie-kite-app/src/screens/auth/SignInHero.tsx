import React, { useEffect, useState } from 'react'
import { Keyboard, Platform, StatusBar, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import Svg, { Defs, Path, Pattern, Polygon, Rect } from 'react-native-svg'
import { AppText, makeStyles } from '@tradiemate/ui-native'

// TradieKite Brand Pack 01A (Lift) — ADR-0075. The branded header stays Forest in both schemes.
const GREEN = '#104B38'
const IVORY = '#FFFDF2'
const GOLD = '#FFCB4B'
const PAPER = '#FFFDF2'
const INK = '#142D24'
const FADED = '#52675E'

/**
 * Green header with the logo, headline and a receipt. It shrinks to the logo while
 * the keyboard is open, without animation, so the form stays in view.
 */
export function SignInHero({ navigation }: { navigation: any }) {
  const styles = useStyles()
  const { width, fontScale } = useWindowDimensions()
  const showReceipt = width >= 375 && fontScale <= 1.15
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
    <View style={[styles.hero, { paddingTop: insets.top + 16 }, compact && styles.compact]}>
      {/* The wrapper has no padding, so 100% means the whole header. */}
      <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="grid" width="26" height="26" patternUnits="userSpaceOnUse">
              <Path d="M26 0H0V26" fill="none" stroke="#FFFFFF" strokeOpacity={0.07} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#grid)" />
        </Svg>
      </View>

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

      {compact ? null : (
        <>
          <AppText variant="title" accessibilityRole="header" maxFontSizeMultiplier={2} style={[styles.headline, showReceipt && styles.besideReceipt]}>
            {t('auth.tagline')}
          </AppText>
          {showReceipt && <View
            testID="sign-in-receipt"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.receipt}
          >
            <Zigzag points="0,10 10,0 20,10 30,0 40,10 50,0 60,10 70,0 80,10 90,0 100,10" />
            <View style={styles.paper}>
              <Text allowFontScaling={false} style={styles.small}>INVOICE 1042</Text>
              <View style={styles.line}>
                <Text allowFontScaling={false} style={styles.item}>Hot water repair</Text>
                <Text allowFontScaling={false} style={styles.item}>$286</Text>
              </View>
              <View style={[styles.line, styles.totalLine]}>
                <Text allowFontScaling={false} style={styles.small}>TOTAL</Text>
                <Text allowFontScaling={false} style={styles.total}>$286.00</Text>
              </View>
            </View>
            <Zigzag points="0,0 10,10 20,0 30,10 40,0 50,10 60,0 70,10 80,0 90,10 100,0" />
            <View style={styles.stamp}>
              <Text allowFontScaling={false} style={styles.stampText}>PAID</Text>
            </View>
          </View>}
        </>
      )}
    </View>
  )
}

function Zigzag({ points }: { points: string }) {
  return (
    <Svg width="100%" height={7} viewBox="0 0 100 10" preserveAspectRatio="none">
      <Polygon points={points} fill={PAPER} />
    </Svg>
  )
}

const useStyles = makeStyles((t) => ({
  hero: { backgroundColor: GREEN, paddingHorizontal: t.space.l, paddingBottom: 72, overflow: 'hidden' },
  compact: { paddingBottom: 40 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  onGreen: { flexShrink: 1, color: IVORY },
  headline: { color: IVORY, fontSize: 34, lineHeight: 38, marginTop: t.space.l },
  besideReceipt: { maxWidth: '66%' },
  receipt: { position: 'absolute', right: -12, bottom: 44, width: 144, transform: [{ rotate: '5deg' }] },
  paper: { backgroundColor: PAPER, paddingHorizontal: 11, paddingVertical: 6 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginTop: 6 },
  totalLine: { borderTopWidth: 1, borderTopColor: '#C2D0C6', paddingTop: 5 },
  small: { fontSize: 9, fontWeight: '600', letterSpacing: 1, color: FADED },
  item: { fontSize: 11, color: INK },
  total: { fontSize: 13, fontWeight: '600', color: INK },
  stamp: {
    position: 'absolute',
    right: 20,
    bottom: -12,
    transform: [{ rotate: '-12deg' }],
    borderWidth: 2,
    borderColor: GREEN,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 2,
    backgroundColor: PAPER,
  },
  stampText: { fontSize: 12, fontWeight: '700', letterSpacing: 2, color: GREEN },
}))
