import type { FastifyInstance } from 'fastify'
import { createFeatureFlagService } from '../services/feature-flag.service.js'

export async function featureFlagRoutes(fastify: FastifyInstance) {
  const service = createFeatureFlagService(fastify.db)

  fastify.get('/feature-flags', async () => {
    const data = await service.getAll()
    return { data }
  })

  fastify.patch('/feature-flags/:key', async (req) => {
    const { key } = req.params as { key: string }
    const { enabled } = req.body as { enabled: boolean }
    await service.set(key, enabled)
    return { data: { key, enabled } }
  })
}
