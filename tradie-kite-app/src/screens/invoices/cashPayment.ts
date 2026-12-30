import { useLayoutEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Alert, Platform, type View } from 'react-native'
import type { PaymentParams } from '../../app/navigation/types'
import { useAppTranslation } from '../../i18n'
import { useOfflineQueue, useOfflineQueueStore, type QueueItem } from '../../hooks/useOfflineQueue'
import { snapshotOwner } from '../../offline/snapshots'
import { offlineStorage } from '../../offline/storage'
import { tapToPayLock } from '../../offline/tapToPay'
import api from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'
import { formatAUD } from '../../utils/gst'
import type { InvoiceSummary } from './InvoiceDetailScreen'
import { invoiceBalance, invoiceDisplayAmount } from './invoiceBalance'

// The flag carries no customer data. It is scoped and cleared alongside that account's cache.
const inFlight = new Set<string>()

function reviewKey(profile: string | undefined, id: string) {
  return `${snapshotOwner() ?? profile}cash-review:${id}`
}

export function clearCashReview(profile: string | undefined, id: string) {
  const key = reviewKey(profile, id)
  if (!inFlight.has(key) && offlineStorage.getBoolean(key)) offlineStorage.delete(key)
}

export function paymentParams(invoice: InvoiceSummary): PaymentParams {
  return {
    profileId: useAuthStore.getState?.()?.profileContext?.activeProfile.id,
    invoiceId: invoice.id, amountCents: invoiceDisplayAmount(invoice), gstCents: invoice.gstCents,
    ...(invoice.paidCents && invoiceBalance(invoice) > 0 ? { paidCents: invoice.paidCents } : {}),
    invoiceNumber: invoice.id.startsWith('local-invoice-') ? undefined : invoice.invoiceNumber,
    customerName: invoice.customerName ?? undefined, jobTitle: invoice.jobTitle ?? undefined,
    jobId: invoice.jobId ?? undefined, status: invoice.status,
  }
}

export function identifiable(p: PaymentParams) {
  return !!p.customerName?.trim() && Number.isSafeInteger(p.amountCents) && p.amountCents > 0 &&
    (p.invoiceId.startsWith('local-invoice-') ? !!p.jobTitle?.trim() && !!p.jobId : !!p.invoiceNumber?.trim())
}

export async function readCollection(id: string, profileId: string) {
  const result = await api.get<unknown, { success: boolean; data: InvoiceSummary & { customer?: { name: string } } }>(
    '/invoices/' + id, { headers: { 'X-Expected-Profile-Id': profileId } },
  )
  if (!result?.success || result.data?.id !== id) throw new Error('Invoice unavailable')
  const row = result.data
  return paymentParams({ ...row, customerName: row.customerName ?? row.customer?.name })
}

// Only pass the active profile's filtered queue returned by useOfflineQueue.
export function pendingCashIds(queue: QueueItem[], resolveId?: (id: string) => string) {
  const ids = new Set<string>()
  for (const item of queue) {
    if (item.action !== 'RECORD_CASH_PAYMENT' && !(item.action === 'PAY_INVOICE' && item.payload.paymentMethod === 'CASH')) continue
    const id = item.payload.invoiceId
    ids.add(resolveId?.(id) ?? id)
  }
  return ids
}

type CashRequest = {
  invoice: PaymentParams
  mode: 'queue' | 'collect' | 'detail'
  ready: () => boolean
  onPaid: (alreadyPaid: boolean) => void
  onQueued?: () => void
  onReview: () => void
  trigger: React.RefObject<View | null>
}

