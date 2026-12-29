import { withTenant } from '@tradiemate/contracts/tenant-db'
import { and, asc, eq, isNotNull, isNull, lte, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { accountCodes, xeroCredentials } from '../config/integrations'
import { db, type DbTransaction } from '../config/db'
import { customers } from '../db/schema/customers'
import { invoices } from '../db/schema/invoices'
import { expenses } from '../db/schema/org-payments'
import { organisations } from '../db/schema/teams'
import { xeroConnections } from '../db/schema/xero'
import { AppError } from '../utils/errors'
import { EntitlementService } from './entitlement.service'
import { InternalOrgService } from './internal-org.service'

type Connection = typeof xeroConnections.$inferSelect
const tokens = z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1), expires_in: z.number().positive() })
const responseRow = z.object({
  HasErrors: z.boolean().optional(), Status: z.string().optional(), Reference: z.string().optional(),
  InvoiceID: z.string().uuid().optional(), PaymentID: z.string().uuid().optional(),
  BankTransactionID: z.string().uuid().optional(), Amount: z.number().optional(),
  Total: z.number().optional(), TotalTax: z.number().optional(),
})
type Row = z.infer<typeof responseRow>
type Resource = 'Invoices' | 'Payments' | 'BankTransactions'

// Scope consent and account codes to a single personal organisation and tenant.
export async function xeroOwner(orgId: string, tradieId: string) {
  const org = await InternalOrgService.requireActiveOrg(orgId)
  const [personal] = await db.select({ id: organisations.id }).from(organisations)
    .where(and(eq(organisations.id, orgId), eq(organisations.ownerId, tradieId), eq(organisations.kind, 'personal')))
  if (!personal || org.ownerId !== tradieId) throw new AppError('Open your personal business to manage Xero.', 403, 'XERO_OWNER_REQUIRED')
  return org
}

export async function xeroToken(params: Record<string, string>) {
  const { clientId, secret } = xeroCredentials()
  const basic = Buffer.from(`${clientId}:${secret}`).toString('base64')
  const result = await fetch('https://identity.xero.com/connect/token', {
    method: 'POST', body: new URLSearchParams(params), signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
  })
  if (!result.ok) throw new AppError('Please reconnect Xero.', 502, 'XERO_REAUTH')
  const token = tokens.parse(await result.json())
  return {
    accessToken: token.access_token, refreshToken: token.refresh_token,
    tokenExpiresAt: new Date(Date.now() + token.expires_in * 1000),
  }
}

function accounting(conn: Connection) {
  const codes = accountCodes(conn.tenantId)
  async function request(resource: Resource, query: string, body?: object, key?: string) {
    const result = await fetch(`https://api.xero.com/api.xro/2.0/${resource}${query}`, {
      method: !body ? 'GET' : query ? 'POST' : 'PUT',
      headers: {
        Authorization: `Bearer ${conn.accessToken}`, 'Xero-tenant-id': conn.tenantId,
        Accept: 'application/json', 'Content-Type': 'application/json',
        ...(key ? { 'Idempotency-Key': key } : {}),
      },
      signal: AbortSignal.timeout(8000),
      body: body && JSON.stringify(body),
    })
    if (!result.ok) throw new Error('Xero request failed')
    const data = await result.json() as Record<string, unknown>
    const rows = z.array(responseRow).max(1).parse(data[resource])
    if (rows[0]?.HasErrors || (body && !rows.length)) throw new Error('Xero rejected document')
    return rows[0] as Row | undefined
  }

  // Re-read by stable reference after timeouts, including after provider
  // idempotency keys have expired. Never link a record by customer name.
  async function find(resource: Resource, reference: string) {
    const row = await request(resource, '?' + new URLSearchParams({ where: `Reference=="${reference}"` }))
    if (row && row.Reference !== reference) throw new Error('Ambiguous Xero record')
    return row
  }

  async function post(resource: Resource, reference: string, value: object, id?: string) {
    const path = id ? '/' + z.string().uuid().parse(id) : ''
    const row = await request(resource, path, { [resource]: [value] }, reference)
    if (!row) throw new Error('Xero did not confirm the write')
    return row
  }
  return { codes, find, post }
}

