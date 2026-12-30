import React, { useEffect, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { parseISO } from 'date-fns'
import { AppText, Button } from '@tradiemate/ui-native'
import type { PaymentParams } from '../../app/navigation/types'
import { DateTimeField } from '../../components/shared/DateTimeField'
import { useOfflineQueue, useOfflineQueueStore, type QueueItem } from '../../hooks/useOfflineQueue'
import { useAppTranslation } from '../../i18n'
import { useAuthStore } from '../../store/auth.store'
import { formatAUD } from '../../utils/gst'
import { identifiable, readCollection } from './cashPayment'

type Props = {
  item: QueueItem
  invoice: PaymentParams
  offline: boolean
  onRefresh: () => void
}

export function CashTimeReview({ item, invoice, offline, onRefresh }: Props) {
  const { t, language } = useAppTranslation()
  const { syncing, syncQueue } = useOfflineQueue()
  const [original] = useState(() => {
    const value = item.payload.timestamp ?? item.timestamp
    return typeof value === 'string' && /T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? parseISO(value) : new Date(NaN)
  })
  const [selected, select] = useState<Date>()
  const [fallback] = useState(() => new Date())
  const [saving, setSaving] = useState(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const validOriginal = original.getTime() <= Date.now()
  const when = selected ?? (validOriginal ? original : fallback)
  const validTime = !!(selected || validOriginal) && when.getTime() <= Date.now()
  const amount = item.payload.expectedAmountCents ?? (!invoice.paidCents && invoice.amountCents)
  const matches = (row: PaymentParams) => identifiable(row) && row.invoiceId === item.payload.invoiceId &&
    row.invoiceNumber === invoice.invoiceNumber && row.amountCents === amount &&
    ['DRAFT', 'SENT', 'OVERDUE'].includes(row.status ?? '')

  // Recheck both the open prompt and the GET response before releasing a held payment.
  const current = () => {
    const state = useAuthStore.getState()
    const profile = state.profileContext?.activeProfile
    if (!mounted.current || !state.profileContextCurrent || state.profileNotice === 'writePaused' ||
        state.tradieId !== item.tradieId || profile?.id !== item.profileId || profile?.orgId !== item.orgId) return
    return useOfflineQueueStore.getState().queue.find(row => row.id === item.id && row.cashTimeReview &&
      row.idempotencyKey === item.idempotencyKey && row.tradieId === item.tradieId &&
      row.profileId === item.profileId && row.orgId === item.orgId && row.payload.invoiceId === invoice.invoiceId &&
      row.payload.expectedAmountCents === item.payload.expectedAmountCents)
  }

  async function submit() {
    if (!item.profileId || !current() || !validTime || !matches(invoice)) return
    setSaving(true)
    try {
      const live = await readCollection(invoice.invoiceId, item.profileId)
      const held = current()
      if (!held) return
      if (!matches(live) || live.customerName !== invoice.customerName) {
        Alert.alert(t('collect.check'), t('collect.balanceChanged'))
        onRefresh()
        return
      }
      // Keep the original operation and payment lock until Core acknowledges it.
      const timestamp = when.toISOString()
      useOfflineQueueStore.setState(state => ({
        queue: state.queue.map(row => row === held ? {
          ...row, timestamp, cashTimeReview: false, retryCount: 0,
          payload: { ...row.payload, expectedAmountCents: amount, timestamp, timestampConfirmed: true },
        } : row),
      }))
      await syncQueue()
    } catch {
      if (mounted.current) Alert.alert(t('cashTime.title'), t('cashTime.retry'))
    } finally {
      if (mounted.current) setSaving(false)
    }
  }

  const confirm = () => Alert.alert(t('cashTime.question'), [
    invoice.customerName, invoice.invoiceNumber, formatAUD(amount) + ' AUD',
    when.toLocaleString(language, {
      day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
    }),
  ].join('\n'), [
    { text: t('auth.cancel'), style: 'cancel' },
    { text: t('cashTime.confirm'), onPress: submit },
  ], { cancelable: true })

  return <>
    <AppText variant="bodyStrong" tone="warning" accessibilityRole="alert">{t('cashTime.title')}</AppText>
    {!matches(invoice) ? (
      <AppText>{t('collect.balanceChanged')}</AppText>
    ) : (
      <>
        <AppText>{t('cashTime.help', { amount: formatAUD(amount) })}</AppText>
        <DateTimeField label={t('cashTime.label')} value={when} onChange={select} />
        {!validTime ? <AppText tone="danger" accessibilityRole="alert">{t('cashTime.invalid')}</AppText> : null}
        {offline ? <AppText>{t('cashTime.retry')}</AppText> : null}
        <Button label={t('cashTime.save')} disabled={syncing || saving || offline || !validTime}
          loading={saving} size="md" wrapLabel onPress={confirm} />
      </>
    )}
  </>
}
