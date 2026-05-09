import type { FastifyInstance } from 'fastify'
import { UpdateSettingsSchema } from '@slowbooks/shared'
import { createSettingsService } from '../services/settings.service.js'

export async function settingsRoutes(fastify: FastifyInstance) {
  const service = createSettingsService(fastify.db)

  fastify.get('/settings', async (req) => {
    const data = await service.get(req.companyId)
    return { data }
  })

  fastify.patch('/settings', async (req) => {
    const body = UpdateSettingsSchema.parse(req.body)
    const data = await service.update(req.companyId, body)
    return { data }
  })
}
