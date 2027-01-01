import { and, eq, or, sql } from 'drizzle-orm'
import type { CreateJobFromEnquiryBody } from '@tradiemate/contracts'
import type { DbTransaction } from '../config/db'
import { jobs } from '../db/schema/jobs'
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

// Both callers hold the quote row lock before resolving a job. Intake also serialises
// against draft creation when there is no quote yet. Never combine historical duplicates.
export async function findEnquiryJob(tx: DbTransaction, orgId: string, enquiryId: string,
  quote?: { jobId: string | null; customerId: string }) {
  const found = await tx.select({ id: jobs.id, customerId: jobs.customerId, enquiryId: jobs.enquiryId })
    .from(jobs).where(and(eq(jobs.orgId, orgId), or(
      eq(jobs.enquiryId, enquiryId), quote?.jobId ? eq(jobs.id, quote.jobId) : undefined,
    ))).for('share')
  const job = found[0]
  if (found.length > 1 || (quote?.jobId && job?.id !== quote.jobId) ||
      (job && (!job.customerId || (quote && job.customerId !== quote.customerId) ||
        (job.enquiryId && job.enquiryId !== enquiryId)))) {
    throw new AppError('The linked job needs review. Contact the business.', 409, 'ENQUIRY_JOB_CONFLICT')
  }
  return job
}

export function enquiryJobContext(input: CreateJobFromEnquiryBody) {
  const source = input.intakeChannel === 'website' ? 'WEBSITE' as const
    : input.intakeChannel === 'missed_call' ? 'PHONE_CALL' as const : 'PANEL' as const
  return { source, address: input.address?.trim() || null, suburb: input.suburb?.trim() || null }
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
