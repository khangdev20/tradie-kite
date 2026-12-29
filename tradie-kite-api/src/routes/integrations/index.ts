import { FastifyInstance, FastifyRequest } from 'fastify'
import { requireAuth } from '../../middleware/auth.middleware'
import { EntitlementService } from '../../services/entitlement.service'
import { db } from '../../config/db'
import { xeroConnections } from '../../db/schema/xero'
import { redisConnection } from '../../config/redis'
import { and, eq, isNull, or } from 'drizzle-orm'
import { requireTenant } from '../../utils/tenant'
import { xeroOwner, xeroPending, xeroToken } from '../../services/xero-sync.service'
import { xeroCredentials, xeroRedirectUri } from '../../config/integrations'
import { z } from 'zod'
import { AppError } from '../../utils/errors'
import { Queue } from 'bullmq'
import crypto from 'crypto'
import { VapiCallPayload } from '../../services/call-to-job.service'
import { WebhookInboxService } from '../../services/webhook-inbox.service'

const XERO_SCOPES = 'accounting.invoices accounting.payments accounting.banktransactions accounting.contacts offline_access'

export async function integrationRoutes(fastify: FastifyInstance) {
  // Routes called by third parties (Xero redirect, Vapi webhook) carry no
  // bearer token; they opt out with `config: { public: true }` and verify the
  // caller themselves (OAuth state / webhook secret).
  fastify.addHook('preHandler', async (request, reply) => {
    if (request.routeOptions.config?.public) return
    return requireAuth(request, reply)
  })

  // ─── Xero ─────────────────────────────────────────────────────────────────

  /**
   * GET /api/v1/integrations/xero/connect
   * Module 3.2 — Returns the Xero OAuth authorization URL.
   * Requires xeroSyncEnabled entitlement.
   */
  fastify.get('/xero/connect', async (request, reply) => {
    const tradieId = request.tradie.id
    const { orgId } = requireTenant(request)
    await xeroOwner(orgId, tradieId)
    await EntitlementService.requireEntitlement(tradieId, 'xeroSyncEnabled')

    const { clientId } = xeroCredentials()
    const redirectUri = xeroRedirectUri()
    reply.header('Cache-Control', 'no-store')
    const state = crypto.randomBytes(16).toString('hex')
    await redisConnection.set(`xero_oauth_state:${state}`, JSON.stringify({ tradieId, orgId }), 'EX', 600)

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: XERO_SCOPES,
      state,
    })

    const authUrl = `https://login.xero.com/identity/connect/authorize?${params.toString()}`

    return {
      success: true,
      data: { authUrl, state },
    }
  })

  /**
   * GET /api/v1/integrations/xero/callback
   * Module 3.2 — Handles Xero OAuth callback, exchanges code for tokens.
   */
  fastify.get<{
    Querystring: { code: string; state: string; error?: string }
  }>('/xero/callback', { config: { public: true } }, async (request, reply) => {
    const { code, state, error } = request.query

    reply.header('Cache-Control', 'no-store').header('Referrer-Policy', 'no-referrer')
    if (!state || (!error && (!code || typeof code !== 'string'))) {
      throw new AppError('Missing code or state in Xero callback.', 400, 'INVALID_CALLBACK')
    }
    if (typeof state !== 'string' || !/^[a-f0-9]{32}$/.test(state)) {
      return reply.redirect('tradiemate://integrations/xero?error=invalid_state')
    }

    const saved = await redisConnection.getdel(`xero_oauth_state:${state}`)
    const flow = z.object({ orgId: z.string().uuid(), tradieId: z.string().uuid() })
      .safeParse(saved?.startsWith('{') ? JSON.parse(saved) : null)
    if (!flow.success) return reply.redirect('tradiemate://integrations/xero?error=invalid_state')
    if (error) return reply.redirect('tradiemate://integrations/xero?error=cancelled')
    const { tradieId, orgId } = flow.data
    await xeroOwner(orgId, tradieId)
    await EntitlementService.requireEntitlement(tradieId, 'xeroSyncEnabled')
    const token = await xeroToken({ grant_type: 'authorization_code', code, redirect_uri: xeroRedirectUri() })
    const tenantsRes = await fetch('https://api.xero.com/connections', {
      headers: { Authorization: `Bearer ${token.accessToken}` }, signal: AbortSignal.timeout(8000),
    })
    if (!tenantsRes.ok) throw new AppError('Could not verify Xero organisation.', 502, 'XERO_TENANT_ERROR')
    const tenants = z.array(z.object({ tenantId: z.string().uuid(), tenantName: z.string().min(1) }))
      .length(1).safeParse(await tenantsRes.json())
    if (!tenants.success) return reply.redirect('tradiemate://integrations/xero?error=select_one_organisation')
    const { tenantId, tenantName } = tenants.data[0]
    // A reconnect must not silently reroute an existing ledger to another tenant.
    const fields = { ...token, orgId, tenantId, tenantName, connectedAt: new Date(),
      disconnectedAt: null, retryAt: null, syncError: null, failures: 0 }
    const [savedConnection] = await db.insert(xeroConnections).values({ tradieId, ...fields })
      .onConflictDoUpdate({
        target: xeroConnections.tradieId, set: fields,
        setWhere: and(or(isNull(xeroConnections.orgId), eq(xeroConnections.orgId, orgId)),
          or(eq(xeroConnections.tenantId, tenantId), eq(xeroConnections.tenantId, ''))),
      }).returning({ id: xeroConnections.id })
    if (!savedConnection) return reply.redirect('tradiemate://integrations/xero?error=wrong_organisation')

    // Redirect back to app
    return reply.redirect('tradiemate://integrations/xero?success=true')
  })

  /**
   * DELETE /api/v1/integrations/xero
   * Disconnect Xero integration for the authenticated tradie.
   */
  fastify.delete('/xero', async (request) => {
    const tradieId = request.tradie.id

    const { orgId } = requireTenant(request)
    await xeroOwner(orgId, tradieId)
    await db.update(xeroConnections)
      .set({ disconnectedAt: new Date(), accessToken: '', refreshToken: '' })
      .where(and(eq(xeroConnections.tradieId, tradieId), eq(xeroConnections.orgId, orgId)))

    return {
      success: true,
      data: { message: 'Xero integration disconnected.' },
    }
  })

  /**
   * GET /api/v1/integrations/xero/status
   * Returns current Xero connection status.
   */
  fastify.get('/xero/status', async (request) => {
    const tradieId = request.tradie.id

    const { orgId } = requireTenant(request)
    const [conn] = await db
      .select({
        tenantName: xeroConnections.tenantName,
        connectedAt: xeroConnections.connectedAt,
        disconnectedAt: xeroConnections.disconnectedAt,
        lastSyncAt: xeroConnections.lastSyncAt,
        syncError: xeroConnections.syncError,
      })
      .from(xeroConnections)
      .where(and(eq(xeroConnections.tradieId, tradieId), eq(xeroConnections.orgId, orgId)))
      .limit(1)

    const isConnected = !!conn && !conn.disconnectedAt

    return {
      success: true,
      data: {
        isConnected,
        tenantName: isConnected ? conn.tenantName : null,
        connectedAt: isConnected ? conn.connectedAt : null,
        lastSyncAt: isConnected ? conn.lastSyncAt : null,
        syncError: isConnected ? conn.syncError : null,
        pending: isConnected ? await xeroPending(orgId) : 0,
      },
    }
  })

  fastify.post('/xero/retry', async (request) => {
    const { orgId } = requireTenant(request)
    const tradieId = request.tradie.id
    await xeroOwner(orgId, tradieId)
    await EntitlementService.requireEntitlement(tradieId, 'xeroSyncEnabled')
    const [queued] = await db.update(xeroConnections).set({ retryAt: null, syncError: null })
      .where(and(eq(xeroConnections.orgId, orgId), eq(xeroConnections.tradieId, tradieId),
        isNull(xeroConnections.disconnectedAt))).returning({ id: xeroConnections.id })
    if (!queued) throw new AppError('Connect Xero to retry.', 409, 'XERO_DISCONNECTED')
    return { success: true, data: { pending: await xeroPending(orgId) } }
  })

  // ─── Vapi AI Voice ─────────────────────────────────────────────────────────

  /**
   * POST /api/v1/integrations/vapi/webhook
   * Module 4.3 — Handles Vapi.ai voice agent events.
   * Public endpoint (secured by API key in header).
   */
  fastify.post('/vapi/webhook', {
    // No bearer auth for Vapi webhooks — secured by the x-vapi-secret header
    config: { public: true },
  }, async (request: FastifyRequest, reply) => {
    const apiKey = request.headers['x-vapi-secret'] as string | undefined
    const expectedKey = process.env.VAPI_WEBHOOK_SECRET || ''

    if (!expectedKey || apiKey !== expectedKey) {
      return reply.status(401).send({ success: false, error: { message: 'Invalid Vapi webhook secret.' } })
    }

    const payload = request.body as any
    const eventType = payload?.message?.type || payload?.type

    fastify.log.info({ eventType, callId: payload?.call?.id }, 'Vapi webhook received')

    // Handle Vapi events
    switch (eventType) {
      case 'call-start':
        // Call started — begin recording/transcript
        break
      case 'call-end':
      case 'end-of-call-report':
        // Call ended — process transcript, extract job data
        await handleVapiCallEnd(payload, fastify)
        break
      case 'function-call':
        // AI function invocation (e.g. create_job, check_availability)
        return reply.status(200).send(await handleVapiFunctionCall(payload, fastify))
      default:
        break
    }

    return reply.status(200).send({ success: true, data: { received: true } })
  })
}

