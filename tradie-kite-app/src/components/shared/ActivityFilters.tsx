import { useAppTranslation } from '../../i18n'
import React, { useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Keyboard, Modal, Platform, Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import DateTimePicker from '@react-native-community/datetimepicker'
import Svg, { Path } from 'react-native-svg'
import { format, startOfDay } from 'date-fns'
import { AppText, Button, Icon, makeStyles, useTheme } from '@tradiemate/ui-native'
import { useSheetMotion } from './useSheetMotion'
import type { Heading, Selection } from './activity'

export function GroupHeading({ item, compact, countLabel, confirmedLabel }: {
  item: Heading
  compact?: boolean
  countLabel?: string
  confirmedLabel?: string
}) {
  const s = useStyles()
  const { colors } = useTheme()
  const count = compact && item.count === 1 ? undefined : countLabel ?? String(item.count)
  const title = (
    <AppText variant="label" tone="muted" weight="600">
      {item.heading}
      {!compact && (
        <AppText variant="label" tone="muted" weight="400">
          {` ·\u00a0${item.count}`}
        </AppText>
      )}
    </AppText>
  )
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={[item.heading, count, confirmedLabel].filter(Boolean).join(', ')}
      style={[s.heading, compact && s.splitHeading]}
    >
      {confirmedLabel && count ? (
        <View style={s.daySummary}>
          {title}
          <AppText variant="label" tone="muted">·</AppText>
          <AppText variant="label" tone="muted">{count}</AppText>
        </View>
      ) : title}
      {confirmedLabel ? (
        <View style={s.confirmed}>
          <Icon name="checkCircle" size={16} strokeWidth={2} color={colors.positiveDot} />
          <AppText variant="label" weight="600" style={s.confirmedText}>{confirmedLabel}</AppText>
        </View>
      ) : compact && count && <AppText variant="label" tone="muted">{count}</AppText>}
    </View>
  )
}

