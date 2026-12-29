import { bindTenant } from '@tradiemate/contracts/tenant-db'
import { resolveLink, requireReviewable } from '../../services/customer-link.service'
import { z } from 'zod'
import { FastifyInstance, FastifyRequest } from 'fastify'
import { requireAuth } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { reviews } from '../../db/schema/reviews'
import { jobs } from '../../db/schema/jobs'
import { tradies } from '../../db/schema/tradies'
import { eq, and, avg, count, sql, isNull } from 'drizzle-orm'
import { requireTenant } from '../../utils/tenant'
import { AppError } from '../../utils/errors'

export async function reviewRoutes(fastify: FastifyInstance) {

  fastify.post('/', async (request, reply) => {
    const input = z.object({
      jobId: z.string().uuid(), rating: z.number().int().min(1).max(5),
      reviewText: z.string().trim().min(10).max(2000), title: z.string().trim().max(120).optional(),
    }).safeParse(request.body)
    if (!input.success) throw new AppError('Invalid review details.', 400, 'INVALID_REVIEW')
    const { jobId, rating, reviewText, title } = input.data
    const link = await resolveLink(request.headers['x-customer-link'], 'review', jobId)
    const invalid = () => new AppError('Review link unavailable.', 401, 'INVALID_REVIEW_LINK')
    if (!link) throw invalid()
    bindTenant(link.orgId)

    const review = await db.transaction(async tx => {
      const [job] = await tx.select().from(jobs).where(and(eq(jobs.id, jobId), eq(jobs.orgId, link.orgId))).for('update')
      if (!job) throw invalid()
      const used = await tx.execute(sql`update customer_link_tokens set revoked_at = now(), last_used_at = now()
        where token_hash = ${link.hash} and purpose = 'review' and target_id = ${jobId}
          and org_id = ${link.orgId} and revoked_at is null and expires_at > clock_timestamp() returning target_id`)
      if (!used.length) throw invalid()
      await requireReviewable(tx, link.orgId, jobId)
      const [created] = await tx.insert(reviews).values({
        tradieId: job.tradieId, orgId: job.orgId, jobId, rating, title: title || null,
        body: reviewText, jobType: job.jobType, isPublic: true, isVerified: true,
      }).returning()
      await tx.execute(sql`update customer_link_tokens set revoked_at = now()
        where org_id = ${link.orgId} and target_id = ${jobId} and purpose = 'review' and revoked_at is null`)
      return created
    })
    await updateTradieRating(review.tradieId)
    return reply.status(201).send({ success: true, data: { id: review.id } })
  })

  /**
   * PATCH /api/v1/reviews/:id/reply
   * Protected — tradie replies to a review they received.
   */
  fastify.patch<{
    Params: { id: string }
    Body: { responseText: string }
  }>('/:id/reply', {
    preHandler: [requireAuth],
  }, async (request) => {
    const { id: reviewId } = request.params
    const { orgId } = requireTenant(request)
    const responseText = request.body?.responseText
    const tradieId = request.tradie.id

    if (typeof responseText !== 'string' || !responseText.trim()) {
      throw new AppError('Response text is required.', 400, 'MISSING_RESPONSE')
    }

    // Verify the review belongs to this tradie
    const [review] = await db
      .select()
      .from(reviews)
      .where(and(eq(reviews.id, reviewId), eq(reviews.orgId, orgId), eq(reviews.tradieId, tradieId)))
      .limit(1)

    if (!review) {
      throw new AppError('Review not found or you do not have permission to reply.', 404, 'REVIEW_NOT_FOUND')
    }

    const [updated] = await db
      .update(reviews)
      .set({
        replyBody: responseText.trim(),
        repliedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(reviews.id, reviewId), eq(reviews.orgId, orgId), eq(reviews.tradieId, tradieId),
        isNull(reviews.repliedAt), isNull(reviews.replyBody)))
      .returning()

    if (!updated) throw new AppError('This review already has a reply.', 409, 'REVIEW_ALREADY_REPLIED')

    return {
      success: true,
      data: {
        reviewId: updated.id,
        responseText: updated.replyBody,
        repliedAt: updated.repliedAt,
      },
    }
  })

  /**
   * GET /api/v1/reviews
   * Protected — list all reviews for the authenticated tradie.
   */
  fastify.get('/', {
    preHandler: [requireAuth],
  }, async (request) => {
    const tradieId = request.tradie.id

    const tradieReviews = await db
      .select()
      .from(reviews)
      .where(eq(reviews.tradieId, tradieId))
      .orderBy(sql`${reviews.createdAt} DESC`)

    return {
      success: true,
      data: { reviews: tradieReviews },
    }
  })
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function updateTradieRating(tradieId: string) {
  try {
    const result = await db
      .select({
        avgRating: avg(reviews.rating),
        totalReviews: count(reviews.id),
      })
      .from(reviews)
      .where(and(eq(reviews.tradieId, tradieId), eq(reviews.isPublic, true)))

    const avgRatingVal = result[0]?.avgRating ?? '0'
    const totalReviewsVal = result[0]?.totalReviews ?? 0

    await db
      .update(tradies)
      .set({
        avgRating: String(parseFloat(String(avgRatingVal)).toFixed(2)),
        totalReviews: Number(totalReviewsVal),
        updatedAt: new Date(),
      })
      .where(eq(tradies.id, tradieId))
  } catch (err) {
    // Non-critical — denormalized stat update failure should not fail the request
    console.warn('Failed to update tradie avg rating:', err)
  }
}
