import { describe, it, expect, vi, beforeEach } from 'vitest'
import { expectEqualities } from '../helpers/query-filters'

const lookup = vi.hoisted(() => ({ where: vi.fn(), limit: vi.fn() }))
vi.mock('../../src/config/db', () => {
  const chain = { from: () => chain, ...lookup }
  lookup.where.mockReturnValue(chain)
  return {
    db: {
      select: () => chain,
      insert: vi.fn(),
      update: vi.fn(),
    },
  }
})

vi.mock('../../src/services/mapbox.service', () => ({
  MapboxService: {
    geocodeAddress: vi.fn(),
  },
}))

import { JobService } from '../../src/services/job.service'
import { db } from '../../src/config/db'
import { MapboxService } from '../../src/services/mapbox.service'

describe('JobService.createJob customer ownership', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects a foreign/nonexistent customerId before geocoding or insert', async () => {
    lookup.limit.mockResolvedValue([])

    await expect(
      JobService.createJob('tradie-1', {
        title: 'Leak repair',
        address: '1 Test St',
        customerId: 'customer-foreign',
      }, 'org-1'),
    ).rejects.toThrow(/Customer not found/)

    expectEqualities(lookup.where.mock.calls[0][0], 'customers', {
      id: 'customer-foreign', org_id: 'org-1',
    })
    expect(MapboxService.geocodeAddress).not.toHaveBeenCalled()
    expect(db.insert).not.toHaveBeenCalled()
    expect(db.update).not.toHaveBeenCalled()
  })
})
