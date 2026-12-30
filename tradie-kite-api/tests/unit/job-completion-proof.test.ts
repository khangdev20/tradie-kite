import { describe, expect, it } from 'vitest'
import {
  coreOpenApiDocument,
  jobCompletionProofBodySchema as body,
  jobCompletionProofResponseSchema as response,
} from '@tradiemate/contracts'

const after = { name: 'a'.repeat(64) + '.png', kind: 'after' }

describe('job completion proof contract', () => {
  it('trims text, preserves Unicode and accepts either form of evidence alone', () => {
    const summary = '已完成 🔧\nĐã thử nước'
    expect(body.parse({ summary: '  ' + summary + '\n' })).toEqual({ summary, photos: [] })
    expect(body.parse({ photos: [after] })).toEqual({ photos: [after] })
    expect(body.safeParse({ summary: 'a'.repeat(2000) }).success).toBe(true)
  })

  it('caps the combined before and after selection at 12 distinct filenames', () => {
    const photos = Array.from({ length: 12 }, (_, i) => ({
      name: i.toString(16).padStart(64, '0') + '.jpg', kind: i % 2 ? 'before' : 'after',
    }))
    expect(body.parse({ photos }).photos).toHaveLength(12)
    expect(body.safeParse({ photos: [...photos, after] }).success).toBe(false)
    for (const kind of ['before', 'after']) {
      expect(body.safeParse({ photos: [after, { ...after, kind }] }).success).toBe(false)
    }
  })

  it('rejects empty, malformed or client-attributed reports and untrusted picture references', () => {
    for (const summary of [undefined, ' \n ', 'x'.repeat(2001), 'a\0b', '\uD800']) {
      expect(body.safeParse({ summary }).success).toBe(false)
    }
    for (const field of ['orgId', 'recordedByProfileId', 'recordedAt', 'jobId']) {
      expect(body.safeParse({ summary: 'done', [field]: 'spoofed' }).success).toBe(false)
    }
    for (const extra of [
      { kind: 'receipt' }, { showOnSite: true }, { dataUrl: 'data:image/png;base64,abc' },
      { name: 'job-photos/org/job/' + after.name }, { name: 'https://example.org/' + after.name },
      { name: after.name.toUpperCase() }, { name: 'abc.png' }, { name: 'a'.repeat(64) + '.gif' },
    ]) {
      expect(body.safeParse({ summary: 'done', photos: [{ ...after, ...extra }] }).success).toBe(false)
    }
  })

  it('accepts the published request, absent proof, creation and replay examples', () => {
    const { get, put } = coreOpenApiDocument.paths['/jobs/{id}/completion-proof']
    const json = 'application/json'
    const input = body.parse(put.requestBody.content[json].example)
    expect(response.parse(get.responses[200].content[json].example).data.proof).toBeNull()
    const created = response.parse(put.responses[201].content[json].example)
    expect(created.data.proof).toMatchObject(input)
    expect(response.parse(put.responses[200].content[json].example)).toEqual(created)
  })
})
