import React from 'react'
import { Alert, Linking, Pressable, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useAppTranslation } from '../../i18n'
import { AppText, makeStyles, NavHeader, Screen, useScrollHeader } from '@tradiemate/ui-native'
import type { ProfileStackParamList } from '../../app/navigation/types'

type Props = NativeStackScreenProps<ProfileStackParamList, 'SettingsInfo'>
type DocumentPage = Exclude<Props['route']['params']['page'], 'help'>

const documents: Record<DocumentPage, string> = {
  privacy: require('../../../../docs/legal/privacy-policy.md'),
  terms: require('../../../../docs/legal/terms-and-conditions.md'),
  community: require('../../../../docs/legal/community-standards.md'),
}
const topics = ['jobs', 'invoice', 'sync'] as const
const supportEmail = 'support@tradiemate.com.au'

function Help() {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const contact = () => {
    Linking.openURL(`mailto:${supportEmail}`).catch(() => Alert.alert(t('settings.mailFailed'), supportEmail))
  }
  return (
    <>
      {topics.map(topic => (
        <View key={topic} style={styles.topic}>
          <AppText accessibilityRole="header" variant="bodyStrong">{t(`settings.${topic}Question`)}</AppText>
          <AppText tone="muted">{t(`settings.${topic}Answer`)}</AppText>
        </View>
      ))}
      <Pressable accessibilityRole="link" onPress={contact} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
        <AppText variant="bodyStrong">{t('settings.contact')}</AppText>
        <AppText tone="accent">{supportEmail}</AppText>
      </Pressable>
    </>
  )
}

export function SettingsInfoScreen({ navigation, route }: Props) {
  const { page } = route.params
  const { t } = useAppTranslation()
  const styles = useStyles()
  const scroll = useScrollHeader()
  return (
    <Screen
      scroll
      showsVerticalScrollIndicator
      contentStyle={styles.content}
      onScroll={scroll.onScroll}
      scrollEventThrottle={scroll.scrollEventThrottle}
      header={
        <NavHeader
          title={t(`settings.${page}`)}
          leadingLabel={t('auth.back')}
          onLeadingPress={navigation.goBack}
          divider="onScroll"
          scrolled={scroll.scrolled}
        />
      }
    >
      {page === 'help' ? <Help /> : (
        <>
          <AppText tone="warning" variant="label">{t('settings.draft')}</AppText>
          {documents[page].split(/\r?\n/).map((line, index) => {
            if (!line.trim() || line === '---') return null
            const heading = line.startsWith('#')
            // Only the local documents are linked below. Preserve external URLs as text.
            const text = line.replace(/^(#+ |> )/, '').replace(/^- /, '• ')
              .replace(/\*\*(.+?)\*\*/g, '$1').replace(/_\[([^\]]+)\]_/g, '[$1]')
              .replace(/\[([^\]]+)\]\(\.\/[^)]+\)/g, '$1')
              .replace(/\[([^\]]+)\]\((https:[^)]+)\)/g, '$1 ($2)')
            return (
              <AppText
                key={index}
                accessibilityLanguage="en-AU"
                accessibilityRole={heading ? 'header' : undefined}
                variant={heading ? 'navTitle' : 'body'}
                style={heading && styles.heading}
                selectable
              >
                {text}
              </AppText>
            )
          })}
          {(Object.keys(documents) as DocumentPage[]).filter(other => other !== page).map(other => (
            <Pressable
              key={other}
              accessibilityRole="link"
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}
              onPress={() => navigation.push('SettingsInfo', { page: other })}
            >
              <AppText tone="accent">{t(`settings.${other}`)}</AppText>
            </Pressable>
          ))}
        </>
      )}
    </Screen>
  )
}

const useStyles = makeStyles(theme => ({
  content: { paddingTop: theme.space.m, paddingBottom: theme.space.xl, gap: theme.space.sm },
  heading: { marginTop: theme.space.m },
  pressed: { opacity: 0.65 },
  topic: { gap: theme.space.xs, paddingBottom: theme.space.m, borderBottomWidth: 1, borderBottomColor: theme.colors.hairline },
  link: { minHeight: 48, justifyContent: 'center', gap: theme.space.xs },
}))