export function ActivityRow({
  icon,
  children,
  compact,
}: {
  icon: 'receipt' | 'clock' | 'star'
  children: React.ReactNode
  compact: boolean
}) {
  const s = useStyles()
  const { colors } = useTheme()
  return (
    <View style={s.row}>
      {!compact && (
        <View
          style={[s.symbol, icon === 'receipt' && s.selected]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Icon
            name={icon}
            size={20}
            color={icon === 'clock' ? colors.dangerText : icon === 'star' ? colors.warnText : colors.ctaTintText}
          />
        </View>
      )}
      <View style={s.flex}>{children}</View>
    </View>
  )
}

type Field = { dateByValue?: Record<string, string>; label: string; options: { label: string; value: string }[] }
type Props = {
  fields: Field[]
  selection: Selection
  compact?: boolean
  trailing?: React.ReactNode
  dateLabel?: string
  searching?: boolean
  onApply: (selection: Selection) => void
  onClear: () => void
}

export function ActivityFilters({
  fields,
  selection,
  compact,
  trailing,
  dateLabel: defaultDateLabel,
  searching,
  onApply,
  onClear,
}: Props) {
  const s = useStyles()
  const { t, language, isChinese: chinese } = useAppTranslation()
  const { colors, scheme } = useTheme()
  const shortDate = chinese ? 'yyyy/M/d' : 'dd/MM/yy'
  const insets = useSafeAreaInsets()
  const [panel, setPanel] = useState<number | null>(null)
  const [draft, setDraft] = useState(selection)
  const [picker, setPicker] = useState<'from' | 'to' | null>(null)
  const chipStrip = useRef<ScrollView>(null)
  const triggers = useRef<(View | null)[]>([])
  const trigger = useRef<View | null>(null)
  const open = (index: number) => {
    Keyboard.dismiss()
    trigger.current = triggers.current[index + 1]
    setDraft(selection)
    setPicker(null)
    setPanel(index)
  }
  const close = () => {
    setPanel(null)
    requestAnimationFrame(() => {
      const view = trigger.current
      if (view) {
        view.focus()
        AccessibilityInfo.sendAccessibilityEvent(view, 'focus')
      }
    })
  }
  const { panHandlers, translateY, animationType } = useSheetMotion(panel !== null, close)
  const changed =
    !!searching ||
    selection.period.kind !== 'all' ||
    fields.some((f, i) => selection.values[i] !== f.options[0].value)
  const dateIndex = fields.length
  const period = selection.period
  const dateLabel = fields[0]?.dateByValue?.[selection.values[0]] ?? defaultDateLabel
  const dateName =
    period.kind === 'all'
      ? dateLabel
      : period.kind === 'week'
      ? t('filters.week')
      : format(period.from, shortDate) + ' – ' + format(period.to, shortDate)
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (period.kind === 'all') chipStrip.current?.scrollTo({ x: 0, animated: false })
      else chipStrip.current?.scrollToEnd({ animated: false })
    })
    return () => cancelAnimationFrame(frame)
  }, [dateName, period.kind])
  const dateTitle = fields[0]?.dateByValue?.[draft.values[0]] ?? defaultDateLabel
  const invalid = draft.period.kind === 'custom' && startOfDay(draft.period.from) > startOfDay(draft.period.to)
  const chip = (index: number, title: string, value: string, selected: boolean) => (
    <Pressable
      key={index}
      ref={v => {
        triggers.current[index + 1] = v
      }}
      accessibilityRole="button"
      accessibilityLabel={title === value ? title : title + ', ' + value}
      accessibilityState={{ selected }}
      style={({ pressed }) => [s.target, pressed && s.pressed]}
      onPress={() => open(index)}
    >
      <View style={[
        s.pill,
        compact && s.compactPill,
        compact && index === dateIndex && !selected && s.plainDate,
        selected && s.active,
      ]}>
        {index === dateIndex && !compact && (
          <Icon name="calendar" size={17} color={selected ? colors.onInverse : colors.text} />
        )}
        <AppText variant="label" weight="600" style={selected ? s.ink : undefined}>
          {index === dateIndex && selected && fields[0]?.dateByValue ? title + ' · ' + value : value}
        </AppText>
        <Icon name="chevronDown" size={16} color={selected ? colors.onInverse : colors.text} />
      </View>
    </Pressable>
  )
  function option(label: string, selected: boolean, choose: () => void) {
    return (
      <Pressable
        key={label}
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ checked: selected }}
        onPress={choose}
        style={({ pressed }) => [s.option, selected && s.selected, pressed && s.pressed]}
      >
        <AppText variant="body" style={s.flex}>
          {label}
        </AppText>
        {selected && <Icon name="check" color={colors.accentText} />}
      </Pressable>
    )
  }
  return (
    <View style={s.bar}>
      <Pressable
        ref={v => {
          triggers.current[0] = v
        }}
        accessibilityRole="button"
        accessibilityLabel={t('filters.all')}
        style={({ pressed }) => [s.all, pressed && s.pressed]}
        onPress={() => open(-1)}
      >
        <Svg width={22} height={22} viewBox="0 0 24 24">
          <Path d="M3 6h18M6 12h12M9 18h6" stroke={colors.text} strokeWidth={2.2} strokeLinecap="round" />
        </Svg>
      </Pressable>
      <ScrollView
        ref={chipStrip}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.chips}
      >
        {fields.map((f, i) =>
          chip(
            i,
            f.label,
            f.options.find(o => o.value === selection.values[i])?.label ?? f.label,
            selection.values[i] !== f.options[0].value || !!f.dateByValue,
          ),
        )}
        {dateLabel && chip(dateIndex, dateLabel, dateName!, period.kind !== 'all')}
        {changed && (
          <Pressable accessibilityRole="button" onPress={onClear} style={({ pressed }) => [s.target, pressed && s.pressed]}>
            <AppText variant="label" weight="600" tone="accent">
              {t('filters.clear')}
            </AppText>
          </Pressable>
        )}
      </ScrollView>
      {trailing}
      {panel !== null && (
        <Modal transparent visible statusBarTranslucent navigationBarTranslucent animationType={animationType} onRequestClose={close}>
          <View style={[s.overlay, { paddingTop: insets.top + 12 }]}>
            <Pressable
              accessible={false}
              focusable={false}
              importantForAccessibility="no-hide-descendants"
              style={s.flex}
              onPress={close}
            />
            <Animated.View
              style={[s.sheet, { paddingBottom: insets.bottom + 12, transform: [{ translateY }] }]}
              accessibilityViewIsModal
              onAccessibilityEscape={close}
            >
              <View collapsable={false} style={s.top} {...panHandlers}>
                <AppText variant="subtitle" accessibilityRole="header">
                  {t('filters.title')}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('filters.close')}
                  style={({ pressed }) => [s.all, pressed && s.pressed]}
                  onPress={close}
                >
                  <Icon name="close" />
                </Pressable>
              </View>
              <ScrollView keyboardShouldPersistTaps="handled">
                {fields.map(
                  (field, i) =>
                    (panel === -1 || panel === i) && (
                      <View key={field.label}>
                        <AppText variant="label" tone="muted" accessibilityRole="header">
                          {field.label}
                        </AppText>
                        {field.options.map(o =>
                          option(o.label, draft.values[i] === o.value, () => {
                            const values = draft.values.slice()
                            if (values[i] === o.value) return
                            values[i] = o.value
                            setDraft({
                              values,
                              period: field.dateByValue ? { kind: 'all' } : draft.period,
                            })
                            setPicker(null)
                          }),
                        )}
                      </View>
                    ),
                )}
                {dateLabel && (panel === -1 || panel === dateIndex) && (
                  <View>
                    <AppText variant="label" tone="muted" accessibilityRole="header">
                      {dateTitle}
                    </AppText>
                    {option(t('filters.dates'), draft.period.kind === 'all', () =>
                      setDraft({ ...draft, period: { kind: 'all' } }),
                    )}
                    {option(t('filters.week'), draft.period.kind === 'week', () =>
                      setDraft({ ...draft, period: { kind: 'week' } }),
                    )}
                    {option(t('filters.custom'), draft.period.kind === 'custom', () => {
                      const today = new Date()
                      if (draft.period.kind !== 'custom')
                        setDraft({
                          ...draft,
                          period: { kind: 'custom', from: today, to: today },
                        })
                      setPicker(null)
                    })}
                    {draft.period.kind === 'custom' && (
                      <>
                        {(['from', 'to'] as const).map(k => (
                          <Pressable
                            key={k}
                            accessibilityRole="button"
                            style={({ pressed }) => [s.option, s.dateRow, pressed && s.pressed]}
                            onPress={() => setPicker(k)}
                          >
                            <AppText variant="body" tone="muted">
                              {k === 'from' ? t('filters.from') : t('filters.to')}
                            </AppText>
                            <AppText variant="body" tabular weight="500" style={s.dateValue}>
                              {draft.period.kind === 'custom' && format(draft.period[k], chinese ? 'yyyy年M月d日' : 'd MMM yyyy')}
                            </AppText>
                          </Pressable>
                        ))}
                        {picker && (
                          <DateTimePicker
                            key={picker}
                            style={s.calendar}
                            value={draft.period[picker]}
                            mode="date"
                            display={Platform.OS === 'ios' ? 'inline' : 'default'}
                            locale={Platform.OS === 'ios' ? language : undefined}
                            themeVariant={scheme}
                            onDismiss={() => setPicker(null)}
                            onValueChange={(_, date) => {
                              if (Platform.OS === 'android') setPicker(null)
                              if (date && draft.period.kind === 'custom')
                                setDraft({
                                  ...draft,
                                  period: { ...draft.period, [picker]: date },
                                })
                            }}
                          />
                        )}
                        {invalid && (
                          <AppText variant="label" tone="danger">
                            {t('filters.invalid')}
                          </AppText>
                        )}
                      </>
                    )}
                  </View>
                )}
              </ScrollView>
              <View style={s.actions}>
                <Pressable
                  style={({ pressed }) => [s.target, pressed && s.pressed]}
                  accessibilityRole="button"
                  onPress={() => {
                    onClear()
                    close()
                  }}
                >
                  <AppText variant="label" weight="600">
                    {t('filters.clear')}
                  </AppText>
                </Pressable>
                <View style={s.flex}>
                  <Button
                    label={t('filters.apply')}
                    wrapLabel
                    disabled={invalid}
                    onPress={() => {
                      onApply(draft)
                      close()
                    }}
                  />
                </View>
              </View>
            </Animated.View>
          </View>
        </Modal>
      )}
    </View>
  )
}

