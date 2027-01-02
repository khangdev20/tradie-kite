import { appointmentLabel } from '../../utils/appointmentTime'
import React from 'react'
import { Alert } from 'react-native'
import { AppText, Button } from '@tradiemate/ui-native'
import { Group, SectionIcon } from '../../components/shared/Group'
import { canReapply, type QueueItem } from '../../hooks/useOfflineQueue'
import { useAppTranslation } from '../../i18n'
import { jobStatusDisplay } from '../../utils/jobStatus'

export function JobStatusReview({ item, latest, refresh, decide, busy }: {
  item: QueueItem
  latest?: { status: string; scheduledAt?: string; appointmentTimeZone?: string; version: number }
  refresh: () => void
  decide: (choice: 'apply' | 'discard') => void
  busy: boolean
}) {
  const { t, language } = useAppTranslation()
  const target = item.payload.status
  const status = jobStatusDisplay(target).label
  const confirm = (apply: boolean) => {
    const label = apply ? t('statusReview.apply', { status }) : t('statusReview.drop')
    Alert.alert(label, apply ? t('statusReview.latest', { status: jobStatusDisplay(latest?.status).label })
      : t('statusReview.confirm', { status }), [
      { text: t('statusReview.cancel'), style: 'cancel' },
      { text: label, style: apply ? 'default' : 'destructive', onPress: () => decide(apply ? 'apply' : 'discard') },
    ], { cancelable: true })
  }
  return (
    <Group spaced>
      <SectionIcon name="clock">
        <AppText variant="headline" accessibilityRole="header" accessibilityLiveRegion="polite">
          {t('statusReview.title')}
        </AppText>
      </SectionIcon>
      {latest && <AppText variant="bodyStrong">{t('statusReview.latest', { status: jobStatusDisplay(latest.status).label })}</AppText>}
      {item.previousSchedule && <AppText variant="body">{t('statusReview.previous', { date: appointmentLabel(item.previousSchedule, item.previousZone, language, t('appointment.unconfirmed')) })}</AppText>}
      {latest?.scheduledAt && <AppText variant="body">{t('statusReview.when', { date: appointmentLabel(latest.scheduledAt, latest.appointmentTimeZone, language, t('appointment.unconfirmed')) })}</AppText>}
      <AppText variant="body" tone="warning">{t('statusReview.mine', { status })}</AppText>
      <AppText variant="body">{t(latest ? 'statusReview.help' : 'statusReview.later')}</AppText>
      {latest && canReapply(latest.status, target) && (
        <Button wrapLabel label={t('statusReview.apply', { status })} disabled={busy} onPress={() => confirm(true)} />
      )}
      {!latest && <Button wrapLabel label={t('statusReview.refresh')} disabled={busy} onPress={refresh} />}
      {latest && <Button variant="text" wrapLabel label={t('statusReview.drop')} disabled={busy} onPress={() => confirm(false)} />}
    </Group>
  )
}
