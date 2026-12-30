import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { jobCompletionProofBodySchema } from '@tradiemate/contracts'
import { jobCompletionProof } from '../../services/job-completion-proof.service'
import { AppError } from '../../utils/errors'
import { requireTenant } from '../../utils/tenant'

const uuid = z.string().uuid()

export function registerJobCompletionProof(app: FastifyInstance) {
  app.route<{ Params: { id: string } }>({
    method: ['GET', 'PUT'],
    url: '/:id/completion-proof',
    onRequest: async (request, reply) => {
      reply.header('Cache-Control', 'private, no-store')
      const expected = request.headers['x-expected-profile-id']
      if (expected !== undefined && !uuid.safeParse(expected).success) {
        throw new AppError('Invalid X-Expected-Profile-Id.', 422, 'VALIDATION_ERROR')
      }
    },
    handler: async (request, reply) => {
      const tenant = requireTenant(request)
      const expected = request.headers['x-expected-profile-id']
      if (!expected) throw new AppError('X-Expected-Profile-Id is required.', 422, 'VALIDATION_ERROR')
      // The shared authentication hook permits profile changes on reads.
      if (expected !== tenant.profileId || reply.hasHeader('X-Profile-Changed')) {
        throw new AppError('Check your active profile and retry.', 409, 'PROFILE_ENDED')
      }
      const id = uuid.safeParse(request.params.id)
      if (!id.success) throw new AppError('Invalid job ID.', 422, 'VALIDATION_ERROR')
      const body = request.method === 'PUT' ? jobCompletionProofBodySchema.safeParse(request.body) : undefined
      if (body && !body.success) {
        // Only return schema paths. Error messages for unrecognised keys can include user input.
        const field = body.error.issues[0]?.path.join('.') || 'body'
        throw new AppError('Check the work description and selected photos.', 422, 'VALIDATION_ERROR', { field })
      }
      const { created, data } = await jobCompletionProof(tenant, id.data.toLowerCase(), body?.data)
      return reply.code(created ? 201 : 200).send({ success: true, data })
    },
    errorHandler(error) {
      if (error instanceof AppError) throw error
      // Neither parser excerpts nor Drizzle parameter lists belong in replies or exception reports.
      if (error instanceof Error && 'statusCode' in error && typeof error.statusCode === 'number' &&
          error.statusCode >= 400 && error.statusCode < 500) {
        throw new AppError('Invalid request body.', error.statusCode, 'VALIDATION_ERROR')
      }
      throw new AppError('Could not process the completion proof.', 500, 'COMPLETION_PROOF_ERROR')
    },
  })
}
