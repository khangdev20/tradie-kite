import { applyAccountControl } from './services/account-controls.service'
import { requireProfileSession } from './middleware/auth.middleware'
import { requestTenantScope } from '@tradiemate/contracts/tenant-db'
import Fastify from 'fastify'
import cors from '@fastify/cors'
import swagger from '@fastify/swagger'
import swaggerUi from '@fastify/swagger-ui'
import rateLimit from '@fastify/rate-limit'
import multipart from '@fastify/multipart'
import rawBody from 'fastify-raw-body'
import { betterAuthRequest, forwardAuthCookies } from './utils/auth-request'
import { corsOptionsForUrl } from './utils/cors-policy'
import { billingWebOrigin } from './utils/billing-web'
import { sessionHeaders } from './middleware/auth.middleware'
import { env } from './config/env'
import { auth, authWebOrigins } from './config/auth'
import { setupErrorHandler } from './utils/errors'
import responseWrapperPlugin from './plugins/response'
import { authRoutes } from './routes/auth'
import { onboardingRoutes } from './routes/onboarding'
import { tradieRoutes } from './routes/tradies'
import { jobRoutes } from './routes/jobs'
import { customerRoutes } from './routes/customers'
import { invoiceRoutes } from './routes/invoices'
import { paymentRoutes } from './routes/payments'
import { billingRoutes } from './routes/billing'
import { mapRoutes } from './routes/maps'
import { syncRoutes } from './routes/sync'
import { deviceRoutes } from './routes/devices'
import { documentRoutes } from './routes/documents'
import { reviewRoutes } from './routes/reviews'
import { earningsRoutes } from './routes/earnings'
import { integrationRoutes } from './routes/integrations'
import { adminRoutes } from './routes/admin'
import { suppliesRoutes } from './routes/supplies'
import { enterpriseRoutes } from './routes/enterprise'
import { notificationRoutes } from './routes/notifications'
import { publicRoutes } from './routes/public'
import { analyticsRoutes } from './routes/analytics'
import { voiceAgentRoutes } from './routes/voice-agent'
import { stripeWebhookHandler } from './routes/webhooks/stripe'
import { stripeBillingWebhookHandler } from './routes/webhooks/stripe-billing'
import { internalRoutes } from './routes/internal'
import { missedCallSmsWebhooks } from './routes/webhooks/missed-call-sms'
import { twilioCallWebhookHandler } from './routes/webhooks/twilio-call'
import { partnerRoutes } from './routes/partner'
import { registerDevVoiceIngress } from './services/missed-call/dev-ingress'

