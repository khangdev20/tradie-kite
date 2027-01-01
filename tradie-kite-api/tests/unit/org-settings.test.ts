import { describe, expect, it } from 'vitest'
import { invoiceDueAt } from '../../src/services/invoice-dates'
import {
  activityRetentionCutoff,
  decodeActivityCursor,
  encodeActivityCursor,
  formatActivitySummary,
  normalizeDueDays,
} from '../../src/services/org-settings.service'

describe('ADR-0176 Stage 2: Invoice payment terms & 12-month activity log helpers', () => {
  it('calculates 7, 14, and 30 day due dates consistently in local org timezone across DST', () => {
    // 2026-04-01 09:00 AEDT (+11) in Australia/Sydney; DST ends 2026-04-05 (+10)
    const sentAt = new Date('2026-03-31T22:00:00.000Z')
    const due7 = invoiceDueAt(sentAt, 'Australia/Sydney', 7)
    const due14 = invoiceDueAt(sentAt, 'Australia/Sydney', 14)
    const due30 = invoiceDueAt(sentAt, 'Australia/Sydney', 30)

    const fmt = (d: Date) => new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Australia/Sydney',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d)

    expect(fmt(due7)).toBe('2026-04-08, 09:00')
    expect(fmt(due14)).toBe('2026-04-15, 09:00')
    expect(fmt(due30)).toBe('2026-05-01, 09:00')
  })

  it('normalizes invalid or null due days back to the ADR-0162 7-day default', () => {
    expect(normalizeDueDays(7)).toBe(7)
    expect(normalizeDueDays(14)).toBe(14)
    expect(normalizeDueDays(30)).toBe(30)
    expect(normalizeDueDays(null)).toBe(7)
    expect(normalizeDueDays(undefined)).toBe(7)
    expect(normalizeDueDays(21)).toBe(7)
  })

  it('computes a strict 12-month retention cutoff and validates opaque cursors', () => {
    const now = new Date('2027-01-01T10:00:00.000Z')
    const cutoff = activityRetentionCutoff(now)
    expect(cutoff.toISOString()).toBe('2026-01-01T10:00:00.000Z')

    const id = '11111111-1111-4111-8111-111111111111'
    const encoded = encodeActivityCursor(now, id)
    const decoded = decodeActivityCursor(encoded)
    expect(decoded.at.toISOString()).toBe(now.toISOString())
    expect(decoded.id).toBe(id)

    expect(() => decodeActivityCursor('not-a-cursor')).toThrow()
    expect(() => decodeActivityCursor('2027-01-01T10:00:00.000Z|not-a-uuid')).toThrow()
  })

  it('formats human-readable activity summaries without leaking sensitive change fields', () => {
    expect(
      formatActivitySummary('settings.invoice_terms_updated', 'organisation', {
        previousDueDays: 7,
        defaultInvoiceDueDays: 14,
        phone: '+61412345678',
        secretToken: 'tok_live_12345',
      }),
    ).toBe('Changed default invoice payment terms from 7 days to 14 days')

    const summary = formatActivitySummary('customer.created', 'customer', {
      phone: '+61499999999',
      email: 'private@example.com',
      recoveryCode: 'ABCD-1234',
    })
    expect(summary).toBe('Added customer')
    expect(summary).not.toContain('0499')
    expect(summary).not.toContain('private@example.com')
    expect(summary).not.toContain('ABCD-1234')
  })
})