function checkTotal(row: Row, gross: number, tax: number) {
  if (Math.round((row.Total ?? NaN) * 100) !== gross || Math.round((row.TotalTax ?? NaN) * 100) !== tax) {
    throw new Error('Xero totals differ')
  }
}

function localDay(value: Date, timeZone: string) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(value)
}

async function syncInvoice(tx: DbTransaction, client: ReturnType<typeof accounting>,
  inv: typeof invoices.$inferSelect, timeZone: string) {
  const ref = 'TK-invoice-' + inv.id
  const where = and(eq(invoices.orgId, inv.orgId), eq(invoices.id, inv.id))
  let remote = inv.xeroInvoiceId
  if (!remote) {
    let row = await client.find('Invoices', ref)
    if (!row && inv.status !== 'VOID') {
      const [customer] = inv.customerId ? await tx.select({ name: customers.name }).from(customers)
        .where(and(eq(customers.orgId, inv.orgId), eq(customers.id, inv.customerId))) : []
      row = await client.post('Invoices', ref, {
        Type: 'ACCREC', Status: 'AUTHORISED', Reference: ref, InvoiceNumber: inv.invoiceNumber,
        Contact: { Name: customer?.name || 'TradieKite walk-in' },
        Date: localDay(inv.issuedAt, timeZone), DueDate: localDay(inv.dueAt ?? inv.issuedAt, timeZone),
        CurrencyCode: inv.currency, LineAmountTypes: 'Exclusive',
        LineItems: [{ Description: `Invoice ${inv.invoiceNumber}`, Quantity: 1,
          UnitAmount: inv.subtotalCents / 100, AccountCode: client.codes.sales,
          TaxType: inv.gstCents ? 'OUTPUT' : 'NONE', TaxAmount: inv.gstCents / 100 }],
      })
    }
    if (row) {
      checkTotal(row, inv.totalCents, inv.gstCents)
      if (!row.InvoiceID || (inv.status !== 'VOID' && !['AUTHORISED', 'PAID'].includes(row.Status ?? ''))) throw new Error('Invalid invoice')
      remote = row.InvoiceID
    }
  }
  if (inv.status === 'VOID' && remote) {
    const row = await client.post('Invoices', 'TK-void-' + inv.id, { InvoiceID: remote, Status: 'VOIDED' }, remote)
    if (row.InvoiceID !== remote || row.Status !== 'VOIDED') throw new Error('Void not confirmed')
  }
  if (inv.status === 'PAID' && remote && inv.paidCents > 0) {
    if (!inv.paidAt || inv.paidCents !== inv.totalCents) throw new Error('Incomplete payment')
    const reference = 'TK-payment-' + inv.id
    const payment = await client.find('Payments', reference) ?? await client.post('Payments', reference, {
      Reference: reference, Invoice: { InvoiceID: remote }, Account: { Code: client.codes.bank },
      Amount: inv.paidCents / 100, Date: localDay(inv.paidAt, timeZone),
    })
    if (!payment.PaymentID || payment.Status !== 'AUTHORISED' ||
      Math.round((payment.Amount ?? NaN) * 100) !== inv.paidCents) throw new Error('Payment not confirmed')
  }
  // A concurrent payment/void keeps the dirty bit for the next pass.
  await tx.update(invoices).set({ xeroInvoiceId: remote, xeroSyncedAt: new Date(), xeroSyncError: null,
    xeroPending: sql`${invoices.status} <> ${inv.status}` }).where(where)
}

