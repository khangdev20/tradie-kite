import { afterEach, expect, it, vi } from 'vitest'
import { runReviewDispatch } from '../src/core-client'

afterEach(() => vi.unstubAllGlobals())

it('asks Core to dispatch due invitations without moving contact or payment data through the queue', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ success: true, data: { submitted: 2 } }))
  vi.stubGlobal('fetch', fetch)
  expect(await runReviewDispatch('https://api.example.test/', 'fixture')).toBe(2)
  const [url, init] = fetch.mock.calls[0]
  expect(url.href).toBe('https://api.example.test/internal/reviews/dispatch')
  expect(init).toMatchObject({ method: 'POST', redirect: 'error', headers: { authorization: 'Bearer fixture' } })
  expect(init.body).toBeUndefined()
})

it('does not report a successful run when Core is unavailable or returns an invalid count', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ success: true, data: {} })))
  await expect(runReviewDispatch('https://api.example.test', 'fixture')).rejects.toThrow('unavailable')
  await expect(runReviewDispatch('https://api.example.test', 'fixture')).rejects.toThrow('Invalid dispatch response')
})
