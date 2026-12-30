import React, { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Pressable, View } from 'react-native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { AppText, Icon, makeStyles, useTheme } from '@tradiemate/ui-native'
import type { InvoicesStackParamList } from '../../../app/navigation/types'
import { useAppTranslation } from '../../../i18n'

type Props = { navigation: NativeStackNavigationProp<InvoicesStackParamList, 'InvoiceList'> }

export function InvoiceDraftEntry({ navigation }: Props) {
  const { t } = useAppTranslation()
  const { colors } = useTheme()
  const styles = useStyles()
  const [focused, setFocused] = useState(false)
  const trigger = useRef<View>(null)
  const [returning, setReturning] = useState(false)
  useEffect(() => {
    if (!returning) return
    return navigation.addListener?.('focus', () => {
      setReturning(false)
      requestAnimationFrame(() => {
        if (trigger.current) {
          trigger.current.focus()
          AccessibilityInfo.sendAccessibilityEvent(trigger.current, 'focus')
        }
      })
    })
  }, [navigation, returning])
  return (
    <Pressable ref={trigger} accessibilityRole="button"
      accessibilityLabel={t('aiInvoice.entry')} accessibilityHint={t('aiInvoice.entryHint')}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      onPress={() => { setReturning(true); navigation.navigate('AIInvoice') }}
      style={({ pressed }) => [styles.entry, focused && styles.focus, pressed && styles.pressed]}>
      <Icon name="pen" size={16} color={colors.accentText} />
      <AppText variant="label" tone="accent" weight="600" style={styles.title}>{t('aiInvoice.title')}</AppText>
    </Pressable>
  )
}

const useStyles = makeStyles(t => ({
  entry: { minHeight: 48, minWidth: 48, flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  title: { flexShrink: 1 },
  focus: { outlineWidth: 2, outlineColor: t.colors.accentText },
  pressed: { opacity: 0.72 },
}))
