import React from 'react'
import { AppText, makeStyles } from '@tradiemate/ui-native'
import { useAppTranslation } from '../../i18n'

export type DocumentPage = 'terms' | 'privacy' | 'community'

export const documents: Record<DocumentPage, string> = {
  privacy: require('../../../../docs/legal/privacy-policy.md'),
  terms: require('../../../../docs/legal/terms-and-conditions.md'),
  community: require('../../../../docs/legal/community-standards.md'),
}

/** Bundle the same offline text for onboarding and Settings. */
export function LegalDocument({ page }: { page: DocumentPage }) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  return (
    <>
      <AppText tone="warning" variant="label">{t('settings.draft')}</AppText>
      {documents[page].split(/\r?\n/).map((line, index) => {
        if (!line.trim() || line === '---') return null
        const heading = line.startsWith('#')
        // Settings links to the other local documents. Keep external URLs as text.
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
    </>
  )
}

const useStyles = makeStyles(theme => ({
  heading: { marginTop: theme.space.m },
}))
