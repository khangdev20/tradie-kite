import { SectionIcon } from '../../components/shared/Group'
import React, { useRef, useState } from 'react'
import {
  AccessibilityInfo,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  type TextInput,
  Platform,
  Pressable,
  View,
  useWindowDimensions,
} from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { ReceiptScan } from './ReceiptScan'
import { format, isSameDay, parseISO, subDays } from 'date-fns'
import {
  AmountField,
  AppText,
  Button,
  CheckCircle,
  NavHeader,
  Screen,
  ScreenFooter,
  SectionLabel,
  makeStyles,
  useScrollHeader,
} from '@tradiemate/ui-native'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useAuthStore } from '../../store/auth.store'
import { submitExpense } from '../../offline/replayExpense'
import { snapshotOwner } from '../../offline/snapshots'
import { attachReceipt } from './receipts'
import { ExpenseDetails, type Details } from './ExpenseDetails'
import { useNetworkState } from '../../hooks/useNetworkState'
import { FormField, useFormScroll } from '../../components/shared/FormField'
import { DateTimeField } from '../../components/shared/DateTimeField'
import { estimateGstFromTotal, formatAUD, parseAmountToCents } from '../../utils/gst'

type Props = NativeStackScreenProps<ProfileStackParamList, 'AddExpense'>

const newKey = () => `expense-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`

/**
 * Add an expense (ADR-0047 / ADR-0050 / ADR-0068). The app sends the GST-inclusive total and an explicit
 * GST choice. Offline entries keep their idempotency key and receipts stay out of the queue.
 */
export function AddExpenseScreen(props: Props) {
  const scope = useAuthStore(s => JSON.stringify([s.tradieId, s.profileContext?.activeProfile.orgId, s.profileContext?.activeProfile.id]))
  return <ExpenseForm key={scope} {...props} />
}

