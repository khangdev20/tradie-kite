import React, { useState } from 'react'
import { Pressable, View, useWindowDimensions } from 'react-native'
import { AppText, Icon, TextField, makeStyles, useTheme } from '@tradiemate/ui-native'
import { useAppTranslation } from '../../i18n'
import type { ReviewLine } from './draftLines'

export function Check({ label, checked, onPress, disabled = false }: {
  label: string; checked: boolean; onPress: () => void; disabled?: boolean
}) {
  const styles = useStyles()
  const { colors } = useTheme()
  const [focus, setFocus] = useState(false)
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked, disabled }}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
      disabled={disabled} onPress={onPress} style={[styles.row, focus && styles.focus]}>
      <View style={styles.box}>{checked && <Icon name="check" size={16} color={colors.accentText} />}</View>
      <AppText variant="bodySm" style={styles.grow}>{label}</AppText>
    </Pressable>
  )
}

export function DraftLineFields({ line, index, update, busy }: {
  line: ReviewLine
  index: number
  update: (change: Partial<ReviewLine>) => void
  busy?: boolean
}) {
  const styles = useStyles()
  const { width, fontScale } = useWindowDimensions()
  const { t } = useAppTranslation()
  const name = t('draftFields.item', { number: index + 1 })
  return <>
    <AppText variant="label" tone="muted">“{line.source}”</AppText>
    <TextField label={t('draftFields.description')} accessibilityLabel={name + ' ' + t('draftFields.description')} editable={!busy}
      multiline={width / fontScale < 355} scrollEnabled={false}
      value={line.description} maxLength={160} onChangeText={description => update({ description })} />
    <View style={width / fontScale >= 355 ? styles.fields : styles.stack}>
      <TextField label={t('draftFields.quantity')} accessibilityLabel={name + ' ' + t('draftFields.quantity')} value={line.qty} editable={!busy}
        keyboardType="decimal-pad" containerStyle={styles.field} onChangeText={qty => update({ qty })} />
      <TextField label={t('draftFields.unit')} accessibilityLabel={name + ' ' + t('draftFields.unit')} value={line.unit} editable={!busy}
        maxLength={32} containerStyle={styles.field} onChangeText={unit => update({ unit })} />
    </View>
    <TextField label={t('draftFields.price')} accessibilityLabel={name + ' ' + t('draftFields.price')}
      value={line.price} keyboardType="decimal-pad" editable={!busy}
      hint={line.reasons.includes('CHECK_GST') ? 'Check whether the original price includes GST.' : undefined}
      onChangeText={price => update({ price })} />
  </>
}

const useStyles = makeStyles(t => ({
  stack: { gap: t.space.s },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: t.space.s },
  fields: { flexDirection: 'row', gap: t.space.s },
  field: { flexGrow: 1, flexBasis: 'auto', minWidth: 0, flexShrink: 1 },
  grow: { flex: 1 },
  box: { width: 23, height: 23, borderWidth: 1, borderColor: t.colors.textMuted, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  focus: { outlineWidth: 2, outlineColor: t.colors.accentText },
}))
