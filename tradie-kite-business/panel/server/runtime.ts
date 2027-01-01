import { privatePhotos } from './lib/private-photos'
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { assertBusinessRole, db } from '@tradiemate/business-db'
import Redis from 'ioredis'
import type { Readable } from 'node:stream'
import { buildApp, type BuildAppOptions } from './app'
import { createCoreClient } from './clients/core-client'
import { createSessionVerifier } from './clients/session-verifier'
import { env } from './config/env'
import { createR2AssetSigner } from './lib/asset-signer'
import { createStorefrontLimit } from './lib/storefront-rate-limit'
import { createQueues } from './queues'

export async function createBusinessRuntime() {
  const database = db()
  await assertBusinessRole(database, 'tm_business_runtime')

  const websiteAddon = env.ENABLE_WEBSITE_ADDON === 'true'
  const redis = env.BUSINESS_REDIS_URL ? new Redis(env.BUSINESS_REDIS_URL, { maxRetriesPerRequest: null }) : undefined
  const queues = redis ? createQueues(redis) : undefined
  const limiterRedis = env.BUSINESS_REDIS_URL
    ? new Redis(env.BUSINESS_REDIS_URL, {
        enableOfflineQueue: false, maxRetriesPerRequest: 0, commandTimeout: 1_500,
      })
    : undefined
  limiterRedis?.on('error', (error) => console.warn('Panel rate-limit Redis unavailable', { error: error.name }))

  const hasR2 = Boolean(env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && (env.R2_BUCKET || env.PANEL_PHOTO_BUCKET))
  const storage = hasR2
    ? new S3Client({
        region: 'auto',
        endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId: env.R2_ACCESS_KEY_ID!, secretAccessKey: env.R2_SECRET_ACCESS_KEY! },
      })
    : undefined

  const panelOrigin = new URL(env.PANEL_URL)
  const isProd = process.env.NODE_ENV === 'production'
  // ADR-0177: never fall back to INTERNAL_SERVICE_TOKEN for public intake rate limiting.
  // In production, public intake remains disabled until a dedicated PANEL_INTAKE_RATE_SECRET is set.
  const rateSecret = env.PANEL_INTAKE_RATE_SECRET ?? (websiteAddon ? env.STOREFRONT_RATE_SECRET : undefined)
  const publicIntakeEnabled = !isProd || Boolean(env.PANEL_INTAKE_RATE_SECRET)
  const options: BuildAppOptions = {
    db: database,
    websiteAddon,
    trustedProxies: env.BUSINESS_TRUSTED_PROXIES,
    platformSuffix: env.BUSINESS_PLATFORM_SUFFIX,
    publicLimit: limiterRedis && rateSecret ? createStorefrontLimit(limiterRedis, rateSecret) : undefined,
    publicIntakeEnabled,
    photoStore: storage && env.PANEL_PHOTO_BUCKET && env.PANEL_PHOTO_BUCKET !== env.R2_BUCKET
      ? privatePhotos(storage, env.PANEL_PHOTO_BUCKET, env.R2_SECRET_ACCESS_KEY!) : undefined,
    readPublishedObject: websiteAddon && storage && env.R2_BUCKET
      ? async (key) => {
          try {
            const object = await storage.send(new GetObjectCommand({ Bucket: env.R2_BUCKET!, Key: key }), {
              abortSignal: AbortSignal.timeout(5_000),
            })
            if (!object.Body) return null
            return { body: object.Body as Readable, contentType: object.ContentType ?? 'application/octet-stream' }
          } catch (error) {
            if (error instanceof Error && error.name === 'NoSuchKey') return null
            throw error
          }
        }
      : undefined,
    core: createCoreClient(env.CORE_API_URL, env.INTERNAL_SERVICE_TOKEN),
    verifier: createSessionVerifier(env.CORE_API_URL, env.INTERNAL_SERVICE_TOKEN),
    panelOrigin: panelOrigin.origin,
    webOrigin: env.NEXT_PUBLIC_WEB_URL,
    redis,
    queueApplyEvent: queues?.queueApplyEvent,
    queueBuildSite: websiteAddon ? queues?.queueBuildSite : undefined,
    applyEventQueue: queues?.applyEvent,
    webhookSecret: env.OUTBOX_WEBHOOK_SECRET,
    assetSigner: websiteAddon && hasR2
      ? createR2AssetSigner({
          R2_ACCOUNT_ID: env.R2_ACCOUNT_ID!,
          R2_ACCESS_KEY_ID: env.R2_ACCESS_KEY_ID!,
          R2_SECRET_ACCESS_KEY: env.R2_SECRET_ACCESS_KEY!,
          R2_BUCKET: env.R2_BUCKET!,
        })
      : undefined,
  }

  const panelApi = buildApp({ ...options, surface: 'panel' })
  const storefront = websiteAddon ? buildApp({ ...options, surface: 'storefront' }) : undefined

  async function close() {
    try {
      await Promise.all([panelApi.close(), ...(storefront ? [storefront.close()] : [])])
    } finally {
      if (queues) {
        await Promise.allSettled([queues.applyEvent.close(), queues.buildSite.close()])
      }
      redis?.disconnect()
      limiterRedis?.disconnect()
      storage?.destroy()
    }
  }

  try {
    await Promise.all([panelApi.ready(), ...(storefront ? [storefront.ready()] : [])])
  } catch (error) {
    await close()
    throw error
  }

  return {
    panelApi,
    storefront,
    panelHostname: panelOrigin.hostname,
    trustedProxies: env.BUSINESS_TRUSTED_PROXIES,
    originSecret: env.PANEL_ORIGIN_SECRET,
    websiteAddon,
    close,
  }
}
