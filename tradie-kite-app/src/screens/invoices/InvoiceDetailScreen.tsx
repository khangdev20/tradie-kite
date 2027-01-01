import type { TFunction } from 'i18next'
import { i18n, useAppTranslation } from '../../i18n'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Alert, AppState, Linking, Platform, Pressable, Share, View, useWindowDimensions } from 'react-native'
import { differenceInCalendarDays, format } from 'date-fns'
import {
  AppText,
  Avatar,
  Banner,
  Button,
  Icon,
  IconButton,
  NavHeader,
  Screen,
  ScreenFooter,
  SkeletonList,
  makeStyles,
  type StatusTone,
} from '@tradiemate/ui-native'
import { clearCashReview, paymentParams, useCashConfirmation } from './cashPayment'
import { CashTimeReview } from './CashTimeReview'
import { invoiceDate } from './invoiceDateLine'
import { InvoiceTotalCard } from './InvoiceTotalCard'
import { invoiceBalance } from './invoiceBalance'
import { shareInvoiceLink, type ShareOutcome } from './InvoiceLink'
import { useInvoiceScrollDivider } from './useInvoiceScrollDivider'
import { InvoiceShortcuts, type InvoiceAction } from './InvoiceShortcuts'
import api from '../../services/apiService'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { saveSnapshot, snapshot, snapshotOwner } from '../../offline/snapshots'
import { useNetworkState } from '../../hooks/useNetworkState'
import { ActionSheet } from '../../components/shared/ActionSheet'
import { formatAUD, lineAmountCents } from '../../utils/gst'

export interface InvoiceLineItem {
  id: string
  description: string
  qty: string | number
  unitPriceCents: number
  lineTotalCents: number
  unit?: string
}

export interface InvoiceSummary {
  id: string
  invoiceNumber: string
  status: 'DRAFT' | 'SENT' | 'PAID' | 'VOID' | 'OVERDUE'
  subtotalCents: number
  gstCents: number
  gstRegisteredAtIssue?: boolean | null
  totalCents: number
  paidCents?: number
  jobId: string | null
  customerId?: string | null
  customerName?: string | null
  customerPhone?: string | null
  customerEmail?: string | null
  jobTitle?: string | null
  createdAt: string
  timeZone?: string
  overdueDays?: number | null
  dueAt: string | null
  sentAt?: string | null
  paidAt: string | null
  paymentMethod?: string | null
  notes?: string | null
  /** Returned by GET /invoices; null until the customer has signed. */
  signedAt?: string | null
}

export interface InvoiceDetailPayload extends InvoiceSummary {
  items?: InvoiceLineItem[]
  customer?: { id: string; name: string; phone: string | null; email: string | null } | null
  job?: { id: string; title: string; status: string | null } | null
}

export const INVOICE_STATUS_TONES: Record<InvoiceSummary['status'], StatusTone> = {
  PAID: 'positive',
  SENT: 'warning',
  DRAFT: 'neutral',
  OVERDUE: 'danger',
  VOID: 'neutral',
}

/** The invoice list leads with the day count. All views use the same calendar days. */
export function invoiceStatusDisplay(
  invoice: Pick<InvoiceSummary, 'status' | 'dueAt' | 'overdueDays' | 'timeZone'>,
  now: Date = new Date(),
  t: TFunction = i18n.t,
  placement: 'default' | 'list' = 'default',
): { label: string; tone: StatusTone } {
  const tone = INVOICE_STATUS_TONES[invoice.status] ?? 'neutral'
  switch (invoice.status) {
    case 'OVERDUE': {
      // Keep the last synced count offline. Only older snapshots need a local fallback.
      const days = invoice.overdueDays === undefined && invoice.dueAt
        ? differenceInCalendarDays(invoiceDate(now, invoice.timeZone), invoiceDate(invoice.dueAt, invoice.timeZone))
        : invoice.overdueDays ?? 0
      const key = placement === 'list' ? 'invoices.daysOverdue' : 'invoices.days'
      return { label: days > 0 ? t(key, { count: days }) : t('invoices.overdue'), tone }
    }
    case 'SENT':
      return { label: t('invoices.awaiting'), tone }
    case 'PAID':
      return { label: t('invoices.paid'), tone }
    case 'DRAFT':
      return { label: t('invoices.draft'), tone }
    case 'VOID':
      return { label: t('shortcuts.voided'), tone }
    default:
      return { label: String(invoice.status), tone: 'neutral' }
  }
}

