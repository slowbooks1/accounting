import type { FastifyInstance } from 'fastify'
import { createImportJobService } from '../services/import-job.service.js'

export async function importJobRoutes(fastify: FastifyInstance) {
  const service = createImportJobService(fastify.db)

  fastify.get('/import-jobs', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/import-jobs/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Import job not found' })
    return { data }
  })

  fastify.post('/import-jobs/:id/rollback', async (req) => {
    const { id } = req.params as { id: string }
    const data = await service.rollback(id, req.companyId)
    return { data }
  })
}
