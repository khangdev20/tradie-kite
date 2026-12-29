import React, { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, KeyboardAvoidingView, Platform, View, type Text } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { AppText, Button, Card, NavHeader, Screen, makeStyles } from '@tradiemate/ui-native'
import type { InvoicesStackParamList } from '../../../app/navigation/types'
import { useAppTranslation } from '../../../i18n'
import { formatAUD, lineAmountCents } from '../../../utils/gst'
import { Check, DraftLineFields } from '../InvoiceDraftFields'
import { manualItem, readSuggestions, type ReviewLine } from '../draftLines'

type Props = NativeStackScreenProps<InvoicesStackParamList, 'AIInvoiceSample'>

// No job ID, account, invoice actions or network client in this route.
export function InvoiceSampleScreen({ navigation }: Props) {
  const { t, isChinese } = useAppTranslation()
  const styles = useStyles()
  const [selected, setSelected] = useState(false)
  const [line, setLine] = useState<ReviewLine>()
  const heading = useRef<Text>(null)
  const reviewing = !!line
  const note = t('aiInvoice.sampleNote')
  const item = line && manualItem(line)

  useEffect(() => {
    if (reviewing && heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus')
  }, [reviewing])

  function preview() {
    if (!selected) return
    const [example] = readSuggestions([{
      sourceIndex: 0, description: t('aiInvoice.sampleLine'), quantity: 3,
      unit: isChinese ? '小时' : 'hr', unitPriceCents: 9500, reviewReasons: [],
    }], [note])
    setLine(example)
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      onAccessibilityEscape={navigation.goBack}>
      <Screen scroll contentStyle={styles.content} header={
        <NavHeader title={t('aiInvoice.sampleTitle')} leadingLabel={t('aiInvoice.back')}
          onLeadingPress={navigation.goBack} />
      }>
        <Card tone="surface" padding="sm" style={styles.card}>
          <AppText accessibilityRole="header" ref={heading} variant="navTitle">
            {line ? t('aiInvoice.review') : t('aiInvoice.select')}
          </AppText>
          {line ? (
            <>
              <AppText variant="label" tone="muted">{t('aiInvoice.check')}</AppText>
              <DraftLineFields line={line} index={0} update={patch => setLine({ ...line, ...patch })} />
              {item ? (
                <View style={styles.total}>
                  <AppText variant="label" tone="muted">{t('aiInvoice.sampleTotal')}</AppText>
                  <AppText variant="navTitle" tabular accessibilityLiveRegion="polite">
                    {formatAUD(lineAmountCents(Number(item.qty), item.priceCents))}
                  </AppText>
                </View>
              ) : <AppText variant="label" tone="danger">{t('draftFields.invalid')}</AppText>}
              <Button label={t('aiInvoice.close')} wrapLabel onPress={navigation.goBack} />
            </>
          ) : (
            <>
              <Check label={note} checked={selected} onPress={() => setSelected(!selected)} />
              <Button label={t('aiInvoice.preview')} wrapLabel disabled={!selected} onPress={preview} />
            </>
          )}
        </Card>
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles(t => ({
  flex: { flex: 1 },
  content: { paddingTop: t.space.sm, paddingBottom: t.space.xxl },
  card: { gap: t.space.sm },
  total: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.s, justifyContent: 'space-between',
    alignItems: 'center', paddingVertical: t.space.sm, borderTopWidth: 1, borderTopColor: t.colors.hairline },
}))
