import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { createReportJobService } from '../services/report-job.service.js'

const CreateJobSchema = z.object({
  report_type: z.string().min(1),
  config_json: z.string().nullable().optional(),
  format: z.enum(['pdf', 'excel', 'csv', 'zip']).optional(),
})

export async function reportJobRoutes(fastify: FastifyInstance) {
  const service = createReportJobService(fastify.db)

  fastify.get('/report-jobs', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.post('/report-jobs', async (req, reply) => {
    const body = CreateJobSchema.parse(req.body)
    const data = await service.create(
      req.companyId,
      body.report_type,
      body.config_json ?? undefined,
      body.format,
    )
    return reply.code(201).send({ data })
  })

  fastify.get('/report-jobs/:id', async (req) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(req.companyId, id)
    return { data }
  })
}
