import type { FastifyInstance } from 'fastify'
import { createAttachmentService } from '../services/attachment.service.js'

export async function attachmentRoutes(fastify: FastifyInstance) {
  const service = createAttachmentService(fastify.db)

  fastify.get('/attachments/:entityType/:entityId', async (req) => {
    const { entityType, entityId } = req.params as { entityType: string; entityId: string }
    const data = await service.listForEntity(entityType, entityId)
    return { data }
  })

  fastify.post('/attachments/:entityType/:entityId', async (req, reply) => {
    const { entityType, entityId } = req.params as { entityType: string; entityId: string }
    const body = req.body as { file_name: string; file_path: string; file_size?: number; mime_type?: string }
    const data = await service.create(req.companyId, entityType, entityId, body)
    return reply.code(201).send({ data })
  })

  fastify.delete('/attachments/:id', async (req) => {
    const { id } = req.params as { id: string }
    await service.delete(id, req.companyId)
    return { data: { deleted: true } }
  })
}
