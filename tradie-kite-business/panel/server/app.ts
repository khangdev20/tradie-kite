import { requestTenantScope } from '@tradiemate/contracts/tenant-db'
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify'
import cors from '@fastify/cors'
import { registerBusinessRoutes, type BuildAppOptions } from './business-routes'
import { ApiError } from './errors'

export type { BuildAppOptions } from './business-routes'

export type BusinessApiError = {
  error: string
  code: string
  details?: unknown
}

export function buildApp(opts: BuildAppOptions): FastifyInstance {
  const app = Fastify({
    // The search query can contain a customer's name or phone number.
    logger: opts.logger === false ? false : {
      serializers: { req: (req) => ({ method: req.method, url: req.url?.split('?', 1)[0] }) },
    },
    trustProxy: opts.trustedProxies?.length ? opts.trustedProxies : false,
  })
  app.addHook('onRequest', (_request, _reply, done) => requestTenantScope(done))
  app.addHook('onRoute', route => {
    if (opts.photoStore && route.method === 'POST' &&
      ['/v1/enquiries', '/public/panel/enquiries/:key'].includes(route.url)) {
      route.bodyLimit = 28 * 1024 * 1024 // four 5 MiB images encoded as JSON
    }
  })
  app.register(cors, {
    origin: opts.panelOrigin ? [opts.panelOrigin] : false,
    credentials: true,
    // DELETE needed for assets/domains (ADR-0035). PATCH reserved; not used by Native routes yet.
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Expected-Profile-Id', 'Authorization', 'Idempotency-Key', 'If-Match'],
  })
  app.addHook('onRequest', (request, reply, done) => {
    if (request.url.startsWith('/v1/')) reply.header('Cache-Control', 'no-store')
    done()
  })

  // Same error shape as core: { error, code, details? }.
  app.setErrorHandler((err: FastifyError, _request, reply) => {
    if (err instanceof ApiError) {
      if (err.code === 'RATE_LIMITED' && err.details && typeof err.details === 'object' && err.details !== null) {
        const retry = (err.details as { retryAfterSec?: number }).retryAfterSec
        if (retry) reply.header('Retry-After', String(retry))
      }
      return reply.code(err.statusCode).send(err.toBody())
    }
    if (err.code === 'FST_ERR_CTP_BODY_TOO_LARGE') {
      return reply.code(413).send({ error: 'The file is too large. Choose a smaller file.', code: 'VALIDATION' })
    }
    if (err.validation) {
      return reply.code(422).send({ error: err.message, code: 'VALIDATION', details: err.validation })
    }
    app.log.error(err)
    return reply.code(500).send({
      error: 'Internal error',
      code: 'INTERNAL',
      details: process.env.NODE_ENV === 'production' ? undefined : (err as Error).message,
    })
  })

  registerBusinessRoutes(app, opts)
  return app
}
