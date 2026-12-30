import { invoiceBalance, invoiceDisplayAmount } from '../../src/screens/invoices/invoiceBalance'

describe('invoice amounts in cents', () => {
  it.each([
    ['SENT', 3000, 8000, 8000],
    ['OVERDUE', 3000, 8000, 8000],
    ['SENT', 11000, 0, 0],
    ['SENT', 12000, 0, 0],
    ['DRAFT', undefined, 11000, 11000],
    ['PAID', undefined, 0, 11000],
    ['VOID', 0, 0, 11000],
  ] as const)('%s, paid %s', (status, paidCents, due, display) => {
    const invoice = { totalCents: 11000, status, paidCents }
    expect(invoiceBalance(invoice)).toBe(due)
    expect(invoiceDisplayAmount(invoice)).toBe(display)
  })
})
