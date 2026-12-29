import { randomUUID } from 'node:crypto'
import { and, eq, ne } from 'drizzle-orm'
import type { FastifyRequest } from 'fastify'
import { invoiceSuggestionRequestSchema, type InvoiceSuggestionRequest } from '@tradiemate/contracts'
import { db } from '../config/db'
import { env } from '../config/env'
import { customers } from '../db/schema/customers'
import { invoices } from '../db/schema/invoices'
import { jobs } from '../db/schema/jobs'
import { tradies } from '../db/schema/tradies'
import { AppError } from '../utils/errors'
import { requireTenant } from '../utils/tenant'
import { EntitlementService } from './entitlement.service'
import { resolveSessionProfile } from './session-profile.service'
import { acceptedJobQuotes, canReadQuotes } from './quote.service'
import { readInvoiceIssuer, requireInvoiceKey } from './invoice-write.service'
import { reserveInvoiceAttempt, unavailable } from './invoice-ai-budget'
import { validateExcerpts } from './invoice-ai-lines'
import { extractInvoiceLines, invoicePrompt } from './invoice-ai-provider'

type Tenant = ReturnType<typeof requireTenant>
const forbidden = () => new AppError('Suggestions not available for this profile.', 403, 'AI_DISABLED')
const changed = () => new AppError('Reopen this job before drafting.', 409, 'AI_JOB_CHANGED')

function invoiceKey({ orgId, profileId, role }: Tenant) {
  const key = env.OPENAI_INVOICE_API_KEY?.trim()
  const permitted = env.AI_INVOICE_ALLOWLIST?.split(',').some(pair => pair.trim() === orgId + ':' + profileId)
  if (env.NODE_ENV !== 'development' || env.AI_INVOICE_ENABLED !== 'true' ||
      !key || key.startsWith('op://') || key === env.OPENAI_API_KEY?.trim() ||
      key === env.OPENAI_OCR_API_KEY?.trim() || !permitted ||
      !canReadQuotes(role)) throw forbidden()
  return key
}

async function checkJob({ orgId, accountId }: Tenant, jobId: string, input?: InvoiceSuggestionRequest) {
  const [record] = await db.select({
    job: jobs, customerId: customers.id, invoiceId: invoices.id,
  }).from(jobs)
    .leftJoin(customers, and(eq(customers.id, jobs.customerId), eq(customers.orgId, orgId)))
    .leftJoin(invoices, and(eq(invoices.jobId, jobs.id), eq(invoices.orgId, orgId), ne(invoices.status, 'VOID')))
    .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId))).limit(1)
  if (!record || (record.job.customerId && !record.customerId)) {
    throw new AppError('Job unavailable.', 404, 'JOB_NOT_FOUND')
  }
  const { job } = record
  if (job.status !== 'COMPLETED' || record.invoiceId || !job.notes?.trim()) throw changed()
  if (input) {
    if (new Date(input.jobUpdatedAt).getTime() !== job.updatedAt.getTime()) throw changed()
    validateExcerpts(job.notes, input.excerpts)
  }
  const plan = await EntitlementService.getEffectiveEntitlements(accountId)
  if (!['FREE', 'SOLO'].includes(plan.planCode)) throw forbidden()
  const limit = plan.entitlements.maxInvoicesPerMonth
  if (limit !== null && await EntitlementService.getUsageCount(
    accountId, 'invoicesCreated', plan.currentPeriodStart, plan.currentPeriodEnd) >= limit) throw forbidden()
  return job.customerId
}

export async function canSuggestInvoiceLines(request: FastifyRequest, jobId: string) {
  try {
    const tenant = requireTenant(request)
    invoiceKey(tenant)
    if (!request.authSession) return false
    await checkJob(tenant, jobId)
    const { redis } = await import('../utils/redis.js')
    const previous = request.headers['idempotency-key']
    await reserveInvoiceAttempt(redis, tenant.orgId, tenant.profileId,
      previous === undefined ? undefined : { review: requireInvoiceKey(previous) })
    return true
  } catch {
    // Settings and the manual editor must still work if the trial is unavailable.
    return false
  }
}

async function currentContext(request: FastifyRequest, tenant: Tenant, input: InvoiceSuggestionRequest) {
  if (!request.authSession) throw forbidden()
  const { orgId, profileId, accountId } = tenant
  const { activeProfile, changed: switched } = await resolveSessionProfile(request.authSession, accountId)
    .catch(() => { throw forbidden() })
  if (switched || activeProfile.id !== profileId || activeProfile.orgId !== orgId ||
      activeProfile.role !== tenant.role) throw forbidden()
  const [account] = await db.select({ active: tradies.isActive, onboarded: tradies.isOnboarded })
    .from(tradies).where(eq(tradies.id, accountId)).limit(1)
  if (!account?.active || !account.onboarded) throw forbidden()
  const customerId = await checkJob(tenant, input.jobId, input)
  const issuer = await readInvoiceIssuer(orgId)
  if (!issuer.abn) throw changed()
  const quotes = await acceptedJobQuotes(orgId, input.jobId)
  if (input.quoteId && !quotes.some(q => q.id === input.quoteId)) {
    throw new AppError('Quote unavailable.', 404, 'QUOTE_NOT_FOUND')
  }
  if (quotes.length && !input.quoteId) throw changed()
  return JSON.stringify({ customerId, issuer, quotes })
}

export async function suggestInvoiceLines(request: FastifyRequest, signal: AbortSignal) {
  const tenant = requireTenant(request)
  const apiKey = invoiceKey(tenant)
  const key = requireInvoiceKey(request.headers['idempotency-key'])
  const parsed = invoiceSuggestionRequestSchema.safeParse(request.body)
  if (!parsed.success) throw new AppError('Check the selected notes.', 422, 'AI_INVALID_INPUT')
  const input = parsed.data
  const before = await currentContext(request, tenant, input)
  const prompt = invoicePrompt(input.excerpts)
  const { redis } = await import('../utils/redis.js')
  if (signal.aborted) throw unavailable()
  const release = await reserveInvoiceAttempt(redis, tenant.orgId, tenant.profileId, key)
  const started = Date.now()
  const correlation = randomUUID()
  try {
    if (signal.aborted) throw unavailable()
    const { data, ...usage } = await extractInvoiceLines(apiKey, prompt, input.excerpts, signal)
    request.log.info({ correlation, ...usage, latencyMs: Date.now() - started }, 'Invoice suggestion usage')
    if (signal.aborted || invoiceKey(tenant) !== apiKey || before !== await currentContext(request, tenant, input)) {
      throw changed()
    }
    return data
  } finally {
    await release()
  }
}
