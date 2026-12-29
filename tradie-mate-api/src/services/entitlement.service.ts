import { db, type DB, type DbTransaction } from '../config/db'
import {
  tradieSubscriptions,
  planEntitlements,
  entitlementOverrides,
  usageCounters
} from '../db/schema/subscriptions'
import { eq, and, gt, or, isNull, sql, lt, desc } from 'drizzle-orm'
import { AppError } from '../utils/errors'

export interface EntitlementsPayload {
  maxJobsPerMonth: number | null
  maxInvoicesPerMonth: number | null
  tapToPayEnabled: boolean
  customerTrackingEnabled: boolean
  reviewRequestsEnabled: boolean
  xeroSyncEnabled: boolean
  teamMembersLimit: number
  callToJobEnabled: boolean
  aiVoiceEnabled: boolean
  [key: string]: any
}

export const FREE_ENTITLEMENTS: EntitlementsPayload = {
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

export const SOLO_ENTITLEMENTS: EntitlementsPayload = {
  ...FREE_ENTITLEMENTS,
  maxJobsPerMonth: null,
  tapToPayEnabled: true,
  customerTrackingEnabled: true,
  reviewRequestsEnabled: true,
  xeroSyncEnabled: true,
}

// Australian launch uses Brisbane civil months, independent of the host TZ.
export function freeUsagePeriod(now: Date) {
  const brisbane = new Date(now.getTime() + 10 * 3600_000)
  const startOf = (delta: number) => Date.UTC(brisbane.getUTCFullYear(), brisbane.getUTCMonth() + delta, 1, -10)
  return { start: new Date(startOf(0)), end: new Date(startOf(1) - 1000) }
}

const GRACE_PERIOD_DAYS = 7

export class EntitlementService {
  static buildActiveOverrideCondition(now: Date) {
    return or(
      isNull(entitlementOverrides.expiresAt),
      gt(entitlementOverrides.expiresAt, now),
    )
  }

  static isSubscriptionActive(status: string, currentPeriodEnd: Date): boolean {
    if (status === 'ACTIVE' || status === 'TRIALING') return currentPeriodEnd > new Date()
    if (status === 'PAST_DUE') {
      const graceEnd = new Date(currentPeriodEnd)
      graceEnd.setDate(graceEnd.getDate() + GRACE_PERIOD_DAYS)
      return new Date() <= graceEnd
    }
    return false
  }

  static async requireActiveSubscription(tradieId: string) {
    const { status, currentPeriodEnd } = await this.getEffectiveEntitlements(tradieId)
    if (!this.isSubscriptionActive(status, currentPeriodEnd)) {
      throw new AppError(
        'An active subscription is required for this action. Please update your billing.',
        403,
        'SUBSCRIPTION_REQUIRED'
      )
    }
  }
  static async getEffectiveEntitlements(tradieId: string, exec: DB | DbTransaction = db): Promise<{
    planCode: string
    status: string
    canManageBilling: boolean
    cancelAtPeriodEnd: boolean
    currentPeriodStart: Date
    currentPeriodEnd: Date
    entitlements: EntitlementsPayload
  }> {
    // 1. Get active subscription (including past-due grace)
    const [candidate] = await exec
      .select()
      .from(tradieSubscriptions)
      .where(eq(tradieSubscriptions.tradieId, tradieId))
      .orderBy(desc(tradieSubscriptions.updatedAt))
      .limit(1)

    const expiresAt = candidate?.status === 'TRIALING'
      ? candidate.trialEndsAt ?? candidate.currentPeriodEnd : candidate?.currentPeriodEnd
    const sub = candidate && candidate.planCode !== 'FREE' && expiresAt &&
      this.isSubscriptionActive(candidate.status, expiresAt) ? candidate : null
    const planCode = sub ? sub.planCode : 'FREE'
    const status = sub ? sub.status : 'CANCELED'

    // Calculate current billing period dates
    const now = new Date()
    const month = freeUsagePeriod(now)
    const currentPeriodStart = sub?.currentPeriodStart ?? month.start
    const currentPeriodEnd = sub && expiresAt ? expiresAt : month.end

    // 2. Fetch base plan entitlements
    let baseEntitlements = { ...(planCode === 'SOLO' ? SOLO_ENTITLEMENTS : FREE_ENTITLEMENTS) }
    if (sub) {
      const [planEnt] = await exec
        .select()
        .from(planEntitlements)
        .where(eq(planEntitlements.planCode, planCode))
        .limit(1)

      if (planEnt && planEnt.entitlements) {
        baseEntitlements = { ...baseEntitlements, ...(planEnt.entitlements as object) }
      }
      if (planCode === 'SOLO') {
        baseEntitlements.maxJobsPerMonth = null
        baseEntitlements.maxInvoicesPerMonth = null
      }
    }

    // 3. Fetch active overrides
    const overrides = await exec
      .select()
      .from(entitlementOverrides)
      .where(
        and(
          eq(entitlementOverrides.tradieId, tradieId),
          this.buildActiveOverrideCondition(now),
        )
      )

    // Merge overrides (taking precedence)
    const mergedEntitlements = { ...baseEntitlements }
    for (const ov of overrides) {
      if (ov.entitlements) {
        Object.assign(mergedEntitlements, ov.entitlements)
      }
    }

    return {
      planCode,
      status,
      // A lapsed subscription can still need a payment update in the portal.
      canManageBilling: !!candidate?.stripeCustomerId && !!candidate.stripeSubscriptionId && candidate.status !== 'CANCELED',
      cancelAtPeriodEnd: sub?.cancelAtPeriodEnd ?? false,
      currentPeriodStart,
      currentPeriodEnd,
      entitlements: mergedEntitlements,
    }
  }

  static async requireEntitlement(tradieId: string, entitlementKey: keyof EntitlementsPayload) {
    const { entitlements, planCode } = await this.getEffectiveEntitlements(tradieId)
    if (planCode === 'FREE') {
      throw new AppError('An active subscription is required for this action.', 403, 'SUBSCRIPTION_REQUIRED')
    }
    const value = entitlements[entitlementKey]

    if (!value) {
      throw new AppError(`This action requires the ${String(entitlementKey)} entitlement.`, 403)
    }
    return value
  }

  // The reservation and the corresponding job write share a transaction.
  // The upsert guard serialises the last slot even when two devices submit.
  static async consumeJobSlot(tradieId: string, tx: DbTransaction) {
    const { entitlements, currentPeriodStart, currentPeriodEnd } = await this.getEffectiveEntitlements(tradieId, tx)
    const limit = entitlements.maxJobsPerMonth
    const exhausted = () => new AppError(
      'Monthly job limit reached. Review your plan to add more jobs.', 403, 'SUBSCRIPTION_LIMIT_REACHED',
    )
    if (limit !== null && limit <= 0) throw exhausted()
    const [claimed] = await tx.insert(usageCounters).values({
      tradieId, key: 'jobsCreated', periodStart: currentPeriodStart, periodEnd: currentPeriodEnd, count: 1,
    }).onConflictDoUpdate({
      target: [usageCounters.tradieId, usageCounters.key, usageCounters.periodStart, usageCounters.periodEnd],
      set: { count: sql`${usageCounters.count} + 1`, updatedAt: new Date() },
      setWhere: limit === null ? undefined : lt(usageCounters.count, limit),
    }).returning({ id: usageCounters.id })
    if (!claimed) throw exhausted()
  }

  static async getUsageCount(
    tradieId: string,
    key: string,
    periodStart: Date,
    periodEnd: Date,
    exec: DB | DbTransaction = db
  ): Promise<number> {
    const [counter] = await exec
      .select()
      .from(usageCounters)
      .where(
        and(
          eq(usageCounters.tradieId, tradieId),
          eq(usageCounters.key, key),
          eq(usageCounters.periodStart, periodStart),
          eq(usageCounters.periodEnd, periodEnd)
        )
      )
      .limit(1)

    return counter ? counter.count : 0
  }

  static async requireUsageLimit(
    tradieId: string,
    usageKey: string,
    limitKey: keyof EntitlementsPayload,
    exec: DB | DbTransaction = db
  ) {
    const { entitlements, currentPeriodStart, currentPeriodEnd } = await this.getEffectiveEntitlements(
      tradieId, exec
    )

    const limit = entitlements[limitKey]
    if (typeof limit !== 'number') return // No limit applied

    const currentUsage = await this.getUsageCount(
      tradieId,
      usageKey,
      currentPeriodStart,
      currentPeriodEnd, exec
    )

    if (currentUsage >= limit) {
      throw new AppError(
        `Subscription limit reached: You have used ${currentUsage} of ${limit} allowed for ${usageKey}.`,
        403,
        'SUBSCRIPTION_LIMIT_REACHED'
      )
    }
  }

  static async incrementUsage(tradieId: string, key: string, exec: DB | DbTransaction = db) {
    const { currentPeriodStart, currentPeriodEnd } = await this.getEffectiveEntitlements(tradieId, exec)

    // Atomic upsert usage counter
    await exec
      .insert(usageCounters)
      .values({
        tradieId,
        key,
        periodStart: currentPeriodStart,
        periodEnd: currentPeriodEnd,
        count: 1,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [usageCounters.tradieId, usageCounters.key, usageCounters.periodStart, usageCounters.periodEnd],
        set: {
          count: sql`${usageCounters.count} + 1`,
          updatedAt: new Date(),
        },
      })
  }
}
