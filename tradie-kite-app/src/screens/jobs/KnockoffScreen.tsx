import React, { useState } from 'react'
import { Pressable, useWindowDimensions, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { JobsStackParamList } from '../../app/navigation/types'
import {
  AppText,
  Icon,
  NavHeader,
  Screen,
  Switch,
  SwitchRow,
  WEEK_DAYS,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<JobsStackParamList, 'Knockoff'>

const WORKING_DAYS = [true, true, true, true, true, true, false]
const AUTO_REPLY = "Hi, it's Dave. I've knocked off for the day and will reply tomorrow morning."

export function KnockoffScreen({ navigation }: Props) {
  const styles = useStyles()
  const { scheme, colors } = useTheme()
  const tone = scheme === 'light' ? 'onInverse' : 'default'
  const { width, fontScale } = useWindowDimensions()
  const compact = width < 360
  const wrapDays = width - (compact ? 32 : 48) < 7 * 48 + 6 * 4 || fontScale > 1.35
  const [enabled, setEnabled] = useState(true)
  const [days, setDays] = useState(WORKING_DAYS)
  const [reply, setReply] = useState(true)
  const [urgent, setUrgent] = useState(true)
  const [summary, setSummary] = useState(true)

  return (
    <Screen
      scroll
      contentStyle={[styles.content, compact && styles.narrow]}
      header={<NavHeader title="Knock-off" onLeadingPress={navigation.goBack} />}
    >
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel="Knock-off mode, quiet from 4:30 PM, preview only"
        accessibilityState={{ checked: enabled }}
        onPress={() => setEnabled((value) => !value)}
        style={styles.hours}
      >
        <View style={styles.line}>
          <Icon name="moon" size={20} color={scheme === 'light' ? colors.onInverse : colors.text} />
          <AppText variant="bodyStrong" tone={tone} style={styles.flex}>
            Quiet from
          </AppText>
          <AppText variant="label" weight="600" tone={tone}>
            {enabled ? 'On' : 'Off'}
          </AppText>
          <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Switch value={enabled} onValueChange={setEnabled} />
          </View>
        </View>
        <AppText variant="hero" tone={tone}>
          4:30 PM
        </AppText>
      </Pressable>
      <AppText variant="label" tone="muted">
        Preview only. Changes stay on this screen. No alerts are paused or messages sent.
      </AppText>
      <View style={styles.section}>
        <AppText variant="headline" accessibilityRole="header">
          Working days
        </AppText>
        <View style={styles.days}>
          {WEEK_DAYS.map((day, i) => (
            <Pressable
              key={day.long}
              accessibilityRole="checkbox"
              accessibilityLabel={day.long}
              accessibilityState={{ checked: days[i] }}
              onPress={() => setDays((values) => values.map((v, index) => (index === i ? !v : v)))}
              style={[styles.day, wrapDays && styles.wideDay, days[i] && styles.selected]}
            >
              <AppText variant="label" weight="600" tone={days[i] ? 'onInverse' : 'muted'}>
                {wrapDays ? day.long.slice(0, 3) : day.short}
              </AppText>
              {days[i] && <Icon name="check" size={14} color={colors.onInverse} />}
            </Pressable>
          ))}
        </View>
      </View>
      <View style={styles.group}>
        <SwitchRow title="Auto-reply to customers" value={reply} onValueChange={setReply} divider={false} />
        {reply && (
          <View style={styles.message}>
            <AppText variant="caption" tone="accent" weight="600">
              Reply preview
            </AppText>
            <AppText variant="bodySm">{AUTO_REPLY}</AppText>
          </View>
        )}
        <SwitchRow title="Urgent messages still ring" value={urgent} onValueChange={setUrgent} />
        <SwitchRow
          title="Morning summary"
          subtitle="6:30 AM"
          value={summary}
          onValueChange={setSummary}
          divider={false}
        />
      </View>
      <AppText variant="caption" tone="muted">
        Payment and document alerts still come through.
      </AppText>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.m, paddingVertical: t.space.ml, paddingBottom: t.space.xxl },
  narrow: { paddingHorizontal: t.space.m },
  hours: {
    backgroundColor: t.scheme === 'light' ? t.colors.inverse : t.colors.surface,
    borderRadius: t.radius.card,
    padding: t.space.m,
    gap: t.space.s,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  flex: { flex: 1 },
  section: { gap: t.space.sm },
  days: { flexDirection: 'row', gap: 4, flexWrap: 'wrap' },
  day: {
    minWidth: 48,
    minHeight: 48,
    flexGrow: 1,
    flexBasis: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: t.radius.control,
    backgroundColor: t.colors.fill,
    paddingVertical: t.space.xs,
  },
  wideDay: { flexBasis: '23%' },
  selected: { backgroundColor: t.colors.inverse },
  group: { backgroundColor: t.colors.surface, borderRadius: t.radius.card, paddingHorizontal: t.space.m },
  message: {
    gap: t.space.xs,
    paddingLeft: t.space.sm,
    borderLeftWidth: 3,
    borderLeftColor: t.colors.accent,
    marginBottom: t.space.sm,
  },
}))
