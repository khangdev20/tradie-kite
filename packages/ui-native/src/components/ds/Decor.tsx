import React from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { makeStyles, useTheme } from '../../theme'
import { BRAND_01A } from '../../theme/palette'
import { AppText } from './AppText'
import { Icon, type IconName } from './Icon'

export interface BrandMarkProps {
  showName?: boolean
  /** Force on-dark (Ivory + Gold) or on-light (Forest + Amber); defaults to active theme scheme. */
  surface?: 'light' | 'dark'
  size?: number
}

/**
 * Canonical TradieKite 01A (Lift) kite mark + wordmark.
 * Vector paths verbatim from branding/tradiekite/01a/01-Logos/mark/tradiekite-mark-on-{light,dark}.svg.
 */
export function BrandMark({ showName = true, surface, size = 32 }: BrandMarkProps) {
  const styles = useStyles()
  const { scheme } = useTheme()
  const onDark = (surface ?? scheme) === 'dark'
  const primaryFill = onDark ? BRAND_01A.ivory : BRAND_01A.forest
  const accentFill = onDark ? BRAND_01A.gold : BRAND_01A.amber

  return (
    <View style={styles.brand} accessible accessibilityRole="image" accessibilityLabel="TradieKite">
      <Svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Path
          d="M42 69 C39 79 24 68 19 81"
          fill="none"
          stroke={primaryFill}
          strokeWidth={6.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          fill={primaryFill}
          d="M14 37 L84 13 L44 51 L35 42 L29 48 L45.5 64.5 L40 70 Z"
        />
        <Path fill={accentFill} d="M40 70 L77 32 L68 74 Z" />
      </Svg>
      {showName ? (
        <AppText
          variant="navTitle"
          style={onDark ? styles.nameOnDark : styles.nameOnLight}
          importantForAccessibility="no"
          accessibilityElementsHidden
        >
          TradieKite
        </AppText>
      ) : null}
    </View>
  )
}

export interface ChatBubbleProps {
  text: string
  /** Spoken prefix, e.g. "Auto-reply preview" */
  accessibilityLabelPrefix?: string
  style?: StyleProp<ViewStyle>
}

/** Incoming-message bubble for previews (Knock-off auto-reply, invite SMS). */
export function ChatBubble({ text, accessibilityLabelPrefix, style }: ChatBubbleProps) {
  const styles = useStyles()
  return (
    <View
      style={[styles.bubble, style]}
      accessible
      accessibilityLabel={accessibilityLabelPrefix ? `${accessibilityLabelPrefix}: ${text}` : text}
    >
      <AppText variant="bodySm" style={styles.bubbleText}>
        {text}
      </AppText>
    </View>
  )
}

export interface ScanFrameProps {
  title: string
  message?: string
  icon?: IconName
  style?: StyleProp<ViewStyle>
}

/** Camera-style frame with corner brackets (Receipt scanned, Docket scanned). */
export function ScanFrame({ title, message, icon = 'checkCircle', style }: ScanFrameProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <View style={[styles.frame, style]} accessible accessibilityLabel={[title, message].filter(Boolean).join('. ')}>
      <View style={[styles.corner, styles.tl]} />
      <View style={[styles.corner, styles.tr]} />
      <View style={[styles.corner, styles.bl]} />
      <View style={[styles.corner, styles.br]} />
      <Icon name={icon} size={28} color={colors.accentText} />
      <AppText variant="bodySm" weight="500">
        {title}
      </AppText>
      {message ? (
        <AppText variant="caption" tone="muted">
          {message}
        </AppText>
      ) : null}
    </View>
  )
}

const C = 22
const useStyles = makeStyles((t) => ({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nameOnLight: { color: BRAND_01A.forest },
  nameOnDark: { color: BRAND_01A.ivory },
  bubble: {
    alignSelf: 'flex-start',
    maxWidth: 292,
    backgroundColor: t.colors.fill,
    borderRadius: t.radius.bubble,
    borderBottomLeftRadius: 6,
    paddingVertical: t.space.sm,
    paddingHorizontal: t.space.m,
  },
  bubbleText: { lineHeight: 21 },
  frame: {
    height: 168,
    borderRadius: t.radius.card,
    backgroundColor: t.scheme === 'dark' ? t.colors.fill : t.colors.fillSoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.s,
  },
  corner: { position: 'absolute', width: C, height: C, borderColor: t.colors.text },
  tl: { left: 16, top: 16, borderLeftWidth: 3, borderTopWidth: 3, borderTopLeftRadius: 6 },
  tr: { right: 16, top: 16, borderRightWidth: 3, borderTopWidth: 3, borderTopRightRadius: 6 },
  bl: { left: 16, bottom: 16, borderLeftWidth: 3, borderBottomWidth: 3, borderBottomLeftRadius: 6 },
  br: { right: 16, bottom: 16, borderRightWidth: 3, borderBottomWidth: 3, borderBottomRightRadius: 6 },
}))
