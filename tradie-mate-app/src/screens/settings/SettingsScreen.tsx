import React, { useEffect, useState } from 'react'
import { View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import {
  AppText,
  ListGroup,
  ListRow,
  NavHeader,
  Screen,
  ScreenFooter,
  SectionLabel,
  StatusText,
  getThemeSchema,
  makeStyles,
  useScrollHeader,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'
import { useThemeStore } from '../../store/theme.store'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Settings'>

const VERSION = 'Version 1.0.0'

export function SettingsScreen({ navigation }: Props) {
  const styles = useStyles()
  const scrollHeader = useScrollHeader()
  const themeId = useThemeStore((s) => s.themeId)
  const activeThemeName = getThemeSchema(themeId).shortName
  // Unknown until the API answers: never show a status we have not read.
  const [xeroConnected, setXeroConnected] = useState<boolean>()

  useEffect(() => {
    api.get('/integrations/xero/status')
      .then((res: any) => setXeroConnected(res?.data?.isConnected))
      .catch(() => setXeroConnected(undefined))
  }, [])

  return (
    <Screen
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={styles.content}
      header={
        <NavHeader
          title="Settings"
          divider="onScroll"
          scrolled={scrollHeader.scrolled}
          onLeadingPress={navigation.goBack}
        />
      }
      footer={
        <ScreenFooter>
          <View style={styles.legal}>
            <AppText variant="caption" tone="subtle">Help · Privacy · Terms</AppText>
            <AppText variant="caption" tone="subtle">{VERSION}</AppText>
          </View>
        </ScreenFooter>
      }
    >
      <View style={styles.section}>
        <SectionLabel label="Payments" />
        <ListGroup>
          <ListRow
            title="Payout account"
            chevron
            divider={false}
            accessibilityHint="Opens payout setup"
            onPress={() => navigation.navigate('PayoutSetup')}
          />
        </ListGroup>
      </View>

      <View style={styles.section}>
        <SectionLabel label="App" />
        <ListGroup>
          <ListRow
            title="Xero"
            trailing={
              xeroConnected === undefined ? undefined : xeroConnected ? (
                <StatusText label="Connected" tone="positive" emphasis="quiet" />
              ) : (
                <AppText variant="label" tone="muted">Not connected</AppText>
              )
            }
            accessibilityLabel={
              xeroConnected === undefined ? 'Xero' : `Xero, ${xeroConnected ? 'Connected' : 'Not connected'}`
            }
            chevron
            onPress={() => navigation.navigate('Integrations')}
          />
          <ListRow
            title="Appearance"
            value={activeThemeName}
            valueTone="muted"
            chevron
            accessibilityLabel={`Appearance, ${activeThemeName}`}
            accessibilityHint="Choose app colour theme and light or dark mode"
            onPress={() => navigation.navigate('Appearance')}
          />
          <ListRow title="Offline sync" chevron divider={false} onPress={() => navigation.navigate('SyncHealth')} />
        </ListGroup>
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingTop: t.space.sm, paddingBottom: t.space.ml, gap: t.space.l },
  section: { gap: t.space.xxs },
  legal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
}))