async function syncExpense(tx: DbTransaction, client: ReturnType<typeof accounting>, expense: typeof expenses.$inferSelect) {
  const reference = 'TK-expense-' + expense.id
  let remote = expense.xeroTransactionId
  if (!remote) {
    let row = await client.find('BankTransactions', reference)
    if (!row && !expense.deletedAt) {
      row = await client.post('BankTransactions', reference, {
        Type: 'SPEND', Reference: reference, BankAccount: { Code: client.codes.bank },
        Contact: { Name: expense.supplier }, Date: expense.spentOn, CurrencyCode: expense.currency,
        LineAmountTypes: 'Inclusive',
        LineItems: [{ Description: expense.category, AccountCode: client.codes.expenses, Quantity: 1,
          UnitAmount: expense.amountCents / 100, TaxType: expense.gstCents ? 'INPUT' : 'NONE',
          TaxAmount: expense.gstCents / 100 }],
      })
    }
    if (row) {
      checkTotal(row, expense.amountCents, expense.gstCents)
      if (!row.BankTransactionID || row.Status !== 'AUTHORISED') throw new Error('Expense not confirmed')
      remote = row.BankTransactionID
    }
  }
  if (expense.deletedAt && remote) {
    const row = await client.post('BankTransactions', 'TK-delete-' + expense.id,
      { BankTransactionID: remote, Status: 'DELETED' }, remote)
    if (row.BankTransactionID !== remote || row.Status !== 'DELETED') throw new Error('Deletion not confirmed')
  }
  await tx.update(expenses).set({ xeroTransactionId: remote,
    xeroPending: sql`(${expenses.deletedAt} is null) <> ${!expense.deletedAt}`,
  }).where(and(eq(expenses.id, expense.id), eq(expenses.orgId, expense.orgId)))
}

export async function xeroPending(orgId: string) {
  const [counts] = await db.execute<{ pending: number }>(sql`select (
    (select count(*) from invoices where org_id=${orgId} and xero_pending) +
    (select count(*) from expenses where org_id=${orgId} and xero_pending)
  )::int as pending`)
  return counts.pending
}

// Lock only the connection while talking to Xero. Competing workers skip it.
// A failed external operation leaves the document pending and records a safe
// error code. Never store provider response bodies or access tokens in errors.
export async function syncXero(orgId: string) {
  return withTenant(orgId, () => db.transaction(async tx => {
    const [conn] = await tx.select().from(xeroConnections)
      .where(and(eq(xeroConnections.orgId, orgId), isNull(xeroConnections.disconnectedAt),
        or(isNull(xeroConnections.retryAt), lte(xeroConnections.retryAt, new Date()))))
      .for('update', { skipLocked: true })
    if (!conn) return
    const where = eq(xeroConnections.id, conn.id)
    const [invoice] = await tx.select().from(invoices).where(and(eq(invoices.orgId, orgId), eq(invoices.xeroPending, true)))
      .orderBy(asc(invoices.updatedAt)).limit(1)
    const [expense] = await tx.select().from(expenses).where(and(eq(expenses.orgId, orgId), eq(expenses.xeroPending, true)))
      .orderBy(asc(expenses.updatedAt)).limit(1)
    if (!invoice && !expense) {
      await tx.update(xeroConnections).set({ retryAt: new Date(Date.now() + 30_000) }).where(where)
      return
    }
    try {
      const owner = await xeroOwner(orgId, conn.tradieId)
      await EntitlementService.requireEntitlement(conn.tradieId, 'xeroSyncEnabled')
      if (conn.tokenExpiresAt.getTime() < Date.now() + 60_000) {
        const refreshed = await xeroToken({ grant_type: 'refresh_token', refresh_token: conn.refreshToken })
        await tx.update(xeroConnections).set(refreshed).where(where)
        Object.assign(conn, refreshed)
      }
      const client = accounting(conn)
      if (invoice && (!expense || invoice.updatedAt <= expense.updatedAt)) await syncInvoice(tx, client, invoice, owner.timezone)
      else await syncExpense(tx, client, expense)
      await tx.update(xeroConnections).set({ lastSyncAt: new Date(), retryAt: new Date(), syncError: null, failures: 0 }).where(where)
    } catch (error) {
      const delay = Math.min(3600, 30 * 2 ** conn.failures)
      await tx.update(xeroConnections).set({
        failures: conn.failures + 1, retryAt: new Date(Date.now() + delay * 1000),
        syncError: error instanceof AppError ? error.code : 'XERO_SYNC_FAILED',
      }).where(where)
    }
  }))
}

export async function dueXeroConnections() {
  return db.select({ orgId: xeroConnections.orgId }).from(xeroConnections)
    .where(and(isNotNull(xeroConnections.orgId), isNull(xeroConnections.disconnectedAt),
      or(isNull(xeroConnections.retryAt), lte(xeroConnections.retryAt, new Date()))))
    .orderBy(sql`${xeroConnections.retryAt} asc nulls first`).limit(30)
}
