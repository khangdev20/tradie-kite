import type { FastifyInstance } from 'fastify'
import { readCompliance } from '../../services/compliance.service'
import { compliancePdf } from '../../services/compliance-pdf'

export function registerCompliance(app: FastifyInstance) {
  for (const pdf of [false, true]) {
    app.get(pdf ? '/compliance/pdf' : '/compliance', {
      config: { rateLimit: { max: pdf ? 10 : 60, timeWindow: '1 minute' } },
    }, async (request, reply) => {
      reply.header('Cache-Control', 'private, no-store').header('X-Robots-Tag', 'noindex, nofollow')
      const data = await readCompliance(request.headers['x-customer-link'])
      if (!pdf) return { success: true, data }
      return reply.type('application/pdf').header('Content-Disposition', 'attachment; filename="TradieKite-compliance.pdf"')
        .send(await compliancePdf(data))
    })
  }
}
