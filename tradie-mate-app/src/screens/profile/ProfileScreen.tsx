import React, { useState, useEffect } from 'react'
import { View, Pressable, Alert, Linking } from 'react-native'
import {
  AppText,
  Button,
  Card,
  Icon,
  type IconName,
  ListGroup,
  ListRow,
  NavHeader,
  Screen,
  SectionLabel,
  SkeletonList,
  StatusText,
  type StatusTone,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import { useEntitlements } from '../../hooks/useEntitlements'
import { useAuthStore } from '../../store/auth.store'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { SyncIndicator } from '../../components/shared/SyncIndicator'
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
}

function formatPlanName(code?: string): string {
  if (!code) return 'Solo Starter'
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
      return status || 'Trialing'
  }
}

export function ProfileScreen({ navigation }: any) {
  const { t } = useTranslation('common')
  const { subscription, getEntitlement } = useEntitlements()
  const { logout, tradieId } = useAuthStore()
  const { queue, syncQueue, clearAccountQueue } = useOfflineQueue()
  const { isConnected } = useNetworkState()
  const { colors } = useTheme()
  const styles = useStyles()

  const [plans, setPlans] = useState<BillingPlan[]>([])
  const [plansLoading, setPlansLoading] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)

  const handleLogout = () => {
    if (!tradieId || !queue.some((item) => item.tradieId === tradieId)) {
      logout()
      return
    }

    Alert.alert(t('auth.pendingTitle'), t('auth.pendingSignOut'), [
      { text: t('auth.cancel'), style: 'cancel' },
      {
        text: t('auth.signOutDiscard'),
        style: 'destructive',
        onPress: () => {
          clearAccountQueue(tradieId)
          logout()
        },
      },
      {
        text: t('auth.syncFirst'),
        onPress: async () => {
          const result = await syncQueue(true)
          if (result.success && useAuthStore.getState().tradieId === tradieId) await logout()
          else Alert.alert(t('auth.pendingTitle'), t('auth.syncFailed'))
        },
      },
    ])
  }

  const loadPlans = async () => {
    try {
      setPlansLoading(true)
      const res = (await api.get('/billing/plans')) as any
      if (res && res.success) {
        setPlans(res.data.plans || [])
      }
    } catch (err) {
      console.warn('Failed to load plans:', err)
      setPlans([
        {
          code: 'FREE',
          displayName: 'Free',
          priceCents: 0,
          currency: 'AUD',
          billingInterval: 'MONTH',
          features: ['10 jobs/mo', '5 invoices/mo', 'Offline Sync', 'Ready for jobs checklist'],
        },
        {
          code: 'SOLO',
          displayName: 'Solo',
          priceCents: 1900,
          currency: 'AUD',
          billingInterval: 'MONTH',
          features: [
            'Unlimited jobs & invoices',
            'Tap to Pay',
            'Live customer tracking',
            'Xero Sync',
            'Tax report & BAS estimate',
            '7-day free trial',
          ],
        },
      ])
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
        Linking.openURL(res.data.checkoutUrl)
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
        Linking.openURL(res.data.portalUrl)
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

  const maxJobs = getEntitlement('maxJobsPerMonth')
  const maxInvoices = getEntitlement('maxInvoicesPerMonth')
  const currentJobs = subscription?.usage.jobsCreated ?? 0
  const currentInvoices = subscription?.usage.invoicesCreated ?? 0

  const jobsPct = maxJobs > 0 ? Math.min(100, (currentJobs / maxJobs) * 100) : 0
  const invoicesPct = maxInvoices > 0 ? Math.min(100, (currentInvoices / maxInvoices) * 100) : 0

  const canGoBack = typeof navigation?.canGoBack === 'function' ? navigation.canGoBack() : false
  const scrollHeader = useScrollHeader()

  const featureItems: Array<{ label: string; screen: string; icon: IconName }> = [
    { label: 'Earnings & Payouts', screen: 'Earnings', icon: 'cash' },
    { label: 'Expenses', screen: 'Expenses', icon: 'receipt' },
    { label: 'Team Admin', screen: 'Team', icon: 'user' },
    { label: 'Documents', screen: 'Documents', icon: 'document' },
    { label: 'Customers', screen: 'Customers', icon: 'user' },
    { label: 'Reviews', screen: 'Reviews', icon: 'star' },
    { label: 'Nearby Supplies', screen: 'Supplies', icon: 'mapPin' },
    { label: 'Integrations', screen: 'Integrations', icon: 'link' },
    { label: 'AI Voice Agent', screen: 'VoiceAgent', icon: 'phone' },
    { label: 'Settings', screen: 'Settings', icon: 'settings' },
    { label: 'Your website', screen: 'Website', icon: 'share' },
    { label: t('language.title'), screen: 'Language', icon: 'info' },
    ...(__DEV__
      ? [{ label: 'Design catalog (dev)', screen: 'DesignCatalog', icon: 'pen' as IconName }]
      : []),
  ]

  return (
    <Screen
      scroll
      padded={false}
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
      {/* Subscription Status Card */}
      <Card tone="fill" padding="lg" style={styles.card}>
        <View style={styles.statusRow}>
          <View>
            <AppText variant="caption" tone="muted">
              Current Plan
            </AppText>
            <AppText variant="subtitle" style={styles.planName}>
              {formatPlanName(subscription?.planCode)}
            </AppText>
          </View>
          <StatusText
            label={formatStatusLabel(subscription?.status ?? 'TRIALING')}
            tone={getStatusTone(subscription ? subscription.status : 'TRIALING')}
          />
        </View>

        {subscription?.currentPeriodEnd && (
          <AppText variant="caption" tone="muted" style={styles.expiryText}>
            Period ends: {format(new Date(subscription.currentPeriodEnd), 'dd MMMM yyyy')}
          </AppText>
        )}

        {subscription && (
          <Pressable
            style={({ pressed }) => [styles.portalBtn, pressed && styles.pressed]}
            onPress={handleManageBilling}
            disabled={actionLoading}
            accessibilityRole="button"
            accessibilityLabel="Manage Invoice & Billing"
          >
            <Icon name="settings" size={16} color={colors.accent} />
            <AppText variant="caption" tone="accent" weight="600" style={styles.portalBtnText}>
              Manage Invoice & Billing
            </AppText>
          </Pressable>
        )}
      </Card>

      <Pressable
        style={({ pressed }) => [styles.syncRow, pressed && styles.pressed]}
        onPress={() => navigation.navigate('SyncHealth')}
        accessibilityRole="button"
        accessibilityLabel="Sync health"
      >
        <SyncIndicator
          status={isConnected ? (queue.length > 0 ? 'syncing' : 'online') : 'offline'}
          queuedCount={queue.length}
        />
        <Icon name="chevronRight" size={20} color={colors.textMuted} />
      </Pressable>

      <View style={styles.section}>
        <SectionLabel label="Features" style={styles.sectionLabel} />
        <ListGroup>
          {featureItems.map((item, idx) => (
            <ListRow
              key={item.screen}
              leading={<Icon name={item.icon} size={20} color={colors.accent} />}
              title={item.label}
              chevron
              divider={idx < featureItems.length - 1}
              onPress={() => navigation.navigate(item.screen)}
            />
          ))}
        </ListGroup>
      </View>

      {/* Plan usage progress limits */}
      <View style={styles.section}>
        <SectionLabel label="Usage limits" style={styles.sectionLabel} />

        <Card tone="surface" padding="md" style={styles.usageCard}>
          <View style={styles.usageRow}>
            <View style={styles.usageLabels}>
              <AppText variant="caption" weight="500">
                Jobs Scheduled
              </AppText>
              <AppText variant="caption" tone="muted" weight="500" tabular>
                {currentJobs} / {maxJobs}
              </AppText>
            </View>
            <View style={styles.progressBarBg}>
              <View
                style={[
                  styles.progressBarFill,
                  {
                    width: `${jobsPct}%`,
                    backgroundColor: jobsPct >= 90 ? colors.dangerDot : colors.accent,
                  },
                ]}
              />
            </View>
          </View>

          <View style={styles.usageRowLast}>
            <View style={styles.usageLabels}>
              <AppText variant="caption" weight="500">
                Invoices Created
              </AppText>
              <AppText variant="caption" tone="muted" weight="500" tabular>
                {currentInvoices} / {maxInvoices}
              </AppText>
            </View>
            <View style={styles.progressBarBg}>
              <View
                style={[
                  styles.progressBarFill,
                  {
                    width: `${invoicesPct}%`,
                    backgroundColor: invoicesPct >= 90 ? colors.dangerDot : colors.accent,
                  },
                ]}
              />
            </View>
          </View>
        </Card>
      </View>

      {/* Upgrade / Paywall list */}
      <View style={styles.section}>
        <SectionLabel label="Upgrade plan" style={styles.sectionLabel} />
        {plansLoading ? (
          <SkeletonList rows={2} trailing={false} accessibilityLabel="Loading plans" />
        ) : (
          plans.map((plan) => {
            const isCurrent = subscription?.planCode === plan.code
            return (
              <Card
                key={plan.code}
                tone="surface"
                padding="lg"
                style={[styles.planCard, isCurrent && styles.activePlanCard]}
              >
                <View style={styles.planHeader}>
                  <AppText variant="bodyStrong" weight="600">
                    {plan.displayName}
                  </AppText>
                  <AppText variant="bodyStrong" weight="600" tone="accent" tabular>
                    {formatAUD(plan.priceCents)} / mo
                  </AppText>
                </View>

                <View style={styles.planFeatures}>
                  {plan.features.map((feature, index) => (
                    <View key={index} style={styles.featureRow}>
                      <Icon name="check" size={14} color={colors.positiveDot} />
                      <AppText variant="caption" style={styles.featureText}>
                        {feature}
                      </AppText>
                    </View>
                  ))}
                </View>

                <Button
                  label={isCurrent ? 'Current Plan' : 'Subscribe'}
                  onPress={() => handleUpgrade(plan.code)}
                  variant={isCurrent ? 'secondary' : 'primary'}
                  disabled={isCurrent || actionLoading}
                  style={styles.planBtn}
                />
              </Card>
            )
          })
        )}
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  logoutBtn: {
    paddingVertical: t.space.s,
    paddingHorizontal: t.space.xs,
    minHeight: 44,
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  scrollContent: {
    padding: t.space.l,
    paddingBottom: t.space.xxl,
  },
  card: {
    marginBottom: t.space.l,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: t.space.sm,
  },
  planName: {
    marginTop: 2,
  },
  expiryText: {
    marginBottom: t.space.m,
  },
  portalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: t.space.xs,
    minHeight: 44,
  },
  portalBtnText: {
    marginLeft: 6,
  },
  section: {
    marginBottom: t.space.xl,
  },
  sectionLabel: {
    marginBottom: t.space.s,
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    borderRadius: t.radius.card,
    padding: t.space.m,
    marginBottom: t.space.l,
    minHeight: 48,
  },
  usageCard: {
    gap: t.space.m,
  },
  usageRow: {
    gap: 6,
  },
  usageRowLast: {
    gap: 6,
  },
  usageLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  progressBarBg: {
    height: 8,
    backgroundColor: t.colors.fill,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  planCard: {
    marginBottom: t.space.m,
  },
  activePlanCard: {
    borderColor: t.colors.accent,
    borderWidth: 1.5,
  },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: t.space.m,
  },
  planFeatures: {
    marginBottom: t.space.l,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  featureText: {
    marginLeft: 8,
  },
  planBtn: {
    minHeight: 44,
  },
}))
