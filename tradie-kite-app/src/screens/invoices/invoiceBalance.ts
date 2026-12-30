type InvoiceAmount = {
  totalCents: number
  paidCents?: number
  status: string
}

export function invoiceBalance(invoice: InvoiceAmount) {
  if (invoice.status === 'PAID' || invoice.status === 'VOID') return 0
  return Math.max(0, invoice.totalCents - (invoice.paidCents ?? 0))
}

// Closed documents still show their original value in history and receipts.
export function invoiceDisplayAmount(invoice: InvoiceAmount) {
  return invoice.status === 'PAID' || invoice.status === 'VOID'
    ? invoice.totalCents : invoiceBalance(invoice)
}