function formatQty(qty: string | number): string {
  const n = typeof qty === 'number' ? qty : parseFloat(qty)
  if (!Number.isFinite(n)) return String(qty)
  return String(n)
}

type ManualMethod = 'CASH' | 'BANK_TRANSFER'
const METHOD_WORDS: Record<ManualMethod, string> = { CASH: 'cash', BANK_TRANSFER: 'bank transfer' }
const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Cash',
  BANK_TRANSFER: 'Bank transfer',
  CARD: 'Card',
  STRIPE_CARD: 'Card',
  TAP_TO_PAY: 'Tap to Pay',
  STRIPE_TAP_TO_PAY: 'Tap to Pay',
  STRIPE_LINK: 'Online card',
  SQUARE: 'Square',
}

export function InvoiceDetailScreen({ navigation, route }: any) {
  const styles = useStyles()
  const { t } = useAppTranslation()
  const { queue = [], resolveId } = useOfflineQueue()
  const [awaitingCashCheck, setAwaitingCashCheck] = useState(route.params.checkCash === true)
  const mustRecheck = useRef(false)
  const readVersion = useRef(0)
  const canAct = useRef(false)
  const openSync = () => navigation.navigate('Profile', { screen: 'SyncHealth', initial: false })
  const id = resolveId?.(route.params.invoice.id) ?? route.params.invoice.id
  const localDraft = queue.find(item => item.action === 'CREATE_INVOICE' && item.payload.invoiceId === id)
  const { onScroll, divider } = useInvoiceScrollDivider()
  const [invoice, setInvoice] = useState<InvoiceSummary>(route.params.invoice)
  const day = (iso: string) => format(invoiceDate(iso, invoice.timeZone), 'd MMM yyyy')
  const [items, setItems] = useState<InvoiceLineItem[]>(route.params.invoice.items ?? [])
  const [loadingDetail, setLoadingDetail] = useState(true)
  const [openingPdf, setOpeningPdf] = useState(false)
  const [sending, setSending] = useState(false)
  const sharing = useRef(false)
  const [shareOutcome, setShareOutcome] = useState(() => snapshot<ShareOutcome>('share-outcome:' + id))
  const [issueUnknown, setIssueUnknown] = useState(() =>
    invoice.status === 'DRAFT' && (!!shareOutcome || !!snapshot('issue-review:' + id)))
  const issued = useRef(!!shareOutcome || invoice.status === 'SENT' || invoice.status === 'OVERDUE')
  const [voiding, setVoiding] = useState(false)
  const [sheet, setSheet] = useState<'method' | 'more' | null>(null)
  const methodButton = useRef<View>(null)
  const moreButton = useRef<View>(null)
  const restoreFocus = useRef<React.RefObject<View | null> | null>(null)
  const [markingPaid, setMarkingPaid] = useState(false)
  const [xeroConnected, setXeroConnected] = useState(false)
  const { isConnected } = useNetworkState()
  const local = id.startsWith('local-invoice-')
  const offline = isConnected === false || local
  const { fontScale, width } = useWindowDimensions()

  // Only cancellation returns to the trigger. Selecting an option may open a confirmation.
  const dismissSheet = useCallback(() => {
    restoreFocus.current = sheet === 'method' ? methodButton : moreButton
    setSheet(null)
  }, [sheet])

  useEffect(() => {
    if (sheet) {
      // Escape can dismiss the Android dialog without onRequestClose. Clear the hidden
      // sheet on activity focus so it cannot intercept the next tap.
      if (Platform.OS !== 'android') return
      const subscription = AppState.addEventListener('focus', dismissSheet)
      return () => subscription.remove()
    }
    const target = restoreFocus.current
    restoreFocus.current = null
    if (!target) return
    // TalkBack first restores window focus after the native dialog closes.
    // Returning focus earlier lets it override the trigger with the header's Back button.
    const timer = setTimeout(() => {
      if (target.current) {
        target.current.focus()
        AccessibilityInfo.sendAccessibilityEvent(target.current, 'focus')
      }
    }, Platform.OS === 'android' ? 650 : 300)
    return () => clearTimeout(timer)
  }, [sheet, dismissSheet])

  const refresh = useCallback(
    async (allowListFallback = false) => {
      const owner = snapshotOwner()
      const version = ++readVersion.current
      const current = () => version === readVersion.current && owner === snapshotOwner()
      try {
        if (localDraft) {
          setItems(localDraft.payload.items.map((line: InvoiceLineItem & { quantity: number }, index: number) => ({
            ...line, id: String(index), qty: line.quantity, lineTotalCents: lineAmountCents(line.quantity, line.unitPriceCents),
          })))
          return
        }
        if (id.startsWith('local-invoice-')) return
        let fromCache = false
        let detailRes: { success?: boolean; data?: InvoiceDetailPayload } | undefined
        try {
          detailRes = (await api.get(`/invoices/${id}`)) as any
        } catch {
          fromCache = true
          detailRes = { success: true, data: snapshot<InvoiceDetailPayload>('invoice:' + id) }
        }
        if (!current()) return
        if (detailRes?.success && detailRes.data && detailRes.data.id === id) {
          const d = detailRes.data
          // A stale draft must not reopen /send after a successful issue.
          if (issued.current && d.status === 'DRAFT') return
          if (!fromCache) {
            clearCashReview(paymentParams(d).profileId, d.id)
            // A read while cash is still queued cannot acknowledge the later payment.
            if (!mustRecheck.current) setAwaitingCashCheck(false)
            if (snapshot('issue-review:' + id)) saveSnapshot(owner, 'issue-review:' + id, false)
            setIssueUnknown(false)
            if (d.status === 'SENT' || d.status === 'OVERDUE') issued.current = true
          }
          saveSnapshot(owner, 'invoice:' + id, d)
          setInvoice((prev) => ({
            ...prev,
            ...d,
            customerName: d.customer?.name ?? d.customerName ?? prev.customerName,
            customerPhone: d.customer?.phone ?? d.customerPhone ?? prev.customerPhone,
            customerEmail: d.customer?.email ?? d.customerEmail ?? prev.customerEmail,
            jobTitle: d.job?.title ?? d.jobTitle ?? prev.jobTitle,
          }))
          if (Array.isArray(d.items)) setItems(d.items)
          return
        }
        if (!allowListFallback) return
        // Fallback for older servers or unit test stubs that only mock GET /invoices.
        let res: any
        try {
          res = await api.get('/invoices')
        } catch {
          res = undefined
        }
        const fresh = res?.data?.invoices?.find((item: InvoiceSummary) => item.id === id)
        if (fresh && current() && !(issued.current && fresh.status === 'DRAFT')) {
          if (!mustRecheck.current) setAwaitingCashCheck(false)
          setInvoice((prev) => ({ ...prev, ...fresh }))
        }
      } finally {
        if (current()) setLoadingDetail(false)
      }
    },
    [id, localDraft],
  )

  // Load full invoice details (line items, customer, job) on mount and when returning from Payment/Signature.
  useEffect(() => {
    refresh(false)
    return navigation.addListener?.('focus', () => {
      refresh(true)
    })
  }, [navigation, refresh])

  // "Syncs to Xero when paid" is only true when Xero is connected (GET /integrations/xero/status).
  useEffect(() => {
    if (offline) return
    let alive = true
    const load = async () => {
      try {
        const res = (await api.get('/integrations/xero/status')) as any
        if (alive) setXeroConnected(res?.data?.isConnected === true)
      } catch {
        // Unknown status: leave the Xero line hidden.
      }
    }
    load()
    return () => {
      alive = false
    }
  }, [offline])

  const balance = invoiceBalance(invoice)
  const markPaid = async (method: 'BANK_TRANSFER') => {
    if (!canAct.current) return
    setMarkingPaid(true)
    try {
      const res = (await api.patch(`/invoices/${invoice.id}/paid`, {
        paymentMethod: method, expectedAmountCents: balance,
      })) as any
      setInvoice((current) => ({ ...current, status: res.data.status, paymentMethod: method }))
      if (res.data.alreadyPaid) Alert.alert('Already paid', 'This invoice was already paid.')
      else AccessibilityInfo.announceForAccessibility(`${invoice.invoiceNumber} marked as paid.`)
      await refresh(true)
    } catch (err: any) {
      if (err?.code === 'INVOICE_BALANCE_CHANGED' || err?.code === 'INVOICE_NOT_PAYABLE') {
        Alert.alert(t('collect.check'), t('collect.balanceChanged'))
        await refresh(false)
        return
      }
      const msg = err?.message || 'Please try again.'
      AccessibilityInfo.announceForAccessibility(`Couldn’t mark as paid. ${msg}`)
      Alert.alert('Couldn’t mark as paid', msg)
    } finally {
      setMarkingPaid(false)
    }
  }

  const cash = useCashConfirmation({
    invoice: paymentParams(invoice), mode: 'detail',
    ready: () => isConnected === true && !localDraft && invoice.id === id && !markingPaid && !sending && !voiding,
    trigger: methodButton,
    onReview: () => { refresh(false) },
    onPaid: alreadyPaid => {
      setInvoice(current => ({ ...current, status: 'PAID', ...(!alreadyPaid && { paymentMethod: 'CASH' }) }))
      if (alreadyPaid) Alert.alert('Already paid', 'This invoice was already paid.')
      else AccessibilityInfo.announceForAccessibility(`${invoice.invoiceNumber} marked as paid.`)
      refresh(true)
    },
  })

  // Initial navigation already triggers refresh. Re-read on queue removal or reconnection,
  // keeping the lock until the detail or a server list confirms the invoice state.
  useEffect(() => {
    if (cash.queued) {
      mustRecheck.current = true
      setAwaitingCashCheck(true)
      setSheet(null)
    } else if (awaitingCashCheck && !isConnected) {
      mustRecheck.current = true
    } else if (mustRecheck.current && isConnected) {
      mustRecheck.current = false
      setAwaitingCashCheck(true)
      refresh(true)
    }
  }, [cash.queued, awaitingCashCheck, isConnected, refresh])

  const confirmMarkPaid = (method: ManualMethod) => {
    setSheet(null)
    if (method === 'CASH') return cash.confirm()
    Alert.alert(
      'Mark as paid?',
      `Mark ${invoice.invoiceNumber} (${formatAUD(balance)}) as paid by ${METHOD_WORDS[method]}? You can’t undo this in the app.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Mark as paid', onPress: () => markPaid(method) },
      ],
    )
  }

  const shareIssued = async (issue: boolean) => {
    if (offline || sharing.current || !canAct.current || issue !== (invoice.status === 'DRAFT')) return
    const owner = snapshotOwner()
    const active = () => owner === snapshotOwner() && canAct.current && navigation.isFocused?.() !== false
    const remember = (result: ShareOutcome) => {
      setShareOutcome(result)
      saveSnapshot(owner, 'share-outcome:' + id, result)
    }
    sharing.current = true
    setSending(true)
    try {
      if (issue) {
        saveSnapshot(owner, 'issue-review:' + id, true)
        const res = (await api.patch(`/invoices/${invoice.id}/send`)) as any
        if (!active()) return
        const d = res?.data
        if ((d?.invoiceId && d.invoiceId !== invoice.id) || !['SENT', 'OVERDUE'].includes(d?.status)) {
          throw new Error('Issue status unknown')
        }
        issued.current = true
        saveSnapshot(owner, 'issue-review:' + id, false)
        setInvoice(current => ({
          ...current, status: d.status, sentAt: d.sentAt ?? current.sentAt, dueAt: d.dueAt ?? null,
          timeZone: d.timeZone ?? current.timeZone, overdueDays: d.overdueDays,
        }))
        remember('unconfirmed')
        AccessibilityInfo.announceForAccessibility(t('fieldInvoice.issueAnnouncement', { number: invoice.invoiceNumber }))
      }
      const outcome = await shareInvoiceLink(invoice.id, false, active)
      if (outcome && active()) remember(outcome)
    } catch {
      // A lost /send response may mean the server has already set the due date.
      if (active()) {
        setShareOutcome('unconfirmed')
        setIssueUnknown(true)
      }
    } finally {
      if (issue && owner === snapshotOwner()) await refresh(false)
      sharing.current = false
      setSending(false)
    }
  }

  const shareSummary = async () => {
    setSheet(null)
    if (invoice.status === 'PAID') {
      await shareInvoiceLink(invoice.id, true)
      return
    }
    if (invoice.status === 'SENT' || invoice.status === 'OVERDUE') return shareIssued(false)
    const statusText = invoiceStatusDisplay(invoice).label
    const dueLine = invoice.status !== 'DRAFT' && invoice.dueAt ? ` (due ${day(invoice.dueAt)})` : ''
    const greeting = invoice.customerName ? `Hi ${invoice.customerName.split(/\s+/)[0]}, ` : ''
    const message = `${greeting}here is your invoice ${invoice.invoiceNumber} for ${formatAUD(invoice.totalCents)}${dueLine} — ${statusText}.`
    try {
      await Share.share({ message })
    } catch {
      Alert.alert('Could not open sharing', 'Please try again.')
    }
  }

  const voidInvoice = async () => {
    if (!canAct.current) return
    setVoiding(true)
    try {
      const res = (await api.patch(`/invoices/${invoice.id}/void`)) as any
      if (res?.data?.status) {
        setInvoice((current) => ({ ...current, status: res.data.status }))
        AccessibilityInfo.announceForAccessibility(`${invoice.invoiceNumber} voided.`)
      }
      await refresh(true)
    } catch (err: any) {
      Alert.alert('Couldn’t void invoice', err?.message || 'Please try again.')
    } finally {
      setVoiding(false)
    }
  }

  const confirmVoid = () => {
    setSheet(null)
    Alert.alert(
      'Void invoice?',
      `Void ${invoice.invoiceNumber} (${formatAUD(invoice.totalCents)})? Voided invoices are kept for records and can’t be collected.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Void invoice', style: 'destructive', onPress: voidInvoice },
      ],
    )
  }

  const viewPdf = async () => {
    setOpeningPdf(true)
    try {
      const res = (await api.get(`/invoices/${invoice.id}/pdf`)) as any
      const url: string = res.data.pdfUrl ?? ''
      // Without file storage the server answers with a file:// path that is not on this phone.
      if (!/^https?:/.test(url)) throw new Error('The PDF is not available yet.')
      await Linking.openURL(url)
    } catch (error) {
      Alert.alert('Could not open the PDF', error instanceof Error ? error.message : 'Please try again.')
    } finally {
      setOpeningPdf(false)
    }
  }

  const cashQueued = cash.queued || awaitingCashCheck
  const unpaid = invoice.status !== 'PAID' && invoice.status !== 'VOID'
  const isDraft = invoice.status === 'DRAFT'
  const canCollect = balance > 0 && !cashQueued && !issueUnknown && invoice.id === id && (!local || !!localDraft)
  React.useLayoutEffect(() => {
    canAct.current = canCollect
    return () => { canAct.current = false }
  }, [canCollect])
  const canSign = canCollect && !invoice.signedAt && !cash.signatureQueued
  const status = invoiceStatusDisplay(invoice)
  const largeText = fontScale > 1.3
  const stackContact = largeText || width < 360
  const busy = sending || markingPaid || voiding || cash.busy
  const pdf: InvoiceAction = {
    label: 'View PDF', icon: 'document', disabled: local || invoice.id !== id, loading: openingPdf, onPress: viewPdf,
  }
  const collect: InvoiceAction = {
    label: 'Collect payment',
    icon: 'card',
    disabled: busy,
    onPress: () => navigation.navigate('Payment', paymentParams(invoice)),
  }
  const send: InvoiceAction = {
    label: 'Send invoice',
    icon: 'share',
    disabled: offline || busy,
    loading: sending,
    accessibilityHint: offline ? 'Connect to send this invoice' : 'Issues this invoice and opens sharing for a private customer link',
    onPress: () => shareIssued(true),
  }
  const sync: InvoiceAction = cash.queued
    ? { label: t('fieldInvoice.viewSync'), icon: 'sync', onPress: openSync }
    : { label: t('fieldInvoice.cashCheck'), icon: 'sync', disabled: offline, onPress: () => refresh(true) }
  const reconcile: InvoiceAction = {
    label: t('fieldInvoice.checkInvoice'), icon: 'sync', disabled: offline || busy, onPress: () => refresh(false),
  }
  const primary = issueUnknown && !cashQueued ? reconcile : !canCollect ? pdf : isDraft && !offline ? send : collect
  const shortcuts: InvoiceAction[] = []
  if (canSign) {
    shortcuts.push({
      label: 'Get signature',
      icon: 'pen',
      disabled: busy,
      accessibilityHint: 'Opens the signature pad for the customer',
      onPress: () => navigation.navigate('Signature', {
        ...paymentParams(invoice),
        ...(items.length > 0 && { items: items.map(item => ({
          description: item.description, quantity: Number(item.qty), amountCents: item.lineTotalCents,
        })) }),
      }),
    })
  }
  if (canCollect && !cash.signatureQueued) {
    shortcuts.push({
      label: 'Mark as paid',
      buttonRef: methodButton,
      icon: 'checkCircle',
      accessibilityLabel: `Mark ${invoice.invoiceNumber} as paid`,
      accessibilityHint: offline ? 'Connect to record a payment' : 'Records cash or a bank transfer',
      disabled: offline || busy,
      loading: markingPaid || cash.busy,
      onPress: () => setSheet('method'),
    })
  }

  const total = formatAUD(invoice.totalCents)
  const partiallyPaid = unpaid && (invoice.paidCents ?? 0) > 0
  const totals: Array<[string, string]> = [
    ['Subtotal', formatAUD(invoice.subtotalCents)],
    [(invoice.gstRegisteredAtIssue ?? invoice.gstCents > 0) ? 'GST (10%)' : 'GST', formatAUD(invoice.gstCents)],
  ]
  const details: Array<[string, string]> = [
    ['Created', day(invoice.createdAt)],
    ...(invoice.sentAt ? [[t('fieldInvoice.issued'), day(invoice.sentAt)] as [string, string]] : []),
    ...(invoice.paidAt ? [['Paid on', day(invoice.paidAt)] as [string, string]] : []),
    ...(invoice.paymentMethod
      ? [['Method', PAYMENT_METHOD_LABELS[invoice.paymentMethod] ?? invoice.paymentMethod] as [string, string]]
      : []),
  ]

  const dateColumns = details.length === 2 && !invoice.paymentMethod && width >= 380 * fontScale
  const contact = invoice.customerPhone ?? invoice.customerEmail
  const hasContext = !!(invoice.customerName || invoice.jobId)

  return (
    // Remeasure text when iOS Dynamic Type changes while the invoice is open.
    <Screen
      key={fontScale}
      scroll
      onScroll={onScroll}
      contentStyle={styles.content}
      header={
        <View>
          <NavHeader
            title="Invoice"
            divider={false}
            onLeadingPress={() => navigation.goBack()}
            right={
              <Pressable
                ref={moreButton}
                accessibilityRole="button"
                accessibilityLabel="More invoice actions"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                style={({ pressed }) => [styles.moreButton, (pressed || busy) && styles.pressed]}
                onPress={() => setSheet('more')}
              >
                <Icon name="more" />
              </Pressable>
            }
          />
          {divider}
        </View>
      }
      footer={
        <ScreenFooter>
          <Button key={primary.label} {...primary} size="md" wrapLabel style={styles.primary} />
        </ScreenFooter>
      }
    >
      <View style={styles.receipt}>
        <InvoiceTotalCard
          due={!isDraft && invoice.dueAt ? day(invoice.dueAt) : undefined}
          number={invoice.invoiceNumber}
          status={status}
          total={partiallyPaid ? formatAUD(balance) : total}
          balanceLabel={partiallyPaid ? t('collect.balance') : undefined}
          syncsToXero={unpaid && xeroConnected}
        />

        {cash.timeReview && invoice.id === id ? (
          <CashTimeReview key={cash.timeReview.id} item={cash.timeReview} invoice={paymentParams(invoice)}
            offline={offline} onRefresh={() => refresh(true)} />
        ) : unpaid && cashQueued ? (
          <>
            <Banner title={t(cash.queued ? 'fieldInvoice.cashQueued' : 'fieldInvoice.cashCheck')} message={t('fieldInvoice.cashNotice')} />
            <Button {...sync} variant="secondary" size="sm" wrapLabel style={styles.primary} />
          </>
        ) : null}

        {!cashQueued && issueUnknown ? (
          <AppText variant="label" accessibilityRole="alert">{t('fieldInvoice.issueUnknown')}</AppText>
        ) : canCollect && !isDraft && shareOutcome ? (
          <View style={styles.receipt}>
            <AppText variant="label" accessibilityLiveRegion="polite">{t(`fieldInvoice.${shareOutcome}`)}</AppText>
            <Button label={t('fieldInvoice.shareAgain')} icon="share" size="sm" variant="secondary" wrapLabel
              style={styles.primary} disabled={offline || busy} onPress={() => shareIssued(false)} />
          </View>
        ) : null}

        {hasContext ? (
          <View style={styles.contextCard}>
            {invoice.customerName ? (
              <View style={[styles.contact, !stackContact && styles.inlineContact]}>
                <Pressable
                  accessibilityRole={invoice.customerId ? 'button' : 'text'}
                  accessibilityHint={invoice.customerId ? 'Opens customer details' : undefined}
                  disabled={!invoice.customerId}
                  style={({ pressed }) => [styles.customer, !stackContact && styles.flex, pressed && styles.pressed]}
                  onPress={() => navigation.navigate('Profile', {
                    screen: 'CustomerDetail',
                    initial: false,
                    params: { customerId: invoice.customerId },
                  })}
                >
                  {!largeText ? <Avatar name={invoice.customerName} size={44} tone="soft" /> : null}
                  <View style={styles.flex}>
                    <AppText variant="navTitle">{invoice.customerName}</AppText>
                    {contact ? <AppText variant="label" tone="muted">{contact}</AppText> : null}
                  </View>
                </Pressable>
                {invoice.customerPhone ? (
                  <View style={styles.quickContact}>
                    <IconButton
                      icon="phone"
                      style={styles.contactButton}
                      accessibilityLabel={`Call ${invoice.customerName}`}
                      onPress={() => Linking.openURL(`tel:${invoice.customerPhone}`)}
                    />
                    <IconButton
                      icon="message"
                      style={styles.contactButton}
                      accessibilityLabel={`Message ${invoice.customerName}`}
                      onPress={() => Linking.openURL(`sms:${invoice.customerPhone}`)}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
            {invoice.jobId ? (
              <Pressable
                accessibilityRole="button"
                accessibilityHint="View job details"
                style={({ pressed }) => [styles.job, pressed && styles.pressed]}
                onPress={() => navigation.navigate('JobDetail', { jobId: invoice.jobId })}
              >
                <Icon name="briefcase" size={18} />
                <AppText variant="bodySm" weight="500" style={styles.flex}>{invoice.jobTitle ?? 'Linked job'}</AppText>
                <Icon name="chevronRight" size={18} />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View style={styles.itemsCard}>
          <View style={[styles.row, !canCollect && styles.headingInset]}>
            <View style={styles.itemHeading}>
              <AppText variant="navTitle" accessibilityRole="header">
                {loadingDetail || items.length ? 'Line items' : 'Summary'}
              </AppText>
              {!loadingDetail && items.length > 0 ? (
                <AppText
                  variant="caption"
                  weight="600"
                  tone="muted"
                  accessibilityLabel={`${items.length} ${items.length === 1 ? 'item' : 'items'}`}
                >
                  {items.length}
                </AppText>
              ) : null}
            </View>
            {canCollect ? <Button {...pdf} variant="text" size="sm" wrapLabel style={styles.pdf} /> : null}
          </View>
          {loadingDetail ? <SkeletonList rows={2} accessibilityLabel="Loading line items" /> : null}
          {items.map((item) => (
            <View
              key={item.id}
              accessible
              accessibilityLabel={`${item.description}, ${formatQty(item.qty)} × ${formatAUD(item.unitPriceCents)}, ${formatAUD(item.lineTotalCents)}`}
              style={largeText ? styles.stackedLine : [styles.row, styles.lineRow]}
            >
              <View style={!largeText && styles.item}>
                <AppText variant="bodyStrong">{item.description}</AppText>
                <AppText variant="label" tone="muted">
                  {formatQty(item.qty)} × {formatAUD(item.unitPriceCents)}
                </AppText>
              </View>
              <AppText variant="navTitle" tabular align="right" style={styles.price}>{formatAUD(item.lineTotalCents)}</AppText>
            </View>
          ))}
          <View style={styles.summary}>
            {totals.map(([title, value]) => (
              <View key={title} accessible accessibilityLabel={`${title}, ${value}`} style={styles.row}>
                <AppText variant="bodySm">{title}</AppText>
                <AppText variant="bodySm" weight="500" tabular align="right" style={styles.price}>{value}</AppText>
              </View>
            ))}
            <View accessible accessibilityLabel={`Invoice total, ${total}`} style={[styles.row, styles.grandTotal]}>
              <AppText variant="navTitle">Total</AppText>
              <AppText variant="stat" weight="600" tabular align="right" style={styles.price}>{total}</AppText>
            </View>
            {partiallyPaid && invoice.paidCents != null ? (
              <View accessible style={styles.row}>
                <AppText variant="bodySm">{t('collect.received')}</AppText>
                <AppText variant="bodySm" tabular style={styles.price}>{formatAUD(invoice.paidCents)}</AppText>
              </View>
            ) : null}
            <View style={[styles.rule, styles.details, dateColumns && styles.row]}>
              {details.map(([title, value]) => (
                <View key={title} accessible accessibilityLabel={`${title}, ${value}`} style={dateColumns ? styles.dateColumn : styles.row}>
                  <AppText variant={dateColumns ? 'caption' : 'bodySm'} tone="muted">{title}</AppText>
                  <AppText variant={dateColumns ? 'label' : 'bodySm'} weight="500">{value}</AppText>
                </View>
              ))}
            </View>
          </View>
        </View>
      </View>

      {shortcuts.length > 0 ? <InvoiceShortcuts compact actions={shortcuts} /> : null}
      {canCollect && isDraft && !offline ? (
        <Button {...collect} variant="secondary" size="sm" wrapLabel style={styles.draftCollect} />
      ) : null}
      {canCollect && offline ? (
        <AppText variant="caption" tone="muted" align="center">
          Connect to record a payment
        </AppText>
      ) : null}

      <ActionSheet
        visible={sheet === 'method' && canCollect && !cash.signatureQueued}
        title="How was it paid?"
        subtitle="Manual payments can’t be undone in the app"
        options={[
          {
            label: 'Cash',
            accessibilityLabel: 'Cash',
            description: 'Record cash received on site',
            icon: 'cash',
            onPress: () => confirmMarkPaid('CASH'),
          },
          {
            label: 'Bank transfer',
            accessibilityLabel: 'Bank transfer',
            description: 'Record EFT or direct deposit',
            icon: 'bank',
            onPress: () => confirmMarkPaid('BANK_TRANSFER'),
          },
        ]}
        onClose={dismissSheet}
      />

      <ActionSheet
        visible={sheet === 'more'}
        title={invoice.invoiceNumber}
        options={unpaid && cashQueued ? [
          { ...sync, onPress: () => { setSheet(null); sync.onPress() } },
        ] : issueUnknown ? [
          { ...reconcile, onPress: () => { setSheet(null); reconcile.onPress() } },
        ] : [
          {
            label: invoice.status === 'PAID' ? 'Share receipt' : unpaid && !isDraft ? 'Share payment reminder' : 'Share invoice summary',
            description: isDraft || invoice.status === 'VOID' ? 'Share details only' : 'Private link, valid for 30 days',
            icon: 'share',
            onPress: shareSummary,
          },
          ...(canCollect && !partiallyPaid && !offline
            ? [
                {
                  label: 'Void invoice',
                  accessibilityLabel: 'Void invoice',
                  description: 'Cancel this unpaid invoice for your records',
                  icon: 'trash' as const,
                  onPress: confirmVoid,
                },
              ]
            : []),
        ]}
        onClose={dismissSheet}
      />
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.sm, paddingTop: t.space.sm, paddingBottom: t.space.s },
  primary: { minHeight: 48, paddingHorizontal: t.space.s },
  moreButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  receipt: { gap: t.space.s },
  contextCard: { gap: t.space.xs },
  contact: { paddingVertical: t.space.xs, gap: t.space.s },
  inlineContact: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  customer: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  flex: { flex: 1 },
  quickContact: { flexDirection: 'row', gap: t.space.s },
  contactButton: {
    width: 48,
    height: 48,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.ctaTint,
  },
  job: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: t.space.s },
  pressed: { opacity: 0.7 },
  itemsCard: {
    borderWidth: 1, borderRadius: t.radius.card, borderColor: t.colors.hairline,
    gap: t.space.s, paddingVertical: t.space.s, paddingHorizontal: t.space.sm,
  },
  rule: { borderTopWidth: 1, borderTopColor: t.colors.hairline },
  headingInset: { paddingTop: t.space.sm },
  lineRow: { alignItems: 'baseline', paddingBottom: t.space.sm, borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  stackedLine: { gap: t.space.xs, paddingBottom: t.space.sm, borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  price: { marginLeft: 'auto', maxWidth: '100%' },
  grandTotal: { marginTop: t.space.xs },
  itemHeading: { flexDirection: 'row', alignItems: 'center', gap: t.space.s, flexWrap: 'wrap' },
  pdf: { minHeight: 48, minWidth: 90 },
  draftCollect: { minHeight: 48, backgroundColor: t.colors.ctaTint },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: t.space.s,
    rowGap: t.space.xxs,
  },
  item: { flexGrow: 1, flexBasis: '50%' },
  summary: { gap: t.space.s },
  details: { paddingTop: t.space.s, gap: t.space.s },
  dateColumn: { gap: t.space.xs },
}))
