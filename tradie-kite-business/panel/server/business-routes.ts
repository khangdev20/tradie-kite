import type { EnquiryPhotoStore } from './lib/enquiry-photos'
import type { FastifyInstance } from 'fastify'
import type { SessionVerifier } from '@tradiemate/auth'
import type { DB } from '@tradiemate/business-db'
import type { CoreApiClient } from '@tradiemate/contracts'
import type { ApplyEventQueue } from './queues'
import { sessionPlugin } from './plugins/session'
import { planPlugin, type QueueApplyEvent } from './plugins/plan'
import { eventsRoutes } from './routes/events'
import { healthRoutes, type HealthRouteOptions } from './routes/health'
import { templatesRoutes } from './routes/templates'
import { sitesRoutes, type QueueBuildSite } from './routes/sites'
import { assetsRoutes } from './routes/assets'
import { domainsRoutes } from './routes/domains'
import { enquiriesRoutes } from './routes/enquiries'
import { smsRoutes } from './routes/sms'
import { intakeRoutes } from './routes/intake'
import { trafficRoutes } from './routes/traffic'
import type { PublicLimit } from './lib/storefront-rate-limit'
import { publicRoutes, type ReadPublishedObject } from './routes/public'
import { docsRoutes } from './routes/docs'
import { facadeRoutes } from './routes/facade'
import { meRoutes } from './routes/me'
import type { AssetSigner } from './lib/asset-signer'
import { createStubAssetSigner } from './lib/asset-signer'

export type BuildAppOptions = {
  db: DB
  core: CoreApiClient
  verifier: SessionVerifier
  panelOrigin?: string
  webOrigin?: string
  redis?: HealthRouteOptions['redis']
  queueApplyEvent?: QueueApplyEvent
  queueBuildSite?: QueueBuildSite
  /** Queue and secret for enabling POST /events/core (core webhook). */
  applyEventQueue?: Pick<ApplyEventQueue, 'add'>
  webhookSecret?: string
  assetSigner?: AssetSigner
  photoStore?: EnquiryPhotoStore
  publicIntakeEnabled?: boolean
  trustedProxies?: string[]
  platformSuffix?: string
  publicLimit?: PublicLimit
  publicClientIp?: () => string | undefined
  readPublishedObject?: ReadPublishedObject
  logger?: boolean
  surface?: 'panel' | 'storefront'
  /**
   * When false, runs the Business Panel completely independently without mounting
   * Website Add-on routes (sites, templates, assets, domains, traffic, storefront).
   * Defaults to true when omitted so legacy combined-surface callers remain compatible.
   */
  websiteAddon?: boolean
}

/**
 * Core Business Panel routes (ADR-0173).
 * Operates with zero Website Add-on routes, queues, storage, or storefront config.
 */
export function registerPanelCoreRoutes(app: Pick<FastifyInstance, 'register' | 'get'>, opts: BuildAppOptions) {
  const websiteAddon = opts.websiteAddon !== false
  if (opts.redis) {
    app.register(healthRoutes, { db: opts.db, redis: opts.redis })
  } else {
    app.register(healthRoutes, { db: opts.db })
  }

  app.register(docsRoutes, { websiteAddon })

  // The webhook's raw-body parser leaves the other JSON routes unaffected.
  if (opts.applyEventQueue && opts.webhookSecret) {
    app.register(eventsRoutes, { applyEvent: opts.applyEventQueue, webhookSecret: opts.webhookSecret })
  }

  app.register(sessionPlugin, { verifier: opts.verifier, panelOrigin: opts.panelOrigin })
  app.register(planPlugin, { db: opts.db, core: opts.core, queueApplyEvent: opts.queueApplyEvent })
  app.register(meRoutes, { core: opts.core, websiteAddon })
  app.register(enquiriesRoutes, { db: opts.db, core: opts.core, photoStore: opts.photoStore })
  app.register(smsRoutes, { core: opts.core, intakeReady: opts.publicIntakeEnabled !== false })
  app.register(intakeRoutes, {
    db: opts.db,
    core: opts.core,
    panelOrigin: opts.panelOrigin,
    webOrigin: opts.webOrigin,
    photoStore: opts.photoStore,
    publicIntakeEnabled: opts.publicIntakeEnabled ?? true,
    publicLimit: opts.publicLimit,
    publicClientIp: opts.publicClientIp,
  })
  app.register(facadeRoutes, { db: opts.db, core: opts.core, websiteAddon })
}

/** Legacy Website Add-on routes — deferred until both Business Panel and mobile app are complete. */
export function registerWebsiteAddonRoutes(app: Pick<FastifyInstance, 'register' | 'get'>, opts: BuildAppOptions) {
  app.register(templatesRoutes, { db: opts.db, core: opts.core, panelOrigin: opts.panelOrigin })
  app.register(sitesRoutes, { db: opts.db, core: opts.core, queueBuildSite: opts.queueBuildSite })
  app.register(assetsRoutes, {
    db: opts.db,
    assetSigner: opts.assetSigner ?? createStubAssetSigner(),
  })
  app.register(domainsRoutes, { db: opts.db })
  app.register(trafficRoutes, { db: opts.db })
}

export function registerBusinessRoutes(app: Pick<FastifyInstance, 'register' | 'get'>, opts: BuildAppOptions) {
  const websiteAddon = opts.websiteAddon !== false

  if (opts.surface !== 'storefront') {
    registerPanelCoreRoutes(app, opts)
    if (websiteAddon) {
      registerWebsiteAddonRoutes(app, opts)
    }
  }

  if (opts.surface !== 'panel' && websiteAddon) {
    app.register(publicRoutes, {
      db: opts.db,
      core: opts.core,
      platformSuffix: opts.platformSuffix ?? 'tradiemate.site',
      limit: opts.publicLimit,
      clientIp: opts.publicClientIp,
      readPublishedObject: opts.readPublishedObject,
    })
  }
}
