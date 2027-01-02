import React, { useMemo, useState } from 'react'
import { AppText, Button } from '@tradiemate/ui-native'
import { useAppTranslation } from '../../i18n'
import { appointmentChoices, civilDay, deviceZone, knownZone, visitClock } from '../../utils/appointmentTime'

const australia = ['Brisbane', 'Sydney', 'Melbourne', 'Adelaide', 'Darwin', 'Perth', 'Hobart',
  'Broken_Hill', 'Eucla', 'Lord_Howe', 'Lindeman'].map(city => 'Australia/' + city)

export function useAppointment(value: Date, initial?: string | null) {
  const [zone, setZone] = useState(() => knownZone(initial) ? initial : deviceZone())
  const [chosen, choose] = useState<number>()
  const choices = useMemo(() => appointmentChoices(value, zone), [zone, value])
  const selection = choices.length === 1 ? choices[0] : choices.find(row => row.instant === chosen)
  const booking = selection && { appointmentTimeZone: zone, scheduledAt: selection.scheduledAt }
  return { zone, setZone, choose, choices, selection, booking, value }
}

export function AppointmentZone({ appointment }: { appointment: ReturnType<typeof useAppointment> }) {
  const { zone, setZone, choices, selection, choose, value } = appointment
  const { t, language } = useAppTranslation()
  const [open, setOpen] = useState(false)
  const time = visitClock(value, null, language)
  const zones = [...new Set([zone, deviceZone(), ...australia])].filter(knownZone)
  return (
    <>
      <AppText variant="label" tone="muted">{t('appointment.zone')}</AppText>
      <Button variant="text" wrapLabel label={zone.replace(/_/g, ' ')}
        expanded={open} accessibilityHint={t('appointment.change')} onPress={() => setOpen(!open)} />
      {open && zones.map(name => (
        <Button key={name} selected={zone === name} variant={zone === name ? 'primary' : 'text'} wrapLabel
          label={name.replace(/_/g, ' ')} onPress={() => { setZone(name); choose(undefined); setOpen(false) }} />
      ))}
      {!choices.length && <AppText accessibilityRole="alert" tone="warning">{t('appointment.gap')}</AppText>}
      {choices.length > 1 && <>
        <AppText accessibilityRole="alert" tone="warning">{t('appointment.fold')}</AppText>
        {choices.map((row, index) => (
          <Button key={row.offset} selected={selection === row} variant={selection === row ? 'primary' : 'text'} wrapLabel
            label={t(index === 0 ? 'appointment.first' : 'appointment.second', { time }) + ' · UTC' + row.offset}
            onPress={() => choose(row.instant)} />
        ))}
      </>}
      {selection && <AppText variant="label" accessibilityLiveRegion="polite" tabular>
        {civilDay(value) + ' · ' + time + ' · UTC' + selection.offset}
      </AppText>}
    </>
  )
}
