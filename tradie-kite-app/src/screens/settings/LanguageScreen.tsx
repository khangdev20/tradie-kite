import { Group } from '../../components/shared/Group'
import React from 'react'
import { View } from 'react-native'
import { useAppTranslation } from '../../i18n'
import {
  NavHeader,
  Screen,
  SelectableRow,
  makeStyles,
} from '@tradiemate/ui-native'
import { useLanguageStore } from '../../store/language.store'
import { SupportedLocale } from '../../i18n/locale'

const LANGUAGE_OPTIONS: Array<{
  value: SupportedLocale
  translationKey: string
}> = [
  { value: 'en-AU', translationKey: 'language.english' },
  { value: 'zh-Hans', translationKey: 'language.chineseSimplified' },
]

export function LanguageScreen({ navigation }: any) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const followsSystem = useLanguageStore((state) => state.followsSystem)
  const language = useLanguageStore((state) => state.language)
  const setLanguage = useLanguageStore((state) => state.setLanguage)
  const resetLanguage = useLanguageStore((state) => state.resetLanguage)

  return (
    <Screen
      scroll
      header={
        <NavHeader
          title={t('language.title')}
          leadingLabel={t('auth.back')}
          onLeadingPress={() => navigation.goBack()}
        />
      }
    >
      <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={t('language.title')}>
        {LANGUAGE_OPTIONS.map((option) => {
          const selected = !followsSystem && language === option.value
          return (
            <Group key={option.value} flush style={styles.option} tone={selected ? 'tint' : 'surface'}>
              <SelectableRow
                title={t(option.translationKey)}
                subtitle={language === option.value ? undefined : t(option.translationKey, { lng: option.value })}
                accessibilityRole="radio"
                selected={selected}
                divider={false}
                avatar={false}
                onToggle={() => setLanguage(option.value)}
              />
            </Group>
          )
        })}
        <Group flush style={styles.option} tone={followsSystem ? 'tint' : 'surface'}>
          <SelectableRow
            accessibilityRole="radio"
            selected={followsSystem}
            avatar={false}
            title={t('language.systemDefault')}
            onToggle={resetLanguage}
            divider={false}
          />
        </Group>
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  option: { paddingHorizontal: t.space.sm },
  list: {
    marginTop: t.space.m,
    gap: t.space.sm,
  },
}))
