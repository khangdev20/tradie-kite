import React, { useEffect, useRef } from 'react'
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { addDays, format, isSameDay } from 'date-fns'
import { AppText, Button, Icon, makeStyles, useReducedMotion, useTheme } from '@tradiemate/ui-native'
import { applyDayKeepingTime, applyTimeKeepingDay, formatClock, formatJobWindow, formatWhen } from '../../utils/when'

const QUICK_TIMES: Array<{ label: string; hours: number; minutes: number }> = [
  { label: '7:30 AM', hours: 7, minutes: 30 },
  { label: '8:00 AM', hours: 8, minutes: 0 },
  { label: '9:00 AM', hours: 9, minutes: 0 },
  { label: '10:30 AM', hours: 10, minutes: 30 },
  { label: '12:00 PM', hours: 12, minutes: 0 },
  { label: '1:00 PM', hours: 13, minutes: 0 },
  { label: '2:30 PM', hours: 14, minutes: 30 },
  { label: '4:00 PM', hours: 16, minutes: 0 },
]

interface SchedulePickerSheetProps {
  visible: boolean
  value: Date
  durationMin: number
  onChange: (next: Date) => void
  onClose: () => void
}

/**
 * Dedicated fade-backdrop schedule selector sheet (ADR-0066).
 * Pairs 1-tap quick day/time pills with the native date-time picker and an explicit Done button,
 * preventing inline calendar layout jumps on iOS and chained-dialog traps on Android.
 */
