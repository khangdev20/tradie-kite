import { Group } from '../../components/shared/Group'
import { identifiable, paymentParams, pendingCashIds, readCollection, useCashConfirmation } from './cashPayment'
import { invoiceDisplayAmount } from './invoiceBalance'
import type { PaymentParams } from '../../app/navigation/types'
import type { InvoiceSummary } from './InvoiceDetailScreen'
import { snapshot, snapshotOwner } from '../../offline/snapshots'
import { useAppTranslation } from '../../i18n'
import React, { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { AccessibilityInfo, Alert, Pressable, View, useWindowDimensions } from 'react-native'
import {
  AppText,
  Button,
  Avatar,
  Icon,
  useTheme,
  ListGroup,
  ListRow,
  NavHeader,
  Screen,
  ScreenFooter,
  makeStyles,
  useHaptics,
} from '@tradiemate/ui-native'
import { MoneyTotal } from '../../components/shared/MoneyTotal'
import { InvoiceLink, invoiceLink, shareInvoiceLink } from './InvoiceLink'
import { formatAUD } from '../../utils/gst'
import api from '../../services/apiService'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useEntitlements } from '../../hooks/useEntitlements'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { tapToPayLock } from '../../offline/tapToPay'
import { useAuthStore } from '../../store/auth.store'
import {
  collectTerminalPayment,
  getConnectionToken,
  readPaymentStatus,
  terminalSdk,
  type TapResult,
} from '../../services/stripeTerminal'

type Props = {
  route: { params: PaymentParams }
  navigation: { goBack: () => void; popToTop: () => void; navigate?: (screen: 'Profile', params: { screen: 'SyncHealth'; initial: false }) => void }
}
type CollectCard = (invoiceId: string, amount: number, onStatus: (status: string) => void) => Promise<TapResult>
const canceledMessage = 'Card payment cancelled. You can try again or choose another payment method.'

export function PaymentScreen(props: Props) {
  const profileId = useAuthStore((state) => state.profileContext?.activeProfile.id)
  const tokenProvider = useCallback(async () => {
    if (!profileId) throw new Error('An active organisation profile is required.')
    return getConnectionToken(profileId)
  }, [profileId])

  const { resolveId, queue = [] } = useOfflineQueue()
  const { invoiceId, profileId: expected } = props.route.params
  const cashQueued = pendingCashIds(queue, resolveId).has(resolveId?.(invoiceId) ?? invoiceId)
  // Keep the need for a fresh read across local → server ID remounts.
  const [cashHistory, setCashHistory] = useState<string>()
  useEffect(() => {
    if (cashQueued) setCashHistory(invoiceId)
  }, [cashQueued, invoiceId])
  const checkAfterSync = !cashQueued && cashHistory === invoiceId
  const [initialProfile] = useState(profileId)
  const changed = profileId !== initialProfile || (!!expected && expected !== profileId)
  useEffect(() => {
    if (changed) props.navigation.goBack()
  }, [changed, props.navigation])
  if (changed) return null
  const key = `${profileId}:${resolveId?.(invoiceId) ?? invoiceId}`
  if (!terminalSdk || !profileId) return <PaymentView key={key} {...props} checkAfterSync={checkAfterSync} profileId={profileId} />

  return (
    <terminalSdk.StripeTerminalProvider key={key} tokenProvider={tokenProvider}>
      <TerminalPaymentView {...props} checkAfterSync={checkAfterSync} profileId={profileId} />
    </terminalSdk.StripeTerminalProvider>
  )
}

function TerminalPaymentView(props: Props & { profileId: string; checkAfterSync: boolean }) {
  const terminal = terminalSdk!.useStripeTerminal()
  return (
    <PaymentView
      {...props}
      collectCard={(id, amount, onStatus) => collectTerminalPayment(terminal, id, props.profileId, amount, onStatus)}
    />
  )
}

