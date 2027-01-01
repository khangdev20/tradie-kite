import { Group, SectionIcon } from '../../components/shared/Group'
import React from 'react'
import { Alert, Linking, Pressable, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useAppTranslation } from '../../i18n'
import { AppText, makeStyles, NavHeader, Screen, useScrollHeader } from '@tradiemate/ui-native'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { LegalDocument, documents, type DocumentPage } from '../../components/shared/LegalDocument'

type Props = NativeStackScreenProps<ProfileStackParamList, 'SettingsInfo'>

const topics = ['jobs', 'invoice', 'sync'] as const
const topicIcons = { jobs: 'calendar', invoice: 'card', sync: 'sync' } as const
const supportEmail = 'support@tradiemate.com.au'

function Help() {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const contact = () => {
    Linking.openURL(`mailto:${supportEmail}`).catch(() => Alert.alert(t('settings.mailFailed'), supportEmail))
  }
  return (
    <>
      <Group spaced>
        {topics.map(topic => (
          <View key={topic} style={styles.topic}>
            <SectionIcon name={topicIcons[topic]}>
              <AppText accessibilityRole="header" variant="bodyStrong">{t(`settings.${topic}Question`)}</AppText>
            </SectionIcon>
            <AppText tone="muted">{t(`settings.${topic}Answer`)}</AppText>
          </View>
        ))}
      </Group>
      <Group tone="tint">
        <Pressable accessibilityRole="link" onPress={contact} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
          <SectionIcon name="mail">
            <AppText variant="bodyStrong">{t('settings.contact')}</AppText>
          </SectionIcon>
          <AppText tone="accent">{supportEmail}</AppText>
        </Pressable>
      </Group>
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
          <LegalDocument page={page} />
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
  pressed: { opacity: 0.65 },
  topic: { gap: theme.space.s, paddingVertical: theme.space.s },
  link: { minHeight: 48, justifyContent: 'center', gap: theme.space.xs },
}))
