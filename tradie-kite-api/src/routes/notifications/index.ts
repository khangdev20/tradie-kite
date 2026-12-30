import { FastifyInstance, FastifyRequest } from 'fastify'
import { requireAuth } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { notifications } from '../../db/schema/notifications'
import { eq, and, desc, sql } from 'drizzle-orm'
import { AppError } from '../../utils/errors'

export async function notificationRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireAuth)

  /**
   * GET /api/v1/notifications
   * List notifications for the authenticated tradie.
   */
  fastify.get<{
    Querystring: { limit?: number; offset?: number; unreadOnly?: boolean }
  }>('/', async (request) => {
    const { limit, offset = 0, unreadOnly = false } = request.query
    const tradieId = request.tradie.id

    const conditions = [eq(notifications.tradieId, tradieId)]
    if (unreadOnly) {
      conditions.push(eq(notifications.isRead, false))
    }

    // Fastify passes query strings through. Drizzle omits LIMIT for a string.
    const size = Number(limit)
    const pageSize = /^\d+$/.test(String(limit)) && Number.isSafeInteger(size) ? size : 30
    // Today needs only the badge count.
    const countOnly = pageSize === 0 && String(offset) === '0'
    const notifList = countOnly ? [] : await db
      .select()
      .from(notifications)
      .where(and(...conditions))
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(pageSize)
      .offset(offset)

    const [unreadResult] = await db
      .select({ count: sql<number>`COUNT(*)` })
      .from(notifications)
      .where(and(eq(notifications.tradieId, tradieId), eq(notifications.isRead, false)))

    return {
      success: true,
      data: {
        notifications: notifList.map(item => {
          const data = item.data as { kind?: string } | null
          if (data?.kind !== 'PUBLIC_REQUEST' || item.orgId === request.authProfileContext?.orgId) return item
          return { ...item, body: 'Switch to your personal profile to review this request.', data: null }
        }),
        unreadCount: Number(unreadResult?.count ?? 0),
      },
    }
  })

  /**
   * PATCH /api/v1/notifications/:id/read
   * Mark a single notification as read.
   */
  fastify.patch<{ Params: { id: string } }>('/:id/read', async (request) => {
    const { id } = request.params
    const tradieId = request.tradie.id

    const [notif] = await db
      .select()
      .from(notifications)
      .where(and(eq(notifications.id, id), eq(notifications.tradieId, tradieId)))
      .limit(1)

    if (!notif) {
      throw new AppError('Notification not found.', 404, 'NOT_FOUND')
    }

    await db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(eq(notifications.id, id))

    return {
      success: true,
      data: { id, isRead: true },
    }
  })

  /**
   * PATCH /api/v1/notifications/read-all
   * Mark all notifications as read for the authenticated tradie.
   */
  fastify.patch('/read-all', async (request) => {
    const tradieId = request.tradie.id

    await db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(and(eq(notifications.tradieId, tradieId), eq(notifications.isRead, false)))

    return {
      success: true,
      data: { message: 'All notifications marked as read.' },
    }
  })
}
