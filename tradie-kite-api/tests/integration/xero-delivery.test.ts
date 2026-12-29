import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const runtime = process.env.CORE_RUNTIME_TEST_DATABASE_URL
const setup = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!runtime || !setup)('Xero delivery on restricted Core roles', () => {
  let api: FastifyInstance
  let sql: ReturnType<typeof postgres>
  beforeAll(async () => {
    if ([runtime!, setup!].some(value => new URL(value).hostname !== '127.0.0.1') ||
        new URL(runtime!).username !== 'tm_core_api_fixture' || new URL(setup!).username !== 'c1_test') throw Error('Disposable database required')
    sql = postgres(setup!, { max: 2 })
    vi.stubEnv('DATABASE_URL', runtime!)
    api = await (await import('../../src/app')).buildApp()
  })
  afterAll(async () => {
    await api?.close()
    await sql?.end()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  async function owner() {
    const login = await api.inject({
      method: 'POST', url: '/auth/email/register', payload: {
        email: `xero-${randomUUID()}@example.test`, password: 'LocalTestOnly123!',
        first_name: 'Local', last_name: 'Plumber', trade_type: 'PLUMBER',
      },
    })
    expect(login.statusCode).toBe(201)
    const { tradie_id: id, access_token: token } = login.json().data
    await sql`update tradies set is_onboarded=true where id=${id}`
    const [org] = await sql`select id from organisations where owner_id=${id}`
    const request = (path: string, method: 'GET' | 'POST' | 'DELETE' = 'GET') => api.inject({
      method, url: '/integrations/xero' + path, headers: { authorization: 'Bearer ' + token },
    })
    return { id, orgId: org.id, request }
  }

  it('exports only authorised changes, retries safely, and stops on disconnect', async () => {
    const { syncXero } = await import('../../src/services/xero-sync.service')
    const me = await owner()
    const other = await owner()
    expect((await other.request('/connect')).statusCode).toBe(403)
    await sql`insert into tradie_subscriptions (tradie_id,plan_code,status,current_period_end)
      values (${me.id},'SOLO','ACTIVE',now()+interval '1 month')`
    const tenantId = randomUUID()
    const created: string[] = []
    const docs = new Map<string, Record<string, unknown>>()
    const mock = vi.fn(async (input: string, init: RequestInit) => {
      const url = new URL(input)
      if (url.pathname === '/connect/token') return Response.json({ access_token: 'fake', refresh_token: 'rotate', expires_in: 1800 })
      if (url.pathname === '/connections') return Response.json([{ tenantName: 'Brisbane', tenantId }])
      const headers = new Headers(init.headers)
      expect(headers.get('Xero-tenant-id')).toBe(tenantId)
      const resource = url.pathname.split('/')[3]
      if (init.method === 'GET') {
        const ref = url.searchParams.get('where')!.split('"')[1]
        return Response.json({ [resource]: docs.has(ref) ? [docs.get(ref)] : [] })
      }
      const [row] = JSON.parse(String(init.body))[resource]
      const key = headers.get('Idempotency-Key')!
      created.push(key)
      const record = { InvoiceID: randomUUID(), PaymentID: randomUUID(), BankTransactionID: randomUUID(),
        Total: 110, TotalTax: 10, Status: 'AUTHORISED', ...row }
      docs.set(key, record)
      if (created.length === 1) throw new Error('Timeout after remote commit')
      return Response.json({ [resource]: [record] })
    })
    vi.stubGlobal('fetch', mock)
    const cancelled = await me.request('/connect')
    const denied = (error: string) => api.inject({ url: '/integrations/xero/callback?error=' + error + '&state=' + cancelled.json().data.state })
    expect((await denied('access_denied')).headers.location).toBe('tradiemate://integrations/xero?error=cancelled')
    expect((await denied('access_denied')).headers.location).toContain('invalid_state')
    expect(mock).not.toHaveBeenCalled()
    const connect = await me.request('/connect')
    expect(connect.headers['cache-control']).toBe('no-store')
    expect(new URL(connect.json().data.authUrl).searchParams.get('redirect_uri')).toBe(process.env.XERO_REDIRECT_URI)
    const state = connect.json().data.state
    const callback = () => api.inject({ url: '/integrations/xero/callback?code=local&state=' + state })
    const completed = await callback()
    expect(completed.headers.location).toBe('tradiemate://integrations/xero?success=true')
    expect(completed.headers['referrer-policy']).toBe('no-referrer')
    expect((await callback()).headers.location).toContain('invalid_state')
    expect((await other.request('/status')).json().data.isConnected).toBe(false)
    const status = async () => (await me.request('/status')).json().data
    const [invoice] = await sql`insert into invoices
      (org_id,tradie_id,invoice_number,sequence_number,status,subtotal_cents,gst_cents,total_cents)
      values (${me.orgId},${me.id},'INV-001',1,'DRAFT',10000,1000,11000) returning id`
    expect((await status()).pending).toBe(0)
    await sql`update invoices set status='SENT',sent_at=now() where id=${invoice.id}`
    await syncXero(me.orgId)
    expect(await status()).toMatchObject({ pending: 1, syncError: 'XERO_ACCOUNT_MAPPING' })
    vi.stubEnv('XERO_ACCOUNTS_JSON', JSON.stringify({ [tenantId]: { sales: '200', bank: '090', expenses: '400' } }))
    const retry = async () => {
      expect((await me.request('/retry', 'POST')).statusCode).toBe(200)
      await Promise.all([syncXero(me.orgId), syncXero(me.orgId)])
    }
    await retry()
    expect(await status()).toMatchObject({ pending: 1, syncError: 'XERO_SYNC_FAILED' })
    await retry()
    expect(await status()).toMatchObject({ pending: 0, syncError: null })
    await sql`update invoices set status='PAID',paid_at=now(),paid_cents=11000 where id=${invoice.id}`
    await retry()
    expect(docs.get('TK-payment-' + invoice.id)).toMatchObject({
      Amount: 110, Invoice: { InvoiceID: docs.get('TK-invoice-' + invoice.id)?.InvoiceID },
    })
    const [expense] = await sql`insert into expenses(org_id,supplier,amount_cents,gst_cents,spent_on)
      values (${me.orgId},'Local Supply',11000,1000,current_date) returning id`
    await retry()
    expect(docs.get('TK-expense-' + expense.id)).toMatchObject({ Type: 'SPEND', BankAccount: { Code: '090' } })
    await sql`update expenses set deleted_at=now() where id=${expense.id}`
    await retry()
    expect(created).toEqual(['TK-invoice-' + invoice.id, 'TK-payment-' + invoice.id, 'TK-expense-' + expense.id, 'TK-delete-' + expense.id])
    expect(await status()).toMatchObject({ pending: 0, syncError: null })
    expect((await me.request('', 'DELETE')).statusCode).toBe(200)
    expect((await me.request('/retry', 'POST')).statusCode).toBe(409)
    await sql`update expenses set deleted_at=null where id=${expense.id}`
    await syncXero(me.orgId)
    expect(created).toHaveLength(4)
  })
})
