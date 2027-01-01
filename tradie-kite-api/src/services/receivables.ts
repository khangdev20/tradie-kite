import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm'
import { receivablesSchema, type ReceivablesQuery } from '@tradiemate/contracts'
import { db } from '../config/db'
import { invoices } from '../db/schema/invoices'
import { customers } from '../db/schema/customers'
import { mobile } from './sms/config'
import { invoiceDates } from './invoice-dates'
import { requirePanelActor } from './panel-create.service'
import type { ResolvedOrg } from './internal-org.service'

/** A separate read model, never a filtered owner invoice response. */
export async function listReceivables(org: ResolvedOrg, profileId: string, query: ReceivablesQuery) {
  const { orgId } = org
  return db.transaction(async tx => {
    await requirePanelActor(tx, org, profileId)
    const dates = invoiceDates(orgId)
    const overdue = eq(dates.status, 'OVERDUE')
    const records = await tx.select({
      id: invoices.id, number: invoices.invoiceNumber, customerName: customers.name,
      owedCents: sql<number>`${invoices.totalCents} - ${invoices.paidCents}`,
      dueAt: invoices.dueAt, overdue: sql<boolean>`${overdue}`,
      phone: customers.phone,
      lastRemindedAt: sql`greatest(${invoices.overdueReminderSentAt}, (
        select max(a.at) from audit_log a where a.org_id = ${invoices.orgId}
          and a.entity = 'invoice' and a.entity_id = ${invoices.id} and a.action = 'invoice.reminded'
      ))`.mapWith(invoices.overdueReminderSentAt),
    }).from(invoices)
      .leftJoin(customers, and(eq(customers.orgId, orgId), eq(customers.id, invoices.customerId)))
      .where(and(eq(invoices.orgId, orgId), inArray(invoices.status, ['SENT', 'OVERDUE']),
        gt(invoices.totalCents, invoices.paidCents), query.overdue ? overdue : undefined,
        query.cursor ? gt(invoices.id, query.cursor) : undefined))
      .orderBy(asc(invoices.id)).limit(query.limit + 1)
    const items = records.slice(0, query.limit).map(({ phone, ...row }) => ({
      ...row, canRemind: !!mobile(phone ?? ''), dueAt: row.dueAt?.toISOString() ?? null, lastRemindedAt: row.lastRemindedAt?.toISOString() ?? null,
    }))
    return receivablesSchema.parse({ items, nextCursor: records.length > items.length ? items.at(-1)?.id : null })
  })
}
