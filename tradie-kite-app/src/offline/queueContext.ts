import type { QueueItem } from '../hooks/useOfflineQueue'
import type { InvoiceSummary } from '../screens/invoices/InvoiceDetailScreen'
import type { ListedJob } from '../services/jobListRead'
import { queuedInvoices } from './repositories/invoiceRepository'
import { snapshot } from './snapshots'

// Read scoped lists once, never include notes, signatures or raw sync errors in row labels.
export function queueContext(queue: QueueItem[], resolveId: (id: string) => string = id => id) {
  const jobs = new Map((snapshot<ListedJob[]>('jobs') ?? []).map(job => [job.id, job]))
  const invoices = new Map((snapshot<InvoiceSummary[]>('invoices') ?? []).map(row => [row.id, row]))
  for (const { action, payload } of queue) {
    if (action === 'CREATE_JOB' && payload?.id) jobs.set(payload.id, payload)
  }
  if (queue.some(row => row.action === 'CREATE_INVOICE')) {
    for (const invoice of queuedInvoices(queue)) invoices.set(invoice.id, invoice)
  }
  return queue.map(item => {
    const payload = item.payload ?? {}
    const invoiceId = typeof payload.invoiceId === 'string' ? resolveId(payload.invoiceId) : undefined
    const invoice = invoiceId ? invoices.get(invoiceId) ?? snapshot<InvoiceSummary>('invoice:' + invoiceId) : undefined
    const reference = item.action === 'CREATE_JOB' ? payload.id : payload.jobId ?? invoice?.jobId
    const jobId = typeof reference === 'string' ? resolveId(reference) : undefined
    const job = jobId ? jobs.get(jobId) ?? snapshot<ListedJob>('job:' + jobId) : undefined
    const number = invoiceId && !invoiceId.startsWith('local-') && (invoice?.invoiceNumber ?? payload.invoiceNumber)
    const site = [job?.title ?? invoice?.jobTitle, job?.suburb].filter(Boolean).join(' · ')
    const id = invoiceId || jobId || item.id
    const label = [number, item.action === 'CREATE_EXPENSE' && payload.supplier, site]
      .filter(Boolean).join(' · ') || '#' + id.slice(-6)
    return { item, label, jobId, invoice }
  })
}
