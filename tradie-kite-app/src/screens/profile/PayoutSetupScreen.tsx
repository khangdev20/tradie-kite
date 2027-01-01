import { Group } from '../../components/shared/Group'
import React, { useCallback, useEffect, useState } from 'react'
import { AccessibilityInfo, Linking, Modal, Pressable, View, useWindowDimensions } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { StripeConnectInstance } from '@stripe/stripe-react-native'
import type { ProfileStackParamList } from '../../app/navigation/types'
import {
  AppText,
  Banner,
  EmptyState,
  Icon,
  Button,
  ListGroup,
  ListRow,
  NavHeader,
  Screen,
  ScreenFooter,
  SectionLabel,
  StatusText,
  makeStyles,
  useReducedMotion,
  useScrollHeader,
  useTheme,
  type StatusTone,
} from '@tradiemate/ui-native'
import { useActiveRole } from '../../hooks/useActiveRole'
import api from '../../services/apiService'
import type { OnboardingStatusPayload } from '../../utils/readiness'
import { samplePayoutBankStatus, samplePayoutIdentityStatus } from '../../sample/business'
import { useSheetFocus } from '../../components/shared/useSheetFocus'
import { ActionSheet } from '../../components/shared/ActionSheet'
import {
  ConnectAccountOnboarding,
  ConnectComponentsProvider,
  ConnectPayouts,
  canUseEmbeddedConnect,
  canUseEmbeddedPayouts,
  createEmbeddedConnectInstance,
} from '../../services/stripeConnect'

type Props = NativeStackScreenProps<ProfileStackParamList, 'PayoutSetup'>

type SetupStatus = { label: string; tone: StatusTone }

export interface PayoutScheduleSummary {
  interval: 'daily' | 'weekly' | 'monthly' | 'manual'
  weeklyAnchor: 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | null
  monthlyAnchor: number | null
  delayDays: number | null
}

export interface ConnectStatusPayload {
  connected: boolean
  accountId: string | null
  detailsSubmitted: boolean
  chargesEnabled: boolean
  payoutsEnabled: boolean
  identityStatus: 'done' | 'in_review' | 'todo'
  bankStatus: 'done' | 'todo'
  requirementsCurrentlyDue: string[]
  payoutSchedule?: PayoutScheduleSummary | null
}

interface ScheduleChoice {
  label: string
  description: string
  payload: {
    interval: 'daily' | 'weekly' | 'monthly' | 'manual'
    weeklyAnchor?: 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday'
    monthlyAnchor?: number
  }
}

const SCHEDULE_CHOICES: ScheduleChoice[] = [
  {
    label: 'Daily',
    description: 'Automatic every business day',
    payload: { interval: 'daily' },
  },
  {
    label: 'Weekly · Every Monday',
    description: 'Batched once a week on Monday',
    payload: { interval: 'weekly', weeklyAnchor: 'monday' },
  },
  {
    label: 'Weekly · Every Friday',
    description: 'Batched once a week on Friday',
    payload: { interval: 'weekly', weeklyAnchor: 'friday' },
  },
  {
    label: 'Monthly · Day 1',
    description: 'Once a month on the 1st',
    payload: { interval: 'monthly', monthlyAnchor: 1 },
  },
  {
    label: 'Manual',
    description: 'Only when you request a payout',
    payload: { interval: 'manual' },
  },
]

const DONE: SetupStatus = { label: 'Done', tone: 'positive' }
const IN_REVIEW: SetupStatus = { label: 'In review', tone: 'warning' }
const TO_DO: SetupStatus = { label: 'To do', tone: 'warning' }

/** Business details status from the real ABN check (`GET /onboarding/status`), same rule as Readiness. */
export function businessDetailsStatus(onboarding: OnboardingStatusPayload | null | undefined): SetupStatus | undefined {
  if (!onboarding) return undefined
  const tradie = onboarding.tradie
  if (tradie?.abn_verified || tradie?.abn_verification_status === 'VERIFIED') return DONE
  if (tradie?.abn_verification_status === 'PENDING_MANUAL_REVIEW') return IN_REVIEW
  return TO_DO
}

