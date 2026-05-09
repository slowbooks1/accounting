import type { FastifyInstance } from 'fastify'
import { CreateEntityNoteSchema } from '@slowbooks/shared'
import { createEntityNoteService } from '../services/entity-note.service.js'

export async function entityNoteRoutes(fastify: FastifyInstance) {
  const service = createEntityNoteService(fastify.db)

  fastify.get('/notes/:entityType/:entityId', async (req) => {
    const { entityType, entityId } = req.params as { entityType: string; entityId: string }
    const data = await service.list(entityType, entityId)
    return { data }
  })

  fastify.post('/notes/:entityType/:entityId', async (req, reply) => {
    const { entityType, entityId } = req.params as { entityType: string; entityId: string }
    const { content } = CreateEntityNoteSchema.parse(req.body)
    const data = await service.create(req.companyId, entityType, entityId, content, req.userId)
    return reply.code(201).send({ data })
  })

  fastify.delete('/notes/:id', async (req) => {
    const { id } = req.params as { id: string }
    await service.delete(id, req.companyId)
    return { data: { deleted: true } }
  })
}