// ─── Vapi Helpers ─────────────────────────────────────────────────────────────

async function handleVapiCallEnd(payload: any, fastify: any) {
  const message = payload?.message || {}
  const call = message.call || payload?.call || {}
  const job: VapiCallPayload = {
    callId: call.id,
    transcript: message.artifact?.transcript || message.transcript || call.transcript || '',
    // customer.number is the caller; the tradie is identified by the assistant
    // or by the number that was called.
    callerNumber: message.customer?.number || call.customer?.number || '',
    tradieNumber: message.phoneNumber?.number || call.phoneNumber?.number || null,
    assistantId: message.assistant?.id || call.assistantId || null,
    recordingUrl: message.artifact?.recordingUrl || message.recordingUrl || call.recordingUrl || null,
  }

  fastify.log.info({ callId: job.callId, transcriptLength: job.transcript.length }, 'Vapi call ended')

  if (!job.callId) {
    fastify.log.warn('Vapi call-end event without a call id — ignoring')
    return
  }

  try {
    const transcriptQueue = new Queue('vapi-transcript', { connection: redisConnection })
    await transcriptQueue.add('process', job, { attempts: 3, jobId: `vapi-${job.callId}` })
  } catch (err) {
    fastify.log.error({ err, callId: job.callId }, 'Failed to queue Vapi transcript — saving for replay')
    await WebhookInboxService.ingest({ provider: 'vapi-call', eventId: job.callId, payload: job })
      .catch((ingestErr) => fastify.log.error({ ingestErr }, 'Failed to save Vapi call for replay'))
  }
}

async function handleVapiFunctionCall(payload: any, fastify: any): Promise<any> {
  const funcName = payload?.message?.functionCall?.name
  const funcArgs = payload?.message?.functionCall?.parameters || {}

  fastify.log.info({ funcName, funcArgs }, 'Vapi function call')

  switch (funcName) {
    case 'check_availability':
      return { result: 'available', message: 'Tradie is available for that time slot.' }
    case 'create_job':
      return { result: 'created', message: 'Job has been created and confirmed.' }
    case 'get_eta':
      return { result: '30 minutes', message: 'Estimated arrival in 30 minutes.' }
    default:
      return { result: 'unknown_function', message: `Function ${funcName} is not supported.` }
  }
}
