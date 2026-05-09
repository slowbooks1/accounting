import type { FastifyInstance } from 'fastify'
import { createSavedReportService } from '../services/saved-report.service.js'

export async function savedReportRoutes(fastify: FastifyInstance) {
  const service = createSavedReportService(fastify.db)

  fastify.get('/saved-reports', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/saved-reports/:reportType', async (req) => {
    const { reportType } = req.params as { reportType: string }
    const data = await service.getByReportType(req.companyId, reportType)
    return { data: data ?? null }
  })

  fastify.post('/saved-reports', async (req, reply) => {
    const { report_type, name, filters } = req.body as { report_type: string; name: string; filters: Record<string, unknown> }
    const id = await service.save(req.companyId, report_type, name, JSON.stringify(filters))
    return reply.code(201).send({ data: { id } })
  })

  fastify.delete('/saved-reports/:id', async (req) => {
    const { id } = req.params as { id: string }
    await service.delete(id, req.companyId)
    return { data: { deleted: true } }
  })
}