export function formatPayoutSchedule(schedule: PayoutScheduleSummary | null | undefined): string {
  if (!schedule) return 'Next business day'
  switch (schedule.interval) {
    case 'daily':
      return 'Daily'
    case 'weekly': {
      const day = schedule.weeklyAnchor
        ? schedule.weeklyAnchor[0].toUpperCase() + schedule.weeklyAnchor.slice(1)
        : 'Friday'
      return `Weekly · Every ${day}`
    }
    case 'monthly':
      return `Monthly · Day ${schedule.monthlyAnchor ?? 1}`
    case 'manual':
      return 'Manual'
    default:
      return 'Next business day'
  }
}

const sampleStatus = (value: 'Done' | 'To do' | undefined): SetupStatus | undefined =>
  value === undefined ? undefined : value === 'Done' ? DONE : TO_DO

function mapConnectStepStatus(value: 'done' | 'in_review' | 'todo'): SetupStatus {
  if (value === 'done') return DONE
  if (value === 'in_review') return IN_REVIEW
  return TO_DO
}

export function PayoutSetupScreen(props: Props) {
  const role = useActiveRole()
  if (role === 'tradie' || role === 'manager')
    return (
      <Screen header={<NavHeader title="Get paid" onLeadingPress={props.navigation.goBack} />}>
        <EmptyState title="Payout settings" message="Only the business owner can manage payouts." icon="lock" />
      </Screen>
    )
  return <PayoutAccount {...props} />
}

