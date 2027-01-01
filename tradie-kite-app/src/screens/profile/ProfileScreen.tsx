import { Group } from '../../components/shared/Group'
import React, { useState, useEffect } from 'react'
import { View, Pressable, Alert, Linking, useWindowDimensions } from 'react-native'
import {
  AppText,
  Button,
  Icon,
  IconButton,
  type IconName,
  ListRow,
  NavHeader,
  Screen,
  SkeletonList,
  StatusText,
  type StatusTone,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import { ProfileGroup } from './ProfileGroup'
import { useEntitlements } from '../../hooks/useEntitlements'
import { useSignOut } from './useAccountControls'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import api from '../../services/apiService'
import { format } from 'date-fns'
import { useTranslation } from 'react-i18next'

interface BillingPlan {
  code: string
  displayName: string
  priceCents: number
  currency: string
  billingInterval: string
  features: string[]
  checkoutAvailable: boolean
}

function formatPlanName(code?: string): string {
  if (!code) return 'Free'
  return code
    .toLowerCase()
    .split('_')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
    .join(' ')
}

function formatStatusLabel(status?: string): string {
  switch (status) {
    case 'ACTIVE':
      return 'Active'
    case 'TRIALING':
      return 'Trialing'
    case 'PAST_DUE':
      return 'Past due'
    case 'CANCELED':
      return 'Canceled'
    default:
      return status || 'Unavailable'
  }
}

export function ProfileScreen({ navigation }: any) {
  const { t } = useTranslation('common')
  const { subscription, getEntitlement, loading, error, refresh } = useEntitlements()
  const manageBilling = subscription?.canManageBilling ?? Boolean(subscription && subscription.planCode !== 'FREE')
  const handleLogout = useSignOut()
  const { queue, syncing } = useOfflineQueue()
  const { isConnected } = useNetworkState()
  const { width, fontScale } = useWindowDimensions()
  const syncStatus = isConnected ? (syncing ? 'Syncing…' : 'Online') : 'Offline'
  const syncLabel = queue.length ? `${syncStatus} · ${queue.length} queued` : syncStatus
  const stackSync = width / fontScale < 330 || queue.length > 0
  const { colors } = useTheme()
  const styles = useStyles()

  const [plans, setPlans] = useState<BillingPlan[]>([])
  const [plansLoading, setPlansLoading] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)

  const loadPlans = async () => {
    try {
      setPlansLoading(true)
      const res = (await api.get('/billing/plans')) as any
      if (res && res.success) {
        setPlans(res.data.plans || [])
      }
    } catch (err) {
      console.warn('Failed to load plans:', err)
      setPlans([])
    } finally {
      setPlansLoading(false)
    }
  }

  useEffect(() => {
    loadPlans()
  }, [])

  const handleUpgrade = async (planCode: string) => {
    try {
      setActionLoading(true)
      const res = (await api.post('/billing/checkout-session', {
        planCode,
        successUrl: 'tradiemate://billing/success',
        cancelUrl: 'tradiemate://billing/cancel',
      })) as any

      if (res && res.success && res.data.checkoutUrl) {
        await Linking.openURL(res.data.checkoutUrl)
      } else {
        throw new Error('Checkout URL not found')
      }
    } catch (err: any) {
      Alert.alert('Checkout Failed', err.message || 'Unable to open Stripe checkout.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleManageBilling = async () => {
    try {
      setActionLoading(true)
      const res = (await api.post('/billing/portal-session', {
        returnUrl: 'tradiemate://billing/portal',
      })) as any
      if (res && res.success && res.data.portalUrl) {
        await Linking.openURL(res.data.portalUrl)
      } else {
        throw new Error('Portal URL not found')
      }
    } catch (err: any) {
      Alert.alert('Portal Failed', err.message || 'Unable to open Stripe portal.')
    } finally {
      setActionLoading(false)
    }
  }

  const formatAUD = (cents: number) => {
    return new Intl.NumberFormat('en-AU', {
      style: 'currency',
      currency: 'AUD',
      minimumFractionDigits: 0,
    }).format(cents / 100)
  }

  const getStatusTone = (status: string): StatusTone => {
    switch (status) {
      case 'ACTIVE':
        return 'positive'
      case 'TRIALING':
        return 'neutral'
      case 'PAST_DUE':
        return 'warning'
      case 'CANCELED':
        return 'danger'
      default:
        return 'neutral'
    }
  }

  const usage = [
    { label: 'Jobs', used: subscription?.usage.jobsCreated ?? 0, limit: getEntitlement('maxJobsPerMonth') },
    { label: 'Invoices', used: subscription?.usage.invoicesCreated ?? 0, limit: getEntitlement('maxInvoicesPerMonth') },
  ]

  const canGoBack = typeof navigation?.canGoBack === 'function' ? navigation.canGoBack() : false
  const scrollHeader = useScrollHeader()

  const groups: Array<{
    title: string
    items: Array<{ label: string; screen: string; icon: IconName }>
  }> = [
    {
      title: 'Money',
      items: [
        { label: 'Earnings & Payouts', screen: 'Earnings', icon: 'cash' },
        { label: 'Expenses', screen: 'Expenses', icon: 'receipt' },
      ],
    },
    {
      title: 'Work & clients',
      items: [
        { label: 'Team Admin', screen: 'Team', icon: 'briefcase' },
        { label: 'Documents', screen: 'Documents', icon: 'document' },
        { label: 'Customers', screen: 'Customers', icon: 'user' },
        { label: 'Reviews', screen: 'Reviews', icon: 'star' },
        { label: 'Nearby Supplies', screen: 'Supplies', icon: 'mapPin' },
      ],
    },
    {
      title: 'Tools & settings',
      items: [
        { label: 'Integrations', screen: 'Integrations', icon: 'link' },
        { label: 'AI Voice Agent', screen: 'VoiceAgent', icon: 'phone' },
        { label: 'Your website', screen: 'Website', icon: 'share' },
        { label: 'Settings', screen: 'Settings', icon: 'settings' },
        { label: t('language.title'), screen: 'Language', icon: 'info' },
        ...(__DEV__
          ? [{ label: 'Design catalog (dev)', screen: 'DesignCatalog', icon: 'pen' as IconName }]
          : []),
      ],
    },
  ]

  return (
    <Screen
      key={fontScale}
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={styles.scrollContent}
      header={
        <NavHeader
          title="Account & Plan"
          leading={canGoBack ? 'back' : 'none'}
          onLeadingPress={canGoBack ? () => navigation.goBack() : undefined}
          divider="onScroll"
          scrolled={scrollHeader.scrolled}
          right={
            canGoBack ? undefined : (
              <Pressable
                style={({ pressed }) => [styles.logoutBtn, pressed && styles.pressed]}
                onPress={handleLogout}
                accessibilityRole="button"
                accessibilityLabel="Sign Out"
              >
                <AppText variant="label" tone="danger" weight="500">
                  Sign Out
                </AppText>
              </Pressable>
            )
          }
        />
      }
    >
      <Group tone="tint">
        {loading && !subscription ? (
          <SkeletonList rows={3} trailing={false} accessibilityLabel="Loading plan" />
        ) : !subscription ? (
          <AppText tone="warning" accessibilityRole="alert">Couldn’t load your plan and usage.</AppText>
        ) : (
          <View style={styles.summary}>
            <View style={styles.summaryBody}>
              <View style={styles.planTop}>
                <View style={styles.flex}>
                  <AppText variant="label" tone="muted">Current Plan</AppText>
                  <View style={styles.planLine}>
                    <AppText variant="title" accessibilityRole="header" accessibilityLiveRegion="polite">
                      {formatPlanName(subscription.planCode)}
                    </AppText>
                    <StatusText label={formatStatusLabel(subscription.status)} tone={getStatusTone(subscription.status)} />
                  </View>
                </View>
                <IconButton
                  icon="sync"
                  accessibilityLabel="Refresh plan"
                  onPress={refresh}
                  disabled={!isConnected || actionLoading}
                />
              </View>
              {subscription.cancelAtPeriodEnd && subscription.currentPeriodEnd ? (
                <AppText variant="bodySm" tone="warning" accessibilityLiveRegion="polite">
                  Your plan switches to Free on {format(new Date(subscription.currentPeriodEnd), 'dd MMMM yyyy')}.
                </AppText>
              ) : subscription.currentPeriodEnd ? (
                <AppText variant="caption" tone="muted">
                  Period ends {format(new Date(subscription.currentPeriodEnd), 'dd MMMM yyyy')}
                </AppText>
              ) : null}
              {manageBilling && subscription.planCode === 'FREE' ? (
                <AppText variant="bodySm" tone="warning" accessibilityLiveRegion="polite">
                  Solo is inactive. Check your existing subscription in Manage billing.
                </AppText>
              ) : null}
              {usage.map(({ label, used, limit }) => {
                const usageLabel = limit === null ? 'with no limit' : 'of ' + limit
                const percent = limit !== null && limit > 0 ? Math.min(100, (used / limit) * 100) : 0
                return (
                  <View key={label} style={styles.usage} accessible accessibilityLabel={`${label}, ${used} ${usageLabel} this month`}>
                    <View style={styles.spread}>
                      <AppText variant="bodySm">{label}</AppText>
                      <AppText variant="bodySm" weight="600" tabular>{used} / {limit ?? 'Unlimited'}</AppText>
                    </View>
                    {limit !== null ? (
                      <View style={styles.track}>
                        <View style={[styles.fill, percent >= 90 && styles.nearLimit, { width: `${percent}%` }]} />
                      </View>
                    ) : null}
                  </View>
                )
              })}
            </View>
            {manageBilling ? (
              <Pressable
                style={({ pressed }) => [styles.portal, pressed && styles.pressed]}
                onPress={handleManageBilling}
                disabled={actionLoading || !isConnected}
                accessibilityRole="button"
                accessibilityState={{ disabled: actionLoading || !isConnected }}
                accessibilityLabel="Manage billing"
              >
                <AppText variant="bodySm" tone="accent" weight="600" style={styles.flex}>Manage billing</AppText>
                <Icon name="arrowRight" size={18} color={colors.accentText} />
              </Pressable>
            ) : null}
          </View>
        )}

        {error && subscription ? (
          <AppText tone="warning" accessibilityRole="alert">Couldn’t update your plan. Showing the last saved details.</AppText>
        ) : null}
        {!loading && !subscription && isConnected ? (
          <Button label="Retry loading plan" variant="text" onPress={refresh} />
        ) : null}
        <ListRow
          title="Sync health"
          subtitle={stackSync ? syncLabel : undefined}
          trailing={stackSync ? undefined : (
            <StatusText label={syncLabel} tone={isConnected ? 'positive' : 'warning'} emphasis="quiet" />
          )}
          accessibilityLabel={`Sync health, ${syncLabel}`}
          style={styles.syncRow}
          chevron
          divider={false}
          onPress={() => navigation.navigate('SyncHealth')}
        />
      </Group>

      <View style={styles.section}>
        <AppText variant="headline" weight="600" accessibilityRole="header">{subscription ? 'Available plans' : 'Upgrade plan'}</AppText>
        {plansLoading ? (
          <SkeletonList rows={2} trailing={false} accessibilityLabel="Loading plans" />
        ) : plans.length === 0 ? (
          <Button label="Retry loading plans" variant="text" onPress={loadPlans} />
        ) : (
          <Group flush style={styles.plans}>
            {plans.map((plan, index) => {
              const isCurrent = subscription?.planCode === plan.code
              return (
                <View key={plan.code} style={[styles.plan, index > 0 && styles.divider]}>
                  <View style={styles.spread}>
                    <AppText variant="navTitle" accessibilityRole="header">{plan.displayName}</AppText>
                    <AppText variant="headline" weight="600" tabular>{formatAUD(plan.priceCents)} / mo</AppText>
                  </View>
                  {plan.features.map((feature, i) => (
                    <View key={i} style={styles.feature}>
                      <Icon name="check" size={16} color={colors.accentText} />
                      <AppText variant="bodySm" tone="muted" style={styles.flex}>{feature}</AppText>
                    </View>
                  ))}
                  {isCurrent ? (
                    <StatusText label="Current Plan" tone="positive" />
                  ) : !manageBilling && plan.checkoutAvailable && plan.code === 'SOLO' && subscription?.planCode === 'FREE' ? (
                    <Button
                      label="Subscribe"
                      variant="text"
                      size="sm"
                      wrapLabel
                      fullWidth={false}
                      style={styles.subscribe}
                      accessibilityLabel={`Subscribe to ${plan.displayName}`}
                      onPress={() => handleUpgrade(plan.code)}
                      disabled={actionLoading || loading || Boolean(error) || !isConnected}
                    />
                  ) : null}
                </View>
              )
            })}
            {!manageBilling && subscription?.planCode === 'FREE' && !plans.some(plan => plan.code === 'SOLO') ? (
              <View style={[styles.plan, styles.divider]}>
                <AppText variant="subtitle" accessibilityRole="header">Solo</AppText>
                <AppText variant="bodySm" tone="muted">
                  A$19 a month for founding subscribers, A$29 standard. Checkout is currently unavailable.
                </AppText>
              </View>
            ) : null}
          </Group>
        )}
      </View>

      {groups.map(({ title, items }) => (
        <ProfileGroup key={title} title={title}>
          {items.map((item, idx) => (
            <ListRow
              key={item.screen}
              leading={<Icon name={item.icon} size={20} color={colors.accentText} />}
              title={item.label}
              chevron
              divider={idx < items.length - 1}
              onPress={() => navigation.navigate(item.screen)}
            />
          ))}
        </ProfileGroup>
      ))}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  plans: { paddingHorizontal: t.space.sm },
  logoutBtn: { paddingHorizontal: t.space.xs, minHeight: 48, justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  flex: { flex: 1 },
  scrollContent: { paddingTop: t.space.m, paddingBottom: t.space.xxl, gap: t.space.l },
  section: { gap: t.space.sm },
  summary: { borderBottomColor: t.colors.hairline, borderBottomWidth: 1 },
  summaryBody: { paddingBottom: t.space.m, gap: t.space.xs },
  planTop: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  planLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: t.space.sm },
  spread: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between',
    alignItems: 'center', gap: t.space.s,
  },
  usage: { marginTop: t.space.sm, gap: t.space.s },
  track: { backgroundColor: t.colors.fill, height: 5, borderRadius: 3, overflow: 'hidden' },
  fill: { backgroundColor: t.colors.accentText, height: '100%', borderRadius: 3 },
  nearLimit: { backgroundColor: t.colors.dangerDot },
  portal: {
    flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingVertical: t.space.s,
    gap: t.space.sm, borderTopWidth: 1, borderTopColor: t.colors.hairline,
  },
  syncRow: {
    gap: t.space.s,
  },
  plan: { gap: t.space.s, paddingVertical: t.space.m },
  divider: { borderTopColor: t.colors.hairline, borderTopWidth: 1 },
  subscribe: { alignSelf: 'flex-start', paddingHorizontal: 0, minHeight: 48 },
  feature: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
}))
