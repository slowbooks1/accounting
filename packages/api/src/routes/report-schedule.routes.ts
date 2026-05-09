import type { FastifyInstance } from 'fastify'
import { createReportScheduleService } from '../services/report-schedule.service.js'

export async function reportScheduleRoutes(fastify: FastifyInstance) {
  const service = createReportScheduleService(fastify.db)

  fastify.get('/report-schedules', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.post('/report-schedules', async (req, reply) => {
    const body = req.body as { report_type: string; name: string; frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly'; recipients_json: string; format?: 'pdf' | 'excel' | 'csv'; day_of_week?: number; day_of_month?: number; next_run_at?: string; is_active?: number }
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })

  fastify.delete('/report-schedules/:id', async (req) => {
    const { id } = req.params as { id: string }
    await service.delete(id)
    return { data: { deleted: true } }
  })

  fastify.get('/report-schedules/due', async (req) => {
    const data = await service.getDue(req.companyId)
    return { data }
  })
}
