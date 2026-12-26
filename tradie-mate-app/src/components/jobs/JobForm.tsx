import React, { forwardRef, useMemo, useRef, useState } from 'react'
import {
  Keyboard,
  Pressable,
  TextInput,
  View,
  useWindowDimensions,
  type ScrollView,
  type KeyboardTypeOptions,
  type ReturnKeyTypeOptions,
  type TextInputProps,
} from 'react-native'
import { AppText, Icon, makeStyles, useTheme } from '@tradiemate/ui-native'
import { buildQuickSchedulePresets, formatJobWindow, formatWhen } from '../../utils/when'
import { useSheetFocus } from '../shared/useSheetFocus'
import { SchedulePickerSheet } from './SchedulePickerSheet'

export function useJobFormScroll() {
  const scroll = useRef<ScrollView>(null)
  const content = useRef<View>(null)
  return useMemo(
    () => ({
      scroll,
      content,
      reveal(row: View | null) {
        if (!row || !content.current) return
        row.measureLayout(content.current, (_x, y) => {
          scroll.current?.scrollTo({ y: Math.max(y - 12, 0), animated: false })
        })
      },
    }),
    [],
  )
}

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
  divider?: boolean
  form: ReturnType<typeof useJobFormScroll>
}

/** Flat form row inside a Card: label above input, subtle focus highlight, inline error. */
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
    divider = true,
    form,
  },
  ref,
) {
  const styles = useStyles()
  const { colors } = useTheme()
  const [focused, setFocused] = useState(false)
  const row = useRef<View>(null)
  // Measure the entire row, including the label and any validation message.
  React.useEffect(() => {
    if (!focused) return
    const reveal = () => form.reveal(row.current)
    const frame = requestAnimationFrame(reveal)
    const listener = Keyboard.addListener('keyboardDidShow', reveal)
    return () => {
      cancelAnimationFrame(frame)
      listener.remove()
    }
  }, [focused, error, form])

  return (
    <View
      ref={row}
      collapsable={false}
      style={[styles.row, divider && styles.divider, focused && styles.focused, !!error && styles.rowError]}
    >
      <AppText
        accessibilityElementsHidden
        importantForAccessibility="no"
        variant="label"
        tone={error ? 'danger' : 'muted'}
      >
        {label}
      </AppText>
      <View style={styles.inputRow}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textSubtle}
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
  icon,
  meta,
}: {
  title: string
  icon: 'user' | 'briefcase' | 'calendar'
  meta?: string
}) {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <View style={styles.heading}>
      <Icon name={icon} size={18} color={colors.accentText} />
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
  prefix,
  onPress,
}: {
  choices: { label: string; selected: boolean }[]
  prefix: 'Schedule for' | 'Duration'
  onPress: (index: number) => void
}) {
  const styles = useStyles()
  const { colors } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const available = (width - (width < 360 ? 64 : 80)) / fontScale
  const duration = prefix === 'Duration'
  const columns = duration && available >= 228 ? 3 : available >= (duration ? 155 : 248) ? 2 : 1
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
          {selected ? <Icon name="check" size={15} color={colors.onAccent} /> : null}
          <AppText
            variant="label"
            weight="500"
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
  form,
  value,
  duration,
  onChange,
}: {
  form: ReturnType<typeof useJobFormScroll>
  value: Date
  duration: number
  onChange: (next: Date) => void
}) {
  const styles = useStyles()
  const { colors } = useTheme()
  const { visible: open, trigger, dismiss, setVisible: setOpen } = useSheetFocus()
  const presets = useMemo(() => buildQuickSchedulePresets(), [])
  const when = formatWhen(value)
  const end = formatJobWindow(value, duration)

  return (
    <>
      <Pressable
        ref={trigger}
        accessibilityRole="button"
        accessibilityLabel={'When, ' + when}
        accessibilityState={{ expanded: open }}
        accessibilityHint={end + '. Opens date and time selector'}
        onPress={() => {
          Keyboard.dismiss()
          form.reveal(trigger.current)
          setOpen(true)
        }}
        style={({ pressed }) => [styles.when, pressed && styles.pressed]}
      >
        <View style={styles.flex}>
          <AppText variant="label" tone="muted">
            When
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
      <PresetGrid
        prefix="Schedule for"
        choices={presets.map(({ label, date }) => ({
          label,
          selected: Math.abs(value.getTime() - date.getTime()) < 60_000,
        }))}
        onPress={(index) => onChange(presets[index].date)}
      />
      <SchedulePickerSheet visible={open} value={value} durationMin={duration} onChange={onChange} onClose={dismiss} />
    </>
  )
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  when: { flexDirection: 'row', alignItems: 'center', gap: t.space.s, paddingVertical: t.space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.s, paddingBottom: t.space.sm },
  choice: {
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: t.space.xs,
    padding: t.space.xs,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.ctaTint,
  },
  third: { flexBasis: '31%', flexGrow: 1 },
  half: { flexBasis: '48%', flexGrow: 1 },
  full: { width: '100%' },
  chosen: { backgroundColor: t.colors.accent },
  choiceText: { color: t.colors.ctaTintText, flexShrink: 1 },
  chosenText: { color: t.colors.onAccent },
  pressed: { opacity: 0.72 },
  row: { paddingTop: t.space.s, paddingBottom: t.space.xxs },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  focused: { borderBottomWidth: 1.5, borderBottomColor: t.colors.accent },
  rowError: { borderBottomWidth: 1.5, borderBottomColor: t.colors.dangerText },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  input: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 0,
    paddingHorizontal: 0,
    fontSize: t.type.bodyStrong.fontSize,
    fontWeight: t.type.bodyStrong.fontWeight,
    color: t.colors.text,
  },
  multilineInput: {
    minHeight: 54,
    paddingTop: t.space.xs,
    textAlignVertical: 'top',
    fontWeight: '400',
  },
}))