export function SchedulePickerSheet({ visible, value, durationMin, onChange, onClose }: SchedulePickerSheetProps) {
  const styles = useStyles()
  const { colors, scheme } = useTheme()
  const insets = useSafeAreaInsets()
  const { width, fontScale } = useWindowDimensions()
  const stack = width / fontScale < 365
  const reduced = useReducedMotion()
  const enterY = useRef(new Animated.Value(0)).current

  useEffect(() => {
    if (!visible) return
    if (reduced) {
      enterY.setValue(0)
      return
    }
    enterY.setValue(40)
    const anim = Animated.timing(enterY, {
      toValue: 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    })
    anim.start()
    return () => {
      anim.stop()
    }
  }, [visible, reduced, enterY])

  if (!visible) return null

  const now = new Date()
  const quickDays = [
    { id: 'today', label: 'Today', day: now },
    { id: 'tomorrow', label: 'Tomorrow', day: addDays(now, 1) },
    { id: 'plus2', label: format(addDays(now, 2), 'EEE d'), day: addDays(now, 2) },
  ]

  const openAndroidPicker = (mode: 'date' | 'time') => {
    DateTimePickerAndroid.open({
      value,
      mode,
      onValueChange: (_, next) => {
        if (!next) return
        if (mode === 'date') {
          onChange(applyDayKeepingTime(value, next))
        } else {
          onChange(applyTimeKeepingDay(value, next.getHours(), next.getMinutes()))
        }
      },
    })
  }

  return (
    <Modal visible={visible} transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessible={false} importantForAccessibility="no" />
        <Animated.View
          onAccessibilityEscape={onClose}
          accessibilityViewIsModal
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 16) + 8, transform: [{ translateY: enterY }] },
          ]}
        >
          <View style={styles.handle} accessible={false} />

          {/* Header with live formatted window and explicit Done action */}
          <View style={styles.header}>
            <View style={styles.headerSummary} accessibilityLiveRegion="polite">
              <AppText variant="navTitle">{formatWhen(value, now)}</AppText>
              <AppText variant="caption" tone="muted">
                {formatJobWindow(value, durationMin)}
              </AppText>
            </View>
            <Button
              label="Done"
              style={styles.done}
              variant="primary"
              size="sm"
              fullWidth={false}
              accessibilityLabel="Done selecting date and time"
              onPress={onClose}
            />
          </View>

          <ScrollView showsVerticalScrollIndicator={false} bounces={false} contentContainerStyle={styles.scrollBody}>
            {/* Quick Day Selection */}
            <View style={styles.block}>
              <AppText variant="caption" tone="muted" weight="600">
                Quick day
              </AppText>
              <View style={[styles.dayRow, stack && styles.stack]}>
                {quickDays.map((item) => {
                  const selected = isSameDay(value, item.day)
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Set date to ${item.label}`}
                      accessibilityState={{ selected }}
                      onPress={() => onChange(applyDayKeepingTime(value, item.day))}
                      style={({ pressed }) => [
                        styles.dayPill,
                        selected && styles.pillSelected,
                        pressed && styles.pillPressed,
                      ]}
                    >
                      <AppText
                        variant="label"
                        weight="600"
                        style={selected ? styles.pillTextSelected : styles.pillText}
                      >
                        {item.label}
                      </AppText>
                    </Pressable>
                  )
                })}
              </View>
            </View>

            {/* Quick Time Selection */}
            <View style={styles.block}>
              <AppText variant="caption" tone="muted" weight="600">
                Quick time
              </AppText>
              <View style={styles.timeStrip}>
                {QUICK_TIMES.map((slot) => {
                  const selected = value.getHours() === slot.hours && value.getMinutes() === slot.minutes
                  return (
                    <Pressable
                      key={slot.label}
                      accessibilityRole="button"
                      accessibilityLabel={`Set time to ${slot.label}`}
                      accessibilityState={{ selected }}
                      onPress={() => onChange(applyTimeKeepingDay(value, slot.hours, slot.minutes))}
                      style={({ pressed }) => [
                        styles.timePill,
                        selected && styles.pillSelected,
                        pressed && styles.pillPressed,
                      ]}
                    >
                      <AppText
                        variant="label"
                        weight="600"
                        tabular
                        style={selected ? styles.pillTextSelected : styles.pillText}
                      >
                        {slot.label}
                      </AppText>
                    </Pressable>
                  )
                })}
              </View>
            </View>

            {/* Native Custom Date & Time Picker */}
            {Platform.OS === 'android' ? (
              <View style={styles.block}>
                <AppText variant="caption" tone="muted" weight="600">
                  Custom date & time
                </AppText>
                <View style={[styles.androidRow, stack && styles.stack]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Choose custom date"
                    onPress={() => openAndroidPicker('date')}
                    style={({ pressed }) => [styles.androidBtn, pressed && styles.pillPressed]}
                  >
                    <Icon name="calendar" size={16} color={colors.text} />
                    <AppText variant="bodySm" weight="600">
                      {format(value, 'EEE d MMM')}
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Choose custom time"
                    onPress={() => openAndroidPicker('time')}
                    style={({ pressed }) => [styles.androidBtn, pressed && styles.pillPressed]}
                  >
                    <Icon name="clock" size={16} color={colors.text} />
                    <AppText variant="bodySm" weight="600" tabular>
                      {formatClock(value)}
                    </AppText>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={styles.nativePickerCard}>
                <DateTimePicker
                  value={value}
                  mode="datetime"
                  display="inline"
                  minuteInterval={5}
                  themeVariant={scheme}
                  accentColor={colors.accent}
                  onValueChange={(_, next) => {
                    if (next) onChange(next)
                  }}
                />
              </View>
            )}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  )
}

const useStyles = makeStyles((t) => ({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  sheet: {
    backgroundColor: t.colors.surface,
    borderTopLeftRadius: t.radius.panel,
    borderTopRightRadius: t.radius.panel,
    borderTopWidth: 1,
    borderColor: t.colors.hairline,
    maxHeight: '88%',
    paddingTop: t.space.xs,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: t.colors.hairlineStrong,
    marginBottom: t.space.s,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space.sm,
    paddingHorizontal: t.size.screenPadding,
    paddingBottom: t.space.sm,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
  },
  headerSummary: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  scrollBody: {
    paddingHorizontal: t.size.screenPadding,
    paddingTop: t.space.m,
    paddingBottom: t.space.s,
    gap: t.space.m,
  },
  block: {
    gap: t.space.xs,
  },
  stack: { flexDirection: 'column' },
  done: { minHeight: 48 },
  dayRow: {
    flexDirection: 'row',
    gap: t.space.xs,
  },
  dayPill: {
    flexGrow: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.fill,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    borderRadius: t.radius.control,
    paddingHorizontal: t.space.s,
  },
  timeStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: t.space.xs,
  },
  timePill: {
    flexGrow: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.fill,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    borderRadius: t.radius.control,
    paddingHorizontal: t.space.sm,
  },
  pillSelected: {
    backgroundColor: t.colors.ctaTint,
    borderColor: t.colors.accent,
  },
  pillPressed: {
    opacity: 0.78,
  },
  pillText: {
    color: t.colors.text,
  },
  pillTextSelected: {
    color: t.colors.ctaTintText,
  },
  androidRow: {
    flexDirection: 'row',
    gap: t.space.s,
  },
  androidBtn: {
    flexGrow: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.xs,
    backgroundColor: t.colors.fill,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    borderRadius: t.radius.control,
    paddingHorizontal: t.space.sm,
  },
  nativePickerCard: {
    backgroundColor: t.colors.bg,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    borderRadius: t.radius.card,
    paddingHorizontal: t.space.xs,
    paddingVertical: t.space.xxs,
  },
}))
