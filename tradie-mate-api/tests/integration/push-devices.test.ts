import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { describe, expect, it, vi } from 'vitest'

const runtime = process.env.CORE_RUNTIME_TEST_DATABASE_URL
const setup = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!runtime || !setup)('Push ownership on a shared phone', () => {
  it('moves only the signed-in phone, ignoring late signout requests from the old owner', async () => {
    if ([runtime!, setup!].some(value => new URL(value).hostname !== '127.0.0.1') ||
      new URL(runtime!).username !== 'tm_core_api_fixture' || new URL(setup!).username !== 'c1_test') {
      throw Error('Disposable database required')
    }
    const sql = postgres(setup!, { max: 1 })
    vi.stubEnv('DATABASE_URL', runtime!)
    const app = await (await import('../../src/app')).buildApp()
    try {
      const user = async () => {
        const login = await app.inject({ method: 'POST', url: '/auth/email/register', payload: {
          email: `device-${randomUUID()}@example.test`, password: 'LocalTestOnly123!',
          first_name: 'Local', last_name: 'Test', trade_type: 'PLUMBER',
        } })
        expect(login.statusCode).toBe(201)
        const { tradie_id: id, access_token: session } = login.json().data
        await sql`update tradies set is_onboarded=true where id=${id}`
        const device = async (token: string, method: 'POST' | 'DELETE' = 'POST') => {
          const response = await app.inject({ method, url: '/devices/fcm-token',
            headers: { authorization: 'Bearer ' + session }, payload: { token, platform: 'ios' } })
          expect(response.statusCode).toBe(200)
        }
        return { id, device }
      }
      const first = await user()
      const next = await user()
      const phone = randomUUID()
      const other = randomUUID()
      const owner = () => sql`select tradie_id as id from fcm_tokens where token=${phone}`
      const legacy = () => sql`select id from tradies where fcm_token=${phone}`
      await first.device(other)
      await first.device(phone)
      await first.device(phone)
      expect(await owner()).toEqual([{ id: first.id }])
      await next.device(phone)
      await first.device(phone, 'DELETE')
      expect(await owner()).toEqual([{ id: next.id }])
      expect(await legacy()).toEqual([{ id: next.id }])
      await next.device(phone, 'DELETE')
      expect(await owner()).toHaveLength(0)
      expect(await legacy()).toHaveLength(0)
      expect(await sql`select tradie_id as id from fcm_tokens where token=${other}`).toEqual([{ id: first.id }])
    } finally {
      await app.close()
      await sql.end()
      vi.unstubAllEnvs()
    }
  })
})
