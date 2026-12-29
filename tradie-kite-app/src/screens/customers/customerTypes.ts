import type { InvoiceSummary } from '../invoices/InvoiceDetailScreen'

export interface Customer {
  id: string
  name: string
  phone: string
  email: string | null
  suburb: string | null
  state: string | null
  totalJobs: number
  totalSpentCents: number
  lastJobAt: string | null
  source: string
}

export interface CustomerDetails extends Customer {
  address: string | null
  postcode: string | null
  notes: string | null
  outstandingCents?: number
  jobs: Array<{
    id: string
    title: string
    status: string
    scheduledAt: string | null
    completedAt: string | null
    createdAt: string
  }>
  invoices?: InvoiceSummary[]
}

export const customerKeys = {
  lists: (tradieId: string | null, profileId?: string) => ['customers', tradieId, profileId, 'list'] as const,
  detail: (tradieId: string | null, customerId?: string, profileId?: string) =>
    ['customers', tradieId, profileId, 'detail', customerId] as const,
}