export function useCashConfirmation(request: CashRequest) {
  const { t, isChinese } = useAppTranslation()
  const { invoice } = request
  const profile = useAuthStore(state => state.profileContext?.activeProfile.id)
  const { queue = [], addToQueue, resolveId } = useOfflineQueue()
  const id = invoice.invoiceId
  const resolved = resolveId?.(id) ?? id
  const timeReview = queue.find(item => item.cashTimeReview && item.payload.invoiceId === resolved)
  const queued = pendingCashIds(queue, resolveId).has(resolved)
  const signatureQueued = queue.some(item => item.action === 'SAVE_SIGNATURE' &&
    (resolveId?.(item.payload.invoiceId) ?? item.payload.invoiceId) === resolved)
  // Connectivity can return between signing and collecting. Keep the two writes in order.
  const mode = signatureQueued ? 'queue' : request.mode
  const owner = snapshotOwner()
  const key = reviewKey(profile, id)
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  const fingerprint = JSON.stringify([owner, profile, invoice, mode, queued, request.ready()])
  const current = useRef<string | null>(null)
  useLayoutEffect(() => {
    current.current = fingerprint
    return () => { current.current = null }
  }, [fingerprint])

  function confirm() {
    if (!profile || locked.current || !request.ready() || current.current !== fingerprint) return
    const pending = () => queued || inFlight.has(key) || tapToPayLock(profile, id).pending()
    const local = id.startsWith('local-invoice-')
    const draft = local && queue.find(item => item.action === 'CREATE_INVOICE' && item.payload.invoiceId === id)
    const queueState = useOfflineQueueStore?.getState()
    const valid = () => current.current === fingerprint && owner === snapshotOwner() &&
      (!invoice.profileId || invoice.profileId === profile) &&
      (!useAuthStore.getState || useAuthStore.getState().profileContext?.activeProfile.id === profile) &&
      queueState === useOfflineQueueStore?.getState() && !pending() && request.ready() &&
      (!local || (!!draft && draft.payload.jobId === invoice.jobId)) &&
      identifiable(invoice) && !['PAID', 'VOID'].includes(invoice.status ?? '')
    const review = (message = t('collect.changed')) => {
      if (current.current && owner === snapshotOwner()) {
        request.onReview()
        Alert.alert(t('collect.check'), message)
      }
    }
    if (!valid() || offlineStorage.getBoolean(key)) {
      review(pending() ? t('collect.blocked') : t('collect.changed'))
      return
    }
    locked.current = true
    let answered = false
    const cancel = () => {
      if (answered) return
      answered = true
      locked.current = false
      // Wait for the native Alert to give window focus back before moving TalkBack.
      const button = request.trigger.current
      if (button) setTimeout(() => {
        if (current.current !== fingerprint || button !== request.trigger.current || locked.current) return
        button.focus()
        AccessibilityInfo.sendAccessibilityEvent(button, 'focus')
      }, Platform.OS === 'android' ? 650 : 300)
    }
    const submit = async () => {
      if (answered) return
      answered = true
      setBusy(true)
      let writing = false
      try {
        if (!valid()) return review()
        const expectedAmountCents = invoice.amountCents
        if (mode === 'queue') {
          if (!addToQueue('RECORD_CASH_PAYMENT', { invoiceId: id, expectedAmountCents })) return review()
          request.onQueued?.()
          return
        }
        // Recheck the displayed document after the native dialog, before either write.
        const live = await readCollection(id, profile)
        if (!valid() || !identifiable(live) || live.amountCents !== invoice.amountCents ||
            live.invoiceNumber !== invoice.invoiceNumber || live.customerName !== invoice.customerName ||
            (invoice.jobId && live.jobId !== invoice.jobId) ||
            (invoice.status && invoice.status !== live.status) || !['DRAFT', 'SENT', 'OVERDUE'].includes(live.status ?? '') ||
            offlineStorage.getBoolean(key)) return review()
        const options = { headers: { 'X-Expected-Profile-Id': profile } }
        // A process exit or a lost response must not turn the next visit into a blind retry.
        offlineStorage.set(key, true)
        inFlight.add(key)
        writing = true
        type Recorded = { success: boolean; data: { invoiceId: string; status: string; alreadyPaid?: boolean } }
        const result = mode === 'detail'
          ? await api.patch<unknown, Recorded>('/invoices/' + id + '/paid', { paymentMethod: 'CASH', expectedAmountCents }, options)
          : await api.post<unknown, Recorded>('/payments/record-cash', { invoiceId: id, expectedAmountCents }, options)
        if (!result?.success || result.data?.invoiceId !== id || result.data.status !== 'PAID') return review(t('collect.unknown'))
        offlineStorage.delete(key)
        if (current.current === fingerprint && owner === snapshotOwner()) request.onPaid(!!result.data.alreadyPaid)
      } catch (error: any) {
        if (error?.code === 'INVOICE_BALANCE_CHANGED') return review(t('collect.balanceChanged'))
        if (error?.status === 409 && current.current && owner === snapshotOwner()) {
          request.onReview()
          Alert.alert(t('collect.conflict'), isChinese ? t('collect.blocked') : error.message)
        } else review(t('collect.unknown'))
      } finally {
        if (writing) inFlight.delete(key)
        locked.current = false
        setBusy(false)
      }
    }
    const message = [
      invoice.customerName, invoice.invoiceNumber || t('collect.waiting'), invoice.jobTitle,
      t('collect.question', { amount: formatAUD(invoice.amountCents) + ' AUD' }),
      mode === 'queue' && t('collect.offline'),
    ].filter(Boolean).join('\n')
    Alert.alert(t('collect.title'), message, [
      { text: t('collect.cancel'), style: 'cancel', onPress: cancel },
      { text: t(mode === 'queue' ? 'collect.queue' : 'collect.confirm'), onPress: submit },
    ], { cancelable: true, onDismiss: cancel })
  }
  return {
    confirm, locked, busy, queued, signatureQueued, timeReview,
    needsReview: offlineStorage.getBoolean(key) === true,
    reviewed: () => clearCashReview(profile, id),
  }
}