function PaymentView({
  route,
  navigation,
  profileId,
  collectCard,
  checkAfterSync,
}: Props & { checkAfterSync: boolean; profileId?: string; collectCard?: CollectCard }) {
  const { t } = useAppTranslation()
  const { isConnected: online } = useNetworkState()
  const { hasEntitlement, loading: checkingPlan, error: planError } = useEntitlements()
  const [unsupported, setUnsupported] = useState(false)
  const { queue = [], resolveId } = useOfflineQueue()
  const invoiceId = resolveId?.(route.params.invoiceId) ?? route.params.invoiceId
  const local = invoiceId.startsWith('local-invoice-')
  const isConnected = online === true && !local
  const initial = { ...route.params, invoiceId }
  const [verified, setVerified] = useState<PaymentParams | undefined>(() => {
    if (identifiable(initial)) return
    const cached = snapshot<InvoiceSummary>('invoice:' + invoiceId) ??
      snapshot<InvoiceSummary[]>('invoices')?.find(row => row.id === invoiceId)
    if (cached?.id === invoiceId && invoiceDisplayAmount(cached) === initial.amountCents) return paymentParams(cached)
  })
  const invoice = verified ?? initial
  const { amountCents, gstCents } = invoice
  const [review, setReview] = useState(checkAfterSync)
  const { triggerSuccess, triggerLight } = useHaptics()
  const cashButton = useRef<View>(null)
  const styles = useStyles()
  const { width, fontScale } = useWindowDimensions()
  const { colors } = useTheme()
  type Step = 'ready' | 'working' | 'paid' | 'pending' | 'resumable' | 'cashQueued'
  const [step, renderStep] = useState<Step>(() =>
    profileId && tapToPayLock(profileId, invoiceId).pending() ? 'pending'
      : pendingCashIds(queue, resolveId).has(invoiceId)
      ? 'cashQueued' : 'ready',
  )
  // Lock both methods immediately, including two taps before the next render.
  const currentStep = useRef<Step>(step)
  const setStep = useCallback((next: Step) => {
    currentStep.current = next
    renderStep(next)
  }, [])
  const [paidMethod, setPaidMethod] = useState<'card' | 'cash' | null>(null)
  const [message, setMessage] = useState('')
  const [link, setLink] = useState<string>()

  const announce = (text: string) => {
    setMessage(text)
    AccessibilityInfo.announceForAccessibility(text)
  }

  const showStatus = (status: TapResult | 'cashQueued', method?: 'card' | 'cash') => {
    setStep(status === 'canceled' ? 'ready' : status)
    if (method) setPaidMethod(method)
    if (status === 'paid') triggerSuccess()
    announce(
      status === 'paid'
        ? 'Invoice paid'
        : status === 'cashQueued'
        ? 'Cash payment queued for sync'
        : status === 'canceled'
        ? canceledMessage
        : status === 'resumable'
        ? 'Ready to resume Tap to Pay'
        : 'Payment confirmation pending',
    )
  }

  const cash = useCashConfirmation({
    trigger: cashButton, invoice, mode: isConnected ? 'collect' : 'queue',
    ready: () => currentStep.current === 'ready' && online !== null && !link && !review,
    onQueued: () => showStatus('cashQueued', 'cash'),
    onPaid: () => showStatus('paid', 'cash'),
    onReview: () => setReview(true),
  })
  useEffect(() => {
    if (cash.queued && currentStep.current === 'ready') {
      setLink(undefined)
      setStep('cashQueued')
    } else if (checkAfterSync && currentStep.current === 'cashQueued') {
      setReview(true)
      setStep('ready')
    }
  }, [cash.queued, checkAfterSync, step, setStep])
  const missing = !identifiable(invoice) || invoice.status === 'VOID' || invoice.status === 'PAID'
  const checkRequired = review || cash.needsReview || missing
  const checkInvoice = async () => {
    if (!profileId || !isConnected || currentStep.current !== 'ready') return
    const owner = snapshotOwner()
    setStep('working')
    try {
      const live = await readCollection(invoiceId, profileId)
      if (owner !== snapshotOwner()) return
      setVerified(live)
      cash.reviewed()
      setReview(false)
      setMessage('')
      if (live.status === 'PAID') showStatus('paid')
      else setStep('ready')
    } catch {
      setStep('ready')
      setReview(true)
      announce(t('collect.changed'))
    }
  }
  const loadMissing = useEffectEvent(checkInvoice)
  const attempted = useRef(false)
  useEffect(() => {
    if ((missing || checkAfterSync && review) && !cash.queued && step === 'ready' && !attempted.current && isConnected && !cash.needsReview) {
      attempted.current = true
      loadMissing()
    }
  }, [missing, isConnected, cash.needsReview, checkAfterSync, review, cash.queued, step])
  const unavailable = () => cash.locked.current || cash.queued || cash.signatureQueued || checkRequired || !!link ||
    (!!profileId && currentStep.current === 'ready' && tapToPayLock(profileId, invoiceId).pending())

  const beginCard = async () => {
    if (unavailable() || !profileId || !collectCard || !isConnected || !['ready', 'resumable'].includes(currentStep.current)) return
    if (unsupported || checkingPlan || planError) return
    if (!hasEntitlement('tapToPayEnabled')) {
      Alert.alert('Tap to Pay is locked', 'Upgrade to a plan with Tap to Pay to collect card payments.')
      return
    }
    setStep('working')
    announce('Preparing Tap to Pay')
    try {
      const status = await collectCard(invoiceId, amountCents, announce)
      showStatus(status, status === 'paid' ? 'card' : undefined)
    } catch (error) {
      const code = (error as { code?: string })?.code
      if (code === 'INVOICE_BALANCE_CHANGED' || code === 'INVOICE_NOT_PAYABLE') {
        setReview(true)
        setStep('ready')
        announce(t('collect.balanceChanged'))
        return
      }
      if (code === 'UNSUPPORTED_READER') setUnsupported(true)
      setStep(step === 'resumable' || tapToPayLock(profileId, invoiceId).pending() ? 'pending' : 'ready')
      announce(code === 'UNSUPPORTED_READER'
        ? t('methods.device') : error instanceof Error ? error.message : 'Unable to start the card payment.')
    }
  }

  const openLink = async (issue = false) => {
    if (unavailable() || !profileId || !isConnected || currentStep.current !== 'ready') return
    setStep('working')
    announce('Preparing invoice link')
    try {
      if (issue) await api.patch(`/invoices/${invoiceId}/send`, {}, { headers: { 'X-Expected-Profile-Id': profileId } })
      const url = await invoiceLink(invoiceId)
      setLink(url)
      setMessage('')
      AccessibilityInfo.announceForAccessibility('Invoice QR code ready. You can also share the link.')
    } catch (error) {
      if (!issue && (error as { code?: string })?.code === 'INVOICE_NOT_ISSUED') {
        setMessage('')
        Alert.alert('Issue this invoice?', 'This will finalise the draft and create a private link for your customer.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Issue invoice', onPress: () => openLink(true) },
        ])
      } else {
        announce('Couldn’t prepare the invoice link. Check the invoice and try again.')
      }
    } finally {
      setStep('ready')
    }
  }

  const closeCheckout = async () => {
    if (!profileId || !isConnected || currentStep.current !== 'ready') return
    setStep('working')
    announce('Closing online checkout')
    try {
      await api.post('/payments/close-checkout', { invoiceId }, { headers: { 'X-Expected-Profile-Id': profileId } })
      setLink(undefined)
      setMessage('')
    } catch {
      announce('Couldn’t close checkout. Check payment status before collecting again.')
    } finally {
      setStep('ready')
    }
  }

  const checkOnline = async () => {
    if (!profileId || !isConnected || currentStep.current !== 'ready') return
    setStep('working')
    announce('Checking payment status')
    const status = await readPaymentStatus(invoiceId, profileId).catch(() => undefined)
    if (status === 'paid') {
      setLink(undefined)
      showStatus('paid')
    } else {
      setStep('ready')
      announce(status ? 'No payment confirmed yet. Check again before collecting.' : 'Couldn’t check this payment. Try again.')
    }
  }

  const checkPayment = async () => {
    if (!profileId || !isConnected || !['pending', 'resumable'].includes(currentStep.current)) return
    setStep('working')
    announce('Checking the payment with Stripe')
    const status = await readPaymentStatus(invoiceId, profileId).catch(() => 'pending' as const)
    showStatus(status, status === 'paid' ? 'card' : undefined)
  }

  const done = step === 'paid' || step === 'cashQueued'
  const pending = step === 'pending' || step === 'resumable'
  const working = step === 'working' || cash.busy
  const blocked = checkRequired && !done && !pending && !link
  const reason = !profileId ? t('methods.profile')
    : local || cash.signatureQueued ? t('methods.local')
    : !isConnected ? t('methods.offline')
    : checkingPlan ? t('methods.checking')
    : planError ? t('methods.access')
    : !hasEntitlement('tapToPayEnabled') ? t('methods.plan')
    : !collectCard || unsupported ? t('methods.device') : ''
  const ready = step === 'ready' && !cash.queued && !cash.busy && !blocked && !link && !!profileId && online !== null
  const card = ready && !reason
  const offerLink = ready && isConnected && !cash.signatureQueued
  const [focused, setFocused] = useState<'cash' | 'link' | null>(null)
  const cashAction = ready ? (
    <Pressable
      ref={cashButton}
      accessibilityRole="button"
      accessibilityLabel={t('collect.cash')}
      onFocus={() => setFocused('cash')}
      onBlur={() => setFocused(null)}
      onPress={() => {
        triggerLight()
        cash.confirm()
      }}
      style={({ pressed }) => [styles.method, !offerLink && styles.primaryCash, focused === 'cash' && styles.focus, pressed && styles.pressed]}
    >
      {offerLink ? <Icon name="cash" size={21} color={colors.accentText} /> : null}
      <AppText variant="bodyStrong" style={offerLink ? styles.text : styles.primaryInk}>
        {t('collect.cash')}
      </AppText>
      {offerLink ? <Icon name="chevronRight" size={18} color={colors.textMuted} /> : null}
    </Pressable>
  ) : null
  const primary = done ? { label: t('methods.done'), press: navigation.popToTop }
    : working ? { label: cash.busy ? t('methods.recording') : message || t('collect.check'), press: undefined }
    : pending || link || blocked ? {
        label: t('collect.retry'), press: pending ? checkPayment : link ? checkOnline : checkInvoice,
        disabled: !profileId || !isConnected,
      }
    : card ? { label: t('methods.start'), press: beginCard }
    : offerLink ? { label: t('methods.link'), press: () => openLink() }
    : null
  const statusHeadline =
    step === 'paid'
      ? paidMethod === 'cash'
        ? 'Paid in cash'
        : paidMethod === 'card' ? 'Paid by card' : 'Payment confirmed'
      : step === 'cashQueued'
      ? t('fieldInvoice.cashQueued')
      : step === 'resumable'
      ? 'Ready to resume Tap to Pay'
      : pending
      ? 'Payment confirmation pending'
      : working
      ? cash.busy ? t('methods.recording') : message || t('collect.check')
      : blocked ? t('collect.check')
      : reason
      ? t('methods.unavailable')
      : 'Tap to Pay'
  const statusMessage =
    step === 'paid'
      ? "Paid invoices can't be edited. Fix a mistake with a credit note."
      : step === 'cashQueued'
      ? t('fieldInvoice.cashNotice')
      : pending
      ? !isConnected
        ? 'Reconnect to check this payment.'
        : step === 'resumable'
        ? 'Use the same card reader session to try again.'
        : 'Check the payment before asking the customer to pay again.'
      : working
      ? ''
      : blocked ? t(review || cash.needsReview ? 'collect.unknown' : 'collect.changed')
      : message === canceledMessage ? message : reason || 'Accept a contactless card, phone or watch using this device.'
  const isError = (step === 'ready' && message !== reason && message !== canceledMessage && message) ||
    (pending && message !== statusHeadline && message)

  return (
    // Keep the payment state and terminal provider mounted, but remeasure labels after Dynamic Type changes.
    <Screen
      key={`${width}:${fontScale}`}
      scroll
      contentStyle={[styles.content, width < 360 && styles.narrow]}
      header={<NavHeader title={t('methods.heading')} onLeadingPress={navigation.goBack} />}
      footer={primary ? (
        <ScreenFooter divider>
          <Button
            size="sm"
            style={styles.action}
            wrapLabel
            label={primary.label}
            icon={width / fontScale < 285 ? undefined : card ? 'contactless' : offerLink ? 'share' : undefined}
            disabled={working || primary.disabled}
            loading={working}
            onPress={primary.press}
          />
        </ScreenFooter>
      ) : cashAction ? <ScreenFooter divider>{cashAction}</ScreenFooter> : undefined}
    >
      <Group tone="tint" spaced>
        <MoneyTotal
          label={step === 'paid' ? (invoice.paidCents ? 'Balance paid' : 'Total paid') : step === 'cashQueued' ? 'Cash awaiting sync'
            : invoice.paidCents ? t('collect.balance') : t('methods.amount')}
          amount={formatAUD(amountCents)}
          detail={local ? t('collect.waiting') : invoice.invoiceNumber}
        />
        {invoice.customerName || invoice.jobTitle ? (
          <View style={styles.identity}>
            {invoice.customerName && fontScale <= 1.3 ? <Avatar name={invoice.customerName} size={44} tone="soft" /> : null}
            <View style={styles.text}>
              {invoice.customerName ? <AppText variant="navTitle" accessibilityRole="header">{invoice.customerName}</AppText> : null}
              {invoice.jobTitle ? <AppText variant="bodySm" tone="muted">{invoice.jobTitle}</AppText> : null}
            </View>
          </View>
        ) : null}
      </Group>
      {offerLink && !card ? cashAction : null}
      <View style={styles.methods}>
        {link && !cash.queued ? (
          <InvoiceLink url={link} readOnly={working || !isConnected} onBack={() => Alert.alert(
            'Switch payment method?',
            'This closes any open Stripe checkout. Your customer can still reopen the invoice link.',
            [{ text: 'Cancel', style: 'cancel' }, { text: 'Switch method', onPress: closeCheckout }],
          )} />
        ) : (
        <View
          style={[styles.status, card && styles.selected]}
          accessible
          accessibilityRole="summary"
          accessibilityState={{ busy: working }}
          accessibilityLabel={[statusHeadline, statusMessage].filter(Boolean).join('. ')}
        >
          <View style={styles.icon}>
            <Icon
              name={step === 'paid' ? 'check' : pending || working || step === 'cashQueued' ? 'clock' : 'contactless'}
              size={24}
              color={colors.ctaTintText}
            />
          </View>
          <View style={styles.text}>
            <AppText variant="navTitle" tone={card ? 'ctaTint' : 'default'}>{statusHeadline}</AppText>
            {statusMessage ? (
              <AppText variant="bodySm" tone={card ? 'ctaTint' : 'muted'}>
                {statusMessage}
              </AppText>
            ) : null}
          </View>
        </View>
        )}
        {isError ? (
          <AppText tone="danger" variant="bodySm">
            {isError}
          </AppText>
        ) : null}
        {card ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('methods.link')}
            onFocus={() => setFocused('link')}
            onBlur={() => setFocused(null)}
            disabled={!profileId || !isConnected}
            onPress={() => openLink()}
            style={({ pressed }) => [styles.method, styles.link, focused === 'link' && styles.focus, pressed && styles.pressed]}
          >
            <Icon name="share" size={21} color={colors.accentText} />
            <AppText variant="bodyStrong" style={styles.text}>{t('methods.link')}</AppText>
            <Icon name="chevronRight" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
        {card ? cashAction : null}
        {step === 'cashQueued' && (
          <Button label={t('fieldInvoice.viewSync')} variant="secondary" size="sm" wrapLabel style={styles.action}
            onPress={() => navigation.navigate?.('Profile', { screen: 'SyncHealth', initial: false })} />
        )}
        {step === 'resumable' && !cash.queued ? (
          <Button
            label={t('methods.resume')}
            size="sm"
            style={styles.action}
            wrapLabel
            variant="secondary"
            disabled={!profileId || !!reason}
            onPress={beginCard}
          />
        ) : null}
      </View>
      {step === 'paid' ? (
        <View>
          <ListGroup>
            <ListRow title={paidMethod === 'cash' ? 'Cash received' : 'Amount paid'} value={formatAUD(amountCents)} />
            {gstCents != null && !invoice.paidCents ? <ListRow title="GST included" value={formatAUD(gstCents)} /> : null}
            {paidMethod ? <ListRow
              title="Card fee"
              value={paidMethod === 'cash' ? '$0.00' : 'Charged by Stripe'}
              valueTone={paidMethod === 'cash' ? 'accent' : 'muted'}
            /> : null}
            <ListRow title="Counted in" value="Earnings and tax report" divider={false} />
          </ListGroup>
          <Button label="Share receipt" icon="share" variant="text" wrapLabel
            disabled={!isConnected} onPress={() => shareInvoiceLink(invoiceId, true)} />
        </View>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  identity: {
    flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingVertical: t.space.sm,
    borderTopWidth: 1, borderColor: t.colors.hairline,
  },
  narrow: { paddingHorizontal: t.space.m },
  content: { gap: t.space.sm, paddingVertical: t.space.m },
  methods: { gap: t.space.xs },
  status: { backgroundColor: t.colors.fill, borderRadius: t.radius.card, paddingHorizontal: t.space.sm, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingVertical: t.space.s },
  selected: {
    backgroundColor: t.colors.ctaTint, borderWidth: 1, borderColor: t.colors.accentText,
    borderRadius: t.radius.control, padding: t.space.sm,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.ctaTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: t.space.xs },
  action: { minHeight: 48 },
  method: {
    borderRadius: t.radius.card, borderColor: t.colors.hairline, borderWidth: 1,
    minHeight: 52, paddingHorizontal: t.space.sm, paddingVertical: t.space.sm,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space.sm,
  },
  focus: { outlineWidth: 2, outlineColor: t.colors.accentText },
  link: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  primaryCash: { backgroundColor: t.colors.accent, borderRadius: t.radius.control },
  primaryInk: { color: t.colors.onAccent, textAlign: 'center', flexShrink: 1 },
  pressed: { opacity: 0.85 },
}))