export async function buildApp() {
  const fastify = Fastify({
    logger: {
      level: env.NODE_ENV === 'production' ? 'info' : 'debug',
    },
    disableRequestLogging: true,
    requestIdHeader: 'x-request-id',
    trustProxy: env.AUTH_TRUSTED_PROXIES?.split(',').map((proxy) => proxy.trim()).filter(Boolean) ?? false,
  })

  fastify.addHook('onRequest', (_request, _reply, done) => requestTenantScope(done))

  // Plugins
  const billingOrigin = billingWebOrigin()
  await fastify.register(cors, {
    // /api/auth/* and the ADR-0056 web paths answer only authWebOrigins, with credentials.
    delegator: (request, callback) => callback(null, corsOptionsForUrl(request.url, authWebOrigins, billingOrigin)),
  })

  fastify.addHook('onSend', async (_request, reply, payload) => {
    if (!reply.hasHeader('Referrer-Policy')) reply.header('Referrer-Policy', 'strict-origin-when-cross-origin')
    return payload
  })

  await fastify.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
  })

  await fastify.register(multipart)
  
  await fastify.register(responseWrapperPlugin)
  
  await fastify.register(rawBody, {
    field: 'rawBody',
    global: false,
    encoding: 'utf8',
    runFirst: true,
  })

  await fastify.register(swagger, {
    transform({ schema, url }) {
      // Keep versioned and unversioned paths together in the Core reference.
      const path = url.replace(/^\/api(?:\/v1)?\//, '/')
      const module = path.startsWith('/invoices/quotes') ? 'quotes' : path.split('/')[1]
      const tag = module.replace(/(^|-)([a-z])/g, (_, separator, letter) =>
        (separator ? ' ' : '') + letter.toUpperCase())
      return { url, schema: { ...schema, tags: [tag] } }
    },
    openapi: {
      openapi: '3.0.0',
      info: {
        title: 'TradieKite API',
        description: 'Job management SaaS for AU tradies',
        version: '1.0.0',
      },
    },
  })

  await fastify.register(swaggerUi, {
    routePrefix: '/docs',
  })

  // Error handler
  setupErrorHandler(fastify)

  // Better Auth — catch-all for /api/auth/* (email/password, social, phone OTP)
  await fastify.register(async (browserAuth) => {
    // Apple can post a form-encoded OAuth callback. Keep the parser scoped to Better Auth.
    browserAuth.addContentTypeParser('application/x-www-form-urlencoded', {
      parseAs: 'string', bodyLimit: 16 * 1024,
    }, (_request, body, done) => done(null, body))
    browserAuth.route({
      method: ['GET', 'POST'],
      url: '/api/auth/*',
      async handler(request, reply) {
        try {
          const response = await auth.handler(betterAuthRequest(request, request.url, request.body, sessionHeaders(request)))
          const browser = !!(request.headers.origin || request.headers.cookie || request.headers['sec-fetch-mode'])
          reply.status(response.status)
          response.headers.forEach((value, key) => {
            if (key === 'set-cookie') return
            if (browser && ['set-auth-token', 'access-control-expose-headers', 'content-length'].includes(key)) return
            reply.header(key, value)
          })
          forwardAuthCookies(reply, response.headers)
          reply.header('Cache-Control', 'no-store')
          if (browser && response.headers.get('content-type')?.includes('application/json')) {
            // Strip bearer credentials from nested responses, including lists of sessions.
            const data = JSON.parse(await response.text(), (key, value) =>
              ['token', 'accessToken', 'refreshToken', 'idToken'].includes(key) ? undefined : value,
            )
            return reply.send(data)
          }
          return reply.send(response.body ? await response.text() : null)
        } catch {
          request.log.error('Better Auth handler error')
          return reply.status(500).send({ error: 'Internal authentication error', code: 'AUTH_FAILURE' })
        }
      },
    })
  })

  // Health check
  fastify.get('/health', async () => {
    return {
      status: 'ok',
      version: process.env.npm_package_version || '1.0.0',
      uptime: process.uptime(),
    }
  })

  // Phase 1 Routes
  for (const path of ['/account', '/api/v1/account']) {
    fastify.delete<{ Body: { accountId: string; confirm: string } }>(path, {
      config: { skipAuthRenewal: true },
      preHandler: [requireProfileSession],
    }, async (request, reply) => {
      reply.header('Cache-Control', 'no-store')
      if (request.body?.confirm !== 'DELETE') {
        return reply.status(400).send({ error: 'Explicit confirmation required.', code: 'CONFIRM_REQUIRED' })
      }
      const result = await applyAccountControl(request, request.body.accountId, 'delete')
      return reply.status(202).send({ success: true, data: result })
    })
  }

  await fastify.register(authRoutes, { prefix: '/auth' })
  await fastify.register(onboardingRoutes, { prefix: '/onboarding' })
  await fastify.register(tradieRoutes, { prefix: '/tradies' })
  await fastify.register(jobRoutes, { prefix: '/jobs' })
  await fastify.register(customerRoutes, { prefix: '/customers' })
  await fastify.register(invoiceRoutes, { prefix: '/invoices' })
  await fastify.register(paymentRoutes, { prefix: '/payments' })
  await fastify.register(billingRoutes, { prefix: '/billing' })
  await fastify.register(mapRoutes, { prefix: '/maps' })
  await fastify.register(syncRoutes, { prefix: '/sync' })
  await fastify.register(deviceRoutes, { prefix: '/devices' })

  // Phase 2 Routes
  await fastify.register(documentRoutes, { prefix: '/documents' })
  await fastify.register(reviewRoutes, { prefix: '/reviews' })

  // Phase 3 Routes
  await fastify.register(earningsRoutes, { prefix: '/earnings' })
  await fastify.register(integrationRoutes, { prefix: '/integrations' })
  await fastify.register(adminRoutes, { prefix: '/admin' })
  await fastify.register(suppliesRoutes, { prefix: '/supplies' })

  // Phase 4 Routes
  await fastify.register(enterpriseRoutes, { prefix: '/enterprise' })

  // Notifications (cross-phase)
  await fastify.register(notificationRoutes, { prefix: '/notifications' })

  // Internal service-to-service API (business website service; ADR-0007). No user auth.
  await fastify.register(internalRoutes, { prefix: '/internal' })

  // Public web surfaces (no auth)
  await fastify.register(publicRoutes, { prefix: '/public' })
  await fastify.register(analyticsRoutes, { prefix: '/analytics' })
  await fastify.register(voiceAgentRoutes, { prefix: '/voice-agent' })

  // Versioned aliases for the implementation-plan API contract.
  await fastify.register(authRoutes, { prefix: '/api/v1/auth' })
  await fastify.register(onboardingRoutes, { prefix: '/api/v1/onboarding' })
  await fastify.register(tradieRoutes, { prefix: '/api/v1/tradies' })
  await fastify.register(jobRoutes, { prefix: '/api/v1/jobs' })
  await fastify.register(customerRoutes, { prefix: '/api/v1/customers' })
  await fastify.register(invoiceRoutes, { prefix: '/api/v1/invoices' })
  await fastify.register(paymentRoutes, { prefix: '/api/v1/payments' })
  await fastify.register(billingRoutes, { prefix: '/api/v1/billing' })
  await fastify.register(mapRoutes, { prefix: '/api/v1/maps' })
  await fastify.register(syncRoutes, { prefix: '/api/v1/sync' })
  await fastify.register(deviceRoutes, { prefix: '/api/v1/devices' })
  await fastify.register(documentRoutes, { prefix: '/api/v1/documents' })
  await fastify.register(reviewRoutes, { prefix: '/api/v1/reviews' })
  await fastify.register(earningsRoutes, { prefix: '/api/v1/earnings' })
  await fastify.register(integrationRoutes, { prefix: '/api/v1/integrations' })
  await fastify.register(adminRoutes, { prefix: '/api/v1/admin' })
  await fastify.register(suppliesRoutes, { prefix: '/api/v1/supplies' })
  await fastify.register(enterpriseRoutes, { prefix: '/api/v1/enterprise' })
  await fastify.register(notificationRoutes, { prefix: '/api/v1/notifications' })
  await fastify.register(publicRoutes, { prefix: '/api/v1/public' })
  await fastify.register(analyticsRoutes, { prefix: '/api/v1/analytics' })
  await fastify.register(voiceAgentRoutes, { prefix: '/api/v1/voice-agent' })
  await fastify.register(partnerRoutes, { prefix: '/api/v1/partner' })

  // Webhooks (Raw body needed for Stripe signature)
  fastify.post('/webhooks/stripe', { 
    config: { rawBody: true } 
  }, stripeWebhookHandler)

  fastify.post('/webhooks/stripe-billing', {
    config: { rawBody: true }
  }, stripeBillingWebhookHandler)

  fastify.post('/webhooks/twilio-call', twilioCallWebhookHandler)
  await fastify.register(missedCallSmsWebhooks)
  registerDevVoiceIngress(fastify)

  return fastify
}
