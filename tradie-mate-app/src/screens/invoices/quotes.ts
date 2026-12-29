import { allPages } from '../../components/shared/activity'
import { snapshotOwner } from '../../offline/snapshots'
import api from '../../services/apiService'

export type QuoteKind = 'labour' | 'material' | 'call_out'
export type QuoteLine = {
  description: string
  kind: QuoteKind
  quantity: number
  unitPriceCents: number
}
export type QuoteSummary = {
  id: string
  status: 'draft' | 'sent' | 'accepted' | 'declined' | 'expired'
  customerId: string
  customerName: string
  jobId: string | null
  validUntil: string | null
  gstCents: number
  totalCents: number
  createdAt: string
  updatedAt: string
}
export type Quote = QuoteSummary & {
  gstRegistered: boolean
  items: Array<QuoteLine & { lineTotalCents: number }>
}
type Draft = { customerId: string; jobId: string | null; items: QuoteLine[] }
export type Customer = { id: string; name: string; phone?: string; suburb?: string }
type Job = { id: string; title: string; status: string }
type Result<T> = { success: boolean; data: T }

const path = '/invoices/quotes'

function validQuote(row: QuoteSummary) {
  return row?.id && row.customerId && typeof row.customerName === 'string' &&
    ['draft', 'sent', 'accepted', 'declined', 'expired'].includes(row.status) &&
    Number.isSafeInteger(row.totalCents) && Number.isSafeInteger(row.gstCents) &&
    Number.isFinite(Date.parse(row.updatedAt)) && Number.isFinite(Date.parse(row.createdAt)) &&
    (!row.validUntil || Number.isFinite(Date.parse(row.validUntil)))
}

export async function readQuotes() {
  const owner = snapshotOwner()
  let gstRegistered = false
  const rows = await allPages<QuoteSummary>(async cursor => {
    const response = await api.get<unknown, Result<{
      gstRegistered: boolean; quotes: QuoteSummary[]; nextCursor?: string
    }>>(path, { params: { cursor } })
    if (owner !== snapshotOwner()) throw new Error('Profile changed')
    const { data } = response
    if (!response.success || !Array.isArray(data?.quotes) || !data.quotes.every(validQuote) ||
        typeof data.gstRegistered !== 'boolean') throw new Error('Invalid quotes')
    gstRegistered = data.gstRegistered
    return { rows: data.quotes, next: data.nextCursor }
  })
  return { rows, gstRegistered }
}

export async function readQuote(id: string) {
  const { success, data } = await api.get<unknown, Result<Quote>>(`${path}/${id}`)
  if (!success || !validQuote(data) || data.id !== id || typeof data.gstRegistered !== 'boolean' ||
      !Array.isArray(data.items) || !data.items.length || !data.items.every(item =>
        typeof item?.description === 'string' && Number.isFinite(item.quantity) && item.quantity > 0 &&
        Number.isSafeInteger(item.unitPriceCents) && Number.isSafeInteger(item.lineTotalCents))) {
    throw new Error('Invalid quote')
  }
  return data
}

export async function saveDraft(draft: Draft, key: string, quote?: Quote) {
  type Saved = Result<{ id: string }>
  const response = quote
    ? await api.patch<unknown, Saved>(`${path}/${quote.id}`, { updatedAt: quote.updatedAt, draft })
    : await api.post<unknown, Saved>(path, draft, { headers: { 'Idempotency-Key': key } })
  if (!response.success || !response.data?.id) throw new Error('Invalid save response')
  return response.data.id
}

export async function issueLink(quote: Quote) {
  const { success, data } = await api.post<unknown, Result<{ url: string }>>(
    `${path}/${quote.id}/share`,
    { updatedAt: quote.updatedAt },
  )
  if (!success || !data?.url) throw new Error('Invalid quote link')
  return data.url
}

export function readCustomers() {
  const owner = snapshotOwner()
  return allPages<Customer>(async cursor => {
    const { success, data } = await api.get<unknown, Result<{
      customers: Customer[]; meta: { nextCursor?: string }
    }>>('/customers', { params: { limit: 100, cursor } })
    if (owner !== snapshotOwner()) throw new Error('Profile changed')
    if (!success || !Array.isArray(data?.customers)) throw new Error('Invalid customers')
    return { rows: data.customers, next: data.meta?.nextCursor }
  })
}

export async function readUpcomingJobs(id: string) {
  const { success, data } = await api.get<unknown, Result<{ jobs: Job[] }>>(`/customers/${id}`)
  if (!success || !Array.isArray(data?.jobs)) throw new Error('Invalid jobs')
  return data.jobs.filter(job => job.status === 'UPCOMING')
}