function PayoutAccount({ navigation }: Props) {
  const { width, fontScale } = useWindowDimensions()
  const largeText = fontScale > 1.15
  const stacked = width < 360 || largeText
  const styles = useStyles()
  const { colors } = useTheme()
  const reducedMotion = useReducedMotion()
  const scrollHeader = useScrollHeader()

  const [error, setError] = useState('')
  const [offerBrowserFallback, setOfferBrowserFallback] = useState(false)
  const [loading, setLoading] = useState(false)
  const [savingSchedule, setSavingSchedule] = useState(false)
  const {
    visible: scheduleSheetOpen,
    setVisible: setScheduleSheetOpen,
    trigger: scheduleButton,
    dismiss: closeSchedule,
  } = useSheetFocus()
  // Unknown until the API answers: no status is shown for a check we have not read.
  const [onboarding, setOnboarding] = useState<OnboardingStatusPayload | null>(null)
  const [connectStatus, setConnectStatus] = useState<ConnectStatusPayload | null>(null)
  const [connectInstance, setConnectInstance] = useState<StripeConnectInstance | null>(null)
  const [embeddedMode, setEmbeddedMode] = useState<'onboarding' | 'payouts' | null>(null)

  const loadStatuses = useCallback(async () => {
    const [onboardingRes, connectRes] = await Promise.allSettled([
      api.get('/onboarding/status') as Promise<{ data?: OnboardingStatusPayload }>,
      api.get('/earnings/connect-status') as Promise<{ data?: ConnectStatusPayload }>,
    ])

    if (onboardingRes.status === 'fulfilled') {
      setOnboarding(onboardingRes.value?.data ?? null)
    } else {
      setOnboarding(null)
    }

    if (connectRes.status === 'fulfilled' && connectRes.value?.data) {
      setConnectStatus(connectRes.value.data)
    } else {
      setConnectStatus(null)
    }
  }, [])

  useEffect(() => {
    let active = true
    const run = async () => {
      const [onboardingRes, connectRes] = await Promise.allSettled([
        api.get('/onboarding/status') as Promise<{ data?: OnboardingStatusPayload }>,
        api.get('/earnings/connect-status') as Promise<{ data?: ConnectStatusPayload }>,
      ])
      if (!active) return
      setOnboarding(onboardingRes.status === 'fulfilled' ? onboardingRes.value?.data ?? null : null)
      setConnectStatus(connectRes.status === 'fulfilled' && connectRes.value?.data ? connectRes.value.data : null)
    }
    run()
    return () => {
      active = false
    }
  }, [])

  const openHostedStripe = useCallback(async () => {
    setError('')
    setOfferBrowserFallback(false)
    setLoading(true)
    try {
      const { data } = await api.post<unknown, { data: { url: string } }>('/earnings/connect-onboarding')
      if (!data?.url) throw new Error('Unable to open Stripe. Please try again.')
      await Linking.openURL(data.url)
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : 'Unable to open Stripe.'
      setError(message)
      AccessibilityInfo.announceForAccessibility(message)
    } finally {
      setLoading(false)
    }
  }, [])

  const isFullyActive = Boolean(
    connectStatus?.detailsSubmitted && connectStatus?.chargesEnabled && connectStatus?.payoutsEnabled,
  )

  const embeddedOnboardingAvailable = canUseEmbeddedConnect() && !isFullyActive
  const embeddedPayoutsAvailable = canUseEmbeddedPayouts() && isFullyActive

  const openEmbeddedComponent = useCallback(
    async (mode: 'onboarding' | 'payouts') => {
      setError('')
      setOfferBrowserFallback(false)
      setLoading(true)
      try {
        const requestSession = () =>
          mode === 'payouts'
            ? api.post<unknown, { data: { clientSecret: string } }>('/earnings/connect-session', {
                component: 'payouts',
              })
            : api.post<unknown, { data: { clientSecret: string } }>('/earnings/connect-session')

        const firstSession = await requestSession()
        const initialSecret = firstSession?.data?.clientSecret
        if (!initialSecret) {
          throw new Error(
            mode === 'payouts' ? 'Could not open in-app Stripe payouts.' : 'Could not start in-app Stripe setup.',
          )
        }

        let cachedSecret: string | null = initialSecret
        const fetchClientSecret = async () => {
          if (cachedSecret) {
            const secret = cachedSecret
            cachedSecret = null
            return secret
          }
          const nextSession = await requestSession()
          const nextSecret = nextSession?.data?.clientSecret
          if (!nextSecret) throw new Error('Could not refresh Stripe session.')
          return nextSecret
        }

        const instance = createEmbeddedConnectInstance(colors, fetchClientSecret)
        setConnectInstance(instance)
        setEmbeddedMode(mode)
      } catch (failure) {
        const message =
          failure instanceof Error
            ? failure.message
            : mode === 'payouts'
            ? 'Unable to open in-app Stripe payouts.'
            : 'Unable to start in-app Stripe setup.'
        setError(message)
        setOfferBrowserFallback(true)
        AccessibilityInfo.announceForAccessibility(message)
      } finally {
        setLoading(false)
      }
    },
    [colors],
  )

  const startStripeFlow = useCallback(async () => {
    if (embeddedPayoutsAvailable) {
      await openEmbeddedComponent('payouts')
      return
    }
    if (embeddedOnboardingAvailable) {
      await openEmbeddedComponent('onboarding')
      return
    }
    await openHostedStripe()
  }, [embeddedOnboardingAvailable, embeddedPayoutsAvailable, openEmbeddedComponent, openHostedStripe])

  const handleEmbeddedClose = useCallback(() => {
    const closingPayouts = embeddedMode === 'payouts'
    setEmbeddedMode(null)
    setConnectInstance(null)
    AccessibilityInfo.announceForAccessibility(
      closingPayouts
        ? 'Stripe payouts closed. Refreshing your status.'
        : 'Payout setup closed. Refreshing your status.',
    )
    loadStatuses()
  }, [embeddedMode, loadStatuses])

  const handleEmbeddedLoadError = useCallback(
    (loadError: { error?: { message?: string } }) => {
      const wasPayouts = embeddedMode === 'payouts'
      setEmbeddedMode(null)
      setConnectInstance(null)
      const message =
        loadError?.error?.message ||
        (wasPayouts
          ? 'Couldn’t load in-app Stripe payouts. You can continue in your browser instead.'
          : 'Couldn’t load in-app Stripe setup. You can continue in your browser instead.')
      setError(message)
      setOfferBrowserFallback(true)
      AccessibilityInfo.announceForAccessibility(message)
    },
    [embeddedMode],
  )

  const selectSchedule = useCallback(
    async (choice: ScheduleChoice) => {
      closeSchedule()
      setError('')
      setOfferBrowserFallback(false)
      setSavingSchedule(true)
      try {
        const res = await api.patch<unknown, { data?: ConnectStatusPayload }>(
          '/earnings/payout-schedule',
          choice.payload,
        )
        if (res?.data) {
          setConnectStatus(res.data)
        }
        AccessibilityInfo.announceForAccessibility(`Payout schedule updated to ${choice.label}.`)
      } catch (failure) {
        const message = failure instanceof Error ? failure.message : 'Unable to update payout schedule.'
        setError(message)
        AccessibilityInfo.announceForAccessibility(message)
      } finally {
        setSavingSchedule(false)
      }
    },
    [closeSchedule],
  )

  const identityStatus: SetupStatus | undefined = connectStatus
    ? mapConnectStepStatus(connectStatus.identityStatus)
    : sampleStatus(samplePayoutIdentityStatus())

  const bankStatus: SetupStatus | undefined = connectStatus
    ? mapConnectStepStatus(connectStatus.bankStatus)
    : sampleStatus(samplePayoutBankStatus())

  const stripeHint = embeddedPayoutsAvailable
    ? 'Opens Stripe payouts in app'
    : embeddedOnboardingAvailable
    ? 'Opens Stripe setup in app'
    : 'Opens Stripe in your browser'

  const steps = [
    {
      key: 'business',
      name: 'Business details',
      meta: 'ABN',
      status: businessDetailsStatus(onboarding),
      hint: 'Opens your business readiness',
      onPress: () => navigation.navigate('Readiness'),
    },
    {
      key: 'identity',
      name: 'Identity check',
      meta: 'Driver licence',
      status: identityStatus,
      hint: stripeHint,
      onPress: startStripeFlow,
    },
    {
      key: 'bank',
      name: 'Bank account',
      meta: 'Add where your payouts go',
      status: bankStatus,
      hint: stripeHint,
      onPress: startStripeFlow,
    },
  ]

  const nextStep = steps.find((step) => step.status === TO_DO)
  const summary = !connectStatus
    ? 'Payout setup'
    : isFullyActive
    ? 'Payouts active'
    : nextStep
    ? 'Finish setup'
    : 'Check payout status'
  const guidance = !connectStatus
    ? 'Check your details with Stripe.'
    : isFullyActive
    ? 'Customers pay you directly. The money goes to your bank. TradieKite never holds it.'
    : nextStep
    ? `Next · ${nextStep.name}`
    : 'Review outstanding requirements in Stripe.'
  const primaryLabel = isFullyActive ? 'Manage Stripe payouts' : 'Continue with Stripe'
  const canEditSchedule = Boolean(connectStatus?.connected)
  const scheduleLabel = savingSchedule
    ? 'Updating…'
    : connectStatus?.payoutSchedule
    ? formatPayoutSchedule(connectStatus.payoutSchedule)
    : 'Not available'

  return (
    <Screen
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={[styles.content, width < 360 && styles.narrow]}
      header={
        <NavHeader
          title="Get paid"
          divider="onScroll"
          scrolled={scrollHeader.scrolled}
          onLeadingPress={navigation.goBack}
        />
      }
      footer={
        <ScreenFooter divider>
          <Button
            label={primaryLabel}
            size="sm"
            style={styles.action}
            wrapLabel
            loading={loading}
            accessibilityHint={stripeHint}
            onPress={startStripeFlow}
          />
        </ScreenFooter>
      }
    >
      <View style={styles.summary} accessible>
        <View style={styles.badge}>
          <Icon name={isFullyActive ? 'check' : 'bank'} color={colors.ctaTintText} size={24} />
        </View>
        <View style={styles.copy}>
          <AppText accessibilityRole="header" variant="headline">
            {summary}
          </AppText>
          <AppText variant="bodySm" tone="muted">
            {guidance}
          </AppText>
        </View>
      </View>
      {error ? (
        <Banner
          tone="warning"
          title={error}
          trailingText={offerBrowserFallback ? 'Open in browser' : undefined}
          onPress={offerBrowserFallback ? openHostedStripe : undefined}
        />
      ) : null}
      <SectionLabel label="Account details" style={styles.sectionLabel} />
      <Group flush style={styles.rows}>
        <ListGroup>
          {steps.map((step, index) => (
            <ListRow
              key={step.key}
              title={step.name}
              subtitle={largeText && step.status ? [step.meta, step.status.label].join(' · ') : step.meta}
              trailing={
                !largeText && step.status ? <StatusText label={step.status.label} tone={step.status.tone} /> : undefined
              }
              accessibilityLabel={[step.name, step.meta, step.status?.label].filter(Boolean).join(', ')}
              accessibilityHint={step.hint}
              chevron
              divider={index < steps.length - 1}
              onPress={step.onPress}
            />
          ))}
        </ListGroup>
      </Group>

      <View>
        <SectionLabel label="Payouts" style={styles.sectionLabel} />
        <Group flush style={styles.rows}>
          <ListGroup>
            <Pressable
              ref={scheduleButton}
              accessible
              accessibilityRole={canEditSchedule ? 'button' : 'text'}
              disabled={!canEditSchedule || savingSchedule}
              accessibilityState={{ disabled: !canEditSchedule || savingSchedule, busy: savingSchedule }}
              accessibilityLabel={`Schedule, ${scheduleLabel}`}
              accessibilityHint={canEditSchedule ? 'Choose how often Stripe pays out to your bank' : undefined}
              onPress={() => setScheduleSheetOpen(true)}
              style={({ pressed }) => [styles.schedule, pressed && styles.pressed]}
            >
              <View style={[styles.copy, !stacked && styles.inline]}>
                <AppText variant="bodyStrong">Schedule</AppText>
                <AppText
                  variant={stacked ? 'label' : 'bodyStrong'}
                  tone={stacked || !canEditSchedule ? 'muted' : 'default'}
                >
                  {scheduleLabel}
                </AppText>
              </View>
              {canEditSchedule ? <Icon name="chevronRight" size={20} color={colors.textMuted} /> : null}
            </Pressable>
            <ListRow
              title="Card fees"
              value={stacked ? undefined : 'Charged by Stripe'}
              subtitle={stacked ? 'Charged by Stripe' : undefined}
              valueTone="muted"
              divider={false}
            />
          </ListGroup>
        </Group>
      </View>

      <AppText variant="caption" tone="muted" style={styles.note}>
        Stripe verifies your identity and holds your bank details, not TradieKite.
      </AppText>
      <ActionSheet
        visible={scheduleSheetOpen}
        title="Payout schedule"
        subtitle="Choose how often Stripe sends funds to your bank"
        options={SCHEDULE_CHOICES.map((choice) => ({
          label: choice.label,
          description: choice.description,
          onPress: () => selectSchedule(choice),
        }))}
        scrollOptions
        onClose={closeSchedule}
      />

      {embeddedMode === 'onboarding' && connectInstance ? (
        <ConnectComponentsProvider connectInstance={connectInstance}>
          <ConnectAccountOnboarding
            title="Get paid setup"
            collectionOptions={{
              fields: 'currently_due',
              futureRequirements: 'include',
            }}
            onExit={handleEmbeddedClose}
            onLoadError={handleEmbeddedLoadError}
          />
        </ConnectComponentsProvider>
      ) : null}

      <Modal
        visible={embeddedMode === 'payouts' && Boolean(connectInstance)}
        animationType={reducedMotion ? 'none' : 'fade'}
        presentationStyle="fullScreen"
        onRequestClose={handleEmbeddedClose}
      >
        <View style={styles.modalWrap} accessibilityViewIsModal>
          <Screen
            scroll={false}
            padded={false}
            header={<NavHeader title="Stripe payouts" leading="close" divider onLeadingPress={handleEmbeddedClose} />}
          >
            {connectInstance ? (
              <ConnectComponentsProvider connectInstance={connectInstance}>
                <ConnectPayouts style={styles.embeddedPayouts} onLoadError={handleEmbeddedLoadError} />
              </ConnectComponentsProvider>
            ) : null}
          </Screen>
        </View>
      </Modal>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  rows: { paddingHorizontal: t.space.sm },
  narrow: { paddingHorizontal: t.space.m },
  content: { paddingTop: t.space.ml, paddingBottom: t.space.ml },

  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    padding: t.space.m, borderRadius: t.radius.card, backgroundColor: t.colors.ctaTint,
  },
  badge: {
    width: 44,
    height: 44,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.ctaTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, gap: t.space.xs },
  action: { minHeight: 48 },
  schedule: {
    minHeight: 60,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
    alignItems: 'center',
    flexDirection: 'row',
    paddingVertical: t.space.s,
    gap: t.space.m,
  },
  inline: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  pressed: { opacity: 0.7 },
  note: { marginTop: t.space.m },
  sectionLabel: { marginTop: t.space.l, marginBottom: t.space.xs },
  modalWrap: { flex: 1, backgroundColor: t.colors.bg },
  embeddedPayouts: { flex: 1 },
}))
