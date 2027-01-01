import { Group } from '../../components/shared/Group'
import React, { useRef, useState } from 'react'
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  type ScrollView,
  type TextInput,
  useWindowDimensions,
  View,
} from 'react-native'
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { AppTabParamList, JobsStackParamList } from '../../app/navigation/types'
import {
  AppText,
  Button,
  KeyValue,
  NavHeader,
  Screen,
  ScreenFooter,
  StatusText,
  TextField,
  makeStyles,
} from '@tradiemate/ui-native'
import { useActiveRole } from '../../hooks/useActiveRole'

type Props = NativeStackScreenProps<JobsStackParamList, 'Deadlines'>

const BAS = {
  quarter: 'Next BAS · Oct to Dec quarter',
  date: '28 Feb',
  status: '96 days to go',
  collected: '$1,180',
  purchases: '$412',
  payable: '$768',
}
const DEADLINES = [
  { title: 'Ute registration', date: '12 Dec', status: '18 days', soon: true },
  { title: 'Super for staff', date: '28 Jan', status: '65 days', soon: false },
  { title: 'End of financial year', date: '30 Jun', status: '218 days', soon: false },
]

export function DeadlinesScreen({ navigation }: Props) {
  const styles = useStyles()
  const [deadlines, setDeadlines] = useState(DEADLINES)
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const tabs = navigation.getParent<BottomTabNavigationProp<AppTabParamList>>()
  const canSave = !!title.trim() && !!date.trim()

  const role = useActiveRole()
  const { width } = useWindowDimensions()
  const scroll = useRef<ScrollView>(null)
  const revealAdded = useRef(false)
  const dueY = useRef(0)
  const due = useRef<TextInput>(null)
  const addingRef = useRef(false)

  function closeForm() {
    addingRef.current = false
    setAdding(false)
    setTitle('')
    setDate('')
    Keyboard.dismiss()
  }

  function saveDeadline() {
    if (!addingRef.current || !canSave) return
    revealAdded.current = true
    setDeadlines((current) => [
      ...current,
      { title: title.trim(), date: date.trim(), status: 'Added locally', soon: false },
    ])
    closeForm()
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Screen
        scroll
        scrollRef={scroll}
        contentStyle={[styles.content, width < 360 && styles.narrow]}
        header={<NavHeader title="Deadlines" onLeadingPress={navigation.goBack} />}
        footer={
          <ScreenFooter divider>
            <View style={width < 360 ? styles.wideAction : undefined}>
              <Button
                label={adding ? 'Save deadline' : 'Add a deadline'}
                icon={adding ? undefined : 'plus'}
                size="md"
                wrapLabel
                disabled={adding && !canSave}
                onPress={
                  adding
                    ? saveDeadline
                    : () => {
                        addingRef.current = true
                        setAdding(true)
                        scroll.current?.scrollTo({ y: 0, animated: false })
                      }
                }
              />
            </View>
          </ScreenFooter>
        }
      >
        {adding && (
          <View style={styles.form}>
            <AppText variant="headline" accessibilityRole="header">
              Add a deadline
            </AppText>
            <AppText variant="label" tone="muted">
              Saved on this screen only. No reminder will be sent.
            </AppText>
            <TextField
              label="Deadline name"
              accessibilityLabel="Deadline name"
              placeholder="e.g. Ute registration"
              value={title}
              onChangeText={setTitle}
              autoFocus
              returnKeyType="next"
              onSubmitEditing={() => due.current?.focus()}
            />
            <View
              onLayout={(e) => {
                dueY.current = e.nativeEvent.layout.y
              }}
            >
              <TextField
                ref={due}
                onFocus={() => scroll.current?.scrollTo({ y: dueY.current, animated: false })}
                label="Due date"
                accessibilityLabel="Deadline due date"
                placeholder="e.g. 28 Feb"
                value={date}
                onChangeText={setDate}
                returnKeyType="done"
                onSubmitEditing={saveDeadline}
              />
            </View>
            <Button label="Cancel" variant="text" size="md" wrapLabel onPress={closeForm} />
          </View>
        )}
        <Group spaced>
          <View style={styles.section}>
            <AppText variant="label" tone="muted" weight="600">BAS · Sample data</AppText>
            <View style={styles.line}>
              <AppText variant="title" accessibilityRole="header" maxFontSizeMultiplier={2}>{BAS.date}</AppText>
              <StatusText label={BAS.status} tone="neutral" />
            </View>
          </View>
          <View style={styles.group}>
            <AppText variant="bodyStrong" accessibilityRole="header">
              {BAS.quarter}
            </AppText>
            <KeyValue label="GST collected" value={BAS.collected} />
            <KeyValue label="GST on purchases" value={BAS.purchases} />
            <Group tone="tint">
              <KeyValue label="GST to pay so far" value={BAS.payable} strong divider={false} />
            </Group>
            <AppText variant="caption" tone="muted">
              An estimate, not tax advice. Check it with your accountant.
            </AppText>
            {(role === 'owner' || role === null) && (
              <Button
                label="Tax report"
                variant="text"
                size="md"
                role="link"
                wrapLabel
                onPress={() => tabs?.navigate('Profile', { screen: 'TaxReport', initial: false })}
              />
            )}
          </View>
        </Group>
        <View style={styles.section}>
          <AppText variant="headline" accessibilityRole="header">
            Coming up
          </AppText>
          <AppText variant="caption" tone="muted">
            Sample dates and local entries only. Reminders are off.
          </AppText>
          <Group>
            <View>
              {deadlines.map((deadline, index) => (
                <View
                  key={index}
                  onLayout={() => {
                    if (revealAdded.current && index === deadlines.length - 1) {
                      revealAdded.current = false
                      scroll.current?.scrollToEnd({ animated: false })
                    }
                  }}
                  accessible
                  accessibilityLiveRegion="polite"
                  style={[styles.row, index > 0 && styles.divider]}
                >
                  <AppText variant="navTitle">{deadline.title}</AppText>
                  <View style={styles.line}>
                    <AppText variant="label" tone="muted">{deadline.date}</AppText>
                    <StatusText label={deadline.status} tone={deadline.soon ? 'warning' : 'neutral'} size="sm" />
                  </View>
                </View>
              ))}
            </View>
          </Group>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1 },
  content: { paddingVertical: t.space.m, paddingBottom: t.space.xxl, gap: t.space.m },
  wideAction: { marginHorizontal: -t.space.s },
  narrow: { paddingHorizontal: t.space.m },
  section: { gap: t.space.s },
  form: { gap: t.space.sm, borderBottomWidth: 1, borderColor: t.colors.hairline },
  group: { gap: t.space.xs, paddingTop: t.space.m, borderTopWidth: 1, borderColor: t.colors.hairline },
  row: { paddingVertical: t.space.sm, gap: t.space.xs },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: t.space.s,
  },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.hairline },
}))
