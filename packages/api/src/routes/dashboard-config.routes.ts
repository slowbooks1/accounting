import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { createDashboardConfigService } from '../services/dashboard-config.service.js'

const UpdateConfigSchema = z.object({
  layout_json: z.string().optional(),
  period_default: z.enum([
    'today', 'this_week', 'this_month', 'this_quarter',
    'this_year', 'last_month', 'last_12_months', 'custom',
  ]).optional(),
  accounting_method: z.enum(['accrual', 'cash']).optional(),
})

export async function dashboardConfigRoutes(fastify: FastifyInstance) {
  const service = createDashboardConfigService(fastify.db)

  fastify.get('/dashboard-config', async (req) => {
    const data = await service.get(req.companyId)
    return { data }
  })

  fastify.patch('/dashboard-config', async (req) => {
    const body = UpdateConfigSchema.parse(req.body)
    const data = await service.save(req.companyId, body)
    return { data }
  })
}
