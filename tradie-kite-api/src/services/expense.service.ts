/**
 * Org expenses CRUD (ADR-0047 Slice 2). Soft-delete only. GST from Core domain.
 */
import { and, desc, eq, isNull, lt, or, sql } from 'drizzle-orm'
import {
  expenseCreateBodySchema,
  type Expense,
  type ExpenseCreateBody,
} from '@tradiemate/contracts'
import { db } from '../config/db'
import { idempotencyKeys } from '../db/schema/audit'
import { expenses } from '../db/schema/org-payments'
import { jobs } from '../db/schema/jobs'
import { organisations } from '../db/schema/teams'
import { AppError } from '../utils/errors'
import { GSTService } from './gst.service'
import { InternalAuditService, InternalIdempotency } from './internal-audit.service'
import { requireInvoiceKey } from './invoice-write.service'

function toExpense(row: typeof expenses.$inferSelect): Expense {
  const spentOn = typeof row.spentOn === 'string'
    ? row.spentOn.slice(0, 10)
    : new Date(row.spentOn as unknown as string).toISOString().slice(0, 10)
  return {
    id: row.id,
    supplier: row.supplier,
    category: row.category,
    hasReceipt: !!row.receiptFile,
    spentOn,
    amountCents: row.amountCents,
    gstCents: row.gstCents,
    currency: row.currency,
    jobId: row.jobId ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function computeExpenseGstCents(input: {
  amountCents: number
  gstClaimable: boolean
  gstRegistered: boolean
}): number {
  if (!input.gstClaimable || !input.gstRegistered) return 0
  return GSTService.calculateFromTotal(input.amountCents, true).gst
}

export class ExpenseService {
  static async list(orgId: string, opts: { cursor?: string; limit: number }) {
    const conditions = [eq(expenses.orgId, orgId), isNull(expenses.deletedAt)]
    if (opts.cursor) {
      const [createdAtRaw, id] = opts.cursor.split('|')
      const createdAt = createdAtRaw ? new Date(createdAtRaw) : null
      if (!createdAt || Number.isNaN(createdAt.getTime()) || !id) {
        throw new AppError('Invalid cursor.', 422, 'VALIDATION_ERROR')
      }
      conditions.push(or(
        lt(expenses.createdAt, createdAt),
        and(eq(expenses.createdAt, createdAt), lt(expenses.id, id)),
      )!)
    }

    const rows = await db
      .select({ expense: expenses, jobTitle: jobs.title })
      .from(expenses)
      .leftJoin(jobs, and(eq(jobs.id, expenses.jobId), eq(jobs.orgId, expenses.orgId)))
      .where(and(...conditions))
      .orderBy(desc(expenses.createdAt), desc(expenses.id))
      .limit(opts.limit + 1)

    const page = rows.slice(0, opts.limit)
    const last = page[page.length - 1]?.expense
    return {
      expenses: page.map(({ expense, jobTitle }) => ({ ...toExpense(expense), jobTitle })),
      nextCursor: rows.length > opts.limit && last
        ? `${last.createdAt.toISOString()}|${last.id}`
        : null,
    }
  }

  static async create(params: {
    orgId: string
    accountId: string
    profileId: string
    body: unknown
    key: string
    requestId: string
  }): Promise<{ statusCode: number; body: { success: true; data: { expense: Expense } }; replay: boolean }> {
    const key = requireInvoiceKey(params.key)
    const parsed = expenseCreateBodySchema.safeParse(params.body)
    if (!parsed.success) {
      throw new AppError('Invalid expense details.', 422, 'VALIDATION_ERROR', parsed.error.issues)
    }
    const input: ExpenseCreateBody = parsed.data
    // Ignore any client gstCents — schema is .strict() so extras are rejected; still never trust client GST.
    const scope = `expense.create:${params.orgId}`
    const requestHash = InternalIdempotency.hashRequest(input)

    const begin = await InternalIdempotency.begin({
      orgId: params.orgId, scope, key, requestHash,
    })
    if (begin.hit) {
      const [stored] = await db.select().from(idempotencyKeys)
        .where(and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key))).limit(1)
      if (stored?.requestHash !== requestHash) {
        throw new AppError('Idempotency-Key already belongs to another expense request.', 409, 'IDEMPOTENCY_CONFLICT')
      }
      const previous = begin.response as { statusCode: number; body: { success: true; data: { expense: Expense } } }
      return { ...previous, replay: true }
    }

    try {
      if (input.jobId) {
        const [job] = await db.select({ id: jobs.id }).from(jobs)
          .where(and(eq(jobs.id, input.jobId), eq(jobs.orgId, params.orgId))).limit(1)
        if (!job) throw new AppError('Job not found.', 404, 'JOB_NOT_FOUND')
      }

      const [org] = await db.select({ gstRegistered: organisations.gstRegistered })
        .from(organisations).where(eq(organisations.id, params.orgId)).limit(1)
      const gstRegistered = org?.gstRegistered === true
      const gstCents = computeExpenseGstCents({
        amountCents: input.amountCents,
        gstClaimable: input.gstClaimable,
        gstRegistered,
      })

      return await db.transaction(async (tx) => {
        const [row] = await tx.insert(expenses).values({
          orgId: params.orgId,
          supplier: input.supplier,
          category: input.category ?? 'OTHER',
          amountCents: input.amountCents,
          gstCents,
          spentOn: input.spentOn,
          jobId: input.jobId ?? null,
          currency: 'AUD',
        }).returning()

        const expense = toExpense(row)
        await InternalAuditService.write({
          orgId: params.orgId,
          accountId: params.accountId,
          profileId: params.profileId,
          action: 'expense.create',
          entity: 'expense',
          entityId: expense.id,
          requestId: params.requestId,
          source: 'app',
          changes: { after: expense, gstClaimable: input.gstClaimable },
        }, tx)

        const response = { statusCode: 201 as const, body: { success: true as const, data: { expense } } }
        await InternalIdempotency.complete(scope, key, response, tx)
        return { ...response, replay: false }
      })
    } catch (err) {
      await InternalIdempotency.fail(scope, key)
      throw err
    }
  }

  static async softDelete(params: {
    orgId: string
    accountId: string
    profileId: string
    expenseId: string
    requestId: string
  }) {
    const [row] = await db.select().from(expenses)
      .where(and(eq(expenses.id, params.expenseId), eq(expenses.orgId, params.orgId), isNull(expenses.deletedAt)))
      .limit(1)
    if (!row) throw new AppError('Expense not found.', 404, 'EXPENSE_NOT_FOUND')

    const snapshot = toExpense(row)
    const deletedAt = new Date()
    await db.update(expenses)
      .set({ deletedAt, updatedAt: deletedAt })
      .where(and(eq(expenses.id, row.id), eq(expenses.orgId, params.orgId), isNull(expenses.deletedAt)))

    await InternalAuditService.write({
      orgId: params.orgId,
      accountId: params.accountId,
      profileId: params.profileId,
      action: 'expense.delete',
      entity: 'expense',
      entityId: row.id,
      requestId: params.requestId,
      source: 'app',
      changes: { before: snapshot, deletedAt: deletedAt.toISOString() },
    })

    return { id: row.id, deletedAt: deletedAt.toISOString() }
  }
}

