import type { FastifyInstance } from 'fastify'
import { createDashboardService } from '../services/dashboard.service.js'

export async function dashboardRoutes(fastify: FastifyInstance) {
  const service = createDashboardService(fastify.db)

  fastify.get('/dashboard', async (req) => {
    const { period } = req.query as { period?: string }
    const data = await service.getData(req.companyId, period ?? 'this_month')
    return { data }
  })
}
