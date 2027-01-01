import { and, eq, sql } from 'drizzle-orm'
import type { CreateJobFromEnquiryBody } from '@tradiemate/contracts'
import type { DbTransaction } from '../config/db'
import { customers } from '../db/schema/customers'
import { AppError } from '../utils/errors'
import type { ResolvedOrg } from './internal-org.service'

// Match legacy local, international and formatted Australian numbers without rewriting existing contacts.
export function phoneKey(value: string) {
  const digits = value.replace(/\D/g, '')
  return digits.replace(/^0([23478]\d{8})$/, '61$1')
}
const digits = sql`regexp_replace(${customers.phone}, '[^0-9]', '', 'g')`
export const storedPhoneKey = sql<string>`case when ${digits} ~ '^0[23478][0-9]{8}$'
  then '61' || substr(${digits}, 2) else ${digits} end`

export async function matchingContacts(tx: DbTransaction, orgId: string, phone: string, id?: string) {
  const key = phoneKey(phone)
  if (!key) throw new AppError('Check the contact.', 422, 'VALIDATION')
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${'crm:' + orgId + ':' + key}, 0))`)
  return tx.select({
    id: customers.id, name: customers.name, phone: customers.phone, suburb: customers.suburb,
  }).from(customers).where(and(eq(customers.orgId, orgId), eq(storedPhoneKey, key), id ? eq(customers.id, id) : undefined))
    .orderBy(customers.id).limit(20).for('share')
}

export async function enquiryCustomer(tx: DbTransaction, org: ResolvedOrg, input: CreateJobFromEnquiryBody) {
  const { orgId, ownerId } = org
  if (input.customerId && input.createNewCustomer) throw new AppError('Check the contact.', 422, 'VALIDATION')
  const matches = await matchingContacts(tx, orgId, input.customerPhone, input.customerId)
  if (!input.createNewCustomer) {
    if (input.customerId && !matches.length) throw new AppError('Select a matching customer.', 404, 'CUSTOMER_NOT_FOUND')
    if (matches.length === 1 && (input.customerId || matches[0].name.trim().toLowerCase() === input.customerName.trim().toLowerCase())) {
      return matches[0]
    }
    if (matches.length) throw new AppError('Choose a matching customer or create a new record.',
      409, 'CUSTOMER_AMBIGUOUS', { candidates: matches })
  }
  const [created] = await tx.insert(customers).values({
    orgId, tradieId: ownerId, name: input.customerName.trim(), phone: input.customerPhone.replace(/\s/g, ''),
    email: input.customerEmail, address: input.address || input.suburb, suburb: input.suburb,
    source: input.intakeChannel === 'website' ? 'WEBSITE' : 'PANEL',
  }).returning({ id: customers.id })
  return created
}
