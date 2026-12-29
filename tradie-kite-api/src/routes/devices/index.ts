import { FastifyInstance, FastifyRequest } from 'fastify'
import { requireAuth } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { tradies } from '../../db/schema/tradies'
import { fcmTokens } from '../../db/schema/notifications'
import { eq, and, ne, sql } from 'drizzle-orm'
import { AppError } from '../../utils/errors'

export async function deviceRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireAuth)

  fastify.post('/fcm-token', async (request: FastifyRequest<{
    Body: { token: string; platform?: 'ios' | 'android'; deviceId?: string }
  }>, reply) => {
    const { token, platform, deviceId } = request.body ?? {}
    const tradieId = request.tradie.id

    if (typeof token !== 'string' || !token.trim() || token.length > 4096 ||
        (platform !== undefined && platform !== 'ios' && platform !== 'android') ||
        (deviceId !== undefined && (typeof deviceId !== 'string' || deviceId.length > 120))) {
      throw new AppError('FCM token is required.', 400, 'VALIDATION_ERROR')
    }

    const trimmedToken = token.trim()

    await db.transaction(async tx => {
      // A shared phone can sign back in as someone else after an offline logout.
      // The existing unique constraint covers (tradie, token), not token alone.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${trimmedToken}, 1))`)
      await tx.delete(fcmTokens).where(and(eq(fcmTokens.token, trimmedToken), ne(fcmTokens.tradieId, tradieId)))
      await tx.update(tradies).set({ fcmToken: null, fcmTokenUpdatedAt: null })
        .where(and(eq(tradies.fcmToken, trimmedToken), ne(tradies.id, tradieId)))
      const fields = { platform: platform ?? null, deviceId: deviceId ?? null, updatedAt: new Date() }
      await tx.insert(fcmTokens).values({ tradieId, token: trimmedToken, ...fields })
        .onConflictDoUpdate({ target: [fcmTokens.tradieId, fcmTokens.token], set: fields })
      await tx.update(tradies).set({ fcmToken: trimmedToken, fcmTokenUpdatedAt: fields.updatedAt })
        .where(eq(tradies.id, tradieId))
    })

    return reply.status(200).send({
      success: true,
      data: {
        message: 'FCM token saved successfully.',
      },
    })
  })

  fastify.get('/fcm-tokens', async (request) => {
    const tradieId = request.tradie.id
    const tokens = await db
      .select()
      .from(fcmTokens)
      .where(eq(fcmTokens.tradieId, tradieId))

    return {
      success: true,
      data: { tokens },
    }
  })

  fastify.delete('/fcm-token', async (request: FastifyRequest<{
    Body: { token: string }
  }>) => {
    const { token } = request.body ?? {}
    const tradieId = request.tradie.id

    if (typeof token !== 'string' || !token.trim()) {
      throw new AppError('FCM token is required.', 400, 'VALIDATION_ERROR')
    }

    await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${token.trim()}, 1))`)
      await tx.delete(fcmTokens).where(and(eq(fcmTokens.tradieId, tradieId), eq(fcmTokens.token, token.trim())))
      await tx.update(tradies).set({ fcmToken: null, fcmTokenUpdatedAt: null })
        .where(and(eq(tradies.id, tradieId), eq(tradies.fcmToken, token.trim())))
    })

    return {
      success: true,
      data: { message: 'FCM token removed.' },
    }
  })
}
