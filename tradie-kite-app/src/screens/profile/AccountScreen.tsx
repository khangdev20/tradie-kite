import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Pressable, RefreshControl, type ScrollView, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAppTranslation } from '../../i18n'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import {
  AppText,
  initialsOf,
  CompactHeaderBar,
  Icon,
  NavHeader,
  Screen,
  StatusDot,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import { useAccountControls, useSignOut } from './useAccountControls'
import { ProfileGroup } from './ProfileGroup'
import { ProfileIcon, type ProfileIconName } from './ProfileIcon'
import { ProfileReadinessCard } from './ProfileReadinessCard'
import { useSheetFocus } from '../../components/shared/useSheetFocus'
import { ActionSheet } from '../../components/shared/ActionSheet'
import { useDockLayout } from '../../hooks/useDockLayout'
import { useTabScrollToTop } from '../../hooks/useTabScrollToTop'
import { useAuthStore } from '../../store/auth.store'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useEntitlements } from '../../hooks/useEntitlements'
import api from '../../services/apiService'
import {
  buildReadinessChecklist,
  formatTradeLabel,
  type OnboardingStatusPayload,
  type ReadinessItem,
  type TradeDocumentPayload,
} from '../../utils/readiness'
import { accountAbnSample, accountContactSample, customersOnAppSample } from '../../sample/money'

type Props = NativeStackScreenProps<ProfileStackParamList, 'ProfileMain' | 'Account'>

interface ProfileRowProps {
  icon: ProfileIconName
  title: string
  subtitle?: string
  trailing?: React.ReactNode
  divider?: boolean
  onPress?: () => void
  accessibilityHint?: string
  accessibilityLabel?: string
}

function ProfileRow({ icon, title, subtitle, trailing, divider = true, onPress, accessibilityHint, accessibilityLabel }: ProfileRowProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const stacked = width / fontScale < (subtitle?.includes('\n') ? 400 : 360)
  const spoken = accessibilityLabel ?? [title, subtitle].filter(Boolean).join(', ')
  const body = (
    <>
      <ProfileIcon name={icon} size={21} color={colors.accentText} />
      <View style={[styles.rowText, stacked && styles.stacked]}>
        <AppText variant="bodyStrong" style={styles.shrink}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="label" tone="muted" align={stacked ? 'left' : 'right'} style={styles.shrink}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {trailing}
      {onPress ? <Icon name="chevronRight" size={18} color={colors.textSubtle} /> : null}
      {divider && <View style={styles.divider} />}
    </>
  )

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        {body}
      </Pressable>
    )
  }

  return (
    <View accessible accessibilityLabel={spoken} style={styles.row}>
      {body}
    </View>
  )
}

export function AccountScreen(props: Props) {
  const id = useAuthStore((s) => s.profileContext?.activeProfile.id)
  const sheet = useSheetFocus()
  // Recreate profile-scoped requests (including useEntitlements) on every organisation change.
  return <AccountContent key={id} {...props} sheet={sheet} />
}

