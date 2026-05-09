import type { FastifyInstance } from 'fastify'
import { createAuditLogService } from '../services/audit-log.service.js'

export async function auditLogRoutes(fastify: FastifyInstance) {
  const service = createAuditLogService(fastify.db)

  fastify.get('/audit-log', async (req) => {
    const { limit } = req.query as { limit?: string }
    const parsed = limit ? parseInt(limit) : 50
    const data = await service.getRecent(isNaN(parsed) ? 50 : parsed)
    return { data }
  })

  fastify.get('/audit-log/:entityType/:entityId', async (req) => {
    const { entityType, entityId } = req.params as { entityType: string; entityId: string }
    const data = await service.getHistory(entityType, entityId)
    return { data }
  })
}
