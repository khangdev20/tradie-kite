import React from 'react'
import { useWindowDimensions, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import {
  AppText,
  Icon,
  NavHeader,
  Screen,
  SectionLabel,
  StatusText,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import { RoofFrame } from '../../components/shared/RoofFrame'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Website'>

const DOMAIN = 'davesplumbing.com.au'
const BENEFITS = [
  'Choose a layout and add your own photos.',
  'Connect your own web address.',
  'Take bookings and payments through your site.',
]

export function WebsiteScreen({ navigation }: Props) {
  const styles = useStyles()
  const { colors } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const scrollHeader = useScrollHeader()

  return (
    <Screen
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={styles.content}
      header={
        <NavHeader
          title="Your website"
          leadingLabel="Back to profile"
          divider="onScroll"
          scrolled={scrollHeader.scrolled}
          onLeadingPress={navigation.goBack}
        />
      }
    >
      <View style={styles.intro}>
        <StatusText label="Coming soon" tone="warning" />
        <AppText variant="title" accessibilityRole="header">Website add-on</AppText>
        <AppText variant="bodySm" tone="muted">
          Give customers a single place to see your work, book a job and pay you.
        </AppText>
      </View>

      <View style={styles.section}>
        <SectionLabel label="Example website" />
        <View
          style={styles.browser}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Example website for Dave’s Plumbing at ${DOMAIN}. Hot water, drains and bathrooms in Brisbane.`}
        >
          <View style={styles.address}>
            <Icon name="link" size={15} color={colors.textMuted} />
            <AppText variant="caption" tone="muted" style={styles.domain}>{DOMAIN}</AppText>
          </View>
          <View style={styles.site}>
            <View style={styles.copy}>
              <AppText variant="caption" weight="600" tone="onAccent">Dave’s Plumbing</AppText>
              <AppText variant="subtitle" tone="onAccent">Hot water, drains and bathrooms in Brisbane</AppText>
            </View>
            {width / fontScale >= 380 ? <RoofFrame ink={colors.onAccent} /> : null}
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="subtitle" accessibilityRole="header">What’s included</AppText>
        {BENEFITS.map((benefit) => (
          <View key={benefit} style={styles.benefit}>
            <Icon name="check" size={18} color={colors.accentText} />
            <AppText variant="bodySm" style={styles.benefitText}>{benefit}</AppText>
          </View>
        ))}
      </View>

      <View style={styles.price}>
        <AppText variant="label" tone="muted">Planned price</AppText>
        <AppText variant="headline" tabular>$15 a month</AppText>
        <AppText variant="bodySm" tone="muted">GST included. Cancel any time.</AppText>
        <AppText variant="bodySm" tone="muted">Your public profile stays free.</AppText>
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingTop: t.space.m, paddingBottom: t.space.xxl, gap: t.space.l },
  intro: { gap: t.space.s },
  section: { gap: t.space.sm },
  browser: { backgroundColor: t.colors.surface, borderRadius: t.radius.card, overflow: 'hidden' },
  address: { padding: t.space.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space.s },
  domain: { flexShrink: 1 },
  site: {
    padding: t.space.ml, backgroundColor: t.colors.accent,
    flexDirection: 'row', alignItems: 'center', gap: t.space.s,
  },
  copy: { flex: 1, gap: t.space.s },
  benefit: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.sm },
  benefitText: { flex: 1 },
  price: { borderTopWidth: 1, borderTopColor: t.colors.hairline, paddingTop: t.space.m, gap: t.space.xs },
}))
