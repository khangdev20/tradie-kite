import type { QueueItem } from '../../hooks/useOfflineQueue'
import type { InvoiceSummary } from '../../screens/invoices/InvoiceDetailScreen'
import { localJob } from '../jobs'
import { localId } from '../snapshots'
import { calculateGST, lineAmountCents, parseQuantity } from '../../utils/gst'

export interface OfflineLineItem {
  description: string
  qty: number
  unitPriceCents: number
  unit?: string
  discountCents?: number
  discountPercent?: number
}

export interface InvoiceTotals {
  subtotalCents: number
  gstCents: number
  totalCents: number
  gstRegistered: boolean
}

export function calculateInvoiceTotals(
  items: OfflineLineItem[],
  options: { gstRegistered?: boolean } = {},
): InvoiceTotals {
  const gstRegistered = options.gstRegistered !== false
  const subtotalCents = items.reduce((sum, item) => {
    if (parseQuantity(String(item.qty)) !== item.qty || !Number.isInteger(item.unitPriceCents) ||
        item.unitPriceCents < 0 || item.unitPriceCents > 2147483647) {
      throw new Error('Invalid invoice quantity or unit price')
    }
    const gross = lineAmountCents(item.qty, item.unitPriceCents)
    if (gross > 2147483647) throw new Error('Invoice line amount is too large')
    let discount = 0
    if (item.discountCents !== undefined && item.discountPercent !== undefined) {
      throw new Error('Cannot combine discountCents and discountPercent')
    }
    if (item.discountCents !== undefined) {
      if (!Number.isInteger(item.discountCents) || item.discountCents < 0) {
        throw new Error('discountCents must be a non-negative integer')
      }
      discount = item.discountCents
    } else if (item.discountPercent !== undefined) {
      if (item.discountPercent < 0 || item.discountPercent > 100) {
        throw new Error('discountPercent must be between 0 and 100')
      }
      discount = Math.round((gross * item.discountPercent) / 100)
    }
    if (discount > gross) {
      throw new Error('discount cannot exceed the line total')
    }
    return sum + (gross - discount)
  }, 0)

  const { gst, total } = calculateGST(subtotalCents, gstRegistered)
  if (total > 2147483647) throw new Error('Invoice total is too large')
  return { subtotalCents, gstCents: gst, totalCents: total, gstRegistered }
}

// Store the lines once, in the durable queue. Never give an offline draft a tax invoice number.
export function saveOfflineInvoice(params: {
  jobId: string
  quoteId?: string
  items: OfflineLineItem[]
  gstRegistered: boolean
}, enqueue: (action: 'CREATE_INVOICE', payload: unknown) => boolean) {
  const totals = calculateInvoiceTotals(params.items, { gstRegistered: params.gstRegistered })
  const invoiceId = localId('invoice')
  const saved = enqueue('CREATE_INVOICE', {
    invoiceId, jobId: params.jobId, expectedGstRegistered: params.gstRegistered,
    ...(params.quoteId ? { quoteId: params.quoteId } : {}),
    items: params.items.map(({ qty, ...line }) => ({ ...line, quantity: qty })),
  })
  return saved ? { localId: invoiceId, ...totals } : null
}

export function queuedInvoices(queue: QueueItem[]): InvoiceSummary[] {
  return queue.flatMap(({ action, payload, timestamp }) => {
    if (action !== 'CREATE_INVOICE' || !payload.invoiceId?.startsWith('local-invoice-')) return []
    const job = localJob(payload.jobId)
      ?? queue.find(item => item.action === 'CREATE_JOB' && item.payload.id === payload.jobId)?.payload
    const lines = payload.items.map(({ quantity, ...item }: OfflineLineItem & { quantity: number }) =>
      ({ ...item, qty: quantity }))
    return [{
      ...calculateInvoiceTotals(lines, { gstRegistered: payload.expectedGstRegistered }),
      id: payload.invoiceId, createdAt: timestamp, invoiceNumber: 'Waiting to sync',
      status: 'DRAFT', jobId: payload.jobId, jobTitle: job?.title, customerName: job?.customerName,
      dueAt: null, paidAt: null,
    }]
  })
}
