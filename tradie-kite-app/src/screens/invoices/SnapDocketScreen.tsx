import { Group } from '../../components/shared/Group'
import React, { useRef, useState } from 'react'
import {
  AccessibilityInfo,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  View,
  type ScrollView,
  useWindowDimensions,
} from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { InvoicesStackParamList } from '../../app/navigation/types'
import {
  AmountField,
  AppText,
  Button,
  ChipGroup,
  NavHeader,
  ScanFrame,
  Screen,
  ScreenFooter,
  TextField,
} from '@tradiemate/ui-native'
import { makeStyles } from '@tradiemate/ui-native'
import { formatAUD } from '../../utils/gst'

type Props = NativeStackScreenProps<InvoicesStackParamList, 'SnapDocket'>
type RecordKind = 'invoice' | 'paid' | 'quote'

const SCAN = { customer: 'J. Nguyen', phone: '0412 345 678', date: '12 November', total: '286.00' }
const PREVIEW_OPTIONS: { value: RecordKind; label: string }[] = [
  { value: 'invoice', label: 'Unpaid invoice' },
  { value: 'paid', label: 'Paid' },
  { value: 'quote', label: 'Quote' },
]
const PREVIEW_LABELS: Record<RecordKind, { button: string; preview: string }> = {
  invoice: { button: 'Preview invoice', preview: 'Unpaid invoice preview' },
  paid: { button: 'Preview paid invoice', preview: 'Paid invoice preview' },
  quote: { button: 'Preview quote', preview: 'Quote preview' },
}
const TOTAL_LABEL = 'Total including GST'

export function SnapDocketScreen({ navigation }: Props) {
  const styles = useStyles()
  const { width } = useWindowDimensions()
  const [customer, setCustomer] = useState(SCAN.customer)
  const [phone, setPhone] = useState(SCAN.phone)
  const [date, setDate] = useState(SCAN.date)
  const [total, setTotal] = useState(SCAN.total)
  const [kind, setKind] = useState<RecordKind>('invoice')
  const scroll = useRef<ScrollView>(null)
  const [preview, setPreview] = useState(false)
  const totalCents = Math.round(Number(total) * 100)
  const validTotal = Number.isSafeInteger(totalCents) && totalCents > 0
  const canPreview = validTotal && !!customer.trim() && !!date.trim()

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
      <Screen
        scrollRef={scroll}
        scroll
        contentStyle={[styles.content, width < 360 && styles.narrow]}
        header={<NavHeader title="Snap a docket" onLeadingPress={navigation.goBack} />}
        footer={
          <ScreenFooter divider>
            <Button
              label={PREVIEW_LABELS[kind].button}
              size="sm"
              wrapLabel
              style={styles.action}
              disabled={!canPreview}
              accessibilityHint="Preview only. Nothing is saved or sent."
              onPress={() => {
                Keyboard.dismiss()
                setPreview(true)
                AccessibilityInfo.announceForAccessibility(
                  [PREVIEW_LABELS[kind].preview, customer, formatAUD(totalCents), 'Nothing saved or sent.'].join('. '),
                )
                requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: false }))
              }}
            />
          </ScreenFooter>
        }
      >
        <ScanFrame title="Docket preview" message="Sample details only. Nothing is saved or sent." />
        <Group spaced tone="tint">
          <View>
            <AppText variant="label" tone="muted">
              {TOTAL_LABEL}
            </AppText>
            <AmountField
              accessibilityLabel="Total including GST, please check"
              value={total}
              onChangeText={(next) => {
                if (/^\d*(\.\d{0,2})?$/.test(next)) {
                  setTotal(next)
                  setPreview(false)
                }
              }}
            />
            {!validTotal ? (
              <AppText variant="caption" tone="danger">
                Enter an amount above $0.
              </AppText>
            ) : null}
          </View>
          <View style={styles.tax}>
            <AppText variant="bodySm" tone="muted">
              Included GST
            </AppText>
            <AppText variant="bodyStrong" tone="accent" tabular>
              {validTotal ? formatAUD(Math.round(totalCents / 11)) : '—'}
            </AppText>
          </View>
        </Group>
        <Group spaced>
          <TextField
            label="Customer"
            accessibilityLabel="Customer name"
            placeholder="e.g. J. Nguyen"
            value={customer}
            error={customer.trim() ? undefined : 'Enter the customer name.'}
            onChangeText={(v) => {
              setPreview(false)
              setCustomer(v)
            }}
          />
          <TextField
            label="Phone"
            accessibilityLabel="Customer phone"
            placeholder="e.g. 0412 345 678"
            value={phone}
            onChangeText={(v) => {
              setPreview(false)
              setPhone(v)
            }}
            keyboardType="phone-pad"
          />
          <TextField
            label="Job date"
            accessibilityLabel="Job date"
            placeholder="e.g. 12 November"
            value={date}
            error={date.trim() ? undefined : 'Enter the job date.'}
            onChangeText={(v) => {
              setPreview(false)
              setDate(v)
            }}
          />
        </Group>
        <View style={styles.saveAs}>
          <AppText variant="bodyStrong">Preview as</AppText>
          <ChipGroup
            options={PREVIEW_OPTIONS}
            value={kind}
            onChange={(next) => {
              setKind(next)
              setPreview(false)
            }}
            accessibilityLabel="Preview docket as"
          />
        </View>
        {preview ? (
          <View style={styles.group}>
            <AppText variant="navTitle" accessibilityRole="header">
              {PREVIEW_LABELS[kind].preview}
            </AppText>
            <AppText variant="bodySm">{[customer, phone, date].filter(Boolean).join(' · ')}</AppText>
            <AppText variant="headline" tabular>
              {formatAUD(totalCents)}
            </AppText>
            <AppText variant="caption" tone="muted">
              Nothing saved or sent.
            </AppText>
          </View>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  narrow: { paddingHorizontal: t.space.m },
  flex: { flex: 1 },
  action: { minHeight: 48 },
  group: { gap: t.space.sm, paddingBottom: t.space.m, borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  tax: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: t.space.s,
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
    paddingTop: t.space.sm,
  },
  content: { paddingVertical: t.space.m, gap: t.space.sm },
  saveAs: { gap: t.space.s },
}))
