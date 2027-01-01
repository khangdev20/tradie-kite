import { describe, expect, it } from 'vitest'
import { readCustomerCsv } from '../../src/services/customer-import.service'

describe('ADR-0173 · Customer import', () => {
  it('accepts a BOM, quoted fields, local and international phones and flags repeat rows', () => {
    const rows = readCustomerCsv('\uFEFFClient Name,Mobile Number,Street Address\r\n"Kitchen, East",0491 570 156,"Suite 3, 1 Test St"\r\nEast,+61 491 570 156,')
    expect(rows[0].customer).toEqual({ name: 'Kitchen, East', phone: '+61491570156', address: 'Suite 3, 1 Test St' })
    expect(rows[1].repeated).toBe(true)
  })

  it('supports split names and identifies invalid phone numbers, emails and column counts', () => {
    const rows = readCustomerCsv('First Name,Last Name,Phone,Email\nTest,One,(07) 3000 0000,\nTwo,,invalid,\nThree,,0491570156,missing-at\nFour,,0491570157')
    expect(rows[0].customer).toEqual({ name: 'Test One', phone: '+61730000000' })
    expect(rows.slice(1).every(row => row.error && !row.customer)).toBe(true)
  })

  it('rejects missing headers, unclosed fields and more than 2,000 data rows', () => {
    expect(() => readCustomerCsv('Name,Address\nExample,Test')).toThrow()
    expect(() => readCustomerCsv('Name,Phone\n"Example,0491570156')).toThrow()
    const csv = 'Name,Phone\n' + 'Example,0491570156\n'.repeat(2000)
    expect(readCustomerCsv(csv)).toHaveLength(2000)
    expect(() => readCustomerCsv(csv + 'Another,0491570157')).toThrow()
  })
})