function ExpenseForm({ navigation }: Props) {
  const [owner] = useState(snapshotOwner)
  const styles = useStyles()
  const { width } = useWindowDimensions()
  const form = useFormScroll()
  const supplierRef = useRef<TextInput>(null)
  const gstRow = useRef<View>(null)
  const scrollHeader = useScrollHeader()
  const { isConnected } = useNetworkState()
  const profileId = useAuthStore(s => s.profileContext?.activeProfile.id)
  const { addToQueue, resolveId } = useOfflineQueue()
  const [details, setDetails] = useState<Details>({ category: 'OTHER' })
  const [supplier, setSupplier] = useState('')
  const [spentOn, setSpentOn] = useState(() => new Date())
  const [amount, setAmount] = useState('')
  const [gstClaimable, setGstClaimable] = useState<boolean | null>(null)
  const [errors, setErrors] = useState<{ supplier?: string; amount?: string; gst?: string; form?: string }>({})
  const [saving, setSaving] = useState(false)
  // One key per submission: a retry after a failed request reuses it, so Core never saves twice.
  const submitting = useRef(false)
  const submission = useRef<{ request: string; key: string } | null>(null)

  const today = new Date()
  const yesterday = subDays(today, 1)
  const amountCents = parseAmountToCents(amount)
  const jobId = details.job?.id ? (resolveId?.(details.job.id) ?? details.job.id) : undefined
  const queueOnly = !isConnected || !!jobId?.startsWith('local-job-')
  const estimate = gstClaimable && amountCents ? estimateGstFromTotal(amountCents) : null

  const save = async () => {
    if (submitting.current || owner !== snapshotOwner()) return
    const next: typeof errors = {}
    if (!supplier.trim()) next.supplier = 'Enter the supplier.'
    if (!amountCents || amountCents <= 0) next.amount = 'Enter an amount above $0.'
    if (gstClaimable === null) next.gst = 'Choose whether GST can be claimed.'
    if (queueOnly && details.receipt) {
      next.form = 'Reconnect to upload this receipt or remove it and attach it after sync.'
    }
    setErrors(next)
    const problem = next.form ?? next.amount ?? next.gst ?? next.supplier
    if (problem) {
      if (next.amount || next.gst) {
        Keyboard.dismiss()
        requestAnimationFrame(() => {
          if (next.amount) form.scroll.current?.scrollTo({ y: 0, animated: false })
          else form.reveal(gstRow.current)
        })
      } else if (next.supplier) {
        supplierRef.current?.focus()
      }
      AccessibilityInfo.announceForAccessibility(problem)
      return
    }

    Keyboard.dismiss()
    const expense = {
      supplier: supplier.trim(), spentOn: format(spentOn, 'yyyy-MM-dd'),
      amountCents: amountCents!, gstClaimable: gstClaimable!,
      category: details.category, jobId,
    }
    const request = JSON.stringify(expense)
    if (submission.current?.request !== request) submission.current = { request, key: newKey() }
    const payload = { ...expense, submissionKey: submission.current.key }
    submitting.current = true
    setSaving(true)
    try {
      if (queueOnly) {
        if (!addToQueue('CREATE_EXPENSE', payload)) throw new Error('Reconnect and check your business profile.')
        AccessibilityInfo.announceForAccessibility('Expense saved on this phone. Waiting to sync.')
      } else {
        const headers: Record<string, string> = profileId ? { 'X-Expected-Profile-Id': profileId } : {}
        const id = await submitExpense(payload, headers)
        if (owner !== snapshotOwner()) return
        if (details.receipt) {
          try {
            await attachReceipt(id, details.receipt, headers)
          } catch {
            Alert.alert('Expense saved without receipt', 'Open Expenses and attach the receipt again.')
          }
        }
        if (owner !== snapshotOwner()) return
        AccessibilityInfo.announceForAccessibility('Expense saved.')
      }
      submission.current = null
      navigation.goBack()
    } catch (err: any) {
      if (owner !== snapshotOwner()) return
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
        scrollRef={form.scroll}
        scroll
        onScroll={scrollHeader.onScroll}
        scrollEventThrottle={scrollHeader.scrollEventThrottle}
        contentStyle={width < 360 ? styles.narrow : undefined}
        header={
          <NavHeader
            title="Add expense"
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
              label={queueOnly ? 'Save offline' : 'Save expense'}
              accessibilityLabel="Save expense"
              accessibilityHint={queueOnly ? 'Saves on this phone until it can sync.' : undefined}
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
        <View ref={form.content} collapsable={false} style={styles.content}>
          <View style={styles.section}>
            <SectionLabel label="Amount & GST" />
            <View style={styles.fields}>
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

              <View ref={gstRow} collapsable={false} accessibilityRole="radiogroup" accessibilityLabel="GST" style={styles.group}>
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
            </View>
          </View>
          <View style={styles.section}>
            <SectionIcon name="receipt" fill>
              <SectionLabel label="Purchase details" />
            </SectionIcon>
            <View style={styles.fields}>
              <FormField
                form={form}
                ref={supplierRef}
                label="Supplier"
                placeholder="Bunnings"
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
            </View>
          </View>
          <ExpenseDetails details={details} onChange={setDetails} online={!!isConnected} />
          {profileId && details.receipt && !queueOnly && !saving &&
            ['image/jpeg', 'image/jpg', 'image/png'].includes(details.receipt.mime ?? '') && (
            <ReceiptScan key={profileId + ':' + details.receipt.uri} receipt={details.receipt}
              profileId={profileId} navigation={navigation} onApply={values => {
                if (values.amountCents) {
                  setAmount((values.amountCents / 100).toFixed(2))
                  setGstClaimable(null)
                }
                if (values.supplier) setSupplier(values.supplier)
                if (values.spentOn) setSpentOn(parseISO(values.spentOn))
                setErrors({})
                form.reveal(values.amountCents ? gstRow.current : supplierRef.current)
              }} />
          )}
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
  content: { paddingVertical: t.space.m, gap: t.space.ml },
  section: { gap: t.space.s },
  action: { minHeight: 48 },
  fields: { gap: t.space.m, padding: t.space.sm, borderWidth: 1, borderRadius: t.radius.card, borderColor: t.colors.hairline },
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