/** Active (non-deleted) expense filter for BAS / lists. */
export const activeExpense = isNull(expenses.deletedAt)

export async function activeExpenseTotals(orgId: string, fromDay: string, days: number) {
  const [spent] = await db
    .select({
      count: sql<number>`count(*)`.mapWith(Number),
      total: sql<number>`coalesce(sum(${expenses.amountCents}), 0)::bigint`.mapWith(Number),
      gst: sql<number>`coalesce(sum(${expenses.gstCents}), 0)::bigint`.mapWith(Number),
    })
    .from(expenses)
    .where(and(
      eq(expenses.orgId, orgId),
      activeExpense,
      sql`${expenses.spentOn} >= ${fromDay}::date`,
      sql`${expenses.spentOn} < (${fromDay}::date + ${days}::int)`,
    ))
  return spent ?? { count: 0, total: 0, gst: 0 }
}

export async function sumActiveExpenseGst(orgId: string, fromDay: string, days: number): Promise<number> {
  return (await activeExpenseTotals(orgId, fromDay, days)).gst
}

export async function orgHasActiveExpense(orgId: string): Promise<boolean> {
  const [row] = await db.select({ id: expenses.id }).from(expenses)
    .where(and(eq(expenses.orgId, orgId), activeExpense)).limit(1)
  return Boolean(row)
}
