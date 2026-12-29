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
      <Icon name="pen" size={19} color={colors.accentText} />
      <View style={styles.labels}>
        <AppText variant="bodyStrong" tone="accent">{t('aiInvoice.title')}</AppText>
        <AppText variant="label" tone="muted">{t('aiInvoice.subtitle')}</AppText>
      </View>
      <Icon name="chevronRight" size={18} color={colors.textMuted} />
    </Pressable>
  )
}

const useStyles = makeStyles(t => ({
  entry: { minHeight: 52, paddingVertical: t.space.s, borderBottomWidth: 1, borderBottomColor: t.colors.hairline,
    flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  labels: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: t.space.sm },
  focus: { outlineWidth: 2, outlineColor: t.colors.accentText },
  pressed: { opacity: 0.72 },
}))
