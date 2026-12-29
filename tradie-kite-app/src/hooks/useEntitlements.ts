import { useQuery } from '@tanstack/react-query'
import api from '../services/apiService'
import { useAuthStore } from '../store/auth.store'
import { useNetworkState } from './useNetworkState'

export interface Entitlements {
  maxJobsPerMonth: number | null
  maxInvoicesPerMonth: number | null
  tapToPayEnabled: boolean
  customerTrackingEnabled: boolean
  reviewRequestsEnabled: boolean
  xeroSyncEnabled: boolean
  teamMembersLimit: number
  callToJobEnabled: boolean
  aiVoiceEnabled: boolean
}

export interface SubscriptionData {
  status: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'INCOMPLETE'
  planCode: string
  canManageBilling?: boolean
  cancelAtPeriodEnd?: boolean
  currentPeriodEnd: string | null
  entitlements: Entitlements
  usage: {
    invoicesCreated: number
    jobsCreated: number
  }
}

const DEFAULT_ENTITLEMENTS: Entitlements = {
  maxJobsPerMonth: 30,
  maxInvoicesPerMonth: null,
  tapToPayEnabled: false,
  customerTrackingEnabled: false,
  reviewRequestsEnabled: false,
  xeroSyncEnabled: false,
  teamMembersLimit: 1,
  callToJobEnabled: false,
  aiVoiceEnabled: false,
}

export function useEntitlements() {
  const { isAuthenticated, tradieId, profileContext } = useAuthStore()
  const { isConnected } = useNetworkState()
  const profileId = profileContext?.activeProfile.id
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['subscription', tradieId, profileId],
    enabled: !!(isAuthenticated && tradieId && isConnected),
    retry: false,
    queryFn: async ({ signal }) => {
      const result = await api.get<unknown, { success: boolean; data: SubscriptionData }>('/billing/subscription', { signal })
      if (!result?.success || !result.data?.entitlements) throw new Error('Failed to load subscription details')
      return result.data
    },
  })
  const subscription = isAuthenticated ? data ?? null : null

  const getEntitlement = <K extends keyof Entitlements>(key: K): Entitlements[K] => {
    if (!subscription) return DEFAULT_ENTITLEMENTS[key]
    const value = subscription.entitlements[key]
    return value === undefined ? DEFAULT_ENTITLEMENTS[key] : value
  }

  const hasEntitlement = (key: keyof Entitlements): boolean => {
    const val = getEntitlement(key)
    if (typeof val === 'boolean') return val
    if (typeof val === 'number') return val > 0
    return false
  }

  const isLimitReached = (usageKey: 'invoicesCreated' | 'jobsCreated', limitKey: keyof Entitlements): boolean => {
    if (!subscription) return false
    const currentUsage = subscription.usage[usageKey] ?? 0
    const limit = getEntitlement(limitKey)
    if (typeof limit === 'number') {
      return currentUsage >= limit
    }
    return false
  }

  return {
    subscription,
    loading: isFetching && !subscription,
    error: error?.message ?? (!isConnected && !subscription ? 'Offline' : null),
    refresh: async () => {
      if (isAuthenticated && isConnected) await refetch()
    },
    getEntitlement,
    hasEntitlement,
    isLimitReached,
  }
}
