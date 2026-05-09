import type { FastifyInstance } from 'fastify'
import { createClassService } from '../services/class.service.js'

export async function classRoutes(fastify: FastifyInstance) {
  const service = createClassService(fastify.db)

  fastify.get('/classes', async (req) => {
    const data = await service.list(req.companyId)
    return { data }
  })

  fastify.get('/classes/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await service.getById(id, req.companyId)
    if (!data) return reply.code(404).send({ error: 'Class not found' })
    return { data }
  })

  fastify.post('/classes', async (req, reply) => {
    const body = req.body as { name: string; parent_id?: string | null }
    const data = await service.create(req.companyId, body)
    return reply.code(201).send({ data })
  })
}
