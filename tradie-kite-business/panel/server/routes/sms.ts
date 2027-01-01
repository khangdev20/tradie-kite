import type { FastifyPluginAsync } from 'fastify'
import { smsSettingsSchema, smsSettingsWriteSchema, smsStoppedSchema, smsUnsubscribeSchema,
  type CoreApiClient } from '@tradiemate/contracts'
import { conflict, mapCoreFailure, validation } from '../errors'

export const smsRoutes: FastifyPluginAsync<{ core: CoreApiClient; intakeReady: boolean }> = async (app, opts) => {
  function settings(raw: unknown) {
    const result = smsSettingsSchema.parse(raw)
    if (!opts.intakeReady && !result.reason) return { ...result, active: false, reason: 'configuration' }
    return result
  }

  app.get('/v1/settings/missed-call-sms', async (request, reply) => {
    const session = await app.requireSession(request, true)
    reply.header('Cache-Control', 'private, no-store')
    try {
      return settings(await opts.core.smsSettings!(session.orgId, { actorProfileId: session.profileId, requestId: request.id }))
    } catch (err) { throw mapCoreFailure(err) }
  })

  app.post('/v1/settings/missed-call-sms', async (request, reply) => {
    const session = await app.requireRole(request, ['owner'])
    const body = smsSettingsWriteSchema.safeParse(request.body)
    const key = request.headers['idempotency-key']
    if (!body.success || typeof key !== 'string' || !key.trim() || key.length > 128) throw validation('Check the setting and save key.')
    if (body.data.enabled && !opts.intakeReady) throw conflict('The public request form is not ready.')
    reply.header('Cache-Control', 'private, no-store')
    try {
      return settings(await opts.core.changeSmsSettings!(session.orgId, body.data, key, {
        actorProfileId: session.profileId, requestId: request.id,
      }))
    } catch (err) { throw mapCoreFailure(err) }
  })

  app.post('/public/panel/sms/unsubscribe', async (request, reply) => {
    reply.header('Cache-Control', 'no-store')
    const body = smsUnsubscribeSchema.safeParse(request.body)
    if (!body.success) throw validation('Check your unsubscribe link.')
    try {
      return smsStoppedSchema.parse(await opts.core.unsubscribeSms!(body.data.token))
    } catch (err) { throw mapCoreFailure(err) }
  })
}
