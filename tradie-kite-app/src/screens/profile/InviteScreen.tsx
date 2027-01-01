import { Group, SectionIcon } from '../../components/shared/Group'
import React, { useState } from 'react'
import { FlatList, View, useWindowDimensions } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { AppText, Banner, Button, NavHeader, Screen, ScreenFooter, SelectableRow, makeStyles } from '@tradiemate/ui-native'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Invite'>

const CONTACTS = [
  { name: 'Sarah Kowalski', detail: 'Paddington · 4 jobs' },
  { name: 'Mark Dunn', detail: 'Toowong · 2 jobs' },
  { name: 'Priya Nair', detail: 'Indooroopilly · 3 jobs' },
  { name: 'Tom Bell', detail: 'Milton · 1 job' },
  { name: 'Linda Park', detail: 'Taringa · 5 jobs' },
  { name: 'Chris Yu', detail: 'Kenmore · 2 jobs' },
]

export function InviteScreen({ navigation }: Props) {
  const styles = useStyles()
  const { width } = useWindowDimensions()
  const list = React.useRef<FlatList<typeof CONTACTS[number]>>(null)
  const [selected, setSelected] = useState(() => CONTACTS.slice(0, 2).map((contact) => contact.name))
  const [previewed, setPreviewed] = useState(false)
  const firstName = CONTACTS.find((contact) => selected.includes(contact.name))?.name.split(' ')[0] ?? 'there'
  const recipients = `${selected.length} ${selected.length === 1 ? 'customer' : 'customers'}`

  return (
    <Screen
      contentStyle={width < 360 ? styles.narrow : undefined}
      header={<NavHeader title="Invite customers" onLeadingPress={navigation.goBack} />}
      footer={
        <ScreenFooter divider>
          <Button
            label={selected.length ? `Preview for ${recipients}` : 'Select customers'}
            wrapLabel
            disabled={!selected.length}
            accessibilityHint="Previews the invitation without sending a message"
            onPress={() => {
              setPreviewed(true)
              requestAnimationFrame(() => list.current?.scrollToEnd({ animated: false }))
            }}
          />
        </ScreenFooter>
      }
    >
      <FlatList
        ref={list}
        data={CONTACTS}
        keyExtractor={(contact) => contact.name}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <AppText variant="bodySm" tone="muted" style={styles.intro}>
            Preview only. These are sample customers and no messages will be sent.
          </AppText>
        }
        ListFooterComponent={
          <View style={styles.preview}>
            <SectionIcon name="message">
              <AppText variant="navTitle" accessibilityRole="header">Message preview · {recipients}</AppText>
            </SectionIcon>
            <AppText variant="bodySm" tone="muted">
              {`Hi ${firstName}, it's Dave. You can see your quotes and invoices, and book me again, here: tradiemate.com.au/j/dave`}
            </AppText>
            {previewed ? <Banner tone="positive" title={`Invites previewed for ${recipients}`} /> : null}
          </View>
        }
        renderItem={({ item }) => (
          <Group flush style={styles.recipient} tone={selected.includes(item.name) ? "tint" : "surface"}>
            <SelectableRow
              title={item.name}
              subtitle={item.detail}
              selected={selected.includes(item.name)}
              divider={false}
              onToggle={() => {
                setPreviewed(false)
                setSelected((current) => current.includes(item.name)
                  ? current.filter((name) => name !== item.name)
                  : [...current, item.name])
              }}
            />
          </Group>
        )}
      />
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  recipient: { paddingHorizontal: t.space.sm, marginBottom: t.space.xs },
  content: { paddingVertical: t.space.sm },
  narrow: { paddingHorizontal: t.space.m },
  preview: { gap: t.space.s, padding: t.space.m, borderRadius: t.radius.card, marginTop: t.space.sm, backgroundColor: t.colors.fill },
  intro: { marginBottom: t.space.sm },
}))
