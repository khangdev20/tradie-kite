import React, { useCallback, useRef, useState } from 'react'
import { AccessibilityInfo, Alert, View, useWindowDimensions } from 'react-native'
import {
  AppText,
  Button,
  Card,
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
import { useAuthStore } from '../../store/auth.store'
import {
  collectTerminalPayment,
  getConnectionToken,
  readPaymentStatus,
  terminalSdk,
} from '../../services/stripeTerminal'

type Props = {
  route: { params: { invoiceId: string; amountCents: number; gstCents?: number } }
  navigation: { goBack: () => void; popToTop: () => void }
}
type CollectCard = (invoiceId: string, onStatus: (status: string) => void) => Promise<'paid' | 'pending'>

export function PaymentScreen(props: Props) {
  const profileId = useAuthStore((state) => state.profileContext?.activeProfile.id)
  const tokenProvider = useCallback(async () => {
    if (!profileId) throw new Error('An active organisation profile is required.')
    return getConnectionToken(profileId)
  }, [profileId])

  if (!terminalSdk || !profileId) return <PaymentView {...props} profileId={profileId} />

  return (
    <terminalSdk.StripeTerminalProvider key={profileId} tokenProvider={tokenProvider}>
      <TerminalPaymentView {...props} profileId={profileId} />
    </terminalSdk.StripeTerminalProvider>
  )
}

function TerminalPaymentView(props: Props & { profileId: string }) {
  const terminal = terminalSdk!.useStripeTerminal()
  return (
    <PaymentView
      {...props}
      collectCard={(id, onStatus) => collectTerminalPayment(terminal, id, props.profileId, onStatus)}
    />
  )
}

function PaymentView({
  route,
  navigation,
  profileId,
  collectCard,
}: Props & { profileId?: string; collectCard?: CollectCard }) {
  const { amountCents, gstCents } = route.params
  const { isConnected: online } = useNetworkState()
  const { hasEntitlement } = useEntitlements()
  const { addToQueue, resolveId } = useOfflineQueue()
  const invoiceId = resolveId?.(route.params.invoiceId) ?? route.params.invoiceId
  const isConnected = online && !invoiceId.startsWith('local-invoice-')
  const { triggerSuccess } = useHaptics()
  const styles = useStyles()
  const { width } = useWindowDimensions()
  const { colors } = useTheme()
  type Step = 'ready' | 'working' | 'paid' | 'pending' | 'cashQueued'
  const [step, renderStep] = useState<Step>('ready')
  // Lock both methods immediately, including two taps before the next render.
  const currentStep = useRef<Step>('ready')
  const setStep = (next: Step) => {
    currentStep.current = next
    renderStep(next)
  }
  const [paidMethod, setPaidMethod] = useState<'card' | 'cash' | null>(null)
  const [message, setMessage] = useState('')
  const [link, setLink] = useState<string>()

  const announce = (text: string) => {
    setMessage(text)
    AccessibilityInfo.announceForAccessibility(text)
  }

  const showStatus = (status: 'paid' | 'pending' | 'cashQueued', method?: 'card' | 'cash') => {
    setStep(status)
    if (method) setPaidMethod(method)
    if (status === 'paid') triggerSuccess()
    announce(
      status === 'paid'
        ? 'Invoice paid'
        : status === 'cashQueued'
        ? 'Cash payment queued for sync'
        : 'Payment confirmation pending',
    )
  }

  const beginCard = async () => {
    if (!profileId || !collectCard || !isConnected || !['ready', 'pending'].includes(currentStep.current)) return
    if (!hasEntitlement('tapToPayEnabled')) {
      Alert.alert('Tap to Pay is locked', 'Upgrade to a plan with Tap to Pay to collect card payments.')
      return
    }
    setStep('working')
    announce('Preparing Tap to Pay')
    try {
      const status = await collectCard(invoiceId, announce)
      showStatus(status, status === 'paid' ? 'card' : undefined)
    } catch (error) {
      setStep(step === 'pending' ? 'pending' : 'ready')
      announce(error instanceof Error ? error.message : 'Unable to start the card payment.')
    }
  }

  const recordCash = async () => {
    if (!profileId || currentStep.current !== 'ready') return
    if (!isConnected) {
      if (addToQueue('RECORD_CASH_PAYMENT', { invoiceId })) showStatus('cashQueued', 'cash')
      else announce('Open your organisation profile before recording cash offline.')
      return
    }

    setStep('working')
    announce('Recording cash payment')
    try {
      await api.post('/payments/record-cash', { invoiceId }, { headers: { 'X-Expected-Profile-Id': profileId } })
      showStatus('paid', 'cash')
    } catch (error) {
      setStep('ready')
      announce(error instanceof Error ? error.message : 'Could not record cash payment.')
    }
  }

  const openLink = async (issue = false) => {
    if (!profileId || !isConnected || currentStep.current !== 'ready') return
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
    if (status === 'PAID') {
      setLink(undefined)
      showStatus('paid')
    } else {
      setStep('ready')
      announce(status ? 'No payment confirmed yet. Check again before collecting.' : 'Couldn’t check this payment. Try again.')
    }
  }

  const checkPayment = async () => {
    if (!profileId || !isConnected || currentStep.current !== 'pending') return
    setStep('working')
    announce('Checking the payment with Stripe')
    const status = await readPaymentStatus(invoiceId, profileId).catch(() => undefined)
    showStatus(status === 'PAID' ? 'paid' : 'pending', status === 'PAID' ? 'card' : undefined)
  }

  const done = step === 'paid' || step === 'cashQueued'
  const pending = step === 'pending'
  const working = step === 'working'
  const reason = !profileId
    ? 'Open your organisation profile to collect a payment.'
    : !isConnected
    ? 'Tap to Pay needs an internet connection.'
    : !collectCard
    ? 'Tap to Pay is unavailable on this device.'
    : !hasEntitlement('tapToPayEnabled')
    ? 'Your plan does not include Tap to Pay.'
    : ''
  const statusHeadline =
    step === 'paid'
      ? paidMethod === 'cash'
        ? 'Paid in cash'
        : paidMethod === 'card' ? 'Paid by card' : 'Payment confirmed'
      : step === 'cashQueued'
      ? 'Cash payment queued'
      : pending
      ? 'Payment confirmation pending'
      : working
      ? message
      : reason
      ? 'Tap to Pay unavailable'
      : 'Tap to Pay'
  const statusMessage =
    step === 'paid'
      ? "Paid invoices can't be edited. Fix a mistake with a credit note."
      : step === 'cashQueued'
      ? 'We will record the payment when this profile is back online.'
      : pending
      ? !isConnected
        ? 'Reconnect to check this payment.'
        : 'Check the payment before asking the customer to pay again.'
      : working
      ? ''
      : reason || 'Accept a contactless card, phone or watch using this device.'
  const isError = (step === 'ready' && message) || (pending && message !== 'Payment confirmation pending' && message)

  return (
    <Screen
      scroll
      contentStyle={[styles.content, width < 360 && styles.narrow]}
      header={<NavHeader title="Collect payment" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          <Button
            size="sm"
            style={styles.action}
            wrapLabel
            label={done ? 'Done' : working ? message : pending || link ? 'Check payment status' : 'Start Tap to Pay'}
            icon={step === 'ready' && !link ? 'contactless' : undefined}
            disabled={pending || !!link ? !profileId || !isConnected : step === 'ready' && !!reason}
            loading={working}
            onPress={done ? navigation.popToTop : pending ? checkPayment : link ? checkOnline : beginCard}
          />
        </ScreenFooter>
      }
    >
      <MoneyTotal
        label={step === 'paid' ? 'Total paid' : step === 'cashQueued' ? 'Cash awaiting sync' : 'Total to collect'}
        amount={formatAUD(amountCents)}
      />
      <Card tone="surface" style={styles.methods}>
        {link ? (
          <InvoiceLink url={link} readOnly={working || !isConnected} onBack={() => Alert.alert(
            'Switch payment method?',
            'This closes any open Stripe checkout. Your customer can still reopen the invoice link.',
            [{ text: 'Cancel', style: 'cancel' }, { text: 'Switch method', onPress: closeCheckout }],
          )} />
        ) : (
        <View
          style={styles.status}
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
            <AppText variant="navTitle">{statusHeadline}</AppText>
            {statusMessage ? (
              <AppText variant="bodySm" tone="muted">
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
        {step === 'ready' && !link ? (
          <Button label="Payment link or QR" icon="share" variant="secondary" size="sm" wrapLabel
            style={styles.action} disabled={!profileId || !isConnected} onPress={() => openLink()} />
        ) : null}
        {(!link && step === 'ready') || pending ? (
          <Button
            label={pending ? 'Resume Tap to Pay' : 'Record cash payment'}
            size="sm"
            style={styles.action}
            wrapLabel
            variant="secondary"
            disabled={!profileId || (pending && !!reason)}
            onPress={pending ? beginCard : recordCash}
          />
        ) : null}
      </Card>
      {step === 'paid' ? (
        <View>
          <ListGroup>
            <ListRow title={paidMethod === 'cash' ? 'Cash received' : 'Amount paid'} value={formatAUD(amountCents)} />
            {gstCents != null ? <ListRow title="GST included" value={formatAUD(gstCents)} /> : null}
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
  narrow: { paddingHorizontal: t.space.m },
  content: { gap: t.space.sm, paddingVertical: t.space.m },
  methods: { gap: t.space.m, padding: t.space.m },
  status: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.sm },
  icon: {
    width: 44,
    height: 44,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.ctaTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: t.space.xs },
  action: { minHeight: 48 },
}))
