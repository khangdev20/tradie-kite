import { AppointmentZone, type useAppointment } from './AppointmentZone'
import { wallDate, visitClock, civilDay } from '../../utils/appointmentTime'
import React, { forwardRef, useEffect, useState } from 'react'
import {
  AppState,
  Keyboard,
  Pressable,
  TextInput,
  View,
  useWindowDimensions,
  type KeyboardTypeOptions,
  type ReturnKeyTypeOptions,
  type TextInputProps,
} from 'react-native'
import { AppText, Icon, makeStyles, useTheme } from '@tradiemate/ui-native'
import { isSameDay } from 'date-fns'
import { applyTimeKeepingDay, buildQuickSchedulePresets, formatClock, formatDuration, formatJobWindow, formatWhen } from '../../utils/when'
import { useFieldVisibility, useFormScroll } from '../shared/FormField'
import { useAppTranslation } from '../../i18n'
import { useSheetFocus } from '../shared/useSheetFocus'
import { SchedulePickerSheet } from './SchedulePickerSheet'

export const useJobFormScroll = useFormScroll

interface FlatFieldProps {
  /** Visible label above the value, also the spoken name of the input */
  label: string
  value: string
  onChangeText: (text: string) => void
  placeholder?: string
  keyboardType?: KeyboardTypeOptions
  autoCapitalize?: TextInputProps['autoCapitalize']
  returnKeyType?: ReturnKeyTypeOptions
  onSubmitEditing?: () => void
  multiline?: boolean
  /** Text after the input, e.g. "min" */
  suffix?: string
  error?: string
  icon?: 'user' | 'phone' | 'mapPin'
  form: ReturnType<typeof useJobFormScroll>
}

/** Keep the label and inline error visible when the field is revealed above the keyboard. */
export const FlatField = forwardRef<TextInput, FlatFieldProps>(function FlatField(
  {
    label,
    value,
    onChangeText,
    placeholder,
    keyboardType,
    autoCapitalize,
    returnKeyType,
    onSubmitEditing,
    multiline = false,
    suffix,
    error,
    icon,
    form,
  },
  ref,
) {
  const styles = useStyles()
  const { colors } = useTheme()
  const { row, focused, setFocused } = useFieldVisibility(form, error)

  return (
    <View
      ref={row}
      collapsable={false}
      style={styles.row}
    >
      <AppText
        accessibilityElementsHidden
        importantForAccessibility="no"
        variant="label"
        weight="500"
        tone={error ? 'danger' : 'default'}
      >
        {label}
      </AppText>
      <View style={[styles.inputRow, focused && styles.focused, !!error && styles.rowError]}>
        {icon ? <Icon name={icon} size={18} color={colors.textMuted} /> : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error}
          value={value}
          onChangeText={onChangeText}
          placeholder={error ? undefined : placeholder}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.accentText}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          returnKeyType={returnKeyType}
          submitBehavior={multiline ? 'newline' : onSubmitEditing ? 'submit' : 'blurAndSubmit'}
          onSubmitEditing={onSubmitEditing}
          multiline={multiline}
          numberOfLines={multiline ? 3 : 1}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, multiline && styles.multilineInput]}
        />
        {suffix ? (
          <AppText variant="bodySm" tone="muted">
            {suffix}
          </AppText>
        ) : null}
      </View>
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </View>
  )
})

export function FormHeading({
  title,
  meta,
}: {
  title: string
  meta?: string
}) {
  const styles = useStyles()
  return (
    <View style={styles.heading}>
      <AppText variant="navTitle" accessibilityRole="header" style={styles.flex}>
        {title}
      </AppText>
      {meta ? (
        <AppText variant="caption" tone="muted">
          {meta}
        </AppText>
      ) : null}
    </View>
  )
}

export function PresetGrid({
  choices,
  kind,
  onPress,
}: {
  choices: { label: string; selected: boolean }[]
  kind: 'schedule' | 'duration'
  onPress: (index: number) => void
}) {
  const styles = useStyles()
  const { colors } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const available = (width - (width < 360 ? 32 : 48)) / fontScale
  const { t } = useAppTranslation()
  const duration = kind === 'duration'
  const prefix = t(duration ? 'jobForm.duration' : 'jobForm.scheduleFor')
  const columns = duration && available >= 260 ? 3 : available >= (duration ? 168 : 256) ? 2 : 1
  return (
    <View style={styles.grid}>
      {choices.map(({ label, selected }, index) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityLabel={prefix + ' ' + label}
          accessibilityState={{ selected }}
          onPress={() => {
            Keyboard.dismiss()
            onPress(index)
          }}
          style={({ pressed }) => [
            styles.choice,
            columns === 3 ? styles.third : columns === 2 ? styles.half : styles.full,
            selected && styles.chosen,
            pressed && styles.pressed,
          ]}
        >
          {selected ? <Icon name="check" size={15} color={colors.accentText} /> : null}
          <AppText
            variant="label"
            weight={selected ? '600' : '500'}
            align="center"
            style={[styles.choiceText, selected && styles.chosenText]}
          >
            {label}
          </AppText>
        </Pressable>
      ))}
    </View>
  )
}

