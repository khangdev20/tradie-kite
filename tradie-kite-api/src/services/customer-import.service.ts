import { parse } from 'csv-parse/sync'
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { importResultSchema, panelCustomerCreateBodySchema, type ImportCommit, type ImportPreview } from '@tradiemate/contracts'
import { db, type DbTransaction } from '../config/db'
import { customers } from '../db/schema/customers'
import { AppError } from '../utils/errors'
import { phoneKey, storedPhoneKey } from './enquiry-customer'
import { InternalAuditService, InternalIdempotency } from './internal-audit.service'
import type { ResolvedOrg } from './internal-org.service'
import { panelWriteIntent, requirePanelActor, type PanelWriteContext } from './panel-create.service'

const badCsv = (message: string) => new AppError(message, 422, 'INVALID_CSV')
const stale = () => new AppError('Customers changed. Preview your file again.', 409, 'PREVIEW_CHANGED')

export function readCustomerCsv(csv: string) {
  let rows: string[][]
  try {
    rows = parse(csv, { bom: true, trim: true, skip_empty_lines: true, max_record_size: 16384,
      relax_column_count: true, to: 2002 })
  } catch {
    throw badCsv('Check CSV quoting and row lengths.')
  }
  const header = rows.shift()?.map(h => h.toLowerCase().replace(/[^a-z0-9]/g, '')) ?? []
  const has = (...names: string[]) => names.some(name => header.includes(name))
  const names = ['name', 'customername', 'clientname', 'fullname', 'contactname', 'companyname', 'company', 'organisation']
  const phones = ['mobile', 'mobilephone', 'mobilenumber', 'contactmobile', 'phone', 'phonenumber', 'contactphone', 'telephone', 'phone1']
  if (!has(...names, 'firstname', 'givenname') || !has(...phones)) throw badCsv('Include a name and phone or mobile column.')
  if (!rows.length || rows.length > 2000) throw badCsv('Include 1 to 2,000 customers per file.')
  const seen = new Set<string>()
  return rows.map((record, index) => {
    const field = (...keys: string[]) => keys.map(k => record[header.indexOf(k)]?.trim()).find(Boolean)
    const name = field(...names) || [field('firstname', 'givenname'), field('lastname', 'surname')].filter(Boolean).join(' ')
    const raw = field(...phones) ?? ''
    const digits = phoneKey(raw)
    const phone = '+' + digits
    const parsed = panelCustomerCreateBodySchema.safeParse({
      name, phone, email: field('email', 'emailaddress', 'contactemail'),
      address: field('address', 'streetaddress', 'address1', 'billingaddress', 'postaladdress'),
      suburb: field('suburb', 'city', 'town', 'billingsuburb'),
    })
    const error = record.length !== header.length ? 'Column count differs from header'
      : !/^[+()\d .-]{5,20}$/.test(raw) || !/^61[23478]\d{8}$/.test(digits) ? 'Invalid Australian phone'
      : record.some(v => v.includes('\0')) ? 'Invalid character'
      : !parsed.success ? 'Check ' + parsed.error.issues[0].path.join('.') : null
    const repeated = seen.has(phone)
    if (!error) seen.add(phone)
    return { row: index + 2, customer: parsed.success && !error ? parsed.data : null, error, repeated }
  })
}

async function preview(tx: DbTransaction, orgId: string, csv: string, lock: boolean): Promise<ImportPreview> {
  const parsed = readCustomerCsv(csv)
  const keys = [...new Set(parsed.flatMap(r => r.customer ? [phoneKey(r.customer.phone)] : []))].sort()
  if (lock && keys.length) {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('crm:' || ${orgId}::text || ':' || k, 0))
      from unnest(${sql.param(keys)}::text[]) k order by k`)
  }
  const query = tx.select({
    id: customers.id, name: customers.name, phone: customers.phone, suburb: customers.suburb, updatedAt: customers.updatedAt,
  }).from(customers).where(and(eq(customers.orgId, orgId), inArray(storedPhoneKey, keys))).orderBy(asc(customers.id))
  const contacts = await (lock ? query.for('update') : query)
  const grouped = new Map<string, ImportPreview['rows'][number]['matches']>()
  for (const { id, name, phone, suburb } of contacts) {
    const key = phoneKey(phone)
    const group = grouped.get(key) ?? []
    group.push({ id, name, phone, suburb })
    grouped.set(key, group)
  }
  const rows = parsed.map(row => ({ ...row, matches: grouped.get(phoneKey(row.customer?.phone ?? '')) ?? [] }))
  return { rows, revision: InternalIdempotency.hashRequest({ orgId, csv, contacts }) }
}

export function previewCustomers(org: ResolvedOrg, profileId: string, csv: string) {
  return db.transaction(async tx => {
    await requirePanelActor(tx, org, profileId)
    return preview(tx, org.orgId, csv, false)
  })
}

export function importCustomers(org: ResolvedOrg, ctx: PanelWriteContext, input: ImportCommit) {
  const { orgId, ownerId } = org
  const { profileId, requestId } = ctx
  const intent = panelWriteIntent(orgId, ctx, 'customers.import', input)
  return db.transaction(async tx => {
    const actor = await requirePanelActor(tx, org, profileId)
    const saved = await intent.claim(tx)
    if (saved) return importResultSchema.parse(saved.response)
    const { revision, rows } = await preview(tx, orgId, input.csv, true)
    if (revision !== input.revision || input.decisions.length !== rows.length) throw stale()
    const updates = new Set<string>()
    const inserts: (typeof customers.$inferInsert)[] = []
    for (const [index, choice] of input.decisions.entries()) {
      if (choice.action === 'skip') continue
      const { customer, matches } = rows[index]
      if (!customer) throw badCsv('Skip rows with errors before importing.')
      if (choice.action === 'create') {
        inserts.push({ ...customer, orgId, tradieId: ownerId, source: 'PANEL' })
      } else {
        if (updates.has(choice.customerId) || !matches.some(m => m.id === choice.customerId)) throw stale()
        updates.add(choice.customerId)
        await tx.update(customers).set({ ...customer, updatedAt: new Date() })
          .where(and(eq(customers.orgId, orgId), eq(customers.id, choice.customerId)))
      }
    }
    for (let i = 0; i < inserts.length; i += 200) await tx.insert(customers).values(inserts.slice(i, i + 200))
    const result = { created: inserts.length, updated: updates.size, skipped: rows.length - updates.size - inserts.length }
    await InternalAuditService.write({ orgId, accountId: actor.accountId, requestId, profileId,
      action: 'customers.imported', entity: 'customer', changes: result }, tx)
    await intent.complete(tx, result)
    return result
  })
}
