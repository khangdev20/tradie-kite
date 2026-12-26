import React, { useRef, useState } from 'react'
import {
  AccessibilityInfo,
  Keyboard,
  KeyboardAvoidingView,
  type ScrollView,
  Platform,
  Pressable,
  View,
  useWindowDimensions,
} from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { format, isSameDay, subDays } from 'date-fns'
import {
  AmountField,
  AppText,
  Button,
  Card,
  CheckCircle,
  NavHeader,
  Screen,
  ScreenFooter,
  SectionLabel,
  TextField,
  makeStyles,
  useScrollHeader,
} from '@tradiemate/ui-native'
import type { ProfileStackParamList } from '../../app/navigation/types'
import api from '../../services/apiService'
import { useNetworkState } from '../../hooks/useNetworkState'
import { DateTimeField } from '../../components/shared/DateTimeField'
import { estimateGstFromTotal, formatAUD, parseAmountToCents } from '../../utils/gst'

type Props = NativeStackScreenProps<ProfileStackParamList, 'AddExpense'>

const newKey = () => `expense-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`

/**
 * Add an expense (ADR-0047 / ADR-0050 / ADR-0068). The app sends the GST-inclusive total and an explicit
 * GST choice; Core works out and stores the GST. Offline saving is blocked, never queued.
 */