export function JobSchedule({
  appointment,
  form,
  value,
  duration,
  onChange,
  keepDay = false,
}: {
  appointment?: ReturnType<typeof useAppointment>
  keepDay?: boolean
  form: ReturnType<typeof useJobFormScroll>
  value: Date
  duration: number
  onChange: (next: Date) => void
}) {
  const styles = useStyles()
  const { colors } = useTheme()
  const { visible: open, trigger, dismiss, setVisible: setOpen } = useSheetFocus()
  const { t, language } = useAppTranslation()
  const [now, setNow] = useState(() => new Date())
  const [warning, setWarning] = useState<'updated' | 'invalid'>()
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') setNow(new Date())
    })
    return () => subscription.remove()
  }, [])
  const slots = (time: Date) => {
    if (!keepDay) return buildQuickSchedulePresets(time, language)
    // From a calendar day the shortcuts only set a clock time. Changing the day is explicit.
    if (isSameDay(value, time)) {
      return buildQuickSchedulePresets(time, language).filter(slot => isSameDay(slot.date, value))
    }
    return [8, 9, 13, 14].map(hour => {
      const date = applyTimeKeepingDay(value, hour, 0)
      return { id: 'clock', date, label: formatClock(date, language) }
    })
  }
  const zone = appointment?.zone
  const localNow = wallDate(now, zone)
  const presets = slots(localNow)
  const select = (date: Date) => {
    if (!Number.isFinite(date.getTime())) return setWarning('invalid')
    setWarning(undefined)
    onChange(date)
  }
  const when = formatWhen(value, localNow, language)
  const finish = appointment?.selection && new Date(appointment.selection.instant + duration * 60000)
  const end = finish && zone ? t('appointment.ends', {
    time: (civilDay(finish, zone) === civilDay(value) ? '' : civilDay(finish, zone) + ' · ') + visitClock(finish, zone, language),
  }) + ' · ' + formatDuration(duration, language) : formatJobWindow(value, duration, language)

  return (
    <>
      <Pressable
        ref={trigger}
        accessibilityRole="button"
        accessibilityLabel={t('jobForm.when') + ', ' + when}
        accessibilityState={{ expanded: open }}
        accessibilityHint={end + '. ' + t('jobForm.open')}
        onPress={() => {
          Keyboard.dismiss()
          form.reveal(trigger.current)
          setOpen(true)
        }}
        style={({ pressed }) => [styles.when, pressed && styles.pressed]}
      >
        <Icon name="calendar" size={20} color={colors.accentText} />
        <View style={styles.flex}>
          <AppText variant="label" tone="muted">
            {t('jobForm.when')}
          </AppText>
          <AppText variant="navTitle" tabular>
            {when}
          </AppText>
          <AppText variant="label" tone="muted" tabular>
            {end}
          </AppText>
        </View>
        <Icon name="chevronRight" size={20} color={colors.textSubtle} />
      </Pressable>
      {presets.length ? (
        <PresetGrid
          kind="schedule"
          choices={presets.map(({ id, label, date }) => ({
            label: id === 'next' || id === 'in1hr' || id === 'clock' ? label : t(`jobForm.${id}`),
            selected: Math.abs(value.getTime() - date.getTime()) < 60_000,
          }))}
          onPress={index => {
            const tapped = new Date()
            const slot = slots(wallDate(tapped, zone))[index]
            setNow(tapped)
            if (!slot || slot.date.getTime() !== presets[index].date.getTime()) {
              setWarning('updated')
              return
            }
            select(slot.date)
          }}
        />
      ) : null}
      {appointment && <AppointmentZone appointment={appointment} />}
      {warning ? <AppText accessibilityRole="alert" tone="warning">{t('fieldJob.' + warning)}</AppText> : null}
      <SchedulePickerSheet zone={zone} visible={open} value={value} durationMin={duration} onChange={select} onClose={dismiss} />
    </>
  )
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  when: {
    flexDirection: 'row', alignItems: 'center', gap: t.space.sm, padding: t.space.sm,
    borderWidth: 1, borderColor: t.colors.hairlineStrong, borderRadius: t.radius.control,
    backgroundColor: t.colors.surface,
  },
  grid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs, padding: t.space.xs,
    backgroundColor: t.colors.fill, borderRadius: t.radius.control,
  },
  choice: {
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: t.space.xs,
    padding: t.space.xs,
    borderRadius: t.radius.control - t.space.xs,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  third: { flexBasis: '31%', flexGrow: 1 },
  half: { flexBasis: '48%', flexGrow: 1 },
  full: { width: '100%' },
  chosen: { backgroundColor: t.colors.surface, borderColor: t.colors.accentText },
  choiceText: { color: t.colors.textMuted, flexShrink: 1 },
  chosenText: { color: t.colors.accentText },
  pressed: { opacity: 0.72 },
  row: { gap: t.space.s },
  focused: { borderColor: t.colors.accentText, outlineWidth: 1, outlineColor: t.colors.accentText },
  rowError: { borderColor: t.colors.dangerText },
  inputRow: {
    flexDirection: 'row', alignItems: 'center', gap: t.space.s, paddingHorizontal: t.space.sm,
    backgroundColor: t.colors.surface, borderColor: t.colors.hairlineStrong,
    borderRadius: t.radius.control, borderWidth: 1,
  },
  input: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 0,
    paddingHorizontal: 0,
    fontSize: t.type.bodyStrong.fontSize,
    fontWeight: '500',
    color: t.colors.text,
  },
  multilineInput: {
    minHeight: 76,
    paddingVertical: t.space.sm,
    textAlignVertical: 'top',
    fontWeight: '400',
  },
}))
