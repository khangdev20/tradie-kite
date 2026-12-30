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
            <AppText variant="navTitle" accessibilityRole="header">Message preview · {recipients}</AppText>
            <AppText variant="bodySm" tone="muted">
              {`Hi ${firstName}, it's Dave. You can see your quotes and invoices, and book me again, here: tradiemate.com.au/j/dave`}
            </AppText>
            {previewed ? <Banner tone="positive" title={`Invites previewed for ${recipients}`} /> : null}
          </View>
        }
        renderItem={({ item, index }) => (
          <SelectableRow
            title={item.name}
            subtitle={item.detail}
            selected={selected.includes(item.name)}
            divider={index < CONTACTS.length - 1}
            onToggle={() => {
              setPreviewed(false)
              setSelected((current) => current.includes(item.name)
                ? current.filter((name) => name !== item.name)
                : [...current, item.name])
            }}
          />
        )}
      />
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingVertical: t.space.sm },
  narrow: { paddingHorizontal: t.space.m },
  preview: { gap: t.space.s, paddingVertical: t.space.m, borderTopWidth: 1, borderColor: t.colors.hairline },
  intro: { marginBottom: t.space.sm },
}))