function AccountContent({ navigation, route, sheet }: Props & { sheet: ReturnType<typeof useSheetFocus> }) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const scrollRef = useRef<ScrollView>(null)
  const scrollHeader = useScrollHeader({ compactThreshold: 64 })
  const { paddingBottom } = useDockLayout()
  useTabScrollToTop(navigation, scrollRef, scrollHeader.scrollToTop)
  const { width, fontScale } = useWindowDimensions()

  const tradieId = useAuthStore((s) => s.tradieId)
  const firstName = useAuthStore((s) => s.firstName)
  const profileContext = useAuthStore((s) => s.profileContext)
  const handleLogout = useSignOut()
  const refreshProfileContext = useAuthStore((s) => s.refreshProfileContext)

  const { queue } = useOfflineQueue()
  const controls = useAccountControls(tradieId)
  const { subscription } = useEntitlements()

  const [onboarding, setOnboarding] = useState<OnboardingStatusPayload | null>(null)
  const [readinessItems, setReadinessItems] = useState<ReadinessItem[]>([])
  const [customerCount, setCustomerCount] = useState<number | null>(null)
  const [loadingSummary, setLoadingSummary] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [switchingProfile, setSwitchingProfile] = useState(false)
  const switchPending = useRef(false)
  const [unconfirmed, setUnconfirmed] = useState(false)
  const [completeData, setCompleteData] = useState(false)
  const summaryRequest = useRef(0)

  const loadAccountSummary = useCallback(async () => {
    const request = ++summaryRequest.current
    const [statusRes, docsRes, customersRes] = await Promise.allSettled([
      api.get('/onboarding/status') as Promise<{ data?: OnboardingStatusPayload }>,
      api.get('/documents') as Promise<{ data?: { documents?: TradeDocumentPayload[] } }>,
      api.get('/customers') as Promise<{ data?: { customers?: unknown[] } }>,
    ])

    if (request !== summaryRequest.current) return
    const status = statusRes.status === 'fulfilled' ? statusRes.value?.data : undefined
    const docs = docsRes.status === 'fulfilled' ? docsRes.value?.data?.documents : undefined
    const customers = customersRes.status === 'fulfilled' ? customersRes.value?.data?.customers : undefined
    setCustomerCount(Array.isArray(customers) ? customers.length : null)
    setOnboarding(status ?? null)
    const hasDocs = Array.isArray(docs)
    const complete =
      typeof status?.tradie?.abn_verified === 'boolean' &&
      Array.isArray(status.required_documents) &&
      status.required_documents.length > 0 &&
      hasDocs
    const items = buildReadinessChecklist(status ?? null, hasDocs ? docs : [])
    // Partial responses can identify expired documents, but cannot establish a total.
    setCompleteData(complete)
    setReadinessItems(complete ? items : items.filter((item) => item.state === 'danger'))

    setLoadingSummary(false)
    setRefreshing(false)
  }, [])

  useEffect(() => {
    loadAccountSummary()
  }, [loadAccountSummary])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    loadAccountSummary()
  }, [loadAccountSummary])

  const switchToProfile = async (profileId: string) => {
    sheet.dismiss()
    if (profileId === profileContext?.activeProfile.id || switchPending.current) return
    switchPending.current = true
    setSwitchingProfile(true)
    try {
      await api.post('/auth/profile', { profileId })
      await refreshProfileContext('changed')
      if (useAuthStore.getState().profileContext?.activeProfile.id !== profileId) {
        // The server accepted the switch but /auth/me could not confirm it.
        setUnconfirmed(true)
      }
    } catch (err: any) {
      Alert.alert(t('profile.switchFailed'), err?.message || t('profile.switchError'))
    } finally {
      switchPending.current = false
      setSwitchingProfile(false)
    }
  }

  const accountFirst = profileContext?.account.firstName || onboarding?.tradie?.first_name || firstName || ''
  const accountLast = profileContext?.account.lastName || onboarding?.tradie?.last_name || ''
  const displayName = [accountFirst, accountLast].filter(Boolean).join(' ') || t('profile.account')

  const trade = unconfirmed ? undefined : onboarding?.tradie?.trade_type
  const tradeLabel = t(`trades.${trade?.toUpperCase() || 'OTHER'}`, { defaultValue: formatTradeLabel(trade) })
  const hasDanger = readinessItems.some((item) => item.state === 'danger')
  const docsNeedsAttention = readinessItems.some((item) => item.state !== 'positive')
  const businessName = profileContext?.activeProfile.orgName || onboarding?.tradie?.business_name || t('profile.business')
  const profiles = profileContext?.profiles ?? []
  const hasMultipleProfiles = profiles.length > 1

  // "· N on the app" has no API yet: dev builds only (src/sample/money.ts), never more than the total.
  const onApp =
    customerCount !== null && customersOnAppSample !== undefined
      ? Math.min(customersOnAppSample, customerCount)
      : undefined
  const customersSubtitle =
    customerCount === null
      ? undefined
      : onApp === undefined
      ? String(customerCount)
      : t('profile.onApp', { onApp, total: customerCount })
  const contact = accountContactSample
  const contactSubtitle = contact ? [contact.phone, contact.email].filter(Boolean).join('\n') : undefined
  const businessSubtitle = [businessName, accountAbnSample ? `ABN ${accountAbnSample}` : null]
    .filter(Boolean)
    .join(', ')

  const planLabel = subscription?.planCode
    ? subscription.planCode
        .split(/[_\s-]+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ')
    : null
  const syncSubtitle = queue.length > 0 ? t('profile.queued', { count: queue.length }) : t('profile.synced')

  const showBack = route?.name === 'Account'
  const business = (
    <>
      <ProfileIcon name="hat" color={colors.accentText} size={24} />
      <View style={styles.flex}>
        <AppText variant="bodyStrong">{businessName}</AppText>
        {accountAbnSample && (
          <AppText variant="caption" tone="muted">
            ABN {accountAbnSample}
          </AppText>
        )}
      </View>
      {hasMultipleProfiles && (
        <View style={styles.switchLabel}>
          <AppText variant="bodySm" weight="600" tone="accent">
            {switchingProfile ? t('profile.switching') : t('profile.switch')}
          </AppText>
          <ProfileIcon name="swap" color={colors.accentText} size={20} />
        </View>
      )}
    </>
  )
  const businessStyle = [styles.business, width / fontScale < 300 && styles.businessStacked]

  return (
    <Screen
      key={fontScale}
      scroll
      scrollRef={scrollRef}
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      header={
        showBack ? (
          <NavHeader
            title={t('profile.account')}
            leadingLabel={t('auth.back')}
            titlePressLabel={t('profile.top', { title: t('profile.account') })}
            divider="onScroll"
            scrolled={scrollHeader.scrolled}
            onLeadingPress={navigation.goBack}
            onTitlePress={() => scrollHeader.scrollToTop(scrollRef.current)}
          />
        ) : undefined
      }
      overlay={
        !showBack ? (
          <>
            <View pointerEvents="none" style={[styles.inset, { height: insets.top }]} />
            <CompactHeaderBar
              testID="account-compact-header"
              title={displayName}
              titlePressLabel={t('profile.top', { title: displayName })}
              visible={scrollHeader.compact}
              onTitlePress={() => scrollHeader.scrollToTop(scrollRef.current)}
            />
          </>
        ) : undefined
      }
      contentStyle={[styles.content, width < 360 && styles.narrow, !showBack && { paddingBottom }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
    >
      <View style={styles.identity}>
        <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <AppText variant="subtitle" weight="600" maxFontSizeMultiplier={1.15} style={styles.initials}>
            {initialsOf(displayName)}
          </AppText>
        </View>
        <View style={styles.person}>
          <AppText variant="heading" accessibilityRole="header">
            {displayName}
          </AppText>
          <AppText variant="bodySm" tone="muted">
            {!hasMultipleProfiles && !unconfirmed ? [tradeLabel, businessSubtitle].join(' · ') : tradeLabel}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.Settings')}
          onPress={() => navigation.navigate('Settings')}
          style={({ pressed }) => [styles.settings, pressed && styles.pressed]}
        >
          <ProfileIcon name="settings" color={colors.text} />
        </Pressable>
      </View>
      {unconfirmed ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.retry')}
          accessibilityHint={t('profile.retryHint')}
          style={styles.business}
          onPress={async () => {
            await refreshProfileContext('changed')
            if (useAuthStore.getState().profileContextCurrent) setUnconfirmed(false)
          }}
        >
          <AppText variant="bodyStrong" tone="warning" style={styles.flex}>
            {t('profile.retryText')}
          </AppText>
        </Pressable>
      ) : hasMultipleProfiles ? (
        <Pressable
          ref={sheet.trigger}
          accessibilityRole="button"
          accessibilityLabel={t('profile.choose')}
          accessibilityValue={{ text: businessSubtitle }}
          accessibilityState={{ busy: switchingProfile, disabled: switchingProfile }}
          disabled={switchingProfile}
          onPress={() => sheet.setVisible(true)}
          style={({ pressed }) => [...businessStyle, pressed && styles.pressed]}
        >
          {business}
        </Pressable>
      ) : null}

      <ProfileReadinessCard
        loading={loadingSummary}
        completeData={completeData && !unconfirmed}
        items={unconfirmed ? [] : readinessItems}
        trade={tradeLabel}
        onPress={() => navigation.navigate('Readiness')}
      />

      <ProfileGroup title={t('profile.clients')}>
        <ProfileRow
          icon="customers"
          title={t('profile.customers')}
          subtitle={unconfirmed ? undefined : customersSubtitle}
          onPress={() => navigation.navigate('Customers')}
        />
        <ProfileRow
          icon="doc"
          title={t('profile.Documents')}
          accessibilityLabel={docsNeedsAttention && !unconfirmed ? t('profile.attention') : undefined}
          subtitle={docsNeedsAttention && !unconfirmed ? t(hasDanger ? 'ready.expired' : 'ready.step') : undefined}
          trailing={docsNeedsAttention && !unconfirmed ? <StatusDot tone={hasDanger ? 'danger' : 'warning'} /> : undefined}
          onPress={() => navigation.navigate('Documents')}
        />
        {contactSubtitle ? <ProfileRow icon="phone" title={t('profile.contact')} subtitle={contactSubtitle} /> : null}
        <ProfileRow
          icon="star"
          title={t('profile.reviews')}
          accessibilityHint={t('profile.reviewsHint')}
          onPress={() => navigation.navigate('Reviews')}
        />
        <ProfileRow
          icon="public"
          title={t('profile.public')}
          subtitle={t('profile.find')}
          onPress={() => navigation.navigate('PublicProfile')}
        />
        <ProfileRow
          icon="website"
          title={t('profile.site')}
          accessibilityHint={t('profile.siteHint')}
          divider={false}
          onPress={() => navigation.navigate('Website')}
        />
      </ProfileGroup>

      <ProfileGroup title={t('profile.money')}>
        <ProfileRow icon="earn" title={t('profile.Earnings')} onPress={() => navigation.navigate('Earnings')} />
        <ProfileRow icon="receipt" title={t('profile.Expenses')} onPress={() => navigation.navigate('Expenses')} />
        <ProfileRow
          icon="bank"
          title={t('profile.getPaid')}
          accessibilityHint={t('profile.bank')}
          onPress={() => navigation.navigate('PayoutSetup')}
        />
        <ProfileRow
          icon="card"
          title={t('profile.billing')}
          accessibilityLabel={planLabel && !unconfirmed ? t('profile.plan', { name: planLabel }) : undefined}
          accessibilityHint={t('profile.billingHint')}
          subtitle={unconfirmed ? undefined : planLabel ?? undefined}
          onPress={() => navigation.navigate('BillingPlan')}
        />
        <ProfileRow
          icon="sync"
          title={t('profile.integrations')}
          subtitle="Xero"
          divider={false}
          onPress={() => navigation.navigate('Integrations')}
        />
      </ProfileGroup>

      <ProfileGroup title={t('profile.tools')}>
        <ProfileRow icon="settings" title={t('profile.Settings')} onPress={() => navigation.navigate('Settings')} />
        <ProfileRow
          icon="mapPin"
          title={t('profile.nearby')}
          accessibilityHint={t('profile.suppliers')}
          onPress={() => navigation.navigate('Supplies')}
        />
        <ProfileRow
          icon="user"
          title={t('profile.team')}
          accessibilityHint={t('profile.members')}
          onPress={() => navigation.navigate('Team')}
        />
        <ProfileRow
          icon="info"
          title={t('profile.language')}
          accessibilityHint={t('profile.langHint')}
          onPress={() => navigation.navigate('Language')}
        />
        <ProfileRow
          icon="sync"
          title={t('profile.sync')}
          subtitle={syncSubtitle}
          trailing={queue.length > 0 ? <StatusDot tone="warning" /> : undefined}
          divider={false}
          onPress={() => navigation.navigate('SyncHealth')}
        />
      </ProfileGroup>

      <ProfileGroup title={t('profile.security')}>
        <ProfileRow icon="logOut" title={t('profile.everywhere')}
          onPress={() => controls.confirm('logout-all', displayName)} />
        <ProfileRow icon="settings" title={t('profile.delete')} divider={false}
          accessibilityHint={t('profile.deleteHint')}
          onPress={() => controls.confirm('delete', displayName)} />
        {controls.busy && <AppText accessibilityLiveRegion="polite">{t('profile.updating')}</AppText>}
      </ProfileGroup>

      {/* Sign out */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('profile.signOut')}
        disabled={controls.busy}
        onPress={handleLogout}
        style={({ pressed }) => [styles.signOutBtn, pressed && styles.pressed]}
      >
        <Icon name="logOut" size={18} color={colors.dangerText} />
        <AppText variant="bodyStrong" tone="danger">
          {t('profile.signOut')}
        </AppText>
      </Pressable>

      <ActionSheet
        visible={sheet.visible}
        scrollOptions
        title={t('profile.choose')}
        subtitle={t('profile.chooseHelp')}
        options={profiles.map((p) => {
          const role = t(`profile.${p.role}`, { defaultValue: p.role })
          const isActive = p.id === profileContext?.activeProfile.id
          return {
            label: p.orgName,
            description: isActive ? `${role} · ${t('profile.current')}` : role,
            icon: isActive ? 'checkCircle' : 'briefcase',
            onPress: () => switchToProfile(p.id),
          }
        })}
        onClose={sheet.dismiss}
      />
    </Screen>
  )
}

const useStyles = makeStyles((t) => {
  const backgroundColor = t.colors.bg
  return {
    content: {
      flexGrow: 1,
      gap: t.space.ml,
      paddingTop: t.space.m,
      paddingBottom: t.space.xxl,
      backgroundColor,
    },
    narrow: { paddingHorizontal: t.space.m },
    flex: { flex: 1 },
    shrink: { flexShrink: 1 },
    person: { flex: 1, minWidth: 116, gap: t.space.xs },
    inset: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor },
    identity: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: t.space.sm,
    },
    avatar: {
      width: 58,
      height: 58,
      borderRadius: 29,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.ctaTint,
    },
    initials: { color: t.colors.ctaTintText },
    settings: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    business: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 54,
      borderTopColor: t.colors.hairline,
      borderTopWidth: 1,
      paddingVertical: t.space.sm,
      gap: t.space.sm,
    },
    businessStacked: { flexDirection: 'column', alignItems: 'flex-start' },
    switchLabel: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: t.space.m,
      minHeight: 56,
      paddingVertical: t.space.sm,
    },
    divider: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      height: 1,
      backgroundColor: t.colors.hairline,
    },
    rowText: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: t.space.s },
    stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 2 },
    signOutBtn: {
      marginTop: t.space.s,
      minHeight: t.size.buttonMd,
      borderRadius: t.radius.control,
      backgroundColor: t.colors.dangerTint,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: t.space.s,
    },
    pressed: {
      opacity: 0.72,
    },
  }
})