const useStyles = makeStyles(t => ({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: 10, borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  symbol: {
    marginTop: 14,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: t.colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The first row already provides the space below each heading.
  heading: { paddingTop: t.space.m },
  splitHeading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: t.space.s },
  daySummary: { flexDirection: 'row', flexWrap: 'wrap', columnGap: t.space.xs },
  confirmed: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  confirmedText: { color: t.colors.positiveDot, flexShrink: 1 },
  bar: {
    backgroundColor: t.colors.bg,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  all: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { gap: 8, alignItems: 'center', paddingRight: 8 },
  pressed: { opacity: 0.65 },
  target: { minHeight: 48, minWidth: 48, justifyContent: 'center' },
  pill: {
    minHeight: 36,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.fill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  active: { backgroundColor: t.colors.inverse },
  compactPill: { paddingHorizontal: t.space.sm, gap: t.space.xs },
  plainDate: { paddingHorizontal: t.space.xs, backgroundColor: t.colors.bg },
  ink: { color: t.colors.onInverse },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.42)',
  },
  sheet: {
    maxHeight: '95%',
    backgroundColor: t.colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    paddingTop: 12,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    minHeight: 48,
    borderRadius: t.radius.control,
  },
  dateRow: { justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 12 },
  dateValue: { marginLeft: 'auto', textAlign: 'right' },
  // Fabric measures the inline UIDatePicker at its intrinsic width.
  calendar: { alignSelf: 'center', maxWidth: '100%' },
  selected: { backgroundColor: t.colors.ctaTint },
}))
