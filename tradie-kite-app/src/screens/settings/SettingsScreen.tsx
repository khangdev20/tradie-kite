import React, { useEffect, useState } from 'react'
import { useAppTranslation } from '../../i18n'
import { getAppVersion } from '../../services/appVersion'
import { Pressable, useWindowDimensions, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import {
  AppText,
  Icon,
  ListRow,
  NavHeader,
  Screen,
  ScreenFooter,
  StatusText,
  getThemeSchema,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import { ProfileGroup } from '../profile/ProfileGroup'
import api from '../../services/apiService'
import { useThemeStore } from '../../store/theme.store'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Settings'>

const INFO_PAGES = ['help', 'privacy', 'terms'] as const

export function SettingsScreen({ navigation }: Props) {
  const { t, isChinese } = useAppTranslation()
  const [version, setVersion] = useState<string>()
  const language = t(isChinese ? 'language.chineseSimplified' : 'language.english')
  const styles = useStyles()
  const { colors } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const stacked = width / fontScale < 375
  const scrollHeader = useScrollHeader()
  const themeId = useThemeStore((s) => s.themeId)
  const activeThemeName = getThemeSchema(themeId).shortName
  // Unknown until the API answers: never show a status we have not read.
  const [xeroConnected, setXeroConnected] = useState<boolean>()

  useEffect(() => {
    getAppVersion().then(setVersion)
    api.get('/integrations/xero/status')
      .then((res: any) => setXeroConnected(res?.data?.isConnected))
      .catch(() => setXeroConnected(undefined))
  }, [])

  const xeroLabel = xeroConnected === undefined ? undefined : xeroConnected ? t('settings.connected') : t('settings.disconnected')

  return (
    <Screen
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={styles.content}
      header={
        <NavHeader
          title={t('settings.title')}
          leadingLabel={t('auth.back')}
          divider="onScroll"
          scrolled={scrollHeader.scrolled}
          onLeadingPress={navigation.goBack}
        />
      }
    >
      <ProfileGroup title={t('settings.app')}>
        <ListRow
          leading={<Icon name="moon" size={20} color={colors.accentText} />}
          title={t('settings.appearance')}
          subtitle={stacked ? activeThemeName : undefined}
          value={stacked ? undefined : activeThemeName}
          valueTone="muted"
          chevron
          accessibilityLabel={`${t('settings.appearance')}, ${activeThemeName}`}
          accessibilityHint={t('settings.appearanceHint')}
          onPress={() => navigation.navigate('Appearance')}
        />
        <ListRow
          leading={<Icon name="message" size={20} color={colors.accentText} />}
          title={t('language.title')}
          subtitle={stacked ? language : undefined}
          value={stacked ? undefined : language}
          valueTone="muted"
          accessibilityLabel={`${t('language.title')}, ${language}`}
          chevron
          onPress={() => navigation.navigate('Language')}
        />
        <ListRow
          leading={<Icon name="sync" size={20} color={colors.accentText} />}
          title={t('settings.sync')}
          chevron
          divider={false}
          onPress={() => navigation.navigate('SyncHealth')}
        />
      </ProfileGroup>

      <ProfileGroup title={t('settings.payments')}>
        <ListRow
          leading={<Icon name="card" size={20} color={colors.accentText} />}
          title={t('settings.payout')}
          chevron
          accessibilityHint={t('settings.payoutHint')}
          onPress={() => navigation.navigate('PayoutSetup')}
        />
        <ListRow
          leading={<Icon name="link" size={20} color={colors.accentText} />}
          title="Xero"
          subtitle={stacked ? xeroLabel : undefined}
          trailing={!stacked && xeroConnected ? (
            <StatusText label={t('settings.connected')} tone="positive" emphasis="quiet" />
          ) : undefined}
          value={!stacked && !xeroConnected ? xeroLabel : undefined}
          valueTone="muted"
          accessibilityLabel={xeroLabel ? `Xero, ${xeroLabel}` : 'Xero'}
          chevron
          divider={false}
          onPress={() => navigation.navigate('Integrations')}
        />
      </ProfileGroup>
      <View style={styles.legal}>
        <ScreenFooter>
          <View style={styles.links}>
            {INFO_PAGES.map(page => (
              <Pressable
                key={page}
                accessibilityRole="link"
                accessibilityLabel={t(`settings.${page}`)}
                style={({ pressed }) => [styles.link, pressed && styles.pressed]}
                onPress={() => navigation.navigate('SettingsInfo', { page })}
              >
                <AppText tone="accent" variant="label">{t(`settings.${page}`)}</AppText>
              </Pressable>
            ))}
          </View>
          {version && (
            <AppText variant="caption" tone="muted" align="center">{t('settings.version', { version })}</AppText>
          )}
        </ScreenFooter>
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { flexGrow: 1, paddingTop: t.space.m, gap: t.space.l },
  links: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' },
  link: { paddingHorizontal: t.space.m, minWidth: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  pressed: { opacity: 0.65 },
  legal: { marginTop: 'auto', marginHorizontal: -t.size.screenPadding },
}))