export function AddExpenseScreen({ navigation }: Props) {
  const styles = useStyles()
  const { width } = useWindowDimensions()
  const scroll = useRef<ScrollView>(null)
  const purchaseY = useRef(0)
  const scrollHeader = useScrollHeader()
  const { isConnected } = useNetworkState()
  const [supplier, setSupplier] = useState('')
  const [spentOn, setSpentOn] = useState(() => new Date())
  const [amount, setAmount] = useState('')
  const [gstClaimable, setGstClaimable] = useState<boolean | null>(null)
  const [errors, setErrors] = useState<{ supplier?: string; amount?: string; gst?: string; form?: string }>({})
  const [saving, setSaving] = useState(false)
  // One key per submission: a retry after a failed request reuses it, so Core never saves twice.
  const submitting = useRef(false)
  const key = useRef<string | null>(null)

  const today = new Date()
  const yesterday = subDays(today, 1)
  const amountCents = parseAmountToCents(amount)
  const estimate = gstClaimable && amountCents ? estimateGstFromTotal(amountCents) : null

  const save = async () => {
    if (submitting.current) return
    Keyboard.dismiss()
    const next: typeof errors = {}
    if (!supplier.trim()) next.supplier = 'Enter the supplier.'
    if (!amountCents || amountCents <= 0) next.amount = 'Enter an amount above $0.'
    if (gstClaimable === null) next.gst = 'Choose whether GST can be claimed.'
    if (!next.supplier && !next.amount && !next.gst && isConnected === false) {
      next.form = 'You’re offline. Connect to save this expense.'
    }
    setErrors(next)
    const problem = next.form ?? next.amount ?? next.gst ?? next.supplier
    if (problem) {
      if (!next.form) {
        const y = next.amount || next.gst ? 0 : purchaseY.current
        requestAnimationFrame(() => scroll.current?.scrollTo({ y, animated: false }))
      }
      AccessibilityInfo.announceForAccessibility(problem)
      return
    }

    key.current ??= newKey()
    submitting.current = true
    setSaving(true)
    try {
      await api.post(
        '/earnings/expenses',
        { supplier: supplier.trim(), spentOn: format(spentOn, 'yyyy-MM-dd'), amountCents, gstClaimable },
        { headers: { 'Idempotency-Key': key.current } },
      )
      key.current = null
      AccessibilityInfo.announceForAccessibility('Expense saved.')
      navigation.goBack()
    } catch (err: any) {
      const message = `Couldn’t save this expense. ${err?.message || 'Check your connection and try again.'}`
      setErrors({ form: message })
      AccessibilityInfo.announceForAccessibility(message)
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
      <Screen
        scrollRef={scroll}
        scroll
        onScroll={scrollHeader.onScroll}
        scrollEventThrottle={scrollHeader.scrollEventThrottle}
        contentStyle={[styles.content, width < 360 && styles.narrow]}
        header={
          <NavHeader
            title="Add expense"
            leading="close"
            divider="onScroll"
            scrolled={scrollHeader.scrolled}
            onLeadingPress={navigation.goBack}
          />
        }
        footer={
          <ScreenFooter divider>
            {errors.form ? (
              <AppText variant="label" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
                {errors.form}
              </AppText>
            ) : null}
            <Button
              label="Save expense"
              size="sm"
              wrapLabel
              style={styles.action}
              fullWidth
              loading={saving}
              onPress={save}
            />
          </ScreenFooter>
        }
      >
        <View style={styles.section}>
          <SectionLabel label="Amount & GST" />
          <Card tone="surface" padding="md" style={styles.card}>
            <View>
              <AmountField
                value={amount}
                onChangeText={(value) => {
                  setAmount(value)
                  if (errors.amount) setErrors((prev) => ({ ...prev, amount: undefined }))
                }}
                accessibilityLabel="Amount including GST"
                caption="Amount including GST"
              />
              {errors.amount ? (
                <AppText variant="label" tone="danger" accessibilityRole="alert" style={styles.fieldError}>
                  {errors.amount}
                </AppText>
              ) : null}
            </View>

            <View accessibilityRole="radiogroup" accessibilityLabel="GST" style={styles.group}>
              <AppText variant="bodyStrong" accessibilityRole="header">
                GST
              </AppText>
              <GstOption
                label="GST can be claimed"
                checked={gstClaimable === true}
                onPress={() => {
                  setGstClaimable(true)
                  if (errors.gst) setErrors((prev) => ({ ...prev, gst: undefined }))
                }}
              />
              <GstOption
                label="No GST to claim"
                checked={gstClaimable === false}
                onPress={() => {
                  setGstClaimable(false)
                  if (errors.gst) setErrors((prev) => ({ ...prev, gst: undefined }))
                }}
              />
              {errors.gst ? (
                <AppText variant="label" tone="danger" accessibilityRole="alert">
                  {errors.gst}
                </AppText>
              ) : null}
              {estimate !== null ? (
                <AppText variant="label" tone="accent" tabular>
                  {`Estimated GST (guide only): ${formatAUD(estimate)}`}
                </AppText>
              ) : null}
            </View>
          </Card>
        </View>
        <View
          style={styles.section}
          onLayout={(event) => {
            purchaseY.current = event.nativeEvent.layout.y
          }}
        >
          <SectionLabel label="Purchase details" />
          <Card tone="surface" padding="md" style={styles.card}>
            <TextField
              label="Supplier"
              placeholder="e.g. Bunnings"
              value={supplier}
              onChangeText={(value) => {
                setSupplier(value)
                if (errors.supplier) setErrors((prev) => ({ ...prev, supplier: undefined }))
              }}
              error={errors.supplier}
              autoCapitalize="words"
              returnKeyType="done"
              maxLength={200}
            />

            <View style={styles.dateBlock}>
              <DateTimeField label="Date" mode="date" value={spentOn} onChange={setSpentOn} />
              <View style={styles.quickDates}>
                {[
                  { id: 'today', label: 'Today', day: today },
                  { id: 'yesterday', label: 'Yesterday', day: yesterday },
                ].map((preset) => {
                  const selected = isSameDay(spentOn, preset.day)
                  return (
                    <Pressable
                      key={preset.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Set date to ${preset.label}`}
                      accessibilityState={{ selected }}
                      onPress={() => {
                        Keyboard.dismiss()
                        setSpentOn(preset.day)
                      }}
                      style={({ pressed }) => [
                        styles.dateChip,
                        selected && styles.dateChipSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      <AppText
                        variant="caption"
                        weight="600"
                        style={selected ? styles.dateChipTextSelected : styles.dateChipText}
                      >
                        {preset.label}
                      </AppText>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          </Card>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  )
}

function GstOption({ label, checked, onPress }: { label: string; checked: boolean; onPress: () => void }) {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      accessibilityHint={checked ? undefined : 'Required. Choose one.'}
      onPress={onPress}
      style={({ pressed }) => [styles.option, checked && styles.selected, pressed && styles.pressed]}
    >
      <CheckCircle checked={checked} />
      <AppText variant="bodySm" style={styles.flex} weight="500">
        {label}
      </AppText>
    </Pressable>
  )
}

const useStyles = makeStyles((t) => ({
  narrow: { paddingHorizontal: t.space.m },
  flex: { flex: 1 },
  content: { paddingVertical: t.space.m, gap: t.space.m },
  section: { gap: t.space.xs },
  action: { minHeight: 48 },
  card: { gap: t.space.sm, padding: t.space.m },
  dateBlock: { gap: t.space.xs },
  quickDates: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.s },
  dateChip: {
    minHeight: 48,
    flexGrow: 1,
    paddingHorizontal: t.space.sm,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: t.radius.control,
    backgroundColor: t.colors.fill,
    borderWidth: 1,
    borderColor: t.colors.hairline,
  },
  dateChipSelected: {
    backgroundColor: t.colors.ctaTint,
    borderColor: t.colors.accent,
  },
  dateChipText: { color: t.colors.text },
  dateChipTextSelected: { color: t.colors.ctaTintText },
  fieldError: { marginTop: t.space.xs },
  group: { gap: t.space.xs },
  selected: { backgroundColor: t.colors.ctaTint },
  option: {
    flexDirection: 'row',
    borderRadius: t.radius.control,
    paddingHorizontal: t.space.s,
    alignItems: 'center',
    gap: t.space.sm,
    minHeight: 48,
  },
  pressed: { opacity: 0.7 },
}))
